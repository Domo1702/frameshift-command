use crate::error::{AppError, ErrorCode};
use crate::{
    desktop::Runtime,
    speech_elite_intel::{EliteIntelLineOutcome, EliteIntelSpeech, EliteIntelSpeechRequest},
    speech_messages::{SpeechLocale, Utterance},
    voice_core::*,
};
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, VecDeque},
    sync::{
        atomic::Ordering,
        mpsc::{sync_channel, SyncSender},
        Arc, Mutex,
    },
    time::Duration,
};
use tauri::{Emitter, Manager, State};
const PREF: &str = "voice_announcements_v1";
fn now() -> i64 {
    chrono::Utc::now().timestamp_millis()
}
struct Shared {
    settings: Settings,
    scheduler: Scheduler,
    catalog: Catalog,
    error: Option<String>,
    warning: Option<String>,
    generation: u64,
    refresh: bool,
    shutdown: bool,
    active: Option<Value>,
    results: VecDeque<Value>,
    claimed: VecDeque<String>,
    locale: Option<SpeechLocale>,
    intel: EliteIntelSpeech,
}
/// How the line being spoken ended, as recorded in the speech results.
#[derive(Debug, PartialEq, Eq)]
enum Ended {
    Completed,
    Cancelled(String),
    Failed(String),
    /// It never reached Elite Intel: the same job is spoken locally now, with nothing recorded for the attempt.
    SpeakLocally,
}
/// Which engine is speaking the current line.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Route {
    Local,
    EliteIntel,
}
#[derive(Debug)]
struct Playing {
    job: Job,
    started: i64,
    generation: u64,
    route: Route,
}
/// The engine that speaks a job: Elite Intel while it is ready, except for a voice sample, which is a local voice
/// by definition; otherwise the local engine, if it has a voice.
fn route(elite_intel_ready: bool, job: &Job, catalog: &Catalog) -> Option<Route> {
    if elite_intel_ready && job.preview_voice.is_none() {
        return Some(Route::EliteIntel);
    }
    (!catalog.voices.is_empty()).then_some(Route::Local)
}
/// What Elite Intel's report on a line means for the speech results.
fn elite_intel_ended(outcome: EliteIntelLineOutcome, settings: &Settings, job: &Job) -> Ended {
    match outcome {
        EliteIntelLineOutcome::Finished => Ended::Completed,
        EliteIntelLineOutcome::Failed => {
            Ended::Failed("Elite Intel could not speak the line".into())
        }
        // WHY: not replayed locally; Elite Intel may already have spoken some or all of it.
        EliteIntelLineOutcome::Disconnected => {
            Ended::Cancelled("Elite Intel disconnected before the line finished".into())
        }
        // WHY: Elite Intel went away before the line reached it; speaking it locally now keeps it from being lost
        // in the moment before the main window reports the disconnect.
        EliteIntelLineOutcome::Undelivered if local_speech_allows(settings, job) => {
            Ended::SpeakLocally
        }
        EliteIntelLineOutcome::Undelivered => Ended::Cancelled(
            "Elite Intel was not ready and local speech is off for this alert".into(),
        ),
    }
}
/// The line stops when settings or context changed, it ran too long, it went stale, or a more urgent line is due.
fn interrupted(playing: &Playing, s: &Shared, time: i64) -> bool {
    let job = &playing.job;
    playing.generation != s.generation
        || time - playing.started > MAX_PLAY_MS
        || (!job.test && !job.fresh(time, &s.scheduler.context))
        || s.scheduler.preempts(job, time)
}
/// Hands Elite Intel requests to the main window, which owns the socket. An announcement that cannot reach the
/// window counts as failed at once, so the worker does not wait out the speaking limit for it.
fn deliver(app: &tauri::AppHandle, inner: &Mutex<Shared>, outbox: Vec<EliteIntelSpeechRequest>) {
    for request in outbox {
        let Err(error) = app.emit_to("main", "elite-intel-speech", &request) else {
            continue;
        };
        tracing::warn!(%error, "Could not hand speech to the Elite Intel connection");
        // WHY: failed, not undelivered: the window may have received it, and a line Elite Intel may speak must
        // never also be spoken locally.
        if let EliteIntelSpeechRequest::Announce { id, .. } = &request {
            // WHY: a poisoned lock means a holder panicked; the worker loop stops on its next turn, as it does on
            // every poisoned lock, so the outcome has no one left to read it.
            let Ok(mut s) = inner.lock() else {
                tracing::error!(
                    "Speech state lock poisoned; stopped handing speech to Elite Intel"
                );
                return;
            };
            s.intel.finished(id, EliteIntelLineOutcome::Failed);
        }
    }
}
pub struct VoiceRuntime {
    inner: Arc<Mutex<Shared>>,
    pub library: crate::voice_library::SharedLibrary,
    wake: SyncSender<()>,
    worker: Mutex<Option<std::thread::JoinHandle<()>>>,
}
fn wake(r: &VoiceRuntime) {
    let _ = r.wake.try_send(());
}
fn record(s: &mut Shared, job: &Job, status: &str, error: Option<String>) {
    use crate::flight_recorder::trace::{self, Fact, Playback};
    let stage = match status {
        "started" => Some(Playback::Started),
        "completed" => Some(Playback::Completed),
        "cancelled" => Some(Playback::Cancelled),
        "failed" => Some(Playback::Failed),
        _ => None,
    };
    if let Some(stage) = stage {
        trace::record(Fact::Playback {
            stage,
            test: job.test,
        });
    }
    s.results.push_back(json!({"id":job.id,"kind":job.script.kind,"status":status,"at":now(),"test":job.test,"error":error}));
    while s.results.len() > 30 {
        s.results.pop_front();
    }
}
fn context(app: &tauri::AppHandle) -> Context {
    let r = app.state::<Runtime>();
    let watching = r
        .status
        .lock()
        .map(|s| s.status == crate::desktop::ConnectionStatus::Watching)
        .unwrap_or(false);
    let Ok(db) = r.disk.lock() else {
        return Context::default();
    };
    let active = db.state.active.as_deref().unwrap_or("");
    let selected = db.get_pref("selected_commander").ok().flatten();
    let compatible = selected
        .as_ref()
        .and_then(Value::as_str)
        .is_none_or(|v| v == active);
    let c = db.state.commanders.get(active);
    Context {
        scope: format!("live:{active}"),
        system: c
            .map(|c| {
                c.system_address()
                    .map(|v| v.to_string())
                    .unwrap_or_else(|| c.system_name().unwrap_or("").into())
            })
            .unwrap_or_default(),
        visit: c
            .map(|c| {
                format!(
                    "{}:{}",
                    active,
                    c.system
                        .as_ref()
                        .and_then(|s| s.timestamp.as_deref())
                        .unwrap_or("")
                )
            })
            .unwrap_or_default(),
        live: watching && compatible && !active.is_empty() && !r.simulated.load(Ordering::SeqCst),
    }
}
pub fn sync_context(app: &tauri::AppHandle) {
    let Some(r) = app.try_state::<VoiceRuntime>() else {
        return;
    };
    let c = context(app);
    if let Ok(mut s) = r.inner.lock() {
        if s.scheduler.context(c) {
            s.generation += 1;
        }
    }
    wake(&r);
}
pub fn owns_sound(app: &tauri::AppHandle, id: &str) -> bool {
    app.try_state::<VoiceRuntime>().is_some_and(|r| {
        r.inner
            .lock()
            .map(|s| s.claimed.iter().any(|v| v == id))
            .unwrap_or(false)
    })
}
pub fn initialize(app: &tauri::AppHandle) -> Result<(), String> {
    let raw = app
        .state::<Runtime>()
        .disk
        .lock()
        .map_err(|_| "Database lock failed")?
        .get_pref(PREF)?;
    let settings: Settings = raw
        .and_then(|v| serde_json::from_value(v).ok())
        .unwrap_or_default();
    let library = crate::voice_library_desktop::initialize(app)?;
    let worker_library = library.clone();
    let shared = Arc::new(Mutex::new(Shared {
        settings: settings.normalized(),
        scheduler: Scheduler::default(),
        catalog: Catalog::default(),
        error: None,
        warning: None,
        generation: 0,
        refresh: true,
        shutdown: false,
        active: None,
        results: VecDeque::new(),
        claimed: VecDeque::new(),
        locale: crate::localization_desktop::effective_speech_locale(app),
        intel: EliteIntelSpeech::default(),
    }));
    let (tx, rx) = sync_channel(1);
    let inner = shared.clone();
    let app_handle = app.clone();
    // WHY: one loop owns the provider (COM on Windows) and the line being spoken; splitting it would pass the
    // lock guard and the provider between functions on every turn.
    let worker = std::thread::Builder::new()
        .name("frameshift-offline-speech".into())
        .spawn(move || {
            if let Some(recorder) = app_handle.try_state::<crate::flight_recorder::Recorder>() {
                crate::flight_recorder::trace::attach(recorder.producer());
            }
            let mut provider = crate::speech_local::LocalSpeech::new(worker_library.clone())
                .map(|p| Box::new(p) as Box<dyn SpeechProvider>);
            let mut current: Option<Playing> = None;
            let mut last_tick = now();
            loop {
                let time = now();
                let mut outbox = Vec::new();
                // A line that never reached Elite Intel, to be spoken locally this turn instead of the next one due.
                let mut undelivered = None;
                let Ok(mut s) = inner.lock() else { break };
                if s.shutdown || worker_library.shutdown.load(Ordering::Acquire) {
                    drop(s);
                    if let Ok(p) = provider.as_mut() {
                        let _ = p.cancel();
                    }
                    break;
                }
                if suspension_gap(last_tick, time) {
                    s.scheduler.queue.clear();
                    s.generation += 1;
                }
                last_tick = time;
                if s.refresh {
                    s.refresh = false;
                    drop(s);
                    if provider.is_err() {
                        provider = crate::speech_local::LocalSpeech::new(worker_library.clone())
                            .map(|p| Box::new(p) as Box<dyn SpeechProvider>);
                    }
                    let catalog = provider.as_mut().map_err(|e| e.clone()).and_then(|p| p.catalog());
                    let Ok(guard) = inner.lock() else { break };
                    s = guard;
                    match catalog {
                        Ok(c) => {
                            s.catalog = c;
                            s.error = None;
                        }
                        Err(e) => {
                            s.error = Some(e);
                            s.catalog = Catalog::default();
                        }
                    }
                }
                if let Some(playing) = current.take_if(|p| interrupted(p, &s, time)) {
                    record(&mut s, &playing.job, "cancelled", None);
                    s.active = None;
                    match playing.route {
                        Route::EliteIntel => outbox.extend(s.intel.cancel()),
                        Route::Local => {
                            drop(s);
                            if let Ok(p) = provider.as_mut() {
                                let _ = p.cancel();
                            }
                            let Ok(guard) = inner.lock() else { break };
                            s = guard;
                        }
                    }
                }
                if let Some(playing) = &current {
                    let ended = match playing.route {
                        Route::EliteIntel => s.intel.take_outcome().map(|outcome| {
                            elite_intel_ended(outcome, &s.settings, &playing.job)
                        }),
                        Route::Local => {
                            let generation = playing.generation;
                            drop(s);
                            let speaking =
                                provider.as_mut().map_err(|e| e.clone()).and_then(|p| p.speaking());
                            let Ok(guard) = inner.lock() else { break };
                            s = guard;
                            if generation != s.generation {
                                if let Some(playing) = current.take() {
                                    record(&mut s, &playing.job, "cancelled", None);
                                }
                                s.active = None;
                                drop(s);
                                if let Ok(p) = provider.as_mut() {
                                    let _ = p.cancel();
                                }
                                deliver(&app_handle, &inner, outbox);
                                continue;
                            }
                            match speaking {
                                Ok(true) => None,
                                Ok(false) => Some(Ended::Completed),
                                Err(error) => {
                                    s.error = Some(error.clone());
                                    Some(Ended::Failed(error))
                                }
                            }
                        }
                    };
                    if let Some(ended) = ended {
                        if let Some(playing) = current.take() {
                            match ended {
                                Ended::Completed => {
                                    record(&mut s, &playing.job, "completed", None)
                                }
                                Ended::Cancelled(reason) => {
                                    record(&mut s, &playing.job, "cancelled", Some(reason))
                                }
                                Ended::Failed(error) => {
                                    record(&mut s, &playing.job, "failed", Some(error))
                                }
                                Ended::SpeakLocally => {
                                    use crate::flight_recorder::trace::{self,Fact};
                                    trace::direct(&app_handle,Fact::LocalFallback,None);
                                    undelivered = Some(playing.job);
                                },
                            }
                        }
                        s.active = None;
                    }
                }
                if let Some(locale) = s.locale.filter(|_| current.is_none()) {
                    if let Some(job) = undelivered.or_else(|| s.scheduler.next(time)) {
                        let generation = s.generation;
                        match route(s.intel.ready(), &job, &s.catalog) {
                            Some(Route::EliteIntel) => match job.script.text.render(locale.id) {
                                Ok(text) => {
                                    s.active = Some(json!({"id":job.id,"category":job.script.category,"text":text,"voice":"Elite Intel","locale":locale.id,"startedAt":time,"test":job.test}));
                                    outbox.push(s.intel.announce(&job, text, locale));
                                    record(&mut s, &job, "started", None);
                                    current = Some(Playing {
                                        job,
                                        started: time,
                                        generation,
                                        route: Route::EliteIntel,
                                    });
                                }
                                Err(error) => {
                                    s.error = Some(error.clone());
                                    record(&mut s, &job, "failed", Some(error));
                                }
                            },
                            Some(Route::Local) => {
                                s.error = None;
                                let settings = s.settings.clone();
                                let catalog = s.catalog.clone();
                                drop(s);
                                let result = provider.as_mut().map_err(|error| error.clone()).and_then(
                                    |p| play_job_in_locale(p.as_mut(), &job, &settings, &catalog, locale),
                                );
                                let Ok(guard) = inner.lock() else { break };
                                s = guard;
                                if s.generation != generation {
                                    record(&mut s, &job, "cancelled", None);
                                    drop(s);
                                    if let Ok(p) = provider.as_mut() {
                                        let _ = p.cancel();
                                    }
                                    deliver(&app_handle, &inner, outbox);
                                    continue;
                                }
                                match result {
                                    Ok(playback) => {
                                        s.warning = playback.warning;
                                        s.active = Some(json!({"id":job.id,"category":job.script.category,"text":playback.text,"voice":playback.voice.name,"locale":locale.id,"startedAt":time,"test":job.test}));
                                        record(&mut s, &job, "started", None);
                                        current = Some(Playing {
                                            job,
                                            started: time,
                                            generation,
                                            route: Route::Local,
                                        });
                                    }
                                    Err(error) => {
                                        s.error = Some(error.clone());
                                        record(&mut s, &job, "failed", Some(error));
                                    }
                                }
                            }
                            None => {
                                s.error = Some(
                                    "No voice is available. Install the Supertonic voices in the Voice Library."
                                        .into(),
                                );
                                record(&mut s, &job, "failed", Some("No available voice".into()));
                            }
                        }
                    }
                }
                drop(s);
                deliver(&app_handle, &inner, outbox);
                let _ = rx.recv_timeout(Duration::from_millis(if current.is_some() {
                    50
                } else {
                    500
                }));
                while rx.try_recv().is_ok() {}
            }
        })
        .map_err(|e| e.to_string())?;
    app.manage(VoiceRuntime {
        inner: shared,
        library,
        wake: tx,
        worker: Mutex::new(Some(worker)),
    });
    sync_context(app);
    Ok(())
}
pub fn request_shutdown(app: &tauri::AppHandle) {
    if let Some(r) = app.try_state::<VoiceRuntime>() {
        r.library.shutdown.store(true, Ordering::SeqCst);
        wake(&r);
    }
}

pub fn join(app: &tauri::AppHandle, deadline: std::time::Instant) {
    if let Some(r) = app.try_state::<VoiceRuntime>() {
        // The provider owns COM; release it on that same worker before process exit.
        crate::journal_worker::join_before(&r.worker, deadline, "speech");
    }
}
#[tauri::command]
pub fn voice_status(
    app: tauri::AppHandle,
    runtime: State<VoiceRuntime>,
) -> crate::error::CommandResult<Value> {
    let s = runtime.inner.lock().map_err(|_| "Speech lock failed")?;
    let profiles: BTreeMap<String, Value> = CATEGORIES
        .iter()
        .map(|c| {
            let profile = &s.settings.profiles[*c];
            let (requested, _) = requested_voice(c, profile, &s.catalog);
            // The profile names its default voice, which speaks once installed; automatic stands in until then.
            let awaiting_default = requested.is_empty() && !profile.voice.is_empty();
            let selected = select_profile(&s.catalog, c, profile, requested);
            (
                c.to_string(),
                selected
                    .map(
                        |(v, w)| json!({"voice":v,"fallback":w,"awaitingDefault":awaiting_default}),
                    )
                    .unwrap_or(Value::Null),
            )
        })
        .collect();
    let minimised = app
        .get_webview_window("main")
        .and_then(|w| w.is_minimized().ok())
        .unwrap_or(false);
    Ok(
        json!({"provider":"local-speech","platform":std::env::consts::OS,"speechLocale":s.locale.map(|locale| locale.id),"modelLanguage":s.locale.map(|locale| locale.code),"settings":s.settings,"defaultProfiles":Settings::default().profiles,"catalog":s.catalog,"profiles":profiles,"error":s.error,"warning":s.warning,"active":s.active,"queued":s.scheduler.queue.len(),"results":s.results,"context":s.scheduler.context,"windowMinimised":minimised}),
    )
}
#[tauri::command]
pub fn voice_configure(
    app: tauri::AppHandle,
    settings: Settings,
) -> crate::error::CommandResult<()> {
    let settings = settings.normalized();
    app.state::<Runtime>()
        .disk
        .lock()
        .map_err(|_| "Database lock failed")?
        .set_pref(PREF, &json!(settings))?;
    let r = app.state::<VoiceRuntime>();
    let mut s = r.inner.lock().map_err(|_| "Speech lock failed")?;
    s.settings = settings;
    s.scheduler.queue.clear();
    s.generation += 1;
    drop(s);
    wake(&r);
    Ok(())
}
#[tauri::command]
pub fn voice_enqueue(app: tauri::AppHandle, event: Value) -> crate::error::CommandResult<bool> {
    // Unified notices and opt-in typed operations observations use controlled templates,
    // never caller-supplied speech. Scheduler context/age/category guards apply to both.
    if event.to_string().len() > 32_000 {
        return Err("Announcement event is too large".into());
    }
    sync_context(&app);
    let r = app.state::<VoiceRuntime>();
    let mut s = r.inner.lock().map_err(|_| "Speech lock failed")?;
    if s.locale.is_none() || (!s.intel.ready() && s.catalog.voices.is_empty()) {
        return Ok(false);
    }
    let settings = s.settings.clone();
    let accepted = s.scheduler.accept(&event, &settings, now());
    if accepted {
        if let Some(id) = event["id"].as_str() {
            s.claimed.push_back(id.into());
            while s.claimed.len() > 1000 {
                s.claimed.pop_front();
            }
        }
    }
    drop(s);
    wake(&r);
    Ok(accepted)
}

/// Job ids of Tactical HUD alerts start with this.
const HUD_JOB_PREFIX: &str = "hud:";
/// Whether the local voice may speak a job. Tactical HUD alerts admitted for Elite Intel skipped the local speech
/// settings, so spoken locally they must pass them.
fn local_speech_allows(settings: &Settings, job: &Job) -> bool {
    !job.id.starts_with(HUD_JOB_PREFIX) || speaks_hud_alert(settings, false, job.script.priority)
}
pub(crate) fn hud_announcements(
    app: &tauri::AppHandle,
    notices: Vec<crate::hud_notifications::Announcement>,
) {
    let Some(runtime) = app.try_state::<VoiceRuntime>() else {
        return;
    };
    sync_context(app);
    let Ok(mut state) = runtime.inner.lock() else {
        return;
    };
    // Ready means connected, offering the speech lifecycle and "Speak through Elite Intel" on.
    let through_elite_intel = state.intel.ready();
    if !state.scheduler.context.live
        || state.locale.is_none()
        || (!through_elite_intel && state.catalog.voices.is_empty())
    {
        return;
    }
    let time = now();
    for notice in notices {
        use crate::hud_notifications::Priority;
        let priority = match notice.priority {
            Priority::Critical => 0,
            Priority::Warning => 1,
            Priority::Success => 3,
            Priority::Information => 4,
        };
        if notice.expires_at <= time
            || !speaks_hud_alert(&state.settings, through_elite_intel, priority)
        {
            continue;
        }
        let id = format!("{HUD_JOB_PREFIX}{}", notice.id);
        if state.scheduler.seen.contains(&id) {
            continue;
        }
        let context = state.scheduler.context.clone();
        state.scheduler.seen.push_back(id.clone());
        while state.scheduler.seen.len() > 2000 {
            state.scheduler.seen.pop_front();
        }
        state.scheduler.push(Job {
            id,
            script: Script {
                category: "other".into(),
                kind: format!("hud-{}", notice.category),
                text: Utterance::key(notice.speech_key),
                priority,
                repeat: notice.repeat,
                due: time,
            },
            context,
            created: notice.created_at,
            expires: notice.expires_at,
            test: false,
            protected: false,
            preview_voice: None,
        });
    }
    drop(state);
    wake(&runtime);
}

/// The main window reports whether Elite Intel can take FrameShift's lines: connected, offering the speech
/// lifecycle, and the commander's "Speak through Elite Intel" switch on.
#[tauri::command]
pub fn voice_elite_intel_ready(
    runtime: State<VoiceRuntime>,
    ready: bool,
) -> crate::error::CommandResult<()> {
    let mut guard = runtime.inner.lock().map_err(|_| "Speech lock failed")?;
    let s = &mut *guard;
    s.intel.set_ready(ready);
    if !ready {
        // WHY: Tactical HUD alerts queued for Elite Intel skipped the local speech settings, so the ones those
        // settings would not speak must not fall through to the local voice.
        s.scheduler
            .queue
            .retain(|job| local_speech_allows(&s.settings, job));
    }
    drop(guard);
    wake(&runtime);
    Ok(())
}
/// The main window reports how a line handed to Elite Intel ended (`EliteIntelLineOutcome`).
#[tauri::command]
pub fn voice_elite_intel_finished(
    runtime: State<VoiceRuntime>,
    id: String,
    outcome: EliteIntelLineOutcome,
) -> crate::error::CommandResult<()> {
    runtime
        .inner
        .lock()
        .map_err(|_| "Speech lock failed")?
        .intel
        .finished(&id, outcome);
    wake(&runtime);
    Ok(())
}

pub fn set_speech_locale(app: &tauri::AppHandle, locale: Option<SpeechLocale>) {
    if let Some(runtime) = app.try_state::<VoiceRuntime>() {
        if let Ok(mut state) = runtime.inner.lock() {
            change_speech_locale(&mut state, locale);
        }
        wake(&runtime);
    }
}

fn change_speech_locale(state: &mut Shared, locale: Option<SpeechLocale>) {
    if state.locale != locale {
        state.locale = locale;
        state.scheduler.queue.retain(|job| !job.test);
        state.generation += 1;
    }
}

pub(crate) fn cancel_hud(app: &tauri::AppHandle, id: Option<&str>) {
    let Some(runtime) = app.try_state::<VoiceRuntime>() else {
        return;
    };
    let Ok(mut state) = runtime.inner.lock() else {
        return;
    };
    let id = id.map(|value| format!("{HUD_JOB_PREFIX}{value}"));
    let matches = |value: &str| {
        value.starts_with(HUD_JOB_PREFIX) && id.as_deref().is_none_or(|id| id == value)
    };
    state.scheduler.queue.retain(|job| !matches(&job.id));
    if state
        .active
        .as_ref()
        .and_then(|value| value["id"].as_str())
        .is_some_and(matches)
    {
        state.generation += 1;
    }
    drop(state);
    wake(&runtime);
}
#[tauri::command]
pub fn voice_stop(runtime: State<VoiceRuntime>) -> crate::error::CommandResult<()> {
    let mut s = runtime.inner.lock().map_err(|_| "Speech lock failed")?;
    s.scheduler.queue.clear();
    s.generation += 1;
    drop(s);
    wake(&runtime);
    Ok(())
}
#[tauri::command]
pub fn voice_refresh(runtime: State<VoiceRuntime>) -> crate::error::CommandResult<()> {
    runtime
        .inner
        .lock()
        .map_err(|_| "Speech lock failed")?
        .refresh = true;
    wake(&runtime);
    Ok(())
}
#[tauri::command]
pub fn voice_test(
    runtime: State<VoiceRuntime>,
    category: String,
) -> crate::error::CommandResult<()> {
    preview(&runtime, category, None, None)
}
#[tauri::command]
pub fn voice_sample(
    runtime: State<VoiceRuntime>,
    voice: String,
    text: String,
) -> crate::error::CommandResult<()> {
    if (!text.is_empty() && text.trim().is_empty())
        || text.chars().count() > 350
        || text.chars().any(|c| {
            c.is_control() || matches!(c, '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}')
        })
    {
        return Err(AppError::localized(
            ErrorCode::InvalidInput,
            crate::localization::LocalizedMessage::VoiceSampleText,
        ));
    }
    if !runtime
        .inner
        .lock()
        .map_err(|_| "Speech lock failed")?
        .catalog
        .voices
        .iter()
        .any(|v| v.id == voice)
    {
        return Err(AppError::localized(
            ErrorCode::NotFound,
            crate::localization::LocalizedMessage::VoiceSampleVoice,
        ));
    }
    let text = if text.is_empty() {
        Utterance::key("preview.customSample")
    } else {
        text.into()
    };
    preview(&runtime, "other".into(), Some(voice), Some(text))
}
fn preview(
    runtime: &VoiceRuntime,
    category: String,
    voice: Option<String>,
    sample: Option<Utterance>,
) -> crate::error::CommandResult<()> {
    if !CATEGORIES.contains(&category.as_str()) {
        return Err("Unknown voice profile".into());
    }
    let text = match category.as_str() {
        "hge" => "preview.hge",
        "exobiology" => "preview.exobiology",
        "mining" => "preview.mining",
        _ => "preview.system",
    };
    let mut s = runtime.inner.lock().map_err(|_| "Speech lock failed")?;
    if s.locale.is_none() {
        return Err(AppError::localized(
            ErrorCode::Unavailable,
            crate::localization::LocalizedMessage::VoiceLanguageUnavailable,
        ));
    }
    let job = test_job(
        category,
        sample.unwrap_or_else(|| Utterance::key(text)),
        voice,
        s.scheduler.context.clone(),
        now(),
    );
    // The test is spoken the way the worker will route it, so it needs a local voice only when Elite Intel cannot
    // speak it.
    if route(s.intel.ready(), &job, &s.catalog).is_none() {
        return Err(AppError::localized(
            ErrorCode::Unavailable,
            crate::localization::LocalizedMessage::VoiceInstallSupertonic,
        ));
    }
    s.generation += 1;
    s.scheduler.queue.clear();
    s.scheduler.push(job);
    drop(s);
    wake(runtime);
    Ok(())
}
/// The line a Test button or a voice sample queues: `voice` names the sample's voice.
fn test_job(
    category: String,
    text: Utterance,
    voice: Option<String>,
    context: Context,
    time: i64,
) -> Job {
    Job {
        id: format!("voice-test-{time}"),
        script: Script {
            category,
            kind: "manual-test".into(),
            text,
            priority: 1,
            repeat: String::new(),
            due: time,
        },
        context,
        created: time,
        expires: time + MAX_AGE_MS,
        test: true,
        preview_voice: voice,
        protected: false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn job(id: &str, priority: u8) -> Job {
        Job {
            preview_voice: None,
            id: id.into(),
            script: Script {
                category: "other".into(),
                kind: "synthetic".into(),
                text: "Shields down".into(),
                priority,
                repeat: String::new(),
                due: 0,
            },
            context: Context::default(),
            created: 0,
            expires: 1,
            test: false,
            protected: false,
        }
    }
    fn with_voice() -> Catalog {
        Catalog {
            voices: vec![Voice {
                id: "supertonic:EMMA".into(),
                name: "Emma".into(),
                gender: "Female".into(),
                language: "Multilingual".into(),
            }],
            outputs: vec![],
        }
    }
    fn speaking_locally() -> Settings {
        let mut settings = Settings {
            enabled: true,
            important_only: false,
            ..Default::default()
        };
        settings.categories.insert("other".into(), true);
        settings
    }

    #[test]
    fn speech_locale_changes_preserve_pending_gameplay_identity_and_cancel_old_work() {
        let mut state = Shared {
            settings: speaking_locally(),
            scheduler: Scheduler::default(),
            catalog: with_voice(),
            error: None,
            warning: None,
            generation: 4,
            refresh: false,
            shutdown: false,
            active: None,
            results: VecDeque::new(),
            claimed: VecDeque::new(),
            locale: Some(SpeechLocale::english()),
            intel: EliteIntelSpeech::default(),
        };
        let mut gameplay = job("hge:expiring", 1);
        gameplay.script.due = 10;
        gameplay.script.repeat = "signal-1".into();
        gameplay.script.text = Utterance::key("hge.expiring");
        gameplay.expires = 20;
        state.scheduler.push(gameplay.clone());
        state.scheduler.seen.push_back(gameplay.id.clone());
        state.scheduler.last_delivery.insert("other".into(), 5);
        state.scheduler.push(Job {
            test: true,
            ..job("sample", 1)
        });
        change_speech_locale(&mut state, Some(SpeechLocale::english()));
        assert_eq!(state.generation, 4);
        let language = SpeechLocale::resolve("fr-FR").unwrap();
        change_speech_locale(&mut state, Some(language));
        assert_eq!(state.generation, 5);
        assert!(interrupted(
            &Playing {
                job: gameplay.clone(),
                started: 0,
                generation: 4,
                route: Route::Local,
            },
            &state,
            0
        ));
        assert_eq!(state.scheduler.queue.len(), 1);
        let pending = &state.scheduler.queue[0];
        assert_eq!(
            (
                pending.id.as_str(),
                pending.script.priority,
                pending.script.due,
                pending.expires
            ),
            ("hge:expiring", 1, 10, 20)
        );
        assert_eq!(state.scheduler.seen.front(), Some(&gameplay.id));
        assert_eq!(state.scheduler.last_delivery["other"], 5);
        assert_ne!(
            pending.script.text.render(language.id).unwrap(),
            pending.script.text.english()
        );
    }

    #[test]
    fn elite_intel_speaks_while_ready_except_voice_samples_and_the_local_voice_otherwise() {
        let line = job("line", 3);
        let sample = Job {
            preview_voice: Some("supertonic:EMMA".into()),
            ..line.clone()
        };
        assert_eq!(route(true, &line, &with_voice()), Some(Route::EliteIntel));
        assert_eq!(
            route(true, &line, &Catalog::default()),
            Some(Route::EliteIntel),
            "Elite Intel needs no local voice"
        );
        assert_eq!(route(true, &sample, &with_voice()), Some(Route::Local));
        assert_eq!(route(false, &line, &with_voice()), Some(Route::Local));
        assert_eq!(route(false, &line, &Catalog::default()), None);
        assert_eq!(route(true, &sample, &Catalog::default()), None);
    }

    #[test]
    fn a_voice_test_needs_a_local_voice_only_when_elite_intel_cannot_speak_it() {
        let test = test_job(
            "hge".into(),
            Utterance::key("preview.hge"),
            None,
            Context::default(),
            0,
        );
        assert!(test.test);
        assert_eq!(
            route(true, &test, &Catalog::default()),
            Some(Route::EliteIntel)
        );
        assert_eq!(route(false, &test, &Catalog::default()), None);
        let sample = test_job(
            "other".into(),
            "Shields down".into(),
            Some("supertonic:EMMA".into()),
            Context::default(),
            0,
        );
        assert_eq!(route(true, &sample, &Catalog::default()), None);
        assert_eq!(route(true, &sample, &with_voice()), Some(Route::Local));
    }

    #[test]
    fn elite_intel_reports_become_results_and_a_cut_off_line_is_never_replayed() {
        let settings = speaking_locally();
        let line = job("line", 3);
        let ended = |outcome| elite_intel_ended(outcome, &settings, &line);
        assert_eq!(ended(EliteIntelLineOutcome::Finished), Ended::Completed);
        assert!(matches!(
            ended(EliteIntelLineOutcome::Failed),
            Ended::Failed(_)
        ));
        assert!(matches!(
            ended(EliteIntelLineOutcome::Disconnected),
            Ended::Cancelled(_)
        ));
        assert_eq!(
            ended(EliteIntelLineOutcome::Undelivered),
            Ended::SpeakLocally
        );
    }

    #[test]
    fn an_undelivered_hud_alert_is_spoken_locally_only_if_local_speech_allows_it() {
        let alert = job(&format!("{HUD_JOB_PREFIX}1"), 3);
        assert_eq!(
            elite_intel_ended(
                EliteIntelLineOutcome::Undelivered,
                &speaking_locally(),
                &alert
            ),
            Ended::SpeakLocally
        );
        assert!(matches!(
            elite_intel_ended(
                EliteIntelLineOutcome::Undelivered,
                &Settings::default(),
                &alert
            ),
            Ended::Cancelled(_)
        ));
        let important_only = Settings {
            important_only: true,
            ..speaking_locally()
        };
        assert!(matches!(
            elite_intel_ended(EliteIntelLineOutcome::Undelivered, &important_only, &alert),
            Ended::Cancelled(_)
        ));
        assert_eq!(
            elite_intel_ended(
                EliteIntelLineOutcome::Undelivered,
                &important_only,
                &job(&format!("{HUD_JOB_PREFIX}2"), 0)
            ),
            Ended::SpeakLocally
        );
    }

    #[test]
    fn after_a_disconnect_the_line_is_cancelled_and_the_next_goes_to_the_local_voice() {
        let mut intel = EliteIntelSpeech::default();
        intel.set_ready(true);
        let first = job("first", 3);
        assert_eq!(
            route(intel.ready(), &first, &with_voice()),
            Some(Route::EliteIntel)
        );
        let EliteIntelSpeechRequest::Announce { id, .. } =
            intel.announce(&first, "first".into(), SpeechLocale::english())
        else {
            panic!("announce must build an announcement");
        };
        intel.finished(&id, EliteIntelLineOutcome::Disconnected);
        let outcome = intel.take_outcome().expect("the disconnect ends the line");
        assert!(matches!(
            elite_intel_ended(outcome, &speaking_locally(), &first),
            Ended::Cancelled(_)
        ));
        assert_eq!(
            route(intel.ready(), &job("next", 3), &with_voice()),
            Some(Route::Local)
        );
    }
}
