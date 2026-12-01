//! Shared, non-activating desktop companion construction and monitor-safe placement.
use crate::{db::Result, desktop::Runtime};
use serde_json::Value;
use std::{
    collections::HashMap,
    sync::{Mutex, OnceLock},
    time::Duration,
};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

/// How often a window's position is written while it is being dragged.
const POSITION_WRITE_INTERVAL: Duration = Duration::from_millis(250);

/// Records a window position (or geometry) under preference `key` while the window moves. Writes happen at most
/// once per interval, and the last value of a drag is always written, without holding the database lock per event.
pub fn remember_position(app: &tauri::AppHandle, key: &'static str, value: Value) {
    static PENDING: OnceLock<Mutex<HashMap<&'static str, Value>>> = OnceLock::new();
    let pending = PENDING.get_or_init(Default::default);
    let Ok(mut waiting) = pending.lock() else {
        tracing::error!(key, "Window position queue lock is poisoned");
        return;
    };
    // A value already waiting means a write is scheduled; it will pick up this newer one.
    if waiting.insert(key, value).is_some() {
        return;
    }
    drop(waiting);
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(POSITION_WRITE_INTERVAL);
        let Some(latest) = pending.lock().ok().and_then(|mut w| w.remove(key)) else {
            return;
        };
        save_position(&app, key, &latest);
    });
}

/// Writes a window position now (for example when the window closes).
pub fn save_position(app: &tauri::AppHandle, key: &str, value: &Value) {
    let result = app
        .state::<Runtime>()
        .disk
        .lock()
        .map_err(|_| "Preferences lock failed".to_string())
        .and_then(|db| db.set_pref(key, value));
    if let Err(error) = result {
        tracing::warn!(key, %error, "Could not save window position");
    }
}
pub fn create(
    app: &tauri::AppHandle,
    label: &str,
    title: &str,
    width: f64,
    height: f64,
    resizable: bool,
) -> Result<tauri::WebviewWindow> {
    let w = WebviewWindowBuilder::new(
        app,
        label,
        WebviewUrl::App(format!("index.html?view={label}").into()),
    )
    .title(title)
    .inner_size(width, height)
    .decorations(false)
    .transparent(true)
    .shadow(false)
    .resizable(resizable)
    .visible(false)
    .background_color(tauri::window::Color(0, 0, 0, 0))
    .focused(false)
    .skip_taskbar(true)
    .always_on_top(true)
    .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled)
    .build()
    .map_err(|e| e.to_string())?;
    #[cfg(windows)]
    crate::renderer_recovery::install(&w)?;
    Ok(w)
}
/// Applies click-through and visibility together. On Linux (GTK), cursor-event changes
/// require a realised GdkWindow, which a hidden window does not have yet, so they
/// are applied after showing and skipped while hidden.
pub fn apply_visibility(
    w: &tauri::WebviewWindow,
    click_through: bool,
    visible: bool,
) -> Result<()> {
    #[cfg(windows)]
    w.set_ignore_cursor_events(click_through)
        .map_err(|e| e.to_string())?;
    if visible { w.show() } else { w.hide() }.map_err(|e| e.to_string())?;
    #[cfg(not(windows))]
    if visible {
        w.set_ignore_cursor_events(click_through)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}
pub fn place(app: &tauri::AppHandle, w: &tauri::WebviewWindow, key: &str) -> Result<()> {
    let geometry = app
        .state::<Runtime>()
        .disk
        .lock()
        .map_err(|_| "Preferences lock failed")?
        .get_pref(key)?;
    if let Some(g) = geometry {
        if let (Some(x), Some(y)) = (g["x"].as_i64(), g["y"].as_i64()) {
            let size = w.outer_size().map_err(|e| e.to_string())?;
            if w.available_monitors()
                .map_err(|e| e.to_string())?
                .iter()
                .any(|m| {
                    let a = m.work_area();
                    x >= a.position.x as i64
                        && y >= a.position.y as i64
                        && x + size.width as i64 <= a.position.x as i64 + a.size.width as i64
                        && y + size.height as i64 <= a.position.y as i64 + a.size.height as i64
                })
            {
                return w
                    .set_position(tauri::PhysicalPosition::new(x as i32, y as i32))
                    .map_err(|e| e.to_string());
            }
        }
    }
    w.center().map_err(|e| e.to_string())
}
