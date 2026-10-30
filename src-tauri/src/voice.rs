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
use tauri::{Manager, State};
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
        .map(|s| s["status"] == "Watching")
        .unwrap_or(false);
    let Ok(db) = r.live.lock() else {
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
                c.system["SystemAddress"]
                    .as_u64()
                    .map(|v| v.to_string())
                    .unwrap_or_else(|| c.system["StarSystem"].as_str().unwrap_or("").into())
            })
            .unwrap_or_default(),
        visit: c
            .map(|c| {
                format!(
                    "{}:{}",
                    active,
                    c.system["timestamp"].as_str().unwrap_or("")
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
        .live
        .lock()
        .map_err(|_| "Database lock failed")?
        .get_pref(PREF)?;
    let settings: Settings = raw
        .and_then(|v| serde_json::from_value(v).ok())
        .unwrap_or_default();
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
        #[cfg(windows)] let mut provider=crate::speech_windows::Sapi::new().map(|p|Box::new(p) as Box<dyn SpeechProvider>);
        #[cfg(not(windows))] let mut provider:Result<Box<dyn SpeechProvider>,String>=Err("Offline Windows speech is supported on Windows only".into());
        let mut current:Option<(Job,i64,u64)>=None;let mut last_tick=now();
        loop {
            let time=now();let mut s=match inner.lock(){Ok(s)=>s,Err(_)=>break};
            if s.shutdown {drop(s);if let Ok(p)=provider.as_mut(){let _=p.cancel();}break;}
            if suspension_gap(last_tick,time) {s.scheduler.queue.clear();s.generation+=1;}
            last_tick=time;
            if s.refresh {
                s.refresh=false;drop(s);
                #[cfg(windows)] if provider.is_err(){provider=crate::speech_windows::Sapi::new().map(|p|Box::new(p) as Box<dyn SpeechProvider>);}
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
                s=match inner.lock(){Ok(s)=>s,Err(_)=>break};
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
        wake: tx,
        worker: Mutex::new(Some(worker)),
    });
    sync_context(app);
    Ok(())
}
pub fn shutdown(app: &tauri::AppHandle) {
    if let Some(r) = app.try_state::<VoiceRuntime>() {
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
pub fn voice_status(app: tauri::AppHandle, runtime: State<VoiceRuntime>) -> Result<Value, String> {
    let s = runtime.inner.lock().map_err(|_| "Speech lock failed")?;
    let profiles: BTreeMap<String, Value> = CATEGORIES
        .iter()
        .map(|c| {
            let selected = select_voice(&s.catalog, c, &s.settings.profiles[*c].voice);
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
        json!({"supported":cfg!(windows),"provider":"windows-sapi","settings":s.settings,"catalog":s.catalog,"profiles":profiles,"error":s.error,"warning":s.warning,"active":s.active,"queued":s.scheduler.queue.len(),"results":s.results,"context":s.scheduler.context,"windowMinimised":minimised}),
    )
}
#[tauri::command]
pub fn voice_configure(app: tauri::AppHandle, settings: Settings) -> Result<(), String> {
    let settings = settings.normalized();
    app.state::<Runtime>()
        .live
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
pub fn voice_enqueue(app: tauri::AppHandle, event: Value) -> Result<bool, String> {
    // The caller supplies only a record accepted by the unified manager, never arbitrary speech.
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
#[tauri::command]
pub fn voice_stop(runtime: State<VoiceRuntime>) -> Result<(), String> {
    let mut s = runtime.inner.lock().map_err(|_| "Speech lock failed")?;
    s.scheduler.queue.clear();
    s.generation += 1;
    drop(s);
    wake(&runtime);
    Ok(())
}
#[tauri::command]
pub fn voice_refresh(runtime: State<VoiceRuntime>) -> Result<(), String> {
    runtime
        .inner
        .lock()
        .map_err(|_| "Speech lock failed")?
        .refresh = true;
    wake(&runtime);
    Ok(())
}
#[tauri::command]
pub fn voice_test(runtime: State<VoiceRuntime>, category: String) -> Result<(), String> {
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
            text: text.into(),
            priority: 1,
            repeat: String::new(),
            due: time,
        },
        context,
        created: time,
        expires: time + MAX_AGE_MS,
        test: true,
        protected: false,
    });
    drop(s);
    wake(&runtime);
    Ok(())
}
