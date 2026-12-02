use crate::{desktop::Runtime, voice_core::*};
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
    #[cfg_attr(not(windows), allow(unused_variables))]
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
    }));
    let (tx, rx) = sync_channel(1);
    let inner = shared.clone();
    let worker=std::thread::Builder::new().name("frameshift-offline-speech".into()).spawn(move||{
        #[cfg(windows)] let mut provider=crate::speech_local::LocalSpeech::new(worker_library.clone()).map(|p|Box::new(p) as Box<dyn SpeechProvider>);
        #[cfg(not(windows))] let mut provider:Result<Box<dyn SpeechProvider>,String>=Err("Offline Windows speech is supported on Windows only".into());
        let mut current:Option<(Job,i64,u64)>=None;let mut last_tick=now();
        loop {
            let time=now();let mut s=match inner.lock(){Ok(s)=>s,Err(_)=>break};
            if s.shutdown {drop(s);if let Ok(p)=provider.as_mut(){let _=p.cancel();}break;}
            if suspension_gap(last_tick,time) {s.scheduler.queue.clear();s.generation+=1;}
            last_tick=time;
            if s.refresh {
                s.refresh=false;drop(s);
                #[cfg(windows)] if provider.is_err(){provider=crate::speech_local::LocalSpeech::new(worker_library.clone()).map(|p|Box::new(p) as Box<dyn SpeechProvider>);}
                let catalog=provider.as_mut().map_err(|e|e.clone()).and_then(|p|p.catalog());
                s=match inner.lock(){Ok(s)=>s,Err(_)=>break};
                match catalog {Ok(c)=>{s.catalog=c;s.error=None;},Err(e)=>{s.error=Some(e);s.catalog=Catalog::default();}}
            }
            let interrupt=current.as_ref().is_some_and(|(job,started,generation)|
                *generation!=s.generation||time-*started>MAX_PLAY_MS||(!job.test&&!job.fresh(time,&s.scheduler.context))||
                (!job.protected&&job.script.priority>1&&s.scheduler.queue.iter().any(|j|j.script.priority==1&&j.script.due<=time)));
            if interrupt {if let Some((job,_,_))=current.take(){record(&mut s,&job,"cancelled",None);}s.active=None;drop(s);if let Ok(p)=provider.as_mut(){let _=p.cancel();}s=match inner.lock(){Ok(s)=>s,Err(_)=>break};}
            if let Some((job,_,_))=&current {
                let job=job.clone();drop(s);let speaking=provider.as_mut().map_err(|e|e.clone()).and_then(|p|p.speaking());
                let diagnostic=provider.as_mut().ok().and_then(|p|p.diagnostic());
                s=match inner.lock(){Ok(s)=>s,Err(_)=>break};
                if diagnostic.is_some(){if let Some(a)=s.active.as_mut(){a["voice"]=serde_json::json!("Windows fallback - see diagnostic");}s.warning=diagnostic;}
                match speaking {Ok(true)=>{},Ok(false)=>{record(&mut s,&job,"completed",None);s.active=None;current=None;},Err(e)=>{s.error=Some(e.clone());record(&mut s,&job,"failed",Some(e));s.active=None;current=None;}}
            }
            if current.is_none() {
                if let Some(job)=s.scheduler.next(time) {
                    let settings=s.settings.clone();let generation=s.generation;
                    if !s.catalog.voices.is_empty() {
                        s.error=None;let catalog=s.catalog.clone();drop(s);
                        let result=provider.as_mut().map_err(|e|e.clone()).and_then(|p|play_job(p.as_mut(),&job,&settings,&catalog));
                        s=match inner.lock(){Ok(s)=>s,Err(_)=>break};
                        match result {
                            Ok(playback)=>{s.warning=playback.warning;s.active=Some(json!({"id":job.id,"category":job.script.category,"text":job.script.text,"voice":playback.voice.name,"startedAt":time,"test":job.test}));record(&mut s,&job,"started",None);current=Some((job,time,generation));},
                            Err(e)=>{s.error=Some(e.clone());record(&mut s,&job,"failed",Some(e));}
                        }
                    } else {s.error=Some("No compatible Windows SAPI voices are installed or available.".into());record(&mut s,&job,"failed",Some("No available voice".into()));}
                }
            }
            drop(s);let _=rx.recv_timeout(Duration::from_millis(if current.is_some(){50}else{500}));while rx.try_recv().is_ok(){}
        }
    }).map_err(|e|e.to_string())?;
    app.manage(VoiceRuntime {
        inner: shared,
        library,
        wake: tx,
        worker: Mutex::new(Some(worker)),
    });
    sync_context(app);
    Ok(())
}
pub fn shutdown(app: &tauri::AppHandle) {
    if let Some(r) = app.try_state::<VoiceRuntime>() {
        r.library.shutdown.store(true, Ordering::SeqCst);
        if let Ok(mut s) = r.inner.lock() {
            s.shutdown = true;
        }
        wake(&r);
        // The provider owns COM; release it on that same worker before process exit.
        if let Ok(mut w) = r.worker.lock() {
            if let Some(w) = w.take() {
                let deadline = std::time::Instant::now() + Duration::from_secs(2);
                while !w.is_finished() && std::time::Instant::now() < deadline {
                    std::thread::sleep(Duration::from_millis(10));
                }
                if w.is_finished() {
                    let _ = w.join();
                }
            }
        }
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
            let selected = select_profile(&s.catalog, c, profile, &profile.voice);
            (
                c.to_string(),
                selected
                    .map(|(v, w)| json!({"voice":v,"fallback":w}))
                    .unwrap_or(Value::Null),
            )
        })
        .collect();
    let minimised = app
        .get_webview_window("main")
        .and_then(|w| w.is_minimized().ok())
        .unwrap_or(false);
    Ok(
        json!({"supported":cfg!(windows),"provider":"local-speech","settings":s.settings,"catalog":s.catalog,"profiles":profiles,"error":s.error,"warning":s.warning,"active":s.active,"queued":s.scheduler.queue.len(),"results":s.results,"context":s.scheduler.context,"windowMinimised":minimised}),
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

pub(crate) fn hud_announcements(
    app: &tauri::AppHandle,
    notices: Vec<crate::hud_notifications::Announcement>,
) {
    let Some(runtime) = app.try_state::<VoiceRuntime>() else {
        return;
    };
    let intel_speech = app
        .state::<Runtime>()
        .disk
        .lock()
        .ok()
        .and_then(|db| db.get_pref("elite_intel_integration_v1").ok().flatten())
        .is_some_and(|p| p["enabled"] == true && p["hudSpeech"] == true);
    sync_context(app);
    let Ok(mut state) = runtime.inner.lock() else {
        return;
    };
    if !state.scheduler.context.live
        || (!intel_speech
            && (!state.settings.enabled || state.settings.categories.get("other") != Some(&true)))
    {
        return;
    }
    let time = now();
    let mut external = Vec::new();
    for notice in notices {
        use crate::hud_notifications::Priority;
        let priority = match notice.priority {
            Priority::Critical => 0,
            Priority::Warning => 1,
            Priority::Success => 3,
            Priority::Information => 4,
        };
        if notice.expires_at <= time
            || (!intel_speech && state.settings.important_only && priority > 1)
        {
            continue;
        }
        if intel_speech {
            external.push(json!({
                "id": notice.id,
                "text": notice.spoken,
                "priority": priority,
                "expiresAt": notice.expires_at
            }));
            continue;
        }
        if state.catalog.voices.is_empty() {
            continue;
        }
        let id = format!("hud:{}", notice.id);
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
                text: notice.spoken,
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
    if intel_speech {
        // A failed send cannot tell us whether the peer queued it. Never replay it in another voice.
        if !external.is_empty() {
            if let Err(error) = app.emit_to("main", "tactical-hud-speech", external) {
                tracing::warn!(%error, "Could not deliver Tactical HUD speech to the main window");
            }
        }
        return;
    }
    wake(&runtime);
}

pub(crate) fn cancel_hud(app: &tauri::AppHandle, id: Option<&str>) {
    let Some(runtime) = app.try_state::<VoiceRuntime>() else {
        return;
    };
    let Ok(mut state) = runtime.inner.lock() else {
        return;
    };
    let id = id.map(|value| format!("hud:{value}"));
    let matches =
        |value: &str| value.starts_with("hud:") && id.as_deref().is_none_or(|id| id == value);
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
    (preview(&runtime, category, None, None)).map_err(crate::error::AppError::from)
}
#[tauri::command]
pub fn voice_sample(
    runtime: State<VoiceRuntime>,
    voice: String,
    text: String,
) -> crate::error::CommandResult<()> {
    if text.trim().is_empty() || text.chars().count() > 350 || text.chars().any(|c| c.is_control())
    {
        return Err("Sample text must contain 1–350 plain text characters".into());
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
        return Err("Sample voice is unavailable".into());
    }
    (preview(&runtime, "other".into(), Some(voice), Some(text)))
        .map_err(crate::error::AppError::from)
}
fn preview(
    runtime: &VoiceRuntime,
    category: String,
    voice: Option<String>,
    sample: Option<String>,
) -> Result<(), String> {
    if !CATEGORIES.contains(&category.as_str()) {
        return Err("Unknown voice profile".into());
    }
    let text = match category.as_str() {
        "hge" => "Voice preview. High Grade Emissions detected in the current system.",
        "exobiology" => {
            "Voice preview. Biological signals detected. First genetic sample collected."
        }
        "mining" => "Voice preview. Pristine mineral reserves detected.",
        _ => "Voice preview. Ship computer ready.",
    };
    let mut s = runtime.inner.lock().map_err(|_| "Speech lock failed")?;
    s.generation += 1;
    s.scheduler.queue.clear();
    let time = now();
    let context = s.scheduler.context.clone();
    s.scheduler.push(Job {
        id: format!("voice-test-{time}"),
        script: Script {
            category,
            kind: "manual-test".into(),
            text: sample.unwrap_or_else(|| text.into()),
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
    });
    drop(s);
    wake(runtime);
    Ok(())
}
