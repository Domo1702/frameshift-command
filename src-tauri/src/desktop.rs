use crate::localization::LocalizedMessage as Message;
use crate::{
    ai,
    db::{Database, Result},
    journal, provider_cache,
    providers::{self, ProviderResult},
};
use chrono::Utc;
use notify::{RecursiveMode, Watcher};
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    time::Duration,
};
use tauri::{Emitter, Manager, State};
/// Minimum gap between two requests to the same outside service (provider_cache::try_start).
const THROTTLE: Duration = Duration::from_secs(2);

/// Which database a command uses:
/// - `state_db()`: the game state the screens show. It follows the mode: the in-memory replay database while the
///   simulated replay runs, otherwise the on-disk database. Saved builds and the selected commander follow it too, so
///   nothing done during a replay leaks into real data.
/// - `disk`: the on-disk database, always. Preferences, consents, provider caches and throttles, window positions,
///   and the live journal state the watcher writes live here, whatever the mode.
pub struct Runtime {
    pub disk: Arc<Mutex<Database>>,
    pub replay: Arc<Mutex<Database>>,
    pub simulated: AtomicBool,
    pub stop: Mutex<Option<Arc<AtomicBool>>>,
    pub status: Mutex<Connection>,
    pub database_path: PathBuf,
    pub publication: Mutex<crate::snapshot_stream::SnapshotStream>,
    /// Names learned from the journal, per locale, for Elite Intel's answers.
    pub learned_names: Mutex<crate::journal_terminology::LearnedNames>,
}
impl Runtime {
    pub(crate) fn state_db(&self) -> Arc<Mutex<Database>> {
        if self.simulated.load(Ordering::SeqCst) {
            self.replay.clone()
        } else {
            self.disk.clone()
        }
    }
    /// The state and connection for the main window's snapshot stream. Cloning the state is cheap (its large maps
    /// are shared), so the database lock is not held while the snapshot is compared.
    fn published_parts(&self) -> Result<(crate::state::GalaxyState, Value)> {
        let state = {
            let db = self.state_db();
            let db = db.lock().map_err(|_| "Database lock failed")?;
            db.state.clone()
        };
        let connection =
            serde_json::to_value(&*self.status.lock().map_err(|_| "Status lock failed")?)
                .map_err(|e| e.to_string())?;
        Ok((state, connection))
    }
    fn stop(&self) {
        if let Ok(mut stop) = self.stop.lock() {
            if let Some(flag) = stop.take() {
                flag.store(true, Ordering::SeqCst);
            }
        }
    }
}
fn publish_main(app: &tauri::AppHandle) {
    let runtime = app.state::<Runtime>();
    // Serialize comparison and dispatch so concurrent commands cannot reorder deltas.
    let Ok(mut stream) = runtime.publication.lock() else {
        tracing::error!("Snapshot publication lock is poisoned; the main window will not update");
        return;
    };
    // WHY: the snapshot also carries the connection status, so a failure here cannot be shown on screen; the log
    // is the only place it can surface.
    let (state, connection) = match runtime.published_parts() {
        Ok(parts) => parts,
        Err(error) => {
            tracing::error!(%error, "Could not build the commander snapshot");
            return;
        }
    };
    let demo = runtime.simulated.load(Ordering::SeqCst);
    if let Some(frame) = stream.publish(&state, demo, connection) {
        if let Err(error) = app.emit_to("main", "commander-state", frame) {
            tracing::warn!(%error, "Could not send the commander snapshot to the main window");
        }
    }
}
pub(crate) fn publish(app: &tauri::AppHandle) {
    crate::voice::sync_context(app);
    publish_main(app);
    crate::surface::publish(app);
    crate::explorer_overlay::publish(app);
    crate::carrier_overlay::publish(app);
    crate::navigation_overlay::publish(app);
}
/// The journal connection as the screens show it.
#[derive(Clone, Debug, Default, Serialize, ts_rs::TS)]
#[ts(export)]
pub struct Connection {
    pub status: ConnectionStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub directory: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub message: Option<String>,
    /// The error in `message`, for the display language.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub presentation: Option<Message>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub last_sync: Option<String>,
}
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, ts_rs::TS)]
#[ts(export)]
pub enum ConnectionStatus {
    #[default]
    Disconnected,
    Importing,
    Watching,
    Simulated,
    Error,
}
impl Connection {
    fn new(status: ConnectionStatus) -> Self {
        Self {
            status,
            ..Default::default()
        }
    }
    fn in_directory(mut self, directory: &Path) -> Self {
        self.directory = Some(directory.to_string_lossy().into());
        self
    }
    fn synced_now(mut self) -> Self {
        self.last_sync = Some(Utc::now().to_rfc3339());
        self
    }
    fn error(error: crate::error::AppError) -> Self {
        Self {
            message: Some(error.message),
            presentation: error.presentation,
            ..Self::new(ConnectionStatus::Error)
        }
    }
}
fn connection(app: &tauri::AppHandle, value: Connection) {
    let runtime = app.state::<Runtime>();
    if value.status == ConnectionStatus::Error {
        tracing::error!(
            message = value.message.as_deref().unwrap_or_default(),
            "Journal connection error"
        );
    }
    if value.status != ConnectionStatus::Watching {
        use crate::hud_telemetry::Lifecycle;
        let phase = match value.status {
            ConnectionStatus::Importing => Lifecycle::Initialising,
            ConnectionStatus::Simulated => Lifecycle::Replaying,
            ConnectionStatus::Error => Lifecycle::Degraded,
            ConnectionStatus::Disconnected | ConnectionStatus::Watching => Lifecycle::Disconnected,
        };
        app.state::<crate::tactical_hud_desktop::HudRuntime>()
            .source_lifecycle(app, phase);
    }
    if let Ok(mut status) = runtime.status.lock() {
        *status = value;
    }
    publish(app);
}
fn connect(app: &tauri::AppHandle, directory: PathBuf) -> crate::error::CommandResult<()> {
    let directory = directory.canonicalize().map_err(|_| {
        crate::error::AppError::localized(
            crate::error::ErrorCode::InvalidInput,
            Message::JournalChooseDirectory,
        )
    })?;
    journal::journal_files(&directory)?;
    let runtime = app.state::<Runtime>();
    runtime.stop();
    runtime.simulated.store(false, Ordering::SeqCst);
    let flag = Arc::new(AtomicBool::new(false));
    *runtime.stop.lock().map_err(|_| "Watcher lock failed")? = Some(flag.clone());
    let live = runtime.disk.clone();
    let app = app.clone();
    live.lock()
        .map_err(|_| "Database lock failed")?
        .set_pref("journal_directory", &json!(directory.to_string_lossy()))?;
    crate::localization_desktop::track_directory(&app, &directory);
    connection(
        &app,
        Connection::new(ConnectionStatus::Importing).in_directory(&directory),
    );
    std::thread::spawn(move || {
        let (sender, receiver) = std::sync::mpsc::sync_channel(128);
        let overflow = Arc::new(AtomicBool::new(false));
        let missed = overflow.clone();
        let mut watcher =
            match notify::recommended_watcher(move |event: notify::Result<notify::Event>| {
                // WHY: polling reads can themselves generate access notifications.
                if matches!(&event, Ok(event) if matches!(event.kind, notify::EventKind::Access(_)))
                {
                    return;
                }
                if sender.try_send(event).is_err() {
                    missed.store(true, Ordering::Relaxed);
                }
            }) {
                Ok(w) => w,
                Err(e) => {
                    connection(&app, Connection::error(e.to_string().into()));
                    return;
                }
            };
        if let Err(e) = watcher.watch(&directory, RecursiveMode::NonRecursive) {
            connection(&app, Connection::error(e.to_string().into()));
            return;
        }
        let mut hud_session = 0;
        let mut last_files = None;
        let mut last_hud_status = None;
        let mut game_clock = crate::game_clock::GameClock::default();
        let mut logged_offset: Option<i64> = None;
        // WHY: keep companion reads outside the database lock and reuse the quiet-poll guard
        // for the notifier and recovery paths, which still run HUD maintenance.
        let mut scan_once = |historical,
                             changed: Option<&[PathBuf]>,
                             idle_poll: bool,
                             active_file: Option<&Path>|
         -> crate::error::CommandResult<(bool, Option<String>)> {
            if flag.load(Ordering::SeqCst) {
                return Ok((false, None));
            }
            let files = changed.map(|_| {
                journal::CompanionFiles::read(&directory, last_files.as_ref(), !idle_poll)
            });
            let mut db = live.lock().map_err(|_| "Database lock failed")?;
            if flag.load(Ordering::SeqCst) {
                return Ok((false, None));
            }
            let batch = match changed {
                Some([]) => journal::JournalBatch::default(),
                Some(paths) => {
                    journal::scan_changed_with_sample(&mut db, &directory, paths, active_file)?
                }
                None => journal::JournalBatch {
                    added: journal::scan(&mut db, &directory, historical)?,
                    live_stamp_ms: None,
                    header_changed: true,
                },
            };
            let added = batch.added;
            if changed.is_none() || added > 0 {
                hud_session = crate::hud_telemetry::Production::session_boundary(&db, &directory)?;
            }
            if batch.header_changed {
                crate::localization_desktop::observe_game_language(&app, &db, &directory, &flag);
            }
            let files = files.unwrap_or_else(|| {
                journal::CompanionFiles::read(&directory, last_files.as_ref(), true)
            });
            let files_changed = last_files.as_ref() != Some(&files);
            let wall_now = Utc::now();
            let previous_correction = game_clock.correction_ms();
            let stamp = if cfg!(windows) && !historical && changed.is_some() && hud_session > 0 {
                let status_stamp = if files_changed {
                    last_hud_status
                        .as_ref()
                        .and_then(|previous| files.advancing_status_stamp(previous))
                } else {
                    None
                };
                status_stamp
                    .max(batch.live_stamp_ms)
                    .filter(|stamp| *stamp >= hud_session)
            } else {
                None
            };
            game_clock.update(Instant::now(), wall_now.timestamp_millis(), stamp);
            if let Some(offset) = game_clock.estimate_ms() {
                if logged_offset.is_none_or(|last| offset.abs_diff(last) >= 5_000) {
                    tracing::info!(
                        offset_ms = offset,
                        "Measured PC clock offset from live game timestamps"
                    );
                    logged_offset = Some(offset);
                }
            }
            let correction = game_clock.correction_ms();
            let clock_changed = correction != previous_correction;
            let warning = game_clock.warning();
            if idle_poll && added == 0 && !clock_changed && !files_changed {
                return Ok((false, warning));
            }
            let game_now = wall_now - chrono::Duration::milliseconds(correction);
            let (snapshots, status) =
                journal::reconcile_read_companions(&mut db, &directory, &files, game_now)?;
            let status_changed = status.is_some() && status != last_hud_status;
            if status.is_some() || files.status_missing() {
                last_hud_status = status;
            }
            last_files = Some(files);
            let hud = app.state::<crate::tactical_hud_desktop::HudRuntime>();
            if !flag.load(Ordering::SeqCst)
                && (!idle_poll || added > 0 || snapshots || status_changed || clock_changed)
            {
                let speech = hud.observe(
                    &app,
                    crate::hud_telemetry::Poll {
                        db: &db,
                        directory: &directory,
                        status: last_hud_status.as_ref(),
                        session_ms: hud_session,
                        historical,
                        journal_changed: added > 0 || changed.is_none(),
                        clock_correction_ms: correction,
                    },
                );
                drop(db);
                if !speech.is_empty() && !flag.load(Ordering::SeqCst) {
                    crate::voice::hud_announcements(&app, speech);
                }
            }
            Ok((added > 0 || snapshots, warning))
        };
        if let Err(e) = scan_once(true, None, false, None) {
            connection(&app, Connection::error(e));
            return;
        }
        if flag.load(Ordering::SeqCst) {
            return;
        }
        let mut watching = Connection::new(ConnectionStatus::Watching)
            .in_directory(&directory)
            .synced_now();
        connection(&app, watching.clone());
        let mut watching_failed = false;
        use std::{sync::mpsc::RecvTimeoutError, time::Instant};
        let poll_interval = if cfg!(windows) {
            Duration::from_millis(250)
        } else {
            Duration::from_secs(1)
        };
        let mut recovery = Instant::now();
        let mut next_poll = recovery + poll_interval;
        let mut next_adaptive_tick = recovery + Duration::from_secs(1);
        let mut next_tail_refresh = recovery;
        let mut tail = Vec::new();
        while !flag.load(Ordering::SeqCst) {
            let event = receiver.recv_timeout(next_poll.saturating_duration_since(Instant::now()));
            if flag.load(Ordering::SeqCst) || matches!(event, Err(RecvTimeoutError::Disconnected)) {
                break;
            }
            let notified = event.is_ok();
            let mut paths = Vec::new();
            let mut full_scan = overflow.swap(false, Ordering::Relaxed)
                || recovery.elapsed() >= Duration::from_secs(30);
            if let Ok(first) = event {
                // WHY: coalesce one bounded channel's worth of notifications without starving the timer.
                std::thread::sleep(
                    Duration::from_millis(20)
                        .min(next_poll.saturating_duration_since(Instant::now())),
                );
                for event in std::iter::once(first).chain(receiver.try_iter().take(128)) {
                    match event {
                        Ok(event) => {
                            full_scan |= event.paths.is_empty() || event.paths.contains(&directory);
                            paths.extend(event.paths);
                        }
                        Err(_) => full_scan = true,
                    }
                }
            }
            let now = Instant::now();
            let poll_due = now >= next_poll;
            if poll_due {
                next_poll = now + poll_interval;
            }
            if now >= next_adaptive_tick {
                next_adaptive_tick = now + Duration::from_secs(1);
                // Quiet journals still need to expire activity evidence and defensive assistance.
                let speech = live
                    .lock()
                    .ok()
                    .filter(|_| !flag.load(Ordering::SeqCst))
                    .map(|db| {
                        app.state::<crate::tactical_hud_desktop::HudRuntime>()
                            .maintain_adaptive(&app, &db)
                    })
                    .unwrap_or_default();
                if !speech.is_empty() && !flag.load(Ordering::SeqCst) {
                    crate::voice::hud_announcements(&app, speech);
                }
            }
            let tail_due = cfg!(windows) && poll_due;
            if tail_due && now >= next_tail_refresh {
                // WHY: keep directory enumeration off three out of four quiet ticks. The notify
                // path imports new journal names immediately and requests an early refresh.
                next_tail_refresh = now + Duration::from_secs(1);
                match journal::active_journals(&directory) {
                    Ok(files) => tail = files,
                    Err(error) => {
                        tracing::warn!(%error, "Could not refresh the active journal paths")
                    }
                }
            }
            let new_journal = cfg!(windows)
                && paths.iter().any(|path| {
                    !tail.contains(path)
                        && path
                            .file_name()
                            .and_then(|name| name.to_str())
                            .is_some_and(|name| {
                                name.starts_with("Journal.") && name.ends_with(".log")
                            })
                });
            if new_journal {
                next_tail_refresh = now;
            }
            if tail_due && !full_scan {
                paths.extend(tail.iter().cloned());
            }
            if !full_scan && !notified && !tail_due {
                continue;
            }
            let active_file = tail.last().filter(|_| !new_journal).map(PathBuf::as_path);
            let result = scan_once(
                false,
                if full_scan { None } else { Some(&paths) },
                !full_scan && !notified,
                active_file,
            );
            if flag.load(Ordering::SeqCst) {
                break;
            }
            match result {
                Ok((synced, warning))
                    if watching_failed || synced || watching.message != warning =>
                {
                    if synced {
                        watching = watching.synced_now();
                    }
                    watching.message = warning;
                    connection(&app, watching.clone());
                    watching_failed = false;
                }
                Ok(_) => {}
                Err(e) => {
                    connection(&app, Connection::error(e).in_directory(&directory));
                    watching_failed = true;
                }
            }
            if full_scan {
                recovery = Instant::now();
            }
        }
    });
    Ok(())
}
#[tauri::command]
fn get_snapshot(app: tauri::AppHandle) -> crate::error::CommandResult<Value> {
    publish_main(&app);
    app.state::<Runtime>()
        .publication
        .lock()
        .map_err(|_| "Snapshot lock failed")?
        .snapshot()
        .ok_or_else(|| "Snapshot unavailable".into())
}
#[tauri::command]
fn detect_directory() -> Option<String> {
    journal::default_directory()
        .filter(|p| p.is_dir())
        .map(|p| p.to_string_lossy().into_owned())
}
#[tauri::command]
fn connect_journal(app: tauri::AppHandle, directory: String) -> crate::error::CommandResult<()> {
    connect(&app, PathBuf::from(directory))
}
#[tauri::command]
fn disconnect_journal(app: tauri::AppHandle) {
    let r = app.state::<Runtime>();
    r.stop();
    connection(&app, Connection::default());
}
/// The commander's explorer history, newest first (the Explorer History view).
#[tauri::command]
fn explorer_history(
    app: tauri::AppHandle,
    commander: String,
) -> crate::error::CommandResult<Vec<crate::explorer_records::Observation>> {
    let db = app.state::<Runtime>().state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    if !db.state.commanders.contains_key(&commander) {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::NotFound,
            Message::CommanderSelectRecorded,
        ));
    }
    Ok(db.explorer_history(&commander)?)
}
/// The module and material names the game wrote in the journals of one client language (`locale`, a FrameShift
/// locale id), so a voice answer names game things as the game does.
#[tauri::command]
async fn journal_learned_names(
    app: tauri::AppHandle,
    locale: String,
) -> crate::error::CommandResult<Vec<crate::journal_terminology::LearnedGameName>> {
    use crate::error::{AppError, ErrorCode};
    let Some(locale) = crate::localization::journal_term_locale(&locale) else {
        return Err(AppError::new(ErrorCode::InvalidInput, "Unknown locale"));
    };
    // WHY: a cache miss reads every naming event in the journal history; that waits on the database lock and the
    // disk, so it runs off the async runtime's threads.
    tauri::async_runtime::spawn_blocking(move || {
        let runtime = app.state::<Runtime>();
        let replay = runtime.simulated.load(Ordering::SeqCst);
        let db = if replay {
            runtime.replay.clone()
        } else {
            runtime.disk.clone()
        };
        let db = db.lock().map_err(|_| "Database lock failed")?;
        let mut cache = runtime
            .learned_names
            .lock()
            .map_err(|_| "Learned names lock failed")?;
        cache.read(&db, replay, locale).map_err(|error| {
            tracing::warn!(%error, "Could not read names learned from the journal");
            AppError::new(ErrorCode::Storage, "Could not read journal names")
        })
    })
    .await
    .map_err(|error| {
        tracing::error!(%error, "The journal names task failed");
        AppError::new(ErrorCode::Internal, "Could not read journal names")
    })?
}
#[tauri::command]
fn journal_game_terms(
    runtime: State<Runtime>,
    requested: Vec<crate::journal_terminology::JournalTermObservation>,
) -> crate::error::CommandResult<Vec<crate::journal_terminology::JournalGameTerm>> {
    use crate::{
        error::{AppError, ErrorCode},
        journal_terminology,
    };
    if requested.len() > journal_terminology::BATCH_LIMIT {
        return Err(AppError::new(
            ErrorCode::InvalidInput,
            "Too many journal observations",
        ));
    }
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    journal_terminology::read(&db, &requested).map_err(|error| {
        tracing::warn!(%error, "Could not read journal terminology evidence");
        AppError::new(
            ErrorCode::Storage,
            "Could not read journal terminology evidence",
        )
    })
}
#[tauri::command]
fn select_commander(app: tauri::AppHandle, id: String) -> crate::error::CommandResult<()> {
    let runtime = app.state::<Runtime>();
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    if !db.state.commanders.contains_key(&id) {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::NotFound,
            Message::CommanderNotFound,
        ));
    }
    // Selected display profile is separate from ingestion attribution.
    db.set_pref("selected_commander", &json!(id))?;
    drop(db);
    runtime
        .disk
        .lock()
        .map_err(|_| "Preferences lock failed")?
        .set_pref("surface_selected", &json!(id))?;
    crate::voice::sync_context(&app);
    crate::surface::publish(&app);
    crate::explorer_overlay::publish(&app);
    crate::carrier_overlay::publish(&app);
    crate::navigation_overlay::publish(&app);
    Ok(())
}
#[tauri::command]
fn get_preference(
    runtime: State<Runtime>,
    key: String,
) -> crate::error::CommandResult<Option<Value>> {
    (runtime
        .disk
        .lock()
        .map_err(|_| "Database lock failed")?
        .get_pref(&key))
    .map_err(crate::error::AppError::from)
}
#[tauri::command]
fn set_preference(
    app: tauri::AppHandle,
    runtime: State<Runtime>,
    key: String,
    value: Value,
) -> crate::error::CommandResult<()> {
    if key.len() > 100 || value.to_string().len() > 1_000_000 {
        return Err("Preference exceeds size limit".into());
    }
    if crate::db::is_backend_preference(&key) {
        return Err("This setting is managed by the app and cannot be changed here".into());
    }
    let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
    db.set_pref(&key, &value)?;
    if key == "tactical_hud_v1" {
        crate::tactical_hud_desktop::update_preferences(&app, &db, &value);
    }
    Ok(())
}
#[tauri::command]
fn set_explorer_workspace(
    app: tauri::AppHandle,
    runtime: State<Runtime>,
    scope: String,
    value: Value,
) -> crate::error::CommandResult<()> {
    let (mode, id) = scope.split_once(':').ok_or("Invalid Explorer scope")?;
    if !["live", "replay"].contains(&mode)
        || scope.len() > 150
        || value.to_string().len() > 5_000_000
    {
        return Err("Invalid Explorer preferences or size limit exceeded".into());
    }
    if (mode == "replay") != runtime.simulated.load(Ordering::SeqCst) {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::StateChanged,
            Message::ProfileChangedSavePlan,
        ));
    }
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    if !db.state.commanders.contains_key(id) && id != "unassigned" {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::NotFound,
            Message::CommanderNotFound,
        ));
    }
    drop(db);
    runtime
        .disk
        .lock()
        .map_err(|_| "Preferences lock failed")?
        .set_pref(&format!("explorer_workspace:{scope}"), &value)?;
    crate::explorer_overlay::publish(&app);
    Ok(())
}
#[tauri::command]
fn diagnostics(runtime: State<Runtime>) -> crate::error::CommandResult<crate::db::Diagnostics> {
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    Ok(crate::db::Diagnostics {
        database_path: runtime.database_path.clone(),
        events_processed: db.state.events_processed,
        errors: db.diagnostics()?,
        mode: if runtime.simulated.load(Ordering::SeqCst) {
            "Simulated"
        } else {
            "Local journals"
        }
        .into(),
    })
}
#[tauri::command]
fn export_backup(runtime: State<Runtime>, path: String) -> crate::error::CommandResult<()> {
    let target = PathBuf::from(path);
    if target.extension().and_then(|x| x.to_str()) != Some("sqlite") {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::InvalidInput,
            Message::BackupSqliteFile,
        ));
    }
    // Compare real locations, so `..` segments and links cannot slip a backup into a journal folder.
    if target.file_name().is_none() {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::InvalidInput,
            Message::BackupFileName,
        ));
    }
    let folder = match target.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent,
        _ => {
            return Err(crate::error::AppError::localized(
                crate::error::ErrorCode::InvalidInput,
                Message::BackupFolder,
            ))
        }
    };
    let folder = folder.canonicalize().map_err(|_| {
        crate::error::AppError::localized(
            crate::error::ErrorCode::NotFound,
            Message::BackupFolderMissing,
        )
    })?;
    let connected = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        db.get_pref("journal_directory")?
            .and_then(|v| v.as_str().map(PathBuf::from))
    };
    let journal_folders = [journal::default_directory(), connected]
        .into_iter()
        .flatten()
        .filter_map(|dir| dir.canonicalize().ok());
    for journals in journal_folders {
        if folder.starts_with(&journals) {
            return Err(crate::error::AppError::localized(
                crate::error::ErrorCode::Refused,
                Message::BackupJournalFolder,
            ));
        }
    }
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    (db.backup(&target)).map_err(crate::error::AppError::from)
}
#[tauri::command]
fn start_demo(app: tauri::AppHandle) -> crate::error::CommandResult<()> {
    let r = app.state::<Runtime>();
    r.stop();
    r.simulated.store(true, Ordering::SeqCst);
    let mut db = r.replay.lock().map_err(|_| "Database lock failed")?;
    // The replay goes through the same import as real journals, so its searchable indexes are built the same way.
    *db = crate::db::demo(None)?;
    drop(db);
    connection(
        &app,
        Connection::new(ConnectionStatus::Simulated).synced_now(),
    );
    Ok(())
}
#[tauri::command]
fn advance_demo(app: tauri::AppHandle) -> crate::error::CommandResult<()> {
    let r = app.state::<Runtime>();
    if !r.simulated.load(Ordering::SeqCst) {
        return Err("Replay controls are available only in simulated mode".into());
    }
    let mut db = r.replay.lock().map_err(|_| "Database lock failed")?;
    let mut next = db.state.clone();
    let stamp = Utc::now().to_rfc3339();
    next.apply(&json!({"event":"MaterialCollected","timestamp":stamp,"Name":"iron","Category":"Raw","Count":3}),"Simulated replay step",false);
    next.apply(&json!({"event":"FSDJump","timestamp":stamp,"StarSystem":if next.commanders["DEMO:Live"].system_name()==Some("Sol") {"Shinrarta Dezhra"} else {"Sol"},"StarPos":[0,0,0],"SystemSecurity":"$SYSTEM_SECURITY_high;","SystemAllegiance":"Independent"}),"Simulated replay step",false);
    next.apply(&json!({"event":"FSSSignalDiscovered","timestamp":stamp,"SignalName":"High Grade Emissions","USSType":"$USS_Type_VeryValuableSalvage;","TimeRemaining":900,"ThreatLevel":0}),"Simulated replay step",false);
    db.save_state(next)?;
    drop(db);
    publish(&app);
    Ok(())
}
fn exobiology_access(
    runtime: &Runtime,
    db: &Database,
    scope: &str,
    system: &str,
    address: &str,
) -> crate::error::CommandResult<()> {
    if runtime.simulated.load(Ordering::SeqCst) || !scope.starts_with("live:") {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::ReplayActive,
            Message::CanonnReplay,
        ));
    }
    if db.get_pref("exobiology_canonn_opt_in")? != Some(json!(true)) {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::ConsentRequired,
            Message::CanonnConsent,
        ));
    }
    let c = db
        .state
        .commanders
        .get(scope.trim_start_matches("live:"))
        .ok_or_else(|| {
            crate::error::AppError::localized(
                crate::error::ErrorCode::NotFound,
                Message::CommanderNotFound,
            )
        })?;
    if c.system_name()
        .is_none_or(|s| !s.eq_ignore_ascii_case(system))
        || (!address.is_empty() && c.explorer.current_system != address)
    {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::StateChanged,
            Message::CanonnSystemChanged,
        ));
    }
    let prefs = db
        .get_pref(&format!("explorer_workspace:{scope}"))?
        .unwrap_or(json!({}));
    if prefs["intelligence"]["enabled"] == false || prefs["intelligence"]["community"] == false {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::ConsentRequired,
            Message::CanonnCommunityDisabled,
        ));
    }
    Ok(())
}
#[tauri::command]
async fn query_exobiology(
    runtime: State<'_, Runtime>,
    scope: String,
    system: String,
    address: String,
    refresh: bool,
    cache_only: bool,
) -> crate::error::CommandResult<ProviderResult> {
    crate::exobiology_provider::source(&system, &address)?;
    let key = format!(
        "Canonn:exobiology:{}:{address}",
        system.trim().to_lowercase()
    );
    let cached = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        exobiology_access(&runtime, &db, &scope, &system, &address)?;
        provider_cache::read(&db, &key)?
    };
    let now = Utc::now();
    if cache_only
        || (!refresh
            && cached
                .as_ref()
                .is_some_and(|c| provider_cache::is_fresh(c, now)))
    {
        return cached
            .map(|c| {
                let stale = !provider_cache::is_fresh(&c, now);
                provider_cache::as_cached(
                    c,
                    stale.then(|| "Offline/automatic refresh disabled; stale Canonn cache".into()),
                )
            })
            .ok_or(crate::error::AppError::localized(
                crate::error::ErrorCode::Unavailable,
                Message::CanonnNoCache,
            ));
    }
    {
        // Canonn pacing is a "not before" time: 5 seconds after each request, or longer when Canonn asks for it.
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        let now = now.timestamp();
        let retry = db
            .get_pref("exobiology_canonn_retry_after")?
            .and_then(|v| v.as_i64())
            .unwrap_or(0);
        if now < retry {
            return cached
                .map(|c| {
                    provider_cache::as_cached(
                        c,
                        Some(format!(
                            "Canonn refresh throttled until {retry}; showing cached data"
                        )),
                    )
                })
                .ok_or(crate::error::AppError::localized(
                    crate::error::ErrorCode::Throttled,
                    Message::CanonnThrottled,
                ));
        }
        db.set_pref("exobiology_canonn_retry_after", &json!(now + 5))?;
    }
    let response = crate::exobiology_provider::fetch(&system, &address).await;
    let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
    exobiology_access(&runtime, &db, &scope, &system, &address)?;
    match response {
        Ok(result) => {
            provider_cache::store(&db, &key, &result)?;
            Ok(result)
        }
        Err(error) => {
            if let Some(seconds) = error.retry_after {
                db.set_pref(
                    "exobiology_canonn_retry_after",
                    &json!(Utc::now().timestamp() + seconds),
                )?;
            }
            cached
                .map(|c| {
                    provider_cache::as_cached(
                        c,
                        Some(format!("{}; showing stale community cache", error.message)),
                    )
                })
                .ok_or_else(|| error.into_error(crate::error::ErrorCode::Unavailable))
        }
    }
}
#[tauri::command]
fn clear_exobiology_cache(runtime: State<Runtime>) -> crate::error::CommandResult<()> {
    runtime
        .disk
        .lock()
        .map_err(|_| "Database lock failed")?
        .connection
        .execute(
            "DELETE FROM external_cache WHERE provider='Canonn' AND key LIKE 'Canonn:exobiology:%'",
            [],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}
#[tauri::command]
async fn query_route_systems(
    runtime: State<'_, Runtime>,
    systems: Vec<String>,
    cache_only: bool,
) -> crate::error::CommandResult<ProviderResult> {
    let systems = crate::route_knowledge::names(&systems)?;
    let key = format!(
        "EDSM:route:{}",
        serde_json::to_string(&systems).map_err(|e| e.to_string())?
    );
    let allowed = |db: &Database| -> crate::error::CommandResult<()> {
        if runtime.simulated.load(Ordering::SeqCst) {
            return Err(crate::error::AppError::localized(
                crate::error::ErrorCode::ReplayActive,
                Message::EdsmRouteReplay,
            ));
        }
        if db.get_pref("external_opt_in")? != Some(json!(true)) {
            return Err(crate::error::AppError::localized(
                crate::error::ErrorCode::ConsentRequired,
                Message::EdsmConsent,
            ));
        }
        Ok(())
    };
    let cached = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        allowed(&db)?;
        let cached = provider_cache::read(&db, &key)?;
        if let Some(report) = cached
            .clone()
            .filter(|c| provider_cache::is_fresh(c, Utc::now()))
        {
            return Ok(provider_cache::as_cached(report, None));
        }
        if cache_only {
            return Err(crate::error::AppError::localized(
                crate::error::ErrorCode::Unavailable,
                Message::EdsmRouteNoCache,
            ));
        }
        if !provider_cache::try_start(&db, "route_edsm_last_request", THROTTLE, Utc::now())? {
            return cached
                .map(|c| {
                    provider_cache::as_cached(
                        c,
                        Some("EDSM route checks are throttled; showing the last report".into()),
                    )
                })
                .ok_or(crate::error::AppError::localized(
                    crate::error::ErrorCode::Throttled,
                    Message::EdsmRouteThrottled,
                ));
        }
        cached
    };
    let response = crate::route_knowledge::fetch(&systems).await;
    let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
    allowed(&db)?;
    match response {
        Ok(result) => {
            provider_cache::store(&db, &key, &result)?;
            Ok(result)
        }
        Err(error) => cached
            .map(|c| {
                let warning = format!(
                    "{error}. Showing the last report; retrieved {}",
                    c.retrieved_at
                );
                provider_cache::as_cached(c, Some(warning))
            })
            .ok_or(crate::error::AppError {
                code: crate::error::ErrorCode::Unavailable,
                ..error
            }),
    }
}
#[tauri::command]
async fn query_galaxy(
    runtime: State<'_, Runtime>,
    kind: String,
    system: String,
    refresh: bool,
    radius: Option<u32>,
) -> crate::error::CommandResult<ProviderResult> {
    providers::endpoint(&kind)?;
    let radius = providers::radius(radius)?;
    let system = system.trim().to_string();
    let key = format!("EDSM:{kind}:{system}:{radius}");
    let allowed = |db: &Database| -> crate::error::CommandResult<()> {
        if runtime.simulated.load(Ordering::SeqCst) {
            return Err(crate::error::AppError::localized(
                crate::error::ErrorCode::ReplayActive,
                Message::EdsmGalaxyReplay,
            ));
        }
        if db.get_pref("external_opt_in")? != Some(json!(true)) {
            return Err(crate::error::AppError::localized(
                crate::error::ErrorCode::ConsentRequired,
                Message::EdsmConsentSystemName,
            ));
        }
        Ok(())
    };
    let cached = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        allowed(&db)?;
        let cached = provider_cache::read(&db, &key)?;
        if !refresh {
            if let Some(c) = cached
                .clone()
                .filter(|c| provider_cache::is_fresh(c, Utc::now()))
            {
                return Ok(provider_cache::as_cached(c, None));
            }
        }
        let throttle_key = format!("provider_last_request:{kind}:{system}");
        if !provider_cache::try_start(&db, &throttle_key, THROTTLE, Utc::now())? {
            return cached
                .map(|c| {
                    provider_cache::as_cached(
                        c,
                        Some("Refresh throttled; showing cached community data.".into()),
                    )
                })
                .ok_or(crate::error::AppError::localized(
                    crate::error::ErrorCode::Throttled,
                    Message::EdsmThrottled,
                ));
        }
        cached
    };
    let response = providers::edsm(&kind, &system, radius).await;
    let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
    allowed(&db).map_err(|_| {
        crate::error::AppError::localized(
            crate::error::ErrorCode::StateChanged,
            Message::EdsmStateChanged,
        )
    })?;
    match response {
        Ok(result) => {
            provider_cache::store(&db, &key, &result)?;
            Ok(result)
        }
        Err(error) => cached
            .map(|c| {
                let warning = format!("{error} Showing stale cache; retrieved {}", c.retrieved_at);
                provider_cache::as_cached(c, Some(warning))
            })
            .ok_or(crate::error::AppError {
                code: crate::error::ErrorCode::Unavailable,
                ..error
            }),
    }
}
#[tauri::command]
async fn query_markets(
    runtime: State<'_, Runtime>,
    search: crate::markets::MarketSearch,
    refresh: bool,
) -> crate::error::CommandResult<ProviderResult> {
    crate::markets::validate(&search)?;
    if runtime.simulated.load(Ordering::SeqCst) {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::ReplayActive,
            Message::MarketsReplay,
        ));
    }
    let key = format!(
        "Markets:{}",
        serde_json::to_string(&search).map_err(|e| e.to_string())?
    );
    let consent = |provider: &str| {
        if provider == "Spansh" {
            "spansh_opt_in"
        } else {
            "eddata_opt_in"
        }
    };
    // Consent and replay are checked again after every await, because either can change during a request.
    let allowed = |db: &Database, provider: &str| -> Result<bool> {
        Ok(!runtime.simulated.load(Ordering::SeqCst)
            && db.get_pref(consent(provider))? == Some(json!(true)))
    };
    let (cached, providers) = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        let cached = provider_cache::read(&db, &key)?;
        let cached = match cached {
            Some(c) if allowed(&db, &c.provider)? => Some(c),
            _ => None,
        };
        if !refresh {
            if let Some(c) = cached
                .clone()
                .filter(|c| provider_cache::is_fresh(c, Utc::now()))
            {
                return Ok(provider_cache::as_cached(c, None));
            }
        }
        let requested: &[&str] = if search.provider == "Spansh" || search.provider == "EDData" {
            &[search.provider.as_str()]
        } else {
            &["Spansh", "EDData"]
        };
        let mut providers = Vec::new();
        for provider in requested {
            if allowed(&db, provider)? {
                providers.push(provider.to_string());
            }
        }
        if providers.is_empty() {
            return Err(crate::error::AppError::localized(
                crate::error::ErrorCode::ConsentRequired,
                Message::MarketsConsent,
            ));
        }
        if !provider_cache::try_start(&db, "market_last_request", THROTTLE, Utc::now())? {
            return cached
                .map(|c| {
                    provider_cache::as_cached(
                        c,
                        Some("Market refresh throttled; cached observations shown".into()),
                    )
                })
                .ok_or(crate::error::AppError::localized(
                    crate::error::ErrorCode::Throttled,
                    Message::MarketsThrottled,
                ));
        }
        (cached, providers)
    };
    let mut errors = Vec::new();
    for provider in providers {
        {
            let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
            if !allowed(&db, &provider)? {
                return Err(crate::error::AppError::localized(
                    crate::error::ErrorCode::StateChanged,
                    Message::MarketsStateChangedFallback,
                ));
            }
        }
        match crate::markets::fetch(&search, &provider).await {
            Ok(mut result) => {
                if !errors.is_empty() {
                    result.warning = Some(format!(
                        "{}; fallback to {provider}. {}",
                        errors.join("; "),
                        result.warning.unwrap_or_default()
                    ));
                }
                let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
                if !allowed(&db, &provider)? {
                    return Err(crate::error::AppError::localized(
                        crate::error::ErrorCode::StateChanged,
                        Message::MarketsStateChanged,
                    ));
                }
                provider_cache::store(&db, &key, &result)?;
                return Ok(result);
            }
            Err(e) => errors.push(e),
        }
    }
    let Some(c) = cached else {
        return Err(crate::error::AppError::new(
            crate::error::ErrorCode::Unavailable,
            errors.join("; "),
        ));
    };
    let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
    if !allowed(&db, &c.provider)? {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::StateChanged,
            Message::MarketsStateChanged,
        ));
    }
    let warning = format!(
        "{}; stale cache shown. Observation times are unchanged.",
        errors.join("; ")
    );
    Ok(provider_cache::as_cached(c, Some(warning)))
}
#[tauri::command]
async fn query_spansh(
    runtime: State<'_, Runtime>,
    search: providers::NearbySearch,
    refresh: bool,
) -> crate::error::CommandResult<ProviderResult> {
    providers::spansh_payload(&search)?;
    let key = format!(
        "Spansh:{}",
        serde_json::to_string(&search).map_err(|e| e.to_string())?
    );
    let allowed = |db: &Database| -> crate::error::CommandResult<()> {
        if runtime.simulated.load(Ordering::SeqCst) {
            return Err(crate::error::AppError::localized(
                crate::error::ErrorCode::ReplayActive,
                Message::SearchReplay,
            ));
        }
        if db.get_pref("spansh_opt_in")? != Some(json!(true)) {
            return Err(crate::error::AppError::localized(
                crate::error::ErrorCode::ConsentRequired,
                Message::SearchConsent,
            ));
        }
        Ok(())
    };
    let cached = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        allowed(&db)?;
        provider_cache::read(&db, &key)?
    };
    if !refresh {
        if let Some(c) = cached
            .clone()
            .filter(|c| provider_cache::is_fresh(c, Utc::now()))
        {
            return Ok(provider_cache::as_cached(c, None));
        }
    }
    // Pacing and back-off are shared with every other Spansh request in spansh_gate.
    let response = providers::spansh(&search).await;
    let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
    allowed(&db).map_err(|_| {
        crate::error::AppError::localized(
            crate::error::ErrorCode::StateChanged,
            Message::SearchStateChanged,
        )
    })?;
    match response {
        Ok(result) => {
            provider_cache::store(&db, &key, &result)?;
            Ok(result)
        }
        Err(error) => cached
            .map(|c| {
                let warning = format!("{error}. Stale cache shown; retrieved {}", c.retrieved_at);
                provider_cache::as_cached(c, Some(warning))
            })
            .ok_or(crate::error::AppError {
                code: crate::error::ErrorCode::Unavailable,
                ..error
            }),
    }
}
#[tauri::command]
fn save_build(runtime: State<Runtime>, build: Value) -> crate::error::CommandResult<()> {
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    let owner = build["commanderId"]
        .as_str()
        .unwrap_or(db.state.active.as_deref().unwrap_or("local"));
    (db.save_build(&build, owner)).map_err(crate::error::AppError::from)
}
#[tauri::command]
fn delete_build(
    runtime: State<Runtime>,
    id: String,
    commander_id: String,
) -> crate::error::CommandResult<()> {
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    (db.delete_build(&id, &commander_id)).map_err(crate::error::AppError::from)
}
#[tauri::command]
fn list_builds(
    runtime: State<Runtime>,
    commander_id: Option<String>,
) -> crate::error::CommandResult<Vec<Value>> {
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    let mut stmt = db
        .connection
        .prepare("SELECT data FROM saved_builds WHERE commander=? OR commander='local' ORDER BY updated DESC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(
            [commander_id
                .as_deref()
                .or(db.state.active.as_deref())
                .unwrap_or("local")],
            |r| r.get::<_, String>(0),
        )
        .map_err(|e| e.to_string())?;
    let builds: Result<Vec<Value>> = rows
        .map(|s| {
            s.map_err(|e| e.to_string())
                .and_then(|s| serde_json::from_str(&s).map_err(|e| e.to_string()))
        })
        .collect();
    Ok(builds?)
}
#[tauri::command]
fn set_api_key(key: String) -> crate::error::CommandResult<()> {
    ai::save_key(&key)
}
#[tauri::command]
fn api_key_configured() -> bool {
    ai::configured()
}
#[tauri::command]
async fn ask_ai(
    runtime: State<'_, Runtime>,
    question: String,
    model: String,
    commander_id: String,
) -> crate::error::CommandResult<Value> {
    let commander = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        if db.get_pref("ai_opt_in")? != Some(json!(true)) {
            return Err(crate::error::AppError::localized(
                crate::error::ErrorCode::ConsentRequired,
                Message::AiConsent,
            ));
        }
        drop(db);
        let active = runtime.state_db();
        let db = active.lock().map_err(|_| "Database lock failed")?;
        db.state
            .commanders
            .get(&commander_id)
            .cloned()
            .ok_or_else(|| {
                crate::error::AppError::localized(
                    crate::error::ErrorCode::NotFound,
                    Message::CommanderSelectImported,
                )
            })?
    };
    let (builds, reports) = {
        let active = runtime.state_db();
        let db = active.lock().map_err(|_| "Database lock failed")?;
        let mut statement=db.connection.prepare("SELECT data FROM saved_builds WHERE commander=? OR commander='local' ORDER BY updated DESC LIMIT 10").map_err(|e|e.to_string())?;
        let rows = statement
            .query_map([&commander_id], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())?;
        let builds: Vec<Value> = rows
            .filter_map(|r| r.ok().and_then(|s| serde_json::from_str(&s).ok()))
            .collect();
        drop(statement);
        drop(db);
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        let edsm = db.get_pref("external_opt_in")? == Some(json!(true));
        let spansh = db.get_pref("spansh_opt_in")? == Some(json!(true));
        let eddata = db.get_pref("eddata_opt_in")? == Some(json!(true));
        let mut statement = db
            .connection
            .prepare("SELECT provider,data FROM external_cache ORDER BY retrieved DESC LIMIT 30")
            .map_err(|e| e.to_string())?;
        let rows = statement
            .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
            .map_err(|e| e.to_string())?;
        let reports: Vec<Value> = rows
            .filter_map(|r| r.ok())
            .filter(|(p, _)| {
                !runtime.simulated.load(Ordering::SeqCst)
                    && ((p == "EDSM" && edsm)
                        || (p == "Spansh" && spansh)
                        || (p == "EDData" && eddata))
            })
            .filter_map(|(_, s)| serde_json::from_str::<ProviderResult>(&s).ok())
            .take(6)
            .map(|mut r| {
                r.classification = crate::state::Classification::Cached;
                if let Some(rows) = r.data["results"].as_array_mut() {
                    rows.truncate(10);
                }
                json!(r)
            })
            .collect();
        (builds, reports)
    };
    ai::ask(question, model, commander, builds, reports).await
}
#[tauri::command]
fn get_build_info(app: tauri::AppHandle) -> Value {
    json!({
        "version": app.package_info().version.to_string(),
        "identifier": app.config().identifier,
        "preview": cfg!(feature = "preview"),
        "updatesEnabled": !cfg!(feature = "preview"),
        "defaultDataDirectory": app.path().app_data_dir().ok(),
        "webviewDataDirectory": app.path().app_local_data_dir().ok()
    })
}

pub fn run() {
    let builder = tauri::Builder::default()
        .manage(crate::navigation_desktop::Lookups::default())
        .plugin(tauri_plugin_dialog::init());
    #[cfg(not(feature = "preview"))]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    builder
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    // Hidden companion windows would otherwise keep the process alive.
                    api.prevent_close();
                    window.app_handle().exit(0);
                }
            }
        })
        .setup(|app| {
            if let Ok(directory) = app.path().app_log_dir() {
                if let Some(guard) = crate::logging::init(&directory) {
                    app.manage(guard);
                }
            }
            crate::credentials::migrate_legacy_preview_ai_key();
            if cfg!(feature = "preview")
                && ![
                    "com.frameshift.command.engineering-preview",
                    "com.frameshift.command.materials-preview",
                    "com.frameshift.command.console-preview",
                    "com.frameshift.command.trading-preview",
                    "com.frameshift.command.mining-preview",
                    "com.frameshift.command.ships-preview",
                    "com.frameshift.command.system-preview",
                    "com.frameshift.command.powerplay-preview",
                    "com.frameshift.command.explorer-preview",
                    "com.frameshift.command.preview",
                ]
                .contains(&app.config().identifier.as_str())
            {
                return Err(std::io::Error::other(
                    "Preview requires its isolated application identifier",
                )
                .into());
            }
            let override_key = if cfg!(feature = "preview") {
                "FRAMESHIFT_PREVIEW_DATA_DIR"
            } else {
                "FRAMESHIFT_DATA_DIR"
            };
            let dir = std::env::var_os(override_key)
                .map(PathBuf::from)
                .unwrap_or(app.path().app_data_dir()?);
            // Window config uses client dimensions. Start the preview at a 1080×960 outer
            // window, including the native title bar, for the primary half-monitor layout.
            #[cfg(feature = "preview")]
            if let Some(window) = app.get_webview_window("main") {
                if let (Ok(outer), Ok(inner)) = (window.outer_size(), window.inner_size()) {
                    let target_width = 1080_u32;
                    let width =
                        target_width.saturating_sub(outer.width.saturating_sub(inner.width));
                    let height = 960_u32.saturating_sub(outer.height.saturating_sub(inner.height));
                    window.set_size(tauri::PhysicalSize::new(width, height))?;
                }
            }
            std::fs::create_dir_all(&dir)?;
            let database_path = dir.join("frameshift.sqlite");
            let fresh_database = !database_path.exists();
            let database = Database::open(&database_path).map_err(std::io::Error::other)?;
            let saved = database
                .get_pref("journal_directory")
                .map_err(std::io::Error::other)?
                .and_then(|v| v.as_str().map(PathBuf::from));
            app.manage(crate::localization_desktop::initial(
                &database,
                fresh_database,
                saved.as_deref(),
            ));
            app.manage(Runtime {
                disk: Arc::new(Mutex::new(database)),
                replay: Arc::new(Mutex::new(
                    Database::memory().map_err(std::io::Error::other)?,
                )),
                simulated: AtomicBool::new(false),
                stop: Mutex::new(None),
                status: Mutex::new(Connection::default()),
                database_path,
                publication: Mutex::new(Default::default()),
                learned_names: Mutex::new(Default::default()),
            });
            #[cfg(windows)]
            if let Some(window) = app.get_webview_window("main") {
                crate::renderer_recovery::install(&window).map_err(std::io::Error::other)?;
            }
            crate::tactical_hud_desktop::initialize(app.handle());
            crate::explorer_overlay::initialize(app.handle()).map_err(std::io::Error::other)?;
            crate::carrier_overlay::initialize(app.handle()).map_err(std::io::Error::other)?;
            crate::navigation_overlay::initialize(app.handle()).map_err(std::io::Error::other)?;
            crate::voice::initialize(app.handle()).map_err(std::io::Error::other)?;
            if let Some(path) = saved.filter(|p| p.is_dir()) {
                if let Err(e) = connect(app.handle(), path) {
                    connection(app.handle(), Connection::error(e));
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            crate::tactical_hud_desktop::tactical_hud_sync,
            crate::tactical_hud_desktop::tactical_hud_status,
            crate::tactical_hud_desktop::tactical_hud_action,
            crate::tactical_hud_desktop::tactical_hud_production,
            crate::tactical_hud_desktop::tactical_hud_adaptive_override,
            crate::tactical_hud_desktop::tactical_hud_adaptive_replay,
            crate::tactical_hud_desktop::tactical_hud_combat,
            crate::tactical_hud_desktop::tactical_hud_combat_control,
            crate::tactical_hud_desktop::tactical_hud_mining,
            crate::tactical_hud_desktop::tactical_hud_mining_replay,
            crate::tactical_hud_desktop::tactical_hud_mining_control,
            crate::tactical_hud_desktop::tactical_hud_exobiology,
            crate::tactical_hud_desktop::tactical_hud_exobiology_control,
            crate::tactical_hud_desktop::tactical_hud_exobiology_replay,
            crate::tactical_hud_desktop::tactical_hud_capabilities,
            crate::tactical_hud_desktop::tactical_hud_export,
            crate::tactical_hud_desktop::tactical_hud_notice,
            crate::tactical_hud_desktop::tactical_hud_replay,
            crate::operations_desktop::operations_control,
            crate::navigation_desktop::navigation_action,
            crate::navigation_desktop::navigation_open_planner,
            crate::navigation_desktop::navigation_lookup,
            crate::navigation_desktop::navigation_cancel_lookup,
            crate::navigation_overlay::get_navigation_overlay,
            crate::navigation_overlay::configure_navigation_overlay,
            crate::navigation_overlay::navigation_overlay_action,
            crate::carrier_overlay::get_carrier_state,
            crate::carrier_overlay::configure_carrier_overlay,
            crate::carrier_overlay::carrier_overlay_action,
            crate::voice::voice_status,
            crate::voice::voice_configure,
            crate::voice::voice_enqueue,
            crate::voice::voice_stop,
            crate::voice::voice_refresh,
            crate::voice::voice_test,
            crate::voice::voice_sample,
            crate::voice::voice_elite_intel_ready,
            crate::voice::voice_elite_intel_finished,
            crate::voice_library_desktop::voice_library_status,
            crate::voice_library_desktop::voice_library_install,
            crate::voice_library_desktop::voice_library_cancel,
            crate::voice_library_desktop::voice_library_configure,
            crate::voice_library_desktop::voice_library_maintain,
            crate::powerplay_intelligence_desktop::query_powerplay_intelligence,
            crate::powerplay_intelligence_desktop::powerplay_key_configured,
            crate::powerplay_intelligence_desktop::set_powerplay_key,
            crate::powerplay_intelligence_desktop::clear_powerplay_cache,
            crate::powerplay_desktop::powerplay_history,
            explorer_history,
            crate::powerplay_desktop::set_powerplay_workspace,
            crate::explorer_overlay::notification_overlay_status,
            crate::explorer_overlay::notification_overlay_present,
            crate::explorer_overlay::notification_overlay_ready,
            crate::explorer_overlay::notification_sound,
            crate::surface::get_surface_state,
            crate::surface::set_exobiology_target,
            crate::surface::set_surface_target,
            crate::surface::surface_window,
            crate::surface::set_surface_settings,
            get_build_info,
            get_snapshot,
            detect_directory,
            connect_journal,
            disconnect_journal,
            select_commander,
            get_preference,
            set_preference,
            journal_game_terms,
            journal_learned_names,
            crate::localization_desktop::get_localization,
            crate::localization_desktop::set_localization,
            set_explorer_workspace,
            diagnostics,
            export_backup,
            start_demo,
            advance_demo,
            query_galaxy,
            query_route_systems,
            query_exobiology,
            clear_exobiology_cache,
            query_spansh,
            query_markets,
            save_build,
            delete_build,
            list_builds,
            set_api_key,
            api_key_configured,
            ask_ai
        ])
        .build(tauri::generate_context!())
        .expect(
            "FrameShift Command failed to initialize. See database recovery guidance in README.",
        )
        .run(|app, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                if let Some(runtime) = app.try_state::<Runtime>() {
                    runtime.stop();
                }
                crate::tactical_hud_desktop::shutdown(app);
                crate::voice::shutdown(app);
            }
        });
}

#[cfg(test)]
mod command_names {
    /// The commands registered in `generate_handler!` above, read from this file's source.
    fn registered() -> Vec<String> {
        let source = include_str!("desktop.rs");
        let start =
            source.find("generate_handler![").expect("handler list") + "generate_handler![".len();
        let end = start + source[start..].find(']').expect("end of handler list");
        source[start..end]
            .split(',')
            .map(|path| {
                path.trim()
                    .rsplit("::")
                    .next()
                    .unwrap_or_default()
                    .to_string()
            })
            .filter(|name| !name.is_empty())
            .collect()
    }

    /// Writes the registered command names for TypeScript next to the ts-rs types, so the front end can only call
    /// commands that exist. CI fails when the committed file is stale.
    #[test]
    fn export_command_names() {
        let mut names = registered();
        names.sort();
        assert!(names.len() > 50, "found {} commands", names.len());
        let list = names
            .iter()
            .map(|name| format!("  '{name}',\n"))
            .collect::<String>();
        let file = format!(
            "// Generated from the commands registered in src-tauri/src/desktop.rs. Do not edit this file manually.\n\
             export const commandNames = [\n{list}] as const;\nexport type CommandName = (typeof commandNames)[number];\n"
        );
        let dir = std::path::Path::new(env!("TS_RS_EXPORT_DIR"));
        std::fs::create_dir_all(dir).unwrap();
        std::fs::write(dir.join("commands.ts"), file).unwrap();
    }
}
