use crate::error::{AppError, ErrorCode};
use crate::{desktop::Runtime, voice::VoiceRuntime, voice_library::*};
use serde_json::{json, Value};
use std::{path::PathBuf, sync::atomic::Ordering};
use tauri::{Manager, State};
pub const PREF: &str = "voice_library_v1";
pub fn initialize(app: &tauri::AppHandle) -> Result<SharedLibrary, String> {
    let runtime = app.state::<Runtime>();
    let v = runtime
        .disk
        .lock()
        .map_err(|_| "Database lock failed")?
        .get_pref(PREF)?
        .unwrap_or(Value::Null);
    let default = runtime
        .database_path
        .parent()
        .ok_or("No data directory")?
        .join("voice-library");
    let root = v["root"].as_str().map(PathBuf::from).unwrap_or(default);
    let settings = serde_json::from_value::<EngineSettings>(v["settings"].clone())
        .unwrap_or_default()
        .normalized();
    let warning = safe_path(&root).err();
    let manager = crate::voice_library::Manager::new(root, settings);
    manager.library().error = warning;
    Ok(manager)
}
#[tauri::command]
pub fn voice_library_status(runtime: State<VoiceRuntime>) -> Value {
    runtime.library.status()
}
#[tauri::command]
pub fn voice_library_cancel(runtime: State<VoiceRuntime>) {
    runtime.library.cancel.store(true, Ordering::SeqCst);
}
fn persist(
    app: &tauri::AppHandle,
    root: &std::path::Path,
    settings: &EngineSettings,
) -> crate::error::CommandResult<()> {
    (app.state::<Runtime>()
        .disk
        .lock()
        .map_err(|_| "Database lock failed")?
        .set_pref(PREF, &json!({"root":root,"settings":settings})))
    .map_err(AppError::from)
}
#[tauri::command]
pub fn voice_library_configure(
    app: tauri::AppHandle,
    settings: EngineSettings,
    folder: Option<String>,
) -> crate::error::CommandResult<()> {
    let runtime = app.state::<VoiceRuntime>();
    let mut l = runtime
        .library
        .inner
        .lock()
        .map_err(|_| "Voice library lock failed")?;
    if l.busy {
        return Err(AppError::localized(
            ErrorCode::Refused,
            crate::localization::LocalizedMessage::VoicePackBusy,
        ));
    }
    let root = folder
        .filter(|f| !f.trim().is_empty())
        .map(|f| PathBuf::from(f).join("FrameShift-VoiceLibrary-v1"))
        .unwrap_or_else(|| l.root.clone());
    safe_path(&root)?;
    if root.exists() {
        owned(&root, false)?;
    }
    let settings = settings.normalized();
    persist(&app, &root, &settings)?;
    if root != l.root {
        l.verified = false;
        l.error = None;
    }
    l.root = root;
    l.settings = settings;
    drop(l);
    crate::voice::voice_stop(runtime.clone())?;
    crate::voice::voice_refresh(runtime)
}
#[tauri::command]
pub fn voice_library_install(
    app: tauri::AppHandle,
    archives: Option<Vec<String>>,
) -> crate::error::CommandResult<()> {
    let runtime = app.state::<VoiceRuntime>();
    let library = runtime.library.clone();
    let total = library.status()["downloadBytes"]
        .as_u64()
        .unwrap_or_else(download_bytes);
    {
        let mut l = library
            .inner
            .lock()
            .map_err(|_| "Voice library lock failed")?;
        if l.busy {
            return Err(AppError::localized(
                ErrorCode::Refused,
                crate::localization::LocalizedMessage::VoiceOperationRunning,
            ));
        }
        l.busy = true;
        l.error = None;
        l.progress = json!({"phase":"Preparing","done":0,"total":total});
    }
    library.cancel.store(false, Ordering::SeqCst);
    std::thread::Builder::new().name("voice-pack-installer".into()).spawn(move||{
        let result=install(&library,archives.map(|v|v.into_iter().map(PathBuf::from).collect()));
        let ok=result.is_ok();
        {let mut l=library.library();l.busy=false;l.verified=ok||l.verified;l.error=result.err();l.progress=json!({"phase":if ok{"Installed"}else if library.stopped(){"Cancelled"}else{"Failed"},"done":if ok{total}else{0},"total":total});}
        if let Some(r)=app.try_state::<VoiceRuntime>(){let _=crate::voice::voice_refresh(r);}
    }).map_err(|e|e.to_string())?;
    Ok(())
}
#[tauri::command]
pub async fn voice_library_maintain(
    app: tauri::AppHandle,
    action: String,
) -> crate::error::CommandResult<()> {
    let runtime = app.state::<VoiceRuntime>();
    if action == "remove" {
        let settings = app
            .state::<Runtime>()
            .disk
            .lock()
            .map_err(|_| "Database lock failed")?
            .get_pref("voice_announcements_v1")?
            .unwrap_or(Value::Null);
        if settings["profiles"].as_object().is_some_and(|p| {
            p.values().any(|p| {
                p["voice"]
                    .as_str()
                    .is_some_and(|v| migrated_voice(v).starts_with(VOICE_PREFIX))
            })
        }) {
            return Err(AppError::localized(
                ErrorCode::Refused,
                crate::localization::LocalizedMessage::VoiceAssignBeforeRemove,
            ));
        }
    }
    crate::voice::voice_stop(runtime.clone())?;
    let library = runtime.library.clone();
    {
        let mut l = library
            .inner
            .lock()
            .map_err(|_| "Voice library lock failed")?;
        if l.busy {
            return Err(AppError::localized(
                ErrorCode::Refused,
                crate::localization::LocalizedMessage::VoiceOperationRunning,
            ));
        }
        l.busy = true;
    }
    let result = tauri::async_runtime::spawn_blocking(move || {
        let root = library.library().root.clone();
        let result = match action.as_str() {
            "verify" => library.verify().map(|_| ()),
            "remove" => remove(&root),
            "clear-cache" => {
                if root.exists() {
                    trim_cache(&root, 0)
                } else {
                    Ok(())
                }
            }
            _ => Err("Unknown library action".into()),
        };
        {
            let mut l = library.library();
            l.busy = false;
            l.error = result.as_ref().err().cloned();
            if action == "remove" && result.is_ok() {
                l.verified = false;
            }
        }
        result
    })
    .await
    .map_err(|e| e.to_string())?;
    crate::voice::voice_refresh(app.state::<VoiceRuntime>())?;
    result
}
