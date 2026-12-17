use crate::{db::Result, desktop::Runtime};
use serde_json::{json, Value};
use std::sync::atomic::Ordering;
use std::sync::Mutex;
use tauri::{Emitter, Manager};
const LABEL: &str = "navigation-overlay";
const KEY: &str = "navigation_overlay_v1";
#[derive(Default)]
struct Published(Mutex<Option<Value>>);
pub fn normalize(v: &Value) -> Value {
    let bound = |key: &str, default: f64, lo: f64, hi: f64| {
        v[key]
            .as_f64()
            .filter(|n| n.is_finite())
            .unwrap_or(default)
            .clamp(lo, hi)
    };
    let mode = v["mode"]
        .as_str()
        .filter(|s| ["minimal", "ship", "carrier"].contains(s))
        .unwrap_or("minimal");
    let shortcut = |k: &str, default: &str| {
        v[k].as_str()
            .filter(|s| valid_shortcut(s))
            .unwrap_or(default)
            .to_owned()
    };
    json!({"visible":v["visible"]==true,"locked":v["locked"]==true||v["clickThrough"]==true,"clickThrough":v["clickThrough"]==true,"mode":mode,"width":bound("width",420.,320.,700.),"height":bound("height",260.,160.,600.),"scale":bound("scale",1.,0.75,1.5),"fontSize":bound("fontSize",16.,12.,24.),"opacity":bound("opacity",0.88,0.2,1.),"hotkeys":v["hotkeys"]==true,"toggleKey":shortcut("toggleKey","Ctrl+Alt+N"),"copyKey":shortcut("copyKey","Ctrl+Alt+C")})
}
pub fn valid_shortcut(s: &str) -> bool {
    s.strip_prefix("Ctrl+Alt+").is_some_and(|key| {
        key.len() == 1
            && key
                .bytes()
                .all(|b| b.is_ascii_uppercase() || b.is_ascii_digit())
    })
}
pub fn settings(app: &tauri::AppHandle) -> Result<Value> {
    Ok(normalize(
        &app.state::<Runtime>()
            .disk
            .lock()
            .map_err(|_| "Preferences lock failed")?
            .get_pref(KEY)?
            .unwrap_or(Value::Null),
    ))
}
fn save(app: &tauri::AppHandle, s: &Value) -> Result<()> {
    app.state::<Runtime>()
        .disk
        .lock()
        .map_err(|_| "Preferences lock failed")?
        .set_pref(KEY, s)
}
pub fn payload(app: &tauri::AppHandle) -> Result<Value> {
    let runtime = app.state::<Runtime>();
    let s = settings(app)?;
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database unavailable")?;
    let selected = db.get_pref("selected_commander")?;
    let id = selected
        .as_ref()
        .and_then(Value::as_str)
        .filter(|id| db.state.commanders.contains_key(*id))
        .map(str::to_owned)
        .or_else(|| db.state.active.clone())
        .unwrap_or_default();
    let c = db.state.commanders.get(&id);
    let plan = c.and_then(|c| {
        c.navigation
            .active
            .as_ref()
            .and_then(|id| c.navigation.routes.iter().find(|r| &r.id == id))
    });
    Ok(
        json!({"settings":s,"commanderId":id,"demo":runtime.simulated.load(Ordering::SeqCst),"supported":cfg!(windows),"route":plan,"telemetry":c.map(|c|&c.navigation.telemetry),"preferences":c.map(|c|&c.navigation.settings)}),
    )
}
pub fn publish(app: &tauri::AppHandle) {
    if let Ok(v) = payload(app) {
        if let Some(cache) = app.try_state::<Published>() {
            if let Ok(mut previous) = cache.0.lock() {
                if previous.as_ref() == Some(&v) {
                    return;
                }
                *previous = Some(v.clone());
            }
        }
        let _ = app.emit_to("main", "navigation-state", &v);
        let _ = app.emit_to(LABEL, "navigation-state", &v);
    }
}
#[tauri::command]
pub fn get_navigation_overlay(app: tauri::AppHandle) -> crate::error::CommandResult<Value> {
    (payload(&app)).map_err(crate::error::AppError::from)
}
fn configure_window(app: &tauri::AppHandle, s: &Value) -> Result<()> {
    if let Some(w) = app.get_webview_window(LABEL) {
        w.set_size(tauri::LogicalSize::new(
            s["width"].as_f64().unwrap_or(420.),
            s["height"].as_f64().unwrap_or(260.),
        ))
        .map_err(|e| e.to_string())?;
        w.set_resizable(s["locked"] != true)
            .map_err(|e| e.to_string())?;
        crate::companion_window::place(app, &w, "navigation_overlay_position")?;
        crate::companion_window::apply_visibility(
            &w,
            s["clickThrough"] == true,
            s["visible"] == true,
        )?;
    }
    Ok(())
}
pub fn initialize(app: &tauri::AppHandle) -> Result<()> {
    app.manage(Published::default());
    let w = crate::companion_window::create(
        app,
        LABEL,
        crate::localization_desktop::overlay_caption(app, "navigation"),
        420.,
        260.,
        true,
    )?;
    w.set_min_size(Some(tauri::LogicalSize::new(320., 160.)))
        .map_err(|e| e.to_string())?;
    w.set_max_size(Some(tauri::LogicalSize::new(700., 600.)))
        .map_err(|e| e.to_string())?;
    let handle = app.clone();
    w.on_window_event(move |e| {
        if let tauri::WindowEvent::Moved(p) = e {
            crate::companion_window::remember_position(
                &handle,
                "navigation_overlay_position",
                json!({"x":p.x,"y":p.y}),
            );
        }
        if let tauri::WindowEvent::Resized(size) = e {
            if let Some(w) = handle.get_webview_window(LABEL) {
                if let Ok(scale) = w.scale_factor() {
                    if let Ok(mut s) = settings(&handle) {
                        s["width"] = json!((size.width as f64 / scale).clamp(320., 700.));
                        s["height"] = json!((size.height as f64 / scale).clamp(160., 600.));
                        let _ = save(&handle, &s);
                        publish(&handle);
                    }
                }
            }
        }
        if let tauri::WindowEvent::CloseRequested { api, .. } = e {
            api.prevent_close();
            let _ = toggle(&handle, Some(false));
        }
    });
    configure_window(app, &settings(app)?)?;
    #[cfg(windows)]
    crate::navigation_hotkeys::initialize(app.clone())?;
    Ok(())
}
pub fn toggle(app: &tauri::AppHandle, visible: Option<bool>) -> Result<()> {
    let mut s = settings(app)?;
    s["visible"] = json!(visible.unwrap_or(s["visible"] != true));
    save(app, &s)?;
    configure_window(app, &s)?;
    publish(app);
    Ok(())
}
#[tauri::command]
pub async fn configure_navigation_overlay(
    app: tauri::AppHandle,
    value: Value,
) -> crate::error::CommandResult<Value> {
    if value.to_string().len() > 2000
        || ["toggleKey", "copyKey"]
            .iter()
            .any(|key| value[*key].as_str().is_some_and(|s| !valid_shortcut(s)))
    {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::InvalidInput,
            crate::localization::LocalizedMessage::NavigationShortcutFormat,
        ));
    }
    let s = normalize(&value);
    if s["toggleKey"] == s["copyKey"] {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::InvalidInput,
            crate::localization::LocalizedMessage::NavigationShortcutDistinct,
        ));
    }
    save(&app, &s)?;
    configure_window(&app, &s)?;
    #[cfg(windows)]
    crate::navigation_hotkeys::update(&app)?;
    publish(&app);
    (payload(&app)).map_err(crate::error::AppError::from)
}
#[tauri::command]
pub async fn navigation_overlay_action(
    app: tauri::AppHandle,
    action: String,
) -> crate::error::CommandResult<()> {
    match action.as_str() {
        "drag" => {
            if settings(&app)?["locked"] == true {
                return Err(crate::error::AppError::localized(
                    crate::error::ErrorCode::Refused,
                    crate::localization::LocalizedMessage::NavigationUnlockHud,
                ));
            }
            app.get_webview_window(LABEL)
                .ok_or("HUD unavailable")?
                .start_dragging()
                .map_err(|e| e.to_string())?;
        }
        "recover" => {
            let mut s = settings(&app)?;
            s["visible"] = json!(true);
            s["locked"] = json!(false);
            s["clickThrough"] = json!(false);
            app.state::<Runtime>()
                .disk
                .lock()
                .map_err(|_| "Preferences unavailable")?
                .set_pref("navigation_overlay_position", &Value::Null)?;
            save(&app, &s)?;
            configure_window(&app, &s)?;
        }
        "hide" => toggle(&app, Some(false))?,
        "copy" => {
            #[cfg(windows)]
            crate::navigation_hotkeys::copy_next(&app)?;
        }
        "previous" | "confirm" => {
            let v = payload(&app)?;
            let request = if action == "previous" {
                crate::navigation::NavigationAction::Previous
            } else {
                crate::navigation::NavigationAction::Confirm
            };
            crate::navigation_desktop::navigation_action(
                app.clone(),
                v["commanderId"].as_str().unwrap_or_default().into(),
                v["demo"] == true,
                request,
            )?;
        }
        "settings" => {
            if let Some(w) = app.get_webview_window("main") {
                w.unminimize()
                    .and_then(|_| w.show())
                    .and_then(|_| w.set_focus())
                    .map_err(|e| e.to_string())?;
                w.emit("navigation-settings", ())
                    .map_err(|e| e.to_string())?;
            }
        }
        _ => return Err("Unknown Navigation HUD action".into()),
    }
    publish(&app);
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn normalized_and_recoverable() {
        let v =
            normalize(&json!({"opacity":0,"width":9000,"clickThrough":true,"toggleKey":"Alt+F4"}));
        assert_eq!(v["locked"], true);
        assert_eq!(v["opacity"], 0.2);
        assert_eq!(v["width"], 700.);
        assert_eq!(v["toggleKey"], "Ctrl+Alt+N");
        assert!(valid_shortcut("Ctrl+Alt+9"));
        assert!(!valid_shortcut("Ctrl+Alt+NN"));
    }
}
