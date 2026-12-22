//! Recover renderer exits without deleting a profile or restarting the journal watcher.
use std::time::{Duration, Instant};
// Only the Windows (WebView2) recovery hook uses the budget; tests cover it everywhere.
#[cfg_attr(not(windows), allow(dead_code))]
#[derive(Default)]
pub struct RecoveryBudget(Vec<Instant>);
#[cfg_attr(not(windows), allow(dead_code))]
impl RecoveryBudget {
    pub fn allow(&mut self, now: Instant) -> bool {
        self.0
            .retain(|t| now.duration_since(*t) < Duration::from_secs(600));
        if self.0.len() >= 3 {
            return false;
        }
        self.0.push(now);
        true
    }
}
#[cfg(all(windows, feature = "desktop"))]
pub fn install(window: &tauri::WebviewWindow) -> crate::db::Result<()> {
    use std::{io::Write, sync::Mutex};
    use tauri::Manager;
    use webview2_com::{Microsoft::Web::WebView2::Win32::*, ProcessFailedEventHandler};
    let recovery_window = window.clone();
    let log = window
        .app_handle()
        .path()
        .app_log_dir()
        .ok()
        .map(|p| p.join("renderer-recovery.log"));
    // SAFETY: `with_webview` runs the closure on the thread that owns the WebView2 controller, and the COM
    // interfaces used here come from that controller and are not sent to another thread.
    window
        .with_webview(move |view| unsafe {
            let budget = Mutex::new(RecoveryBudget::default());
            let handler = ProcessFailedEventHandler::create(Box::new(move |_sender, args| {
                if let Some(args) = args {
                    let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND(0);
                    args.ProcessFailedKind(&mut kind)?;
                    if kind != COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED {
                        return Ok(());
                    }
                    use crate::flight_recorder::trace::{Operation, Outcome, Span};
                    let mut span =
                        Span::start(recovery_window.app_handle(), Operation::WebViewReload);
                    let recover = budget
                        .lock()
                        .map(|mut b| b.allow(Instant::now()))
                        .unwrap_or(false);
                    if let Some(path) = &log {
                        if let Some(parent) = path.parent() {
                            let _ = std::fs::create_dir_all(parent);
                        }
                        // Bounded technical log; no Commander or journal content.
                        let truncate = std::fs::metadata(path)
                            .map(|m| m.len() > 65536)
                            .unwrap_or(false);
                        if let Ok(mut file) = std::fs::OpenOptions::new()
                            .create(true)
                            .write(true)
                            .append(!truncate)
                            .truncate(truncate)
                            .open(path)
                        {
                            let _ = writeln!(
                                file,
                                "{} renderer exited; automatic_reload={recover}",
                                chrono::Utc::now().to_rfc3339()
                            );
                        }
                    }
                    if recover {
                        // Leave WebView2's process-failure callback before navigating. A
                        // synchronous COM Reload here can race renderer teardown.
                        let window = recovery_window.clone();
                        let log = log.clone();
                        std::thread::spawn(move || {
                            std::thread::sleep(Duration::from_millis(300));
                            let result = window.reload();
                            span.finish(if result.is_ok() {
                                Outcome::Succeeded
                            } else {
                                Outcome::Failed
                            });
                            if let Some(path) = log {
                                if let Ok(mut file) = std::fs::OpenOptions::new()
                                    .create(true)
                                    .append(true)
                                    .open(path)
                                {
                                    let _ = writeln!(
                                        file,
                                        "{} reload_result={result:?}",
                                        chrono::Utc::now().to_rfc3339()
                                    );
                                }
                            }
                        });
                    } else {
                        span.finish(Outcome::Suppressed);
                        let _ = recovery_window.set_title(
                            "FrameShift Command — renderer stopped; close and reopen the app",
                        );
                    }
                }
                Ok(())
            }));
            if let Ok(core) = view.controller().CoreWebView2() {
                let mut token = 0;
                if let Err(error) = core.add_ProcessFailed(&handler, &mut token) {
                    tracing::error!(%error, "Could not install renderer recovery");
                }
            }
        })
        .map_err(|e| e.to_string())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn recovery_is_bounded_and_recovers_its_budget_after_ten_minutes() {
        let start = Instant::now();
        let mut budget = RecoveryBudget::default();
        for _ in 0..3 {
            assert!(budget.allow(start));
        }
        assert!(!budget.allow(start + Duration::from_secs(599)));
        assert!(budget.allow(start + Duration::from_secs(600)));
    }
}
