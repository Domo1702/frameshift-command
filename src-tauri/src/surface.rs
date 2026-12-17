use crate::error::{AppError, ErrorCode};
use crate::{db::Result, desktop::Runtime};
use serde_json::{json, Value};
use std::sync::atomic::Ordering;
use tauri::{Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};

fn owner(runtime: &Runtime) -> Result<(String, bool)> {
    let selected = runtime
        .disk
        .lock()
        .map_err(|_| "Preferences lock failed")?
        .get_pref("surface_selected")?;
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    let id = selected
        .as_ref()
        .and_then(Value::as_str)
        .filter(|id| db.state.commanders.contains_key(*id))
        .map(str::to_string)
        .or_else(|| db.state.active.clone())
        .unwrap_or_default();
    Ok((id, runtime.simulated.load(Ordering::SeqCst)))
}
fn preference(id: &str, demo: bool) -> String {
    format!(
        "surface_target:{}:{id}",
        if demo { "simulated" } else { "local" }
    )
}
pub fn payload(runtime: &Runtime) -> Result<Value> {
    let (id, demo) = owner(runtime)?;
    let snapshot = {
        let source = runtime.state_db();
        let db = source.lock().map_err(|_| "Database lock failed")?;
        crate::snapshot_stream::tracker_snapshot(
            &db.state,
            &id,
            demo,
            serde_json::to_value(&*runtime.status.lock().map_err(|_| "Status lock failed")?)
                .map_err(|e| e.to_string())?,
        )
    };
    let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
    Ok(
        json!({"snapshot":snapshot,"commanderId":id,"target":db.get_pref(&preference(&id,demo))?,"settings":db.get_pref("surface_settings")?,"exobiologyId":db.get_pref(&format!("exobiology_target:{}:{id}",if demo{"simulated"}else{"local"}))?,"exobiologySettings":db.get_pref("exobiology_settings")?}),
    )
}
pub fn publish(app: &tauri::AppHandle) {
    if let Ok(value) = payload(&app.state::<Runtime>()) {
        let _ = app.emit("surface-state", value);
    }
}
#[tauri::command]
pub fn get_surface_state(runtime: State<Runtime>) -> crate::error::CommandResult<Value> {
    (payload(&runtime)).map_err(AppError::from)
}
#[tauri::command]
pub fn set_exobiology_target(
    app: tauri::AppHandle,
    commander_id: String,
    demo: bool,
    id: Option<String>,
) -> crate::error::CommandResult<()> {
    let runtime = app.state::<Runtime>();
    if demo != runtime.simulated.load(Ordering::SeqCst) {
        return Err(AppError::localized(
            ErrorCode::StateChanged,
            crate::localization::LocalizedMessage::ProfileChangedSelectSpecies,
        ));
    }
    {
        let db = runtime.state_db();
        let db = db.lock().map_err(|_| "Database lock failed")?;
        let c = db
            .state
            .commanders
            .get(&commander_id)
            .ok_or("Unknown Commander")?;
        if id
            .as_ref()
            .is_some_and(|id| !c.explorer.organics.contains_key(id))
        {
            return Err(AppError::localized(
                ErrorCode::InvalidInput,
                crate::localization::LocalizedMessage::SurfaceSelectOrganism,
            ));
        }
    }
    let db = runtime.disk.lock().map_err(|_| "Preferences lock failed")?;
    db.set_pref("surface_selected", &json!(commander_id))?;
    db.set_pref(
        &format!(
            "exobiology_target:{}:{commander_id}",
            if demo { "simulated" } else { "local" }
        ),
        &json!(id),
    )?;
    drop(db);
    publish(&app);
    Ok(())
}
#[tauri::command]
pub fn set_surface_target(
    app: tauri::AppHandle,
    commander_id: String,
    demo: bool,
    target: Option<Value>,
) -> crate::error::CommandResult<()> {
    let runtime = app.state::<Runtime>();
    if demo != runtime.simulated.load(Ordering::SeqCst) {
        return Err(AppError::localized(
            ErrorCode::StateChanged,
            crate::localization::LocalizedMessage::ProfileChangedSelectLocation,
        ));
    }
    {
        let db = runtime.state_db();
        let db = db.lock().map_err(|_| "Database lock failed")?;
        if !db.state.commanders.contains_key(&commander_id) {
            return Err(AppError::localized(
                ErrorCode::NotFound,
                crate::localization::LocalizedMessage::CommanderSelectImported,
            ));
        }
    }
    if let Some(t) = &target {
        for key in ["id", "materialId", "systemName", "bodyName", "siteName"] {
            if !t[key]
                .as_str()
                .is_some_and(|s| !s.trim().is_empty() && s.len() <= 250)
            {
                return Err("Invalid target identity".into());
            }
        }
        for (key, limit) in [("latitude", 90.0), ("longitude", 180.0)] {
            if !t[key]
                .as_f64()
                .is_some_and(|n| n.is_finite() && n.abs() <= limit)
            {
                return Err("Invalid surface coordinates".into());
            }
        }
        if t.to_string().len() > 4000 {
            return Err("Target exceeds size limit".into());
        }
    }
    {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        db.set_pref("surface_selected", &json!(commander_id))?;
        db.set_pref(
            &preference(&commander_id, demo),
            &target.unwrap_or(Value::Null),
        )?;
    }
    publish(&app);
    Ok(())
}
#[tauri::command]
pub fn set_surface_settings(
    app: tauri::AppHandle,
    settings: Value,
) -> crate::error::CommandResult<()> {
    let arrival = settings["arrival"]
        .as_f64()
        .filter(|v| v.is_finite() && *v >= 10.0 && *v <= 1000.0)
        .unwrap_or(100.0);
    let settings = json!({"arrival":arrival,"alwaysOnTop":settings["alwaysOnTop"]==true,"compact":settings["compact"]==true,"restore":settings["restore"]==true});
    let changed_compact = {
        let runtime = app.state::<Runtime>();
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        let old = db.get_pref("surface_settings")?.unwrap_or(json!({}));
        db.set_pref("surface_settings", &settings)?;
        old["compact"] != settings["compact"]
    };
    if let Some(w) = app.get_webview_window("surface-tracker") {
        w.set_always_on_top(settings["alwaysOnTop"] == true)
            .map_err(|e| e.to_string())?;
        if changed_compact {
            let compact = settings["compact"] == true;
            w.set_size(tauri::LogicalSize::new(
                if compact { 260.0 } else { 320.0 },
                if compact { 280.0 } else { 550.0 },
            ))
            .map_err(|e| e.to_string())?;
        }
    }
    publish(&app);
    Ok(())
}
#[tauri::command]
pub async fn surface_window(
    app: tauri::AppHandle,
    action: String,
    mode: Option<String>,
) -> crate::error::CommandResult<()> {
    let exobiology = mode.as_deref() == Some("exobiology");
    let window_label = if exobiology {
        "exobiology-tracker"
    } else {
        "surface-tracker"
    };
    let geometry_key = if exobiology {
        "exobiology_geometry"
    } else {
        "surface_geometry"
    };
    if action == "open" {
        // One optional navigation companion at a time; each mode keeps its own target/geometry.
        if let Some(other) = app.get_webview_window(if exobiology {
            "surface-tracker"
        } else {
            "exobiology-tracker"
        }) {
            other.close().map_err(|e| e.to_string())?;
        }
    }
    if let Some(w) = app.get_webview_window(window_label) {
        return (match action.as_str() {
            "open" => w.unminimize().and_then(|_| w.show()),
            "close" => w.close(),
            "minimize" => w.minimize(),
            _ => return Err("Unknown window action".into()),
        }
        .map_err(|e| e.to_string()))
        .map_err(AppError::from);
    }
    if action != "open" {
        return Ok(());
    }
    let runtime = app.state::<Runtime>();
    let (settings, geometry) = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        (
            db.get_pref(if exobiology {
                "exobiology_settings"
            } else {
                "surface_settings"
            })?
            .unwrap_or(json!({})),
            db.get_pref(geometry_key)?,
        )
    };
    let compact = exobiology || settings["compact"] == true;
    let window = WebviewWindowBuilder::new(
        &app,
        window_label,
        WebviewUrl::App(
            if exobiology {
                "index.html?view=exobiology-tracker"
            } else {
                "index.html?view=surface-tracker"
            }
            .into(),
        ),
    )
    .title(crate::localization_desktop::overlay_caption(
        &app,
        if exobiology { "exobiology" } else { "surface" },
    ))
    .inner_size(
        if exobiology {
            360.0
        } else if compact {
            260.0
        } else {
            320.0
        },
        if exobiology {
            490.0
        } else if compact {
            280.0
        } else {
            550.0
        },
    )
    .min_inner_size(260.0, 280.0)
    .resizable(true)
    .focused(false)
    .always_on_top(settings["alwaysOnTop"] == true)
    .build()
    .map_err(|e| e.to_string())?;
    #[cfg(windows)]
    crate::renderer_recovery::install(&window)?;
    if let Some(g) = geometry {
        let width = g["width"].as_u64().unwrap_or(340).clamp(260, 1000) as u32;
        let height = g["height"].as_u64().unwrap_or(550).clamp(280, 1400) as u32;
        let x = g["x"].as_i64().unwrap_or(0) as i32;
        let y = g["y"].as_i64().unwrap_or(0) as i32;
        let outer_width = g["outerWidth"].as_u64().unwrap_or(width as u64 + 16);
        let outer_height = g["outerHeight"].as_u64().unwrap_or(height as u64 + 39);
        let visible = window
            .available_monitors()
            .map_err(|e| e.to_string())?
            .iter()
            .any(|m| {
                let area = m.work_area();
                let p = &area.position;
                let s = &area.size;
                x >= p.x
                    && y >= p.y
                    && x as i64 + outer_width as i64 <= p.x as i64 + s.width as i64
                    && y as i64 + outer_height as i64 <= p.y as i64 + s.height as i64
            });
        if visible {
            window
                .set_size(tauri::PhysicalSize::new(width, height))
                .map_err(|e| e.to_string())?;
            window
                .set_position(tauri::PhysicalPosition::new(x, y))
                .map_err(|e| e.to_string())?;
        } else {
            window.center().map_err(|e| e.to_string())?;
        }
    }
    let app_handle = app.clone();
    let w = window.clone();
    window.on_window_event(move |event| {
        let closing = matches!(event, tauri::WindowEvent::CloseRequested { .. });
        if !closing && !matches!(event, tauri::WindowEvent::Moved(_) | tauri::WindowEvent::Resized(_)) {
            return;
        }
        let (Ok(p), Ok(s), Ok(outer)) = (w.outer_position(), w.inner_size(), w.outer_size()) else {
            return;
        };
        let geometry = json!({"x":p.x,"y":p.y,"width":s.width,"height":s.height,"outerWidth":outer.width,"outerHeight":outer.height});
        if closing {
            crate::companion_window::save_position(&app_handle, geometry_key, &geometry);
        } else {
            crate::companion_window::remember_position(&app_handle, geometry_key, geometry);
        }
    });
    Ok(())
}
