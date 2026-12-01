//! Shared, non-activating desktop companion construction and monitor-safe placement.
use crate::{db::Result, desktop::Runtime};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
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
        .live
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
