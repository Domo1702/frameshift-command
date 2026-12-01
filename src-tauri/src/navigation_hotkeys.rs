//! Opt-in OS hotkeys. No keyboard hook, game automation or process inspection.
use crate::{db::Result, navigation_overlay};
use std::sync::Mutex;
use tauri::{Emitter, Manager};
use windows_sys::Win32::{
    Foundation::GlobalFree,
    System::{DataExchange::*, Memory::*, Threading::GetCurrentThreadId},
    UI::{Input::KeyboardAndMouse::*, WindowsAndMessaging::*},
};
/// `CF_UNICODETEXT` from winuser.h. windows-sys only defines it (as `u16`) under the `Win32_System_Ole` feature, which
/// this crate does not enable, and `SetClipboardData` takes a `u32`.
const CF_UNICODETEXT: u32 = 13;
pub struct Keys {
    thread: u32,
    error: Mutex<String>,
}
fn register(app: &tauri::AppHandle) {
    // SAFETY: called only on the shortcut thread (see `initialize`), which owns the registrations; the calls take
    // plain integers and a null window handle.
    unsafe {
        UnregisterHotKey(std::ptr::null_mut(), 1);
        UnregisterHotKey(std::ptr::null_mut(), 2);
        let mut error = String::new();
        if let Ok(s) = navigation_overlay::settings(app) {
            if s["hotkeys"] == true {
                for (id, key) in [(1, "toggleKey"), (2, "copyKey")] {
                    let key = s[key].as_str().unwrap_or_default();
                    if !navigation_overlay::valid_shortcut(key)
                        || RegisterHotKey(
                            std::ptr::null_mut(),
                            id,
                            MOD_CONTROL | MOD_ALT | MOD_NOREPEAT,
                            key.as_bytes().last().copied().unwrap_or(0) as u32,
                        ) == 0
                    {
                        error="Navigation shortcut is already in use. Choose another Ctrl+Alt+letter/digit combination.".into();
                        break;
                    }
                }
                if !error.is_empty() {
                    UnregisterHotKey(std::ptr::null_mut(), 1);
                    UnregisterHotKey(std::ptr::null_mut(), 2);
                }
            }
        }
        if let Some(keys) = app.try_state::<Keys>() {
            if let Ok(mut e) = keys.error.lock() {
                *e = error.clone();
            }
        }
        let _ = app.emit_to("main", "navigation-hotkey-error", &error);
    }
}
pub fn initialize(app: tauri::AppHandle) -> Result<()> {
    let (tx, rx) = std::sync::mpsc::sync_channel(1);
    let handle = app.clone();
    std::thread::Builder::new()
        .name("navigation-shortcuts".into())
        // SAFETY: this thread owns its message queue and hotkey registrations; `msg` is a zeroed plain-data MSG
        // written only by the system.
        .spawn(move || unsafe {
            let mut msg: MSG = std::mem::zeroed();
            PeekMessageW(&mut msg, std::ptr::null_mut(), 0, 0, PM_NOREMOVE);
            let _ = tx.send(GetCurrentThreadId());
            while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
                if msg.message == WM_APP {
                    register(&handle);
                }
                if msg.message == WM_HOTKEY {
                    let result = match msg.wParam {
                        1 => navigation_overlay::toggle(&handle, None),
                        2 => copy_next(&handle),
                        _ => Ok(()),
                    };
                    if let Err(e) = result {
                        let _ = handle.emit_to("main", "navigation-hotkey-error", e);
                    }
                }
            }
            UnregisterHotKey(std::ptr::null_mut(), 1);
            UnregisterHotKey(std::ptr::null_mut(), 2);
        })
        .map_err(|e| e.to_string())?;
    let thread = rx
        .recv_timeout(std::time::Duration::from_secs(2))
        .map_err(|_| "Navigation shortcut thread unavailable")?;
    app.manage(Keys {
        thread,
        error: Mutex::new(String::new()),
    });
    update(&app)
}
pub fn update(app: &tauri::AppHandle) -> Result<()> {
    let keys = app.state::<Keys>();
    // SAFETY: posting a message to a thread id only queues it; a failed post is reported as an error.
    unsafe {
        if PostThreadMessageW(keys.thread, WM_APP, 0, 0) == 0 {
            return Err("Could not configure Navigation shortcuts".into());
        }
    }
    Ok(())
}
pub fn copy_next(app: &tauri::AppHandle) -> Result<()> {
    let payload = navigation_overlay::payload(app)?;
    let index = payload["route"]["next"]
        .as_u64()
        .ok_or("No active waypoint")? as usize;
    let name = payload["route"]["waypoints"][index]["system"]
        .as_str()
        .ok_or("No next waypoint")?;
    let wide: Vec<u16> = name.encode_utf16().chain(Some(0)).collect();
    let hwnd = app
        .get_webview_window("main")
        .ok_or("Main window unavailable")?
        .hwnd()
        .map_err(|e| e.to_string())?
        .0 as *mut core::ffi::c_void;
    // SAFETY: `mem` holds `wide.len()` UTF-16 units (including the terminating 0) and is written only while
    // locked. On success the clipboard owns `mem`; on every failure path it is freed here exactly once.
    unsafe {
        let mem = GlobalAlloc(GMEM_MOVEABLE, wide.len() * 2);
        if mem.is_null() {
            return Err("Clipboard allocation failed".into());
        }
        let ptr = GlobalLock(mem);
        if ptr.is_null() {
            GlobalFree(mem);
            return Err("Clipboard buffer unavailable".into());
        }
        std::ptr::copy_nonoverlapping(wide.as_ptr(), ptr.cast::<u16>(), wide.len());
        GlobalUnlock(mem);
        if OpenClipboard(hwnd) == 0 {
            GlobalFree(mem);
            return Err("Clipboard is busy; try again".into());
        }
        let result = if EmptyClipboard() != 0 && !SetClipboardData(CF_UNICODETEXT, mem).is_null() {
            Ok(())
        } else {
            GlobalFree(mem);
            Err("Clipboard copy failed".into())
        };
        CloseClipboard();
        result
    }
}
