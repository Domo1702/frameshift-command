//! Persistent desktop companion, alongside the existing tracker/notification surfaces.
//! Visibility is intentionally independent of the Elite window and game focus.
use crate::{db::Result, desktop::Runtime};
use serde_json::{json, Value};
use std::sync::atomic::Ordering;
use tauri::{Emitter, Manager};
const LABEL: &str = "carrier-overlay";
const KEY: &str = "carrier_overlay_v1";

pub fn normalize(v: &Value) -> Value {
    let bound = |key: &str, default: f64, lo: f64, hi: f64| {
        v[key]
            .as_f64()
            .filter(|n| n.is_finite())
            .unwrap_or(default)
            .clamp(lo, hi)
    };
    json!({"visible":v["visible"]==true,"locked":v["locked"]==true || v["clickThrough"]==true,
        "clickThrough":v["clickThrough"]==true,"services":v["services"]!=false,
        "width":bound("width",420.,380.,440.),"scale":bound("scale",1.,0.85,1.15),
        "opacity":bound("opacity",0.94,0.35,1.)})
}
fn settings(app: &tauri::AppHandle) -> Result<Value> {
    let db = app.state::<Runtime>();
    let db = db.disk.lock().map_err(|_| "Preferences lock failed")?;
    Ok(normalize(&db.get_pref(KEY)?.unwrap_or(Value::Null)))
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
    let settings = settings(app)?;
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    let selected = db.get_pref("selected_commander")?;
    let id = selected
        .as_ref()
        .and_then(Value::as_str)
        .filter(|id| db.state.commanders.contains_key(*id))
        .map(str::to_owned)
        .or_else(|| db.state.active.clone())
        .unwrap_or_default();
    let carrier = db
        .state
        .commanders
        .get(&id)
        .and_then(|c| crate::carrier::owned(&c.carrier));
    Ok(
        json!({"settings":settings,"commanderId":id,"carrier":carrier,
        "demo":runtime.simulated.load(Ordering::SeqCst),"supported":cfg!(windows)}),
    )
}
pub fn publish(app: &tauri::AppHandle) {
    if let Ok(value) = payload(app) {
        let _ = app.emit_to("main", "carrier-state", &value);
        let _ = app.emit_to(LABEL, "carrier-state", &value);
    }
}
#[tauri::command]
pub fn get_carrier_state(app: tauri::AppHandle) -> crate::error::CommandResult<Value> {
    (payload(&app)).map_err(crate::error::AppError::from)
}

fn configure_window(app: &tauri::AppHandle, s: &Value) -> Result<()> {
    let Some(w) = app.get_webview_window(LABEL) else {
        return Ok(());
    };
    let scale = s["scale"].as_f64().unwrap_or(1.);
    let height = if s["services"] == true { 350. } else { 270. };
    w.set_size(tauri::LogicalSize::new(
        s["width"].as_f64().unwrap_or(420.),
        height * scale,
    ))
    .map_err(|e| e.to_string())?;
    crate::companion_window::place(app, &w, "carrier_overlay_position")?;
    crate::companion_window::apply_visibility(&w, s["clickThrough"] == true, s["visible"] == true)
}
pub fn initialize(app: &tauri::AppHandle) -> Result<()> {
    let w = crate::companion_window::create(
        app,
        LABEL,
        crate::localization_desktop::overlay_caption(app, "carrier"),
        420.,
        350.,
        false,
    )?;
    let handle = app.clone();
    w.on_window_event(move |e| {
        if let tauri::WindowEvent::Moved(p) = e {
            crate::companion_window::remember_position(
                &handle,
                "carrier_overlay_position",
                json!({"x":p.x,"y":p.y}),
            );
        }
        if let tauri::WindowEvent::CloseRequested { api, .. } = e {
            api.prevent_close();
            if let Ok(mut s) = settings(&handle) {
                s["visible"] = json!(false);
                let _ = save(&handle, &s);
                if let Some(w) = handle.get_webview_window(LABEL) {
                    let _ = w.hide();
                }
                publish(&handle);
            }
        }
    });
    configure_window(app, &settings(app)?)
}
#[tauri::command]
pub async fn configure_carrier_overlay(
    app: tauri::AppHandle,
    value: Value,
) -> crate::error::CommandResult<Value> {
    let s = normalize(&value);
    save(&app, &s)?;
    configure_window(&app, &s)?;
    publish(&app);
    (payload(&app)).map_err(crate::error::AppError::from)
}
#[tauri::command]
pub async fn carrier_overlay_action(
    app: tauri::AppHandle,
    action: String,
) -> crate::error::CommandResult<()> {
    match action.as_str() {
        "top-right" | "bottom-right" => {
            let w = app
                .get_webview_window(LABEL)
                .ok_or("Carrier overlay unavailable")?;
            let monitor = w
                .current_monitor()
                .map_err(|e| e.to_string())?
                .or(app.primary_monitor().map_err(|e| e.to_string())?)
                .ok_or("Display unavailable")?;
            let area = monitor.work_area();
            let size = w.outer_size().map_err(|e| e.to_string())?;
            let x = area.position.x + (area.size.width.saturating_sub(size.width + 20)) as i32;
            let y = area.position.y
                + if action == "top-right" {
                    20
                } else {
                    area.size.height.saturating_sub(size.height + 20) as i32
                };
            w.set_position(tauri::PhysicalPosition::new(x, y))
                .map_err(|e| e.to_string())?;
            app.state::<Runtime>()
                .disk
                .lock()
                .map_err(|_| "Preferences lock failed")?
                .set_pref("carrier_overlay_position", &json!({"x":x,"y":y}))?;
        }
        "drag" => {
            let s = settings(&app)?;
            if s["locked"] == true || s["clickThrough"] == true {
                return Err(crate::error::AppError::localized(
                    crate::error::ErrorCode::Refused,
                    crate::localization::LocalizedMessage::CarrierUnlockOverlay,
                ));
            }
            app.get_webview_window(LABEL)
                .ok_or("Carrier overlay unavailable")?
                .start_dragging()
                .map_err(|e| e.to_string())?;
        }
        "settings" => {
            if let Some(w) = app.get_webview_window("main") {
                w.unminimize()
                    .and_then(|_| w.show())
                    .and_then(|_| w.set_focus())
                    .map_err(|e| e.to_string())?;
                let _ = w.emit("carrier-settings", ());
            }
        }
        "recover" => {
            let mut s = settings(&app)?;
            s["visible"] = json!(true);
            s["locked"] = json!(false);
            s["clickThrough"] = json!(false);
            app.state::<Runtime>()
                .disk
                .lock()
                .map_err(|_| "Preferences lock failed")?
                .set_pref("carrier_overlay_position", &Value::Null)?;
            save(&app, &s)?;
            configure_window(&app, &s)?;
            publish(&app);
        }
        _ => return Err("Unknown carrier overlay action".into()),
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn safe_settings_and_clickthrough_recovery() {
        let s = normalize(
            &json!({"width":99999,"opacity":-1,"scale":4,"clickThrough":true,"locked":false}),
        );
        assert_eq!(s["width"], 440.);
        assert_eq!(s["opacity"], 0.35);
        assert_eq!(s["scale"], 1.15);
        assert_eq!(s["locked"], true);
        assert_eq!(normalize(&Value::Null)["visible"], false);
    }
}
