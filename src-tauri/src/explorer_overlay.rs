use crate::{
    db::Result,
    desktop::Runtime,
    explorer_notices::{placement, Notice, NoticeGate, OverlaySettings},
};
use serde_json::{json, Value};
use std::{
    collections::{HashSet, VecDeque},
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{Emitter, Manager, WebviewUrl, WebviewWindowBuilder};
const LABEL: &str = "explorer-notification";
const PREF: &str = "explorer_overlay_settings";
struct Current {
    notice: Notice,
    queued: Instant,
    until: Option<Instant>,
}
pub struct OverlayRuntime {
    inner: Mutex<Inner>,
}
struct Inner {
    settings: OverlaySettings,
    gate: NoticeGate,
    queue: VecDeque<Notice>,
    current: Option<Current>,
    visit: String,
    error: Option<String>,
    render_ready: bool,
    last: Option<(String, u64, bool)>,
}

#[cfg(windows)]
mod game {
    use windows_sys::{
        core::BOOL,
        Win32::{
            Foundation::{CloseHandle, HWND, LPARAM, POINT, RECT},
            Graphics::Gdi::ClientToScreen,
            System::Threading::{
                OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
            },
            UI::WindowsAndMessaging::{
                EnumWindows, FindWindowW, GetAncestor, GetClientRect, GetForegroundWindow,
                GetWindowThreadProcessId, IsIconic, IsWindowVisible, GA_ROOT,
            },
        },
    };
    unsafe fn bounds(hwnd: HWND) -> Option<(usize, (i32, i32, u32, u32), bool)> {
        if IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 {
            return None;
        }
        let mut r: RECT = std::mem::zeroed();
        let mut p = POINT { x: 0, y: 0 };
        if GetClientRect(hwnd, &mut r) == 0
            || ClientToScreen(hwnd, &mut p) == 0
            || r.right < 100
            || r.bottom < 100
        {
            return None;
        }
        Some((
            hwnd as usize,
            (p.x, p.y, r.right as u32, r.bottom as u32),
            GetAncestor(GetForegroundWindow(), GA_ROOT) == hwnd,
        ))
    }
    unsafe extern "system" fn found(hwnd: HWND, data: LPARAM) -> BOOL {
        let result = &mut *(data as *mut Option<(usize, (i32, i32, u32, u32), bool)>);
        let mut pid = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if process.is_null() {
            return 1;
        }
        let mut path = vec![0u16; 32768];
        let mut len = path.len() as u32;
        let ok = QueryFullProcessImageNameW(process, 0, path.as_mut_ptr(), &mut len);
        CloseHandle(process);
        if ok != 0
            && String::from_utf16_lossy(&path[..len as usize])
                .to_ascii_lowercase()
                .ends_with("\\elitedangerous64.exe")
        {
            if let Some(b) = bounds(hwnd) {
                *result = Some(b);
                return 0;
            }
        }
        1
    }
    pub fn window() -> Option<(usize, (i32, i32, u32, u32), bool)> {
        unsafe {
            #[cfg(feature = "preview")]
            if let Ok(title) = std::env::var("FRAMESHIFT_OVERLAY_TEST_WINDOW_TITLE") {
                let title: Vec<u16> = title.encode_utf16().chain(Some(0)).collect();
                let hwnd = FindWindowW(std::ptr::null(), title.as_ptr());
                if !hwnd.is_null() {
                    return bounds(hwnd);
                }
            }
            let mut result = None;
            EnumWindows(Some(found), &mut result as *mut _ as LPARAM);
            result
        }
    }
}
#[cfg(not(windows))]
mod game {
    pub fn window() -> Option<(usize, (i32, i32, u32, u32), bool)> {
        None
    }
}
fn monitor_key(m: &tauri::Monitor) -> String {
    format!(
        "{}@{},{}",
        m.name().map(String::as_str).unwrap_or("Display"),
        m.position().x,
        m.position().y
    )
}
fn config(app: &tauri::AppHandle) -> Result<Value> {
    let settings = app
        .state::<OverlayRuntime>()
        .inner
        .lock()
        .map_err(|_| "Overlay lock failed")?
        .settings
        .clone();
    let monitors = app.available_monitors().map_err(|e| e.to_string())?;
    let result = json!({"settings":settings,"durationSeconds":3,"supported":cfg!(windows),"gameDetected":game::window().is_some(),"displays":monitors.iter().enumerate().map(|(i,m)|json!({"id":monitor_key(m),"label":format!("Display {} · {} × {}",i+1,m.size().width,m.size().height)})).collect::<Vec<_>>()});
    Ok(result)
}
#[tauri::command]
pub fn get_explorer_overlay_config(app: tauri::AppHandle) -> Result<Value> {
    config(&app)
}
#[tauri::command]
pub fn set_explorer_overlay_config(
    app: tauri::AppHandle,
    settings: OverlaySettings,
) -> Result<Value> {
    settings.validate()?;
    app.state::<Runtime>()
        .live
        .lock()
        .map_err(|_| "Preferences lock failed")?
        .set_pref(
            PREF,
            &serde_json::to_value(&settings).map_err(|e| e.to_string())?,
        )?;
    {
        let state = app.state::<OverlayRuntime>();
        let mut s = state.inner.lock().map_err(|_| "Overlay lock failed")?;
        s.settings = settings;
        s.queue.clear();
        s.current = None;
        s.error = None;
    }
    if let Some(w) = app.get_webview_window(LABEL) {
        let _ = w.hide();
    }
    let value = config(&app)?;
    app.emit("explorer-overlay-config", &value)
        .map_err(|e| e.to_string())?;
    Ok(value)
}
#[tauri::command]
pub fn get_explorer_overlay_state(app: tauri::AppHandle) -> Result<Value> {
    let state = app.state::<OverlayRuntime>();
    let s = state.inner.lock().map_err(|_| "Overlay lock failed")?;
    Ok(
        json!({"notice":s.current.as_ref().map(|c|&c.notice),"settings":s.settings,"durationSeconds":3,"error":s.error}),
    )
}
#[tauri::command]
pub fn explorer_overlay_ready(app: tauri::AppHandle, id: Option<String>) -> Result<()> {
    let state = app.state::<OverlayRuntime>();
    let mut s = state.inner.lock().map_err(|_| "Overlay lock failed")?;
    s.render_ready = true;
    if let Some(c) = s.current.as_mut() {
        if id.as_deref() == Some(&c.notice.id) && c.until.is_none() {
            c.until = Some(Instant::now() + Duration::from_secs(3));
        }
    }
    Ok(())
}
#[tauri::command]
pub fn test_explorer_overlay(app: tauri::AppHandle) -> Result<Value> {
    let state = app.state::<OverlayRuntime>();
    let mut s = state.inner.lock().map_err(|_| "Overlay lock failed")?;
    if !s.settings.enabled || s.settings.mode == "app" {
        return Err("Enable game notifications to preview their position".into());
    }
    s.queue.clear();
    s.current = None;
    s.queue.push_back(Notice {
        id: format!("test:{}", chrono::Utc::now().timestamp_millis()),
        scope: "test".into(),
        kind: "test".into(),
        title: "Exobiology notification preview".into(),
        detail: "This is a test · Live discoveries appear here for three seconds".into(),
        test: true,
    });
    Ok(json!({"queued":true,"durationSeconds":3}))
}

pub fn publish(app: &tauri::AppHandle) {
    let runtime = app.state::<Runtime>();
    let watching = runtime
        .status
        .lock()
        .map(|s| s["status"] == "Watching")
        .unwrap_or(false);
    let demo = runtime.simulated.load(std::sync::atomic::Ordering::SeqCst);
    let Ok(db) = runtime.live.lock() else { return };
    let active = db.state.active.as_deref().unwrap_or("");
    let selected = db
        .get_pref("selected_commander")
        .ok()
        .flatten()
        .and_then(|v| v.as_str().map(str::to_string));
    let c = db.state.commanders.get(active);
    let scope = format!("live:{active}");
    let visit = format!(
        "{scope}:{}",
        c.map(|c| c.explorer.current_system.as_str()).unwrap_or("")
    );
    let prefs = db
        .get_pref(&format!("explorer_workspace:{scope}"))
        .ok()
        .flatten()
        .unwrap_or(json!({}));
    let state = app.state::<OverlayRuntime>();
    let Ok(mut s) = state.inner.lock() else {
        return;
    };
    let active = watching
        && !demo
        && selected
            .as_deref()
            .is_none_or(|id| id == scope.trim_start_matches("live:"));
    let fingerprint = (
        scope.clone(),
        c.map(|c| c.explorer.revision).unwrap_or(0),
        active,
    );
    let allowed = |n: &Notice| {
        n.test
            || prefs["notifications"][&n.kind]
                .as_bool()
                .unwrap_or(!["codex", "value"].contains(&n.kind.as_str()))
    };
    s.queue.retain(&allowed);
    if s.current.as_ref().is_some_and(|c| !allowed(&c.notice)) {
        s.current = None;
        if let Some(w) = app.get_webview_window(LABEL) {
            let _ = w.hide();
        }
    }
    if s.last.as_ref() == Some(&fingerprint) {
        return;
    }
    s.last = Some(fingerprint);
    let empty = Vec::new();
    let recent = c.map(|c| &c.explorer.recent).unwrap_or(&empty);
    let destination = c
        .map(|c| &c.explorer.route)
        .and_then(|r| r["Route"].as_array())
        .and_then(|r| r.last())
        .is_some_and(|r| r["current"] == true);
    let valuable: HashSet<String> = recent
        .iter()
        .filter(|r| r["event"] == "Scan")
        .filter(|r| {
            c.is_some_and(|c| {
                c.surface_bodies.values().any(|b| {
                    b["body"] == r["body"]
                        && b["system_address"].to_string().trim_matches('"')
                            == r["system_key"].as_str().unwrap_or("")
                        && valuable_body(b)
                })
            })
        })
        .filter_map(|r| r["id"].as_str().map(str::to_string))
        .collect();
    let incoming = s.gate.inspect(
        &scope,
        recent,
        active,
        &prefs["notifications"],
        chrono::Utc::now().timestamp_millis(),
        destination,
        &valuable,
    );
    if !active || s.visit != visit {
        s.current = None;
        s.queue.clear();
        if let Some(w) = app.get_webview_window(LABEL) {
            let _ = w.hide();
        }
    }
    s.visit = visit;
    if s.settings.enabled && s.settings.mode != "app" {
        for n in incoming {
            if s.queue.len() < 8 {
                s.queue.push_back(n)
            }
        }
    }
}
fn valuable_body(b: &Value) -> bool {
    if b["scanned_at"].as_str().is_none()
        || b["scan_type"]
            .as_str()
            .unwrap_or("")
            .to_ascii_lowercase()
            .contains("navbeacon")
        || !b["StarType"].is_null()
    {
        return false;
    }
    let Some(m) = b["MassEM"].as_f64().filter(|m| m.is_finite() && *m >= 0.0) else {
        return false;
    };
    let Some(t) = b["TerraformState"].as_str() else {
        return false;
    };
    let kind = b["PlanetClass"].as_str().unwrap_or("").to_ascii_lowercase();
    let kind: String = kind.chars().filter(char::is_ascii_alphabetic).collect();
    let mut k = if kind.contains("ammonia") {
        96932.0
    } else if kind.contains("earthlike") || kind.contains("waterworld") {
        64831.0
    } else if kind.contains("metalrich") {
        21790.0
    } else if kind.contains("highmetal") || kind.contains("classiigas") {
        9654.0
    } else if kind.contains("classigas") {
        1656.0
    } else {
        300.0
    };
    if ["terraformable", "terraformed"].contains(&t.to_ascii_lowercase().as_str()) {
        k += if kind.contains("water") || kind.contains("earthlike") {
            116295.0
        } else if kind.contains("highmetal") {
            100677.0
        } else {
            93328.0
        };
    }
    let mut estimate = k * (1.0 + m.powf(0.2) * 0.56591828);
    if b["mapped_at"].as_str().is_some() {
        estimate *= 10.0 / 3.0;
        if b["ProbesUsed"]
            .as_f64()
            .zip(b["EfficiencyTarget"].as_f64())
            .is_some_and(|(p, t)| p <= t)
        {
            estimate *= 1.25
        }
    }
    estimate.round() >= 100000.0
}
fn tick(app: &tauri::AppHandle) -> Result<()> {
    let state = app.state::<OverlayRuntime>();
    let mut s = state.inner.lock().map_err(|_| "Overlay lock failed")?;
    if !s.settings.enabled || s.settings.mode == "app" {
        return Ok(());
    }
    if s.current.as_ref().is_some_and(|c| {
        c.until.is_some_and(|t| Instant::now() >= t)
            || c.queued.elapsed() > Duration::from_secs(8) && c.until.is_none()
    }) {
        s.current = None;
    }
    if s.current.is_none() {
        if let Some(notice) = s.queue.pop_front() {
            s.current = Some(Current {
                notice,
                queued: Instant::now(),
                until: None,
            });
        }
    }
    let Some(c) = s.current.as_ref() else {
        if let Some(w) = app.get_webview_window(LABEL) {
            let _ = w.hide();
        }
        return Ok(());
    };
    let game = game::window();
    if !c.notice.test && (game.is_none() || !game.as_ref().unwrap().2) {
        s.current = None;
        if let Some(w) = app.get_webview_window(LABEL) {
            let _ = w.hide();
        }
        return Ok(());
    }
    let monitors = app.available_monitors().map_err(|e| e.to_string())?;
    let primary = app.primary_monitor().ok().flatten();
    let explicit = monitors
        .iter()
        .find(|m| monitor_key(m) == s.settings.display);
    let monitor = explicit
        .or_else(|| {
            game.as_ref().and_then(|g| {
                monitors.iter().find(|m| {
                    let p = m.position();
                    let z = m.size();
                    g.1 .0 >= p.x
                        && g.1 .0 < p.x + z.width as i32
                        && g.1 .1 >= p.y
                        && g.1 .1 < p.y + z.height as i32
                })
            })
        })
        .or(primary.as_ref())
        .or(monitors.first())
        .ok_or("No game display available")?;
    let scale = monitor.scale_factor();
    let area = if s.settings.display == "game" {
        game.map(|g| g.1).unwrap_or((
            monitor.position().x,
            monitor.position().y,
            monitor.size().width,
            monitor.size().height,
        ))
    } else {
        (
            monitor.position().x,
            monitor.position().y,
            monitor.size().width,
            monitor.size().height,
        )
    };
    let (width, height) = s.settings.dimensions();
    let geometry = placement(
        area,
        (
            (width as f64 * scale).round() as u32,
            (height as f64 * scale).round() as u32,
        ),
        &s.settings.position,
        (
            (s.settings.x_offset as f64 * scale) as u32,
            (s.settings.y_offset as f64 * scale) as u32,
        ),
    );
    let payload = json!({"notice":c.notice,"settings":s.settings,"durationSeconds":3});
    let id = c.notice.id.clone();
    let rendered = c.until.is_some();
    let ready = s.render_ready;
    drop(s);
    let w = app
        .get_webview_window(LABEL)
        .ok_or("Game notification window unavailable")?;
    if w.inner_size().map_err(|e| e.to_string())?
        != tauri::PhysicalSize::new(geometry.2, geometry.3)
    {
        w.set_size(tauri::PhysicalSize::new(geometry.2, geometry.3))
            .map_err(|e| e.to_string())?;
    }
    if w.outer_position().map_err(|e| e.to_string())?
        != tauri::PhysicalPosition::new(geometry.0, geometry.1)
    {
        w.set_position(tauri::PhysicalPosition::new(geometry.0, geometry.1))
            .map_err(|e| e.to_string())?;
    }
    if ready && !rendered {
        w.emit("explorer-overlay-notice", payload)
            .map_err(|e| e.to_string())?;
    }
    if rendered {
        let current = state.inner.lock().map_err(|_| "Overlay lock failed")?;
        if current
            .current
            .as_ref()
            .is_some_and(|c| c.notice.id == id && c.until.is_some())
        {
            w.show().map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}
pub fn initialize(app: &tauri::AppHandle) -> Result<()> {
    let raw = app
        .state::<Runtime>()
        .live
        .lock()
        .map_err(|_| "Preferences lock failed")?
        .get_pref(PREF)?;
    let settings: OverlaySettings = raw
        .and_then(|v| serde_json::from_value(v).ok())
        .filter(|s: &OverlaySettings| s.validate().is_ok())
        .unwrap_or_default();
    app.manage(OverlayRuntime {
        inner: Mutex::new(Inner {
            settings,
            gate: NoticeGate::default(),
            queue: VecDeque::new(),
            current: None,
            visit: String::new(),
            error: None,
            render_ready: false,
            last: None,
        }),
    });
    let window = WebviewWindowBuilder::new(
        app,
        LABEL,
        WebviewUrl::App("index.html?view=explorer-notification".into()),
    )
    .title("FrameShift Command — Explorer Notification")
    .inner_size(440.0, 176.0)
    .decorations(false)
    .transparent(true)
    .background_color(tauri::window::Color(0, 0, 0, 0))
    .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled)
    .shadow(false)
    .skip_taskbar(true)
    .resizable(false)
    .focused(false)
    .focusable(false)
    .always_on_top(true)
    .visible(false)
    .build()
    .map_err(|e| e.to_string())?;
    window
        .set_ignore_cursor_events(true)
        .map_err(|e| e.to_string())?;
    let handle = app.clone();
    std::thread::spawn(move || {
        while handle.get_webview_window("main").is_some() {
            if let Err(error) = tick(&handle) {
                if let Some(w) = handle.get_webview_window(LABEL) {
                    let _ = w.hide();
                }
                if let Ok(mut s) = handle.state::<OverlayRuntime>().inner.lock() {
                    s.error = Some(error);
                    s.current = None;
                }
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        if let Some(w) = handle.get_webview_window(LABEL) {
            let _ = w.close();
        }
    });
    Ok(())
}
