// Presentation-only adapter. The TypeScript NotificationManager owns detection,
// persistence, IDs and ordering for both surfaces; this host never queues events.
use crate::{db::Result, desktop::Runtime};
use serde_json::{json, Value};
use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc, Mutex, OnceLock,
    },
    time::Duration,
};
use tauri::{Emitter, Manager, WebviewUrl, WebviewWindowBuilder};
const LABEL: &str = "explorer-notification";
/// Wakes the overlay loop. Bounded to one pending wake: a burst of window events needs only one tick.
static WAKE: OnceLock<mpsc::SyncSender<()>> = OnceLock::new();
/// Set by commands (a notification to show, a setting changed), so the next wake always runs a tick.
static REQUESTED: AtomicBool = AtomicBool::new(false);
struct Inner {
    presentation: Option<Value>,
    ready: bool,
    ack: String,
    shown: String,
    last_status: String,
    error: Option<String>,
    sounds: std::collections::VecDeque<String>,
}
pub struct OverlayRuntime {
    inner: Mutex<Inner>,
}
/// Wakes the overlay loop for a command; the loop runs a tick even when nothing is showing.
fn wake() {
    REQUESTED.store(true, Ordering::SeqCst);
    nudge();
}
/// Wakes the overlay loop for a window event (move, focus, minimise). With no notification showing, the loop ignores
/// it rather than looking for the game window: such events arrive for every window on the desktop, cursor and caret
/// included. The status the settings screen shows still refreshes on the loop's one-second timer.
fn nudge() {
    if let Some(tx) = WAKE.get() {
        // A full channel already has a wake pending.
        let _ = tx.try_send(());
    }
}
/// The game window: native handle, client area in screen pixels (x, y, width, height), and whether it has focus.
type GameWindow = (usize, (i32, i32, u32, u32), bool);
#[cfg(windows)]
mod game {
    use super::GameWindow;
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
    /// # Safety
    /// `hwnd` must be a window handle; a stale handle only makes the Win32 calls fail, which returns `None`.
    unsafe fn bounds(hwnd: HWND) -> Option<GameWindow> {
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
    /// `EnumWindows` callback.
    /// # Safety
    /// `data` must be the address of an `Option<GameWindow>` that outlives the `EnumWindows` call (see `window`).
    unsafe extern "system" fn found(hwnd: HWND, data: LPARAM) -> BOOL {
        // SAFETY: `window` passes `&mut result` and blocks in `EnumWindows` until every callback has returned, so
        // the pointer is valid and nothing else accesses `result` meanwhile.
        let result = &mut *(data as *mut Option<GameWindow>);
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
    pub fn window() -> Option<GameWindow> {
        // SAFETY: plain Win32 queries on window handles the system just returned. `result` lives on this stack frame
        // for the whole synchronous `EnumWindows` call, which is what `found` requires.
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
    use super::GameWindow;
    pub fn window() -> Option<GameWindow> {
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
/// The overlay status the settings screen shows, given the game window (looked up once by the caller).
fn status(app: &tauri::AppHandle, game: Option<GameWindow>) -> Result<Value> {
    let monitors = app.available_monitors().map_err(|e| e.to_string())?;
    let error = app
        .state::<OverlayRuntime>()
        .inner
        .lock()
        .map_err(|_| "Overlay lock failed")?
        .error
        .clone();
    Ok(
        json!({"supported":cfg!(windows),"gameDetected":game.is_some(),"gameAvailable":game.is_some_and(|g|g.2),"displays":monitors.iter().enumerate().map(|(i,m)|json!({"id":monitor_key(m),"label":format!("Display {} · {} × {} · {}%",i+1,m.size().width,m.size().height,(m.scale_factor()*100.) as u32)})).collect::<Vec<_>>(),"error":error,"limits":"Exclusive fullscreen unverified; desktop overlays may be hidden. No game injection or memory access."}),
    )
}
#[tauri::command]
pub fn notification_overlay_status(app: tauri::AppHandle) -> crate::error::CommandResult<Value> {
    (status(&app, game::window())).map_err(crate::error::AppError::from)
}
#[tauri::command]
pub async fn notification_overlay_present(
    app: tauri::AppHandle,
    presentation: Option<Value>,
) -> crate::error::CommandResult<bool> {
    if let Some(ref p) = presentation {
        let until = p["until"].as_i64().ok_or("Missing notification deadline")?;
        let now = chrono::Utc::now().timestamp_millis();
        if until <= now
            || until > now + 9000
            || p["event"]["id"].as_str().is_none_or(|id| id.len() > 200)
            || !p["settings"].is_object()
        {
            return Err("Invalid notification presentation".into());
        }
    }
    let preparing = presentation
        .as_ref()
        .is_some_and(|p| p["awaitingGame"] == true);
    let id = presentation
        .as_ref()
        .and_then(|p| p["event"]["id"].as_str())
        .unwrap_or("")
        .to_string();
    let (same, ready) = {
        let state = app.state::<OverlayRuntime>();
        let mut s = state.inner.lock().map_err(|_| "Overlay lock failed")?;
        let same = s
            .presentation
            .as_ref()
            .is_some_and(|p| p["event"]["id"] == id);
        s.presentation = presentation.clone();
        if !same {
            s.ack.clear();
            s.shown.clear();
        }
        s.error = None;
        (same, s.ready)
    };
    if let Some(w) = app.get_webview_window(LABEL) {
        if !same {
            let _ = w.hide();
        }
        if ready {
            let _ = w.emit("notification-overlay-presentation", &presentation);
        }
    }
    wake();
    if !preparing {
        return Ok(false);
    }
    // Wait on a background thread, never while holding a projection/UI lock. The
    // central manager starts the shared app/game duration after the DOM commit.
    tauri::async_runtime::spawn_blocking(move || {
        let deadline = std::time::Instant::now() + Duration::from_secs(4);
        while std::time::Instant::now() < deadline {
            let (current, ack) = {
                let state = app.state::<OverlayRuntime>();
                let s = state
                    .inner
                    .lock()
                    .map_err(|_| "Overlay lock failed".to_string())?;
                (
                    s.presentation
                        .as_ref()
                        .is_some_and(|p| p["event"]["id"] == id),
                    s.ack == id && s.shown == id,
                )
            };
            if !current {
                return Ok(false);
            }
            if ack && game::window().is_some_and(|g| g.2) {
                return Ok(true);
            }
            std::thread::sleep(Duration::from_millis(25));
        }
        Ok(false)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn notification_overlay_ready(
    app: tauri::AppHandle,
    id: Option<String>,
) -> crate::error::CommandResult<()> {
    let state = app.state::<OverlayRuntime>();
    let mut s = state.inner.lock().map_err(|_| "Overlay lock failed")?;
    s.ready = true;
    if let Some(id) = id {
        if s.presentation
            .as_ref()
            .is_some_and(|p| p["event"]["id"] == id)
        {
            s.ack = id;
        }
    }
    drop(s);
    wake();
    Ok(())
}
#[tauri::command]
pub fn notification_sound(app: tauri::AppHandle, id: String) -> crate::error::CommandResult<()> {
    if id.is_empty() || id.len() > 200 {
        return Err("Invalid sound identity".into());
    }
    if crate::voice::owns_sound(&app, &id) {
        return Ok(());
    }
    let state = app.state::<OverlayRuntime>();
    let mut s = state.inner.lock().map_err(|_| "Overlay lock failed")?;
    if s.sounds.contains(&id) {
        return Ok(());
    }
    s.sounds.push_back(id);
    if s.sounds.len() > 1000 {
        s.sounds.pop_front();
    }
    drop(s);
    #[cfg(windows)]
    // SAFETY: `MessageBeep` takes a plain integer and touches no memory of ours.
    unsafe {
        windows_sys::Win32::System::Diagnostics::Debug::MessageBeep(0);
    }
    Ok(())
}
// Native journal/profile guard protects against a stalled or suspended main WebView.
fn relevant(app: &tauri::AppHandle, p: &Value) -> bool {
    if p["event"]["test"] == true {
        return true;
    }
    let r = app.state::<Runtime>();
    if r.simulated.load(std::sync::atomic::Ordering::SeqCst) {
        return false;
    }
    if !r
        .status
        .lock()
        .map(|s| s.status == crate::desktop::ConnectionStatus::Watching)
        .unwrap_or(false)
    {
        return false;
    }
    let Ok(db) = r.disk.lock() else {
        return false;
    };
    let active = db.state.active.as_deref().unwrap_or("");
    if p["event"]["scope"] != format!("live:{active}") {
        return false;
    }
    if db
        .get_pref("selected_commander")
        .ok()
        .flatten()
        .and_then(|v| v.as_str().map(str::to_string))
        .is_some_and(|s| s != active)
    {
        return false;
    }
    if p["event"]["relevance"] == "commander" {
        return true;
    }
    let Some(c) = db.state.commanders.get(active) else {
        return false;
    };
    let key = c
        .system_address()
        .map(|n| n.to_string())
        .unwrap_or_else(|| c.system_name().unwrap_or("").to_string());
    p["event"]["systemKey"].as_str().is_none_or(|k| k == key)
}
pub fn publish(app: &tauri::AppHandle) {
    let state = app.state::<OverlayRuntime>();
    let p = state.inner.lock().ok().and_then(|s| s.presentation.clone());
    if p.as_ref().is_some_and(|p| !relevant(app, p)) {
        if let Ok(mut s) = state.inner.lock() {
            s.presentation = None;
        }
        if let Some(w) = app.get_webview_window(LABEL) {
            let _ = w.hide();
        }
    }
    wake();
}
// All geometry is physical pixels. Logical card size is scaled once at the game display DPI.
fn geometry(
    area: (i32, i32, u32, u32),
    scale: f64,
    size: &str,
    position: &str,
) -> (i32, i32, u32, u32) {
    let scan = size.strip_prefix("scan-").and_then(|s| s.rsplit_once('-'));
    let (w, h) = if let Some((size, count)) = scan {
        let count = count.parse::<usize>().unwrap_or(1).clamp(1, 128);
        let rows = if count > 8 { count.div_ceil(2) } else { count };
        let height = (132. + rows as f64 * if count > 8 { 44. } else { 26. }).min(720.);
        (
            match size {
                "compact" => 360.,
                "large" => 520.,
                _ => 440.,
            },
            height,
        )
    } else {
        match size {
            "compact" => (360., 220.),
            "large" => (520., 300.),
            "sample-compact" => (360., 196.),
            "sample-normal" => (440., 208.),
            "sample-large" => (520., 232.),
            _ => (440., 260.),
        }
    };
    let margin = (12. * scale).round() as u32;
    let width = ((w * scale).round() as u32)
        .min(area.2.saturating_sub(margin * 2))
        .max(1);
    let height = ((h * scale).round() as u32)
        .min(area.3.saturating_sub(margin * 2))
        .max(1);
    let x = if position.ends_with("left") {
        margin.min(area.2.saturating_sub(width))
    } else if position.ends_with("right") {
        area.2.saturating_sub(width + margin)
    } else {
        area.2.saturating_sub(width) / 2
    };
    let y = if position.starts_with("top") {
        margin.min(area.3.saturating_sub(height))
    } else if position.starts_with("bottom") {
        area.3.saturating_sub(height + margin)
    } else {
        area.3.saturating_sub(height) / 2
    };
    (area.0 + x as i32, area.1 + y as i32, width, height)
}
fn intersect(a: (i32, i32, u32, u32), b: (i32, i32, u32, u32)) -> Option<(i32, i32, u32, u32)> {
    let x = a.0.max(b.0);
    let y = a.1.max(b.1);
    let r = (a.0 + a.2 as i32).min(b.0 + b.2 as i32);
    let bottom = (a.1 + a.3 as i32).min(b.1 + b.3 as i32);
    (r - x >= 100 && bottom - y >= 100).then_some((
        x,
        y,
        (r - x).max(0) as u32,
        (bottom - y).max(0) as u32,
    ))
}
fn tick(app: &tauri::AppHandle) -> Result<()> {
    let state = app.state::<OverlayRuntime>();
    let (p, ready, ack) = {
        let mut s = state.inner.lock().map_err(|_| "Overlay lock failed")?;
        if s.presentation.as_ref().is_some_and(|p| {
            p["until"].as_i64().unwrap_or(0) <= chrono::Utc::now().timestamp_millis()
        }) {
            s.presentation = None;
        }
        (s.presentation.clone(), s.ready, s.ack.clone())
    };
    // One look for the game window per tick: it enumerates every top-level window.
    let game = game::window();
    let value = status(app, game)?;
    let text = value.to_string();
    let changed = {
        let mut s = state.inner.lock().map_err(|_| "Overlay lock failed")?;
        let changed = s.last_status != text;
        s.last_status = text;
        changed
    };
    if changed {
        let _ = app.emit_to("main", "notification-overlay-status", value);
    }
    let w = app
        .get_webview_window(LABEL)
        .ok_or("Notification overlay window unavailable")?;
    let Some(p) = p else {
        let _ = w.hide();
        return Ok(());
    };
    let Some(game) = game.filter(|g| g.2) else {
        if let Ok(mut s) = state.inner.lock() {
            s.shown.clear();
        }
        let _ = w.hide();
        return Ok(());
    };
    if !relevant(app, &p) {
        let _ = w.hide();
        return Ok(());
    }
    let monitors = app.available_monitors().map_err(|e| e.to_string())?;
    let settings = &p["settings"];
    let manual = settings["monitor"].as_str().unwrap_or("auto");
    let monitor = if manual == "auto" {
        monitors.iter().max_by_key(|m| {
            let pos = m.position();
            let size = m.size();
            intersect(game.1, (pos.x, pos.y, size.width, size.height))
                .map(|a| a.2 as u64 * a.3 as u64)
                .unwrap_or(0)
        })
    } else {
        monitors.iter().find(|m| monitor_key(m) == manual)
    }
    .ok_or("Selected game monitor is unavailable")?;
    let pos = monitor.position();
    let size = monitor.size();
    let Some(area) = intersect(game.1, (pos.x, pos.y, size.width, size.height)) else {
        let _ = w.hide();
        return Err("The selected monitor does not contain the game client".into());
    };
    let size = settings["size"].as_str().unwrap_or("normal");
    let sample_size = format!("sample-{size}");
    let scan_size = format!(
        "scan-{size}-{}",
        p["event"]["scanSpecies"]["species"]
            .as_array()
            .map_or(1, |s| s.len().max(1))
    );
    let g = geometry(
        area,
        monitor.scale_factor(),
        if p["event"]["scanSpecies"].is_object() {
            &scan_size
        } else if p["event"]["sampleCollection"].is_object() {
            &sample_size
        } else {
            size
        },
        settings["position"].as_str().unwrap_or("centre"),
    );
    if w.inner_size().map_err(|e| e.to_string())? != tauri::PhysicalSize::new(g.2, g.3) {
        w.set_size(tauri::PhysicalSize::new(g.2, g.3))
            .map_err(|e| e.to_string())?;
    }
    if w.outer_position().map_err(|e| e.to_string())? != tauri::PhysicalPosition::new(g.0, g.1) {
        w.set_position(tauri::PhysicalPosition::new(g.0, g.1))
            .map_err(|e| e.to_string())?;
    }
    if ready && ack != p["event"]["id"].as_str().unwrap_or("") {
        w.emit("notification-overlay-presentation", &p)
            .map_err(|e| e.to_string())?;
    }
    if ready && ack == p["event"]["id"].as_str().unwrap_or("") {
        if !w.is_visible().map_err(|e| e.to_string())? {
            w.show().map_err(|e| e.to_string())?;
            #[cfg(not(windows))]
            w.set_ignore_cursor_events(true)
                .map_err(|e| e.to_string())?;
        }
        if let Ok(mut s) = state.inner.lock() {
            s.shown = p["event"]["id"].as_str().unwrap_or("").to_string();
        }
    }
    Ok(())
}
/// WinEvent hook callback. It reads none of its arguments and only wakes the overlay loop, so it is sound for any
/// values the system passes.
#[cfg(windows)]
unsafe extern "system" fn window_event(
    _: windows_sys::Win32::UI::Accessibility::HWINEVENTHOOK,
    _: u32,
    _: windows_sys::Win32::Foundation::HWND,
    _: i32,
    _: i32,
    _: u32,
    _: u32,
) {
    nudge();
}
pub fn initialize(app: &tauri::AppHandle) -> Result<()> {
    app.manage(OverlayRuntime {
        inner: Mutex::new(Inner {
            presentation: None,
            ready: false,
            ack: String::new(),
            shown: String::new(),
            last_status: String::new(),
            error: None,
            sounds: std::collections::VecDeque::new(),
        }),
    });
    // WHY: only the Windows-only setup below uses the handle; elsewhere the window is built for its side effect.
    #[cfg_attr(not(windows), allow(unused_variables))]
    let w = WebviewWindowBuilder::new(
        app,
        LABEL,
        WebviewUrl::App("index.html?view=notification-overlay".into()),
    )
    .title(crate::localization_desktop::overlay_caption(
        app,
        "discovery",
    ))
    .inner_size(440., 260.)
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
    #[cfg(windows)]
    crate::renderer_recovery::install(&w)?;
    // GTK has no GdkWindow for a hidden window yet; on Linux click-through is
    // applied when the notification is first shown (see `tick`).
    #[cfg(windows)]
    w.set_ignore_cursor_events(true)
        .map_err(|e| e.to_string())?;
    let (tx, rx) = mpsc::sync_channel(1);
    let _ = WAKE.set(tx);
    #[cfg(windows)]
    let hook_thread = {
        let (id_tx, id_rx) = mpsc::channel();
        // SAFETY: this thread owns its message queue and the hooks it installs; `msg` is a zeroed plain-data MSG
        // written only by the system; the hooks are removed on this same thread before it exits.
        std::thread::spawn(move || unsafe {
            use windows_sys::Win32::UI::{
                Accessibility::{SetWinEventHook, UnhookWinEvent},
                WindowsAndMessaging::*,
            };
            let mut msg = std::mem::zeroed();
            PeekMessageW(&mut msg, std::ptr::null_mut(), 0, 0, PM_NOREMOVE);
            let id = windows_sys::Win32::System::Threading::GetCurrentThreadId();
            let _ = id_tx.send(id);
            let hooks = [
                (EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND),
                (EVENT_SYSTEM_MINIMIZESTART, EVENT_SYSTEM_MINIMIZEEND),
                (EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_LOCATIONCHANGE),
            ]
            .map(|(a, b)| {
                SetWinEventHook(
                    a,
                    b,
                    std::ptr::null_mut(),
                    Some(window_event),
                    0,
                    0,
                    WINEVENT_OUTOFCONTEXT
                        | if a == EVENT_OBJECT_LOCATIONCHANGE {
                            WINEVENT_SKIPOWNPROCESS
                        } else {
                            0
                        },
                )
            });
            while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
                TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
            for h in hooks {
                if !h.is_null() {
                    UnhookWinEvent(h);
                }
            }
        });
        id_rx.recv().ok()
    };
    let handle = app.clone();
    std::thread::spawn(move || {
        let mut timed_out = true;
        while handle.get_webview_window("main").is_some() {
            let showing = handle
                .state::<OverlayRuntime>()
                .inner
                .lock()
                .is_ok_and(|s| s.presentation.is_some());
            let requested = REQUESTED.swap(false, Ordering::SeqCst);
            if showing || requested || timed_out {
                if let Err(error) = tick(&handle) {
                    if let Some(w) = handle.get_webview_window(LABEL) {
                        let _ = w.hide();
                    }
                    if let Ok(mut s) = handle.state::<OverlayRuntime>().inner.lock() {
                        s.error = Some(error);
                    }
                }
            }
            let remaining = handle
                .state::<OverlayRuntime>()
                .inner
                .lock()
                .ok()
                .and_then(|s| s.presentation.as_ref().and_then(|p| p["until"].as_i64()))
                .map(|until| (until - chrono::Utc::now().timestamp_millis()).clamp(1, 1000) as u64)
                .unwrap_or(1000);
            timed_out = matches!(
                rx.recv_timeout(Duration::from_millis(remaining)),
                Err(mpsc::RecvTimeoutError::Timeout)
            );
        }
        #[cfg(windows)]
        if let Some(id) = hook_thread {
            // SAFETY: posting a message to a thread id only queues it; an id that has exited makes the call fail.
            unsafe {
                windows_sys::Win32::UI::WindowsAndMessaging::PostThreadMessageW(
                    id,
                    windows_sys::Win32::UI::WindowsAndMessaging::WM_QUIT,
                    0,
                    0,
                );
            }
        }
        if let Some(w) = handle.get_webview_window(LABEL) {
            let _ = w.close();
        }
    });
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn centre_and_dpi_stay_inside_game() {
        for scale in [1., 1.25, 1.5, 2.] {
            for size in [
                "compact",
                "normal",
                "large",
                "sample-compact",
                "sample-normal",
                "sample-large",
                "scan-compact-1",
                "scan-normal-6",
                "scan-large-16",
            ] {
                for position in [
                    "centre",
                    "top-centre",
                    "bottom-centre",
                    "top-left",
                    "top-right",
                    "bottom-left",
                    "bottom-right",
                ] {
                    let a = (-1600, 30, 900, 700);
                    let g = geometry(a, scale, size, position);
                    assert!(
                        g.0 >= a.0
                            && g.1 >= a.1
                            && g.0 + g.2 as i32 <= a.0 + a.2 as i32
                            && g.1 + g.3 as i32 <= a.1 + a.3 as i32
                    );
                }
            }
        }
    }
    #[test]
    fn manual_monitor_cannot_escape_game() {
        assert_eq!(
            intersect((100, 100, 900, 700), (-1920, 0, 1920, 1080)),
            None
        );
        assert_eq!(
            intersect((-200, 20, 900, 700), (0, 0, 1920, 1080)),
            Some((0, 20, 700, 700))
        );
    }
}
