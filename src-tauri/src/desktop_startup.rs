use crate::{
    db::{Database, Result},
    error::{AppError, ErrorCode},
    journal_worker::join_before,
};
use serde::Serialize;
use std::{
    path::Path,
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::{self, SyncSender, TrySendError},
        Arc, Mutex,
    },
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};
use tauri::{ipc::Invoke, AppHandle, Emitter, Manager, Wry};

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, ts_rs::TS)]
#[ts(export)]
#[serde(rename_all = "snake_case")]
pub(crate) enum StartupPhase {
    #[default]
    OpeningStorage,
    LoadingCache,
    Ready,
    Error,
}

#[derive(Default)]
pub(crate) struct Startup {
    phase: Mutex<StartupPhase>,
    stopping: AtomicBool,
    discovering: AtomicBool,
    handle: Mutex<Option<JoinHandle<()>>>,
}

impl Startup {
    pub(crate) fn start(
        app: &AppHandle,
        initialize: impl FnOnce(&AppHandle) -> Result<()> + Send + 'static,
    ) -> std::io::Result<()> {
        let shared = app.state::<Self>();
        let handle = app.clone();
        let worker = thread::Builder::new()
            .name("desktop-startup".into())
            .spawn(move || {
                if let Err(error) = initialize(&handle) {
                    tracing::error!(%error, "Desktop initialization failed");
                    Self::update(&handle, StartupPhase::Error);
                }
            })?;
        if let Ok(mut slot) = shared.handle.lock() {
            *slot = Some(worker);
        }
        Ok(())
    }

    pub(crate) fn update(app: &AppHandle, phase: StartupPhase) {
        let startup = app.state::<Self>();
        if startup.stopping() {
            return;
        }
        if let Ok(mut current) = startup.phase.lock() {
            *current = phase;
        }
        tracing::info!(?phase, "Desktop startup phase");
        if let Err(error) = app.emit("startup-phase", phase) {
            tracing::warn!(%error, "Could not publish desktop startup phase");
        }
    }

    pub(crate) fn phase(&self) -> StartupPhase {
        self.phase
            .lock()
            .map_or(StartupPhase::Error, |phase| *phase)
    }

    pub(crate) fn stopping(&self) -> bool {
        self.stopping.load(Ordering::Acquire)
    }

    pub(crate) fn begin_discovery(&self) -> bool {
        !self.discovering.swap(true, Ordering::AcqRel)
    }

    pub(crate) fn end_discovery(&self) {
        self.discovering.store(false, Ordering::Release);
    }

    pub(crate) fn stop(&self) {
        self.stopping.store(true, Ordering::Release);
    }

    pub(crate) fn join(&self, deadline: Instant) {
        join_before(&self.handle, deadline, "startup");
    }
}

/// A separate SQLite connection for the existing preference table. A read can run while the
/// journal writer has an open WAL transaction, and no preference operation needs the state mutex.
pub(crate) struct Preferences(Mutex<rusqlite::Connection>);

impl Preferences {
    pub(crate) fn open(path: &Path) -> Result<Self> {
        let db = rusqlite::Connection::open(path).map_err(|error| error.to_string())?;
        db.busy_timeout(Duration::from_secs(2))
            .map_err(|error| error.to_string())?;
        Ok(Self(Mutex::new(db)))
    }

    pub(crate) fn read(&self, key: &str) -> Result<Option<serde_json::Value>> {
        let db = self.0.lock().map_err(|_| "Preferences lock failed")?;
        Database::read_pref(&db, key)
    }

    pub(crate) fn write(&self, key: &str, value: &serde_json::Value) -> Result<()> {
        let db = self.0.lock().map_err(|_| "Preferences lock failed")?;
        Database::write_pref(&db, key, value)
    }
}

type Handler = dyn Fn(Invoke<Wry>) -> bool + Send + Sync;

/// Tauri has already resolved IPC permissions when it calls the application handler. Dispatch
/// registered synchronous commands off the WebView event loop and preserve ordering within each lane.
pub(crate) struct Commands {
    handler: Arc<Handler>,
    settings: CommandLane,
    general: CommandLane,
    history: CommandLane,
    stopping: Arc<AtomicBool>,
}

struct CommandLane {
    sender: SyncSender<Invoke<Wry>>,
    handle: Mutex<Option<JoinHandle<()>>>,
}

impl Commands {
    pub(crate) fn new(
        handler: impl Fn(Invoke<Wry>) -> bool + Send + Sync + 'static,
    ) -> std::io::Result<Self> {
        let handler: Arc<Handler> = Arc::new(handler);
        let stopping = Arc::new(AtomicBool::new(false));
        let general =
            CommandLane::start("desktop-commands", 64, handler.clone(), stopping.clone())?;
        let settings =
            CommandLane::start("desktop-preferences", 32, handler.clone(), stopping.clone())?;
        let history = CommandLane::start("desktop-history", 8, handler.clone(), stopping.clone())?;
        Ok(Self {
            handler,
            settings,
            general,
            history,
            stopping,
        })
    }

    pub(crate) fn dispatch(&self, invoke: Invoke<Wry>) -> bool {
        let name = invoke.message.command();
        if name == "get_startup_phase" {
            return (self.handler)(invoke);
        }
        let settings = matches!(
            name,
            "get_preference" | "set_preference" | "get_localization" | "set_localization"
        );
        let app = invoke.message.webview();
        let phase = app.state::<Startup>().phase();
        let allowed =
            phase == StartupPhase::Ready || (settings && phase == StartupPhase::LoadingCache);
        if !allowed || self.stopping.load(Ordering::Acquire) {
            invoke.resolver.reject(AppError::new(
                ErrorCode::Unavailable,
                "Local data is unavailable",
            ));
            return true;
        }
        let lane = if settings || matches!(name, "get_journal_settings" | "update_journal_settings")
        {
            &self.settings
        } else if matches!(name, "explorer_history" | "explorer_history_page") {
            &self.history
        } else {
            &self.general
        };
        if let Err(error) = lane.sender.try_send(invoke) {
            let (invoke, code) = match error {
                TrySendError::Full(invoke) => (invoke, ErrorCode::Throttled),
                TrySendError::Disconnected(invoke) => (invoke, ErrorCode::Unavailable),
            };
            invoke.resolver.reject(AppError::new(
                code,
                "Local commands are busy. Try again shortly.",
            ));
        }
        true
    }

    pub(crate) fn stop(&self) {
        self.stopping.store(true, Ordering::Release);
    }

    pub(crate) fn join(&self, deadline: Instant) {
        join_before(&self.settings.handle, deadline, "preferences");
        join_before(&self.general.handle, deadline, "commands");
        join_before(&self.history.handle, deadline, "history");
    }
}

impl CommandLane {
    fn start(
        name: &str,
        capacity: usize,
        handler: Arc<Handler>,
        stopping: Arc<AtomicBool>,
    ) -> std::io::Result<Self> {
        let (sender, receiver) = mpsc::sync_channel::<Invoke<Wry>>(capacity);
        let handle = thread::Builder::new().name(name.into()).spawn(move || {
            while !stopping.load(Ordering::Acquire) {
                let invoke = match receiver.recv_timeout(Duration::from_millis(25)) {
                    Ok(invoke) if !stopping.load(Ordering::Acquire) => invoke,
                    Ok(_) | Err(mpsc::RecvTimeoutError::Disconnected) => return,
                    Err(mpsc::RecvTimeoutError::Timeout) => continue,
                };
                let name = invoke.message.command().to_owned();
                let resolver = invoke.resolver.clone();
                if !handler(invoke) {
                    resolver.reject(format!("Command {name} not found"));
                }
            }
        })?;
        Ok(Self {
            sender,
            handle: Mutex::new(Some(handle)),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn preferences_read_the_committed_value_during_a_journal_write() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("synthetic.sqlite");
        let writer = Database::prepare_file(&path).unwrap();
        let preferences = Preferences::open(&path).unwrap();
        preferences.write("setting", &json!("previous")).unwrap();
        writer.execute_batch("BEGIN IMMEDIATE").unwrap();
        Database::write_pref(&writer, "setting", &json!("new")).unwrap();
        assert_eq!(
            preferences.read("setting").unwrap(),
            Some(json!("previous"))
        );
        writer.execute_batch("COMMIT").unwrap();
        assert_eq!(preferences.read("setting").unwrap(), Some(json!("new")));
    }

    #[test]
    fn prepare_keeps_the_contents_of_a_disposable_invalid_database() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("invalid.sqlite");
        let bytes = b"synthetic invalid database";
        std::fs::write(&path, bytes).unwrap();
        assert!(Database::prepare_file(&path).is_err());
        assert_eq!(std::fs::read(path).unwrap(), bytes);
    }
}
