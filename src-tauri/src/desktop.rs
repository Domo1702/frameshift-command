use crate::localization::LocalizedMessage as Message;
use crate::{
    ai,
    db::{explorer_history as history, Database, Result},
    desktop_startup::{Commands, Preferences, Startup, StartupPhase},
    journal,
    journal_scheduler::{
        ArchiveControl, ArchivePhase, ArchiveProgress, JournalSettings, JournalSettingsChange,
        Scheduler,
    },
    journal_worker::JournalWorker,
    provider_cache,
    providers::{self, ProviderResult},
};
use chrono::Utc;
use notify::{RecursiveMode, Watcher};
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicU32, AtomicUsize, Ordering},
        Arc, Mutex,
    },
    time::{Duration, Instant},
};
use tauri::{Emitter, Manager, State};
/// Minimum gap between two requests to the same outside service (provider_cache::try_start).
const THROTTLE: Duration = Duration::from_secs(2);
const SNAPSHOT_CHUNK_BYTES: usize = 64 * 1024;
const ARCHIVE_PUBLISH_INTERVAL: Duration = Duration::from_millis(350);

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
    pub status: Mutex<Connection>,
    pub database_path: PathBuf,
    pub publication: Mutex<crate::snapshot_stream::SnapshotStream>,
    /// Names learned from the journal, per locale, for Elite Intel's answers.
    pub learned_names: Mutex<crate::journal_terminology::LearnedNames>,
    archive_control: Mutex<ArchiveControl>,
    /// The serialized snapshot that chunked reads are served from, with its revision.
    snapshot_transfer: Mutex<Option<(u64, String)>>,
}
impl Runtime {
    pub(crate) fn new(database: Database, database_path: PathBuf) -> Result<Self> {
        let archive_settings = database
            .get_pref(crate::journal_scheduler::PREF)?
            .and_then(|value| serde_json::from_value(value).ok())
            .unwrap_or_default();
        Ok(Self {
            disk: Arc::new(Mutex::new(database)),
            replay: Arc::new(Mutex::new(Database::memory()?)),
            simulated: AtomicBool::new(false),
            status: Mutex::new(Connection::default()),
            database_path,
            publication: Mutex::new(Default::default()),
            learned_names: Mutex::new(Default::default()),
            archive_control: Mutex::new(ArchiveControl {
                settings: archive_settings,
                ..ArchiveControl::default()
            }),
            snapshot_transfer: Mutex::new(None),
        })
    }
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
        Ok((state, self.published_connection()?))
    }
    fn published_connection(&self) -> Result<Value> {
        serde_json::to_value(&*self.status.lock().map_err(|_| "Status lock failed")?)
            .map_err(|e| e.to_string())
    }
}
use crate::flight_recorder::trace::{self, Fact, Job};

fn publish_main(app: &tauri::AppHandle) {
    let runtime = app.state::<Runtime>();
    // Serialize comparison. The receiver can recover if two sends race after the lock is released.
    let Ok(mut stream) = runtime.publication.lock() else {
        trace::direct(app, Fact::Job(Job::PublishFailed), None);
        tracing::error!("Snapshot publication lock is poisoned; the main window will not update");
        return;
    };
    // WHY: the snapshot also carries the connection status, so a failure here cannot be shown on screen; the log
    // is the only place it can surface.
    let (state, connection) = match runtime.published_parts() {
        Ok(parts) => parts,
        Err(error) => {
            trace::direct(app, Fact::Job(Job::PublishFailed), None);
            tracing::error!(%error, "Could not build the commander snapshot");
            return;
        }
    };
    let demo = runtime.simulated.load(Ordering::SeqCst);
    let frame = stream.publish(&state, demo, connection);
    let revision = stream.revision;
    drop(stream);
    send_to_main(app, frame, revision);
}

/// Publishes import progress to the main window.
/// WHY: this runs on the import thread every `ARCHIVE_PUBLISH_INTERVAL`. Publishing the whole state here left a large
/// history almost no time to import. The state itself is published when a live batch or the projection cutover changes it.
fn publish_archive_progress(app: &tauri::AppHandle) {
    let runtime = app.state::<Runtime>();
    let Ok(mut stream) = runtime.publication.lock() else {
        trace::direct(app, Fact::Job(Job::PublishFailed), None);
        tracing::error!("Snapshot publication lock is poisoned; import progress will not update");
        return;
    };
    if stream.current.is_none() {
        drop(stream);
        publish_main(app);
        return;
    }
    let connection = match runtime.published_connection() {
        Ok(connection) => connection,
        Err(error) => {
            trace::direct(app, Fact::Job(Job::PublishFailed), None);
            tracing::error!(%error, "Could not publish the import progress");
            return;
        }
    };
    let frame = stream.publish_connection(connection);
    let revision = stream.revision;
    drop(stream);
    send_to_main(app, frame, revision);
}

fn send_to_main(app: &tauri::AppHandle, frame: Option<Value>, revision: u64) {
    if let Some(frame) = frame {
        // A large change is a revision notice. The main window fetches it in bounded chunks.
        let frame =
            if serde_json::to_string(&frame).is_ok_and(|json| json.len() <= SNAPSHOT_CHUNK_BYTES) {
                frame
            } else {
                json!({ "revision": revision })
            };
        let patch = frame.get("patch").is_some();
        let base = frame.get("base_revision").and_then(Value::as_u64);
        let fetch_required = !patch && frame.get("snapshot").is_none();
        let sent = app.emit_to("main", "commander-state", frame);
        trace::direct(
            app,
            Fact::Snapshot {
                published: sent.is_ok(),
                patch,
                base,
                fetch_required,
            },
            Some(revision),
        );
        if let Err(error) = sent {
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
#[derive(Clone, Debug, Default, PartialEq, Serialize, ts_rs::TS)]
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
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub live_idle: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub archive: Option<ArchiveProgress>,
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
    journal_connection(app, value, &AtomicBool::new(false));
}

fn journal_connection(app: &tauri::AppHandle, value: Connection, cancelled: &AtomicBool) {
    let runtime = app.state::<Runtime>();
    let Ok(mut status) = runtime.status.lock() else {
        return;
    };
    if cancelled.load(Ordering::Acquire) {
        return;
    }
    *status = value.clone();
    drop(status);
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
    publish(app);
}
fn run_journal(app: &tauri::AppHandle, directory: PathBuf, flag: &AtomicBool) {
    trace::attach(app.state::<crate::flight_recorder::Recorder>().producer());
    trace::record(Fact::Job(Job::Started));
    let mut backoff = Duration::from_secs(1);
    while !flag.load(Ordering::Acquire) {
        match watch_journal(app, &directory, flag) {
            Ok(()) => break,
            Err(error) => {
                journal_connection(app, Connection::error(error).in_directory(&directory), flag);
                trace::record(Fact::Job(Job::Retry));
                wait_for_journal_retry(flag, backoff);
                backoff = (backoff * 2).min(Duration::from_secs(30));
            }
        }
    }
    trace::parent(None);
    trace::record(Fact::Job(if flag.load(Ordering::Acquire) {
        Job::Cancelled
    } else {
        Job::Stopped
    }));
}

fn wait_for_journal_retry(flag: &AtomicBool, delay: Duration) {
    let deadline = Instant::now() + delay;
    while !flag.load(Ordering::Acquire) && Instant::now() < deadline {
        std::thread::sleep(
            Duration::from_millis(100).min(deadline.saturating_duration_since(Instant::now())),
        );
    }
}

fn watch_journal(
    app: &tauri::AppHandle,
    requested: &Path,
    flag: &AtomicBool,
) -> crate::error::CommandResult<()> {
    let cancelled = || flag.load(Ordering::Acquire);
    if cancelled() {
        return Ok(());
    }
    journal_connection(
        app,
        Connection::new(ConnectionStatus::Importing).in_directory(requested),
        flag,
    );
    let directory = requested.canonicalize().map_err(|_| {
        crate::error::AppError::localized(
            crate::error::ErrorCode::InvalidInput,
            Message::JournalChooseDirectory,
        )
    })?;
    std::fs::read_dir(&directory).map_err(|_| "The journal directory cannot be read")?;
    if cancelled() {
        return Ok(());
    }
    let runtime = app.state::<Runtime>();
    let live = &runtime.disk;
    let (sender, receiver) = std::sync::mpsc::sync_channel(128);
    let overflow = Arc::new(AtomicBool::new(false));
    let missed = overflow.clone();
    let depth = Arc::new(AtomicUsize::new(0));
    let sender_depth = depth.clone();
    let dropped = Arc::new(AtomicU32::new(0));
    let sender_dropped = dropped.clone();
    let notify_sender = sender.clone();
    let watcher = notify::recommended_watcher(move |event: notify::Result<notify::Event>| {
        if matches!(&event, Ok(event) if matches!(event.kind, notify::EventKind::Access(_))) {
            return;
        }
        sender_depth.fetch_add(1, Ordering::Relaxed);
        if notify_sender.try_send(event).is_err() {
            sender_depth.fetch_sub(1, Ordering::Relaxed);
            sender_dropped.fetch_add(1, Ordering::Relaxed);
            missed.store(true, Ordering::Release);
        }
    })
    .and_then(|mut watcher| {
        watcher.watch(&directory, RecursiveMode::NonRecursive)?;
        Ok(watcher)
    });
    let _watcher = match watcher {
        Ok(watcher) => Some(watcher),
        Err(error) => {
            tracing::warn!(%error, "Journal notifications unavailable; polling the tail and directory");
            None
        }
    };
    let mut scheduler = Scheduler::open(directory.clone(), runtime.database_path.clone())?;
    let read_control = || -> Result<ArchiveControl> {
        runtime
            .archive_control
            .lock()
            .map(|control| *control)
            .map_err(|_| "Journal settings lock failed".into())
    };
    scheduler.start_with(read_control()?);
    {
        // A superseded validation must not switch a new replay back to the disk state.
        let _status = runtime.status.lock().map_err(|_| "Status lock failed")?;
        if cancelled() {
            return Ok(());
        }
        runtime.simulated.store(false, Ordering::Release);
    }
    app.state::<Preferences>()
        .write("journal_directory", &json!(directory.to_string_lossy()))?;
    if cancelled() {
        return Ok(());
    }
    crate::localization_desktop::track_directory(app, &directory);
    let mut hud_session = 0;
    let mut last_files = None;
    let mut last_hud_status = None;
    let mut game_clock = crate::game_clock::GameClock::default();
    let mut logged_offset: Option<i64> = None;
    // Companion snapshots and game-clock observations belong to the live tail.
    let mut publish_tail = |batch: &journal::JournalBatch,
                            historical: bool,
                            idle_poll: bool,
                            correction_out: &mut i64|
     -> Result<(bool, Option<String>, bool)> {
        if cancelled() {
            return Ok((false, None, true));
        }
        let files = journal::CompanionFiles::read(&directory, last_files.as_ref(), !idle_poll);
        let mut db = live.lock().map_err(|_| "Database lock failed")?;
        if cancelled() {
            return Ok((false, None, true));
        }
        let added = batch.added;
        if hud_session == 0 || added > 0 || batch.reconciled {
            hud_session = crate::hud_telemetry::Production::session_boundary(&db, &directory)?;
        }
        let language = batch
            .header_changed
            .then(|| crate::localization_desktop::read_game_language(&db.connection, &directory))
            .flatten();
        let files_changed = last_files.as_ref() != Some(&files);
        let wall_now = Utc::now();
        let previous_correction = game_clock.correction_ms();
        let stamp = if cfg!(windows) && !historical && hud_session > 0 {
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
        *correction_out = correction;
        let clock_changed = correction != previous_correction;
        let warning = game_clock.warning();
        if idle_poll && added == 0 && !batch.reconciled && !clock_changed && !files_changed {
            return Ok((false, warning, hud_session == 0));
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
        let update = if !cancelled()
            && (!idle_poll
                || added > 0
                || batch.reconciled
                || snapshots
                || status_changed
                || clock_changed)
        {
            hud.observe(crate::hud_telemetry::Poll {
                db: &db,
                directory: &directory,
                status: last_hud_status.as_ref(),
                session_ms: hud_session,
                historical,
                history_reconciled: batch.reconciled,
                journal_changed: added > 0 || batch.reconciled,
                clock_correction_ms: correction,
            })
        } else {
            None
        };
        drop(db);
        crate::localization_desktop::observe_game_language(app, language, &directory, flag);
        if let Some((view, speech)) = update.filter(|_| !cancelled()) {
            crate::tactical_hud_desktop::emit(app, view);
            if !speech.is_empty() {
                crate::voice::hud_announcements(app, speech);
            }
        }
        Ok((
            added > 0 || batch.reconciled || snapshots,
            warning,
            hud_session == 0,
        ))
    };
    let mut status = Connection::new(ConnectionStatus::Importing).in_directory(&directory);
    let mut store = live.as_ref();
    let poll_interval = Duration::from_millis(125);
    let mut next_tail = Instant::now();
    let mut archive_publish = ArchivePublication::new(next_tail);
    let mut next_adaptive = next_tail + Duration::from_secs(1);
    let mut next_scout = next_adaptive;
    let mut directory_stamp = std::fs::metadata(&directory)
        .and_then(|meta| meta.modified())
        .ok();
    let mut retry_tail = next_tail;
    let mut retry_delay = Duration::from_millis(250);
    let mut pending = false;
    let mut correction = 0;
    let mut dirty = false;
    let mut next_diagnostics = next_tail + Duration::from_secs(30);
    while !cancelled() {
        let delay = if pending {
            Duration::from_millis(2)
        } else if scheduler.busy() {
            scheduler
                .polling_delay()
                .min(next_tail.saturating_duration_since(Instant::now()))
        } else {
            next_tail
                .saturating_duration_since(Instant::now())
                .min(poll_interval)
        };
        let first = receiver.recv_timeout(delay).ok();
        let notified = first.is_some();
        trace::parent(None);
        let mut repair = overflow.swap(false, Ordering::AcqRel);
        if repair {
            trace::record(Fact::Job(Job::WatchOverflow));
        }
        if let Some(first) = first {
            for event in std::iter::once(first).chain(receiver.try_iter().take(127)) {
                depth.fetch_sub(1, Ordering::Relaxed);
                if let Ok(event) = event {
                    repair |= event.paths.is_empty() || event.paths.len() > 32;
                    for path in event.paths.iter().take(32) {
                        repair |= path == &directory;
                        scheduler.hint(path);
                    }
                } else {
                    repair = true;
                }
            }
        }
        let now = Instant::now();
        if now >= next_scout {
            next_scout = now + Duration::from_secs(1);
            let modified = std::fs::metadata(&directory)
                .and_then(|meta| meta.modified())
                .ok();
            repair |= modified != directory_stamp;
            directory_stamp = modified;
        }
        if repair {
            scheduler.recover();
        }
        if (notified || pending || now >= next_tail) && now >= retry_tail {
            next_tail = now + poll_interval;
            let was_ready = status.status == ConnectionStatus::Watching;
            let result = scheduler.live_slice(&mut store, correction, &cancelled);
            match result {
                Ok(batch) if !cancelled() => {
                    retry_delay = Duration::from_millis(250);
                    pending = batch.pending;
                    let ready = scheduler.live_ready();
                    if !was_ready && ready {
                        trace::record(Fact::Job(Job::Watching));
                    }
                    if batch.parsed_lines > 0
                        || batch.pending
                        || batch.reconciled
                        || was_ready != ready
                    {
                        trace::record(Fact::Scheduler {
                            pending: batch.pending,
                            ready,
                            backlog: batch.checkpoint_backlog,
                            wait_us: trace::micros(batch.writer_wait),
                            transaction_us: trace::micros(batch.transaction),
                        });
                    }
                    let next = if ready {
                        ConnectionStatus::Watching
                    } else {
                        ConnectionStatus::Importing
                    };
                    dirty |= status.status != next;
                    status.status = next;
                    if ready {
                        if !was_ready {
                            // Native voice checks the current connection before admitting an alert.
                            if let Ok(mut published) = runtime.status.lock() {
                                if !cancelled() {
                                    published.status = next;
                                }
                            }
                        }
                        match publish_tail(
                            &batch,
                            !was_ready && batch.live_added == 0,
                            !notified && was_ready,
                            &mut correction,
                        ) {
                            Ok((synced, warning, idle)) => {
                                dirty |= synced
                                    || status.message != warning
                                    || status.live_idle != Some(idle);
                                if synced || !was_ready {
                                    status = status.synced_now();
                                }
                                status.message = warning;
                                status.live_idle = Some(idle);
                            }
                            Err(error) => {
                                trace::record(Fact::Job(Job::PublishFailed));
                                tracing::warn!(%error, "Could not publish the current journal observation");
                            }
                        }
                    } else {
                        dirty |= status.message.take().is_some();
                        status.live_idle = None;
                    }
                }
                Ok(_) => break,
                Err(error) => {
                    status.status = ConnectionStatus::Error;
                    status.live_idle = None;
                    status.message = Some(error);
                    dirty = true;
                    pending = false;
                    trace::record(Fact::Job(Job::LiveFailed));
                    retry_tail = now + retry_delay;
                    next_tail = retry_tail;
                    retry_delay = (retry_delay * 2).min(Duration::from_secs(30));
                    scheduler.recover();
                }
            }
        }
        // Let every admitted live batch reach the UI and native HUD before any archive work.
        if dirty && !cancelled() {
            journal_connection(app, status.clone(), flag);
            dirty = false;
        }
        trace::parent(None);
        if now >= next_adaptive && status.status == ConnectionStatus::Watching {
            next_adaptive = now + Duration::from_secs(1);
            let update = live.lock().ok().filter(|_| !cancelled()).and_then(|db| {
                app.state::<crate::tactical_hud_desktop::HudRuntime>()
                    .maintain_adaptive(&db)
            });
            if let Some((view, speech)) = update.filter(|_| !cancelled()) {
                crate::tactical_hud_desktop::emit(app, view);
                if !speech.is_empty() {
                    crate::voice::hud_announcements(app, speech);
                }
            }
        }
        // Reserve one lower-priority quantum per turn, even during a stream of live notifications.
        let cutover = match scheduler
            .apply_control(read_control()?)
            .and_then(|()| scheduler.lower_slice(&mut store, &cancelled))
        {
            Ok(published) => published,
            Err(error) => {
                tracing::warn!(%error, "Journal archive will retry");
                trace::record(Fact::Job(Job::ArchiveFailed));
                scheduler.lower_failed(error);
                false
            }
        };
        if cancelled() {
            break;
        }
        let archive_changed =
            archive_publish.update(Instant::now(), &mut status, || scheduler.archive());
        if now >= next_diagnostics {
            next_diagnostics = now + Duration::from_secs(30);
            let queue = depth.load(Ordering::Relaxed).min(128);
            let dropped = dropped.swap(0, Ordering::Relaxed);
            trace::record(Fact::WatchSample {
                queue,
                dropped,
                ready: scheduler.live_ready(),
                pending,
            });
            scheduler.log_metrics(queue, dropped);
        }
        if cutover {
            trace::record(Fact::Job(Job::Cutover));
            journal_connection(app, status.clone(), flag);
        } else if archive_changed {
            let Ok(mut published) = runtime.status.lock() else {
                return Err("Status lock failed".into());
            };
            if cancelled() {
                break;
            }
            published.archive = status.archive.clone();
            drop(published);
            publish_archive_progress(app);
        }
    }
    Ok(())
}

struct ArchivePublication {
    next: Instant,
}

impl ArchivePublication {
    fn new(now: Instant) -> Self {
        Self { next: now }
    }

    fn update(
        &mut self,
        now: Instant,
        status: &mut Connection,
        archive: impl FnOnce() -> ArchiveProgress,
    ) -> bool {
        if now < self.next {
            return false;
        }
        self.next = now + ARCHIVE_PUBLISH_INTERVAL;
        let archive = archive();
        if status.archive.as_ref() == Some(&archive) {
            return false;
        }
        status.archive = Some(archive);
        true
    }
}
#[tauri::command]
fn get_snapshot(
    app: tauri::AppHandle,
    chunked: Option<bool>,
    offset: Option<usize>,
    revision: Option<u64>,
) -> crate::error::CommandResult<Value> {
    let runtime = app.state::<Runtime>();
    let offset = offset.unwrap_or(0);
    if offset == 0 {
        let stream = runtime
            .publication
            .lock()
            .map_err(|_| "Snapshot lock failed")?;
        let missing = stream.current.is_none();
        drop(stream);
        if missing || chunked != Some(true) {
            publish_main(&app);
        }
    }
    if chunked != Some(true) {
        return runtime
            .publication
            .lock()
            .map_err(|_| "Snapshot lock failed")?
            .snapshot()
            .ok_or_else(|| "Snapshot unavailable".into());
    }
    let mut transfer = runtime
        .snapshot_transfer
        .lock()
        .map_err(|_| "Snapshot transfer lock failed")?;
    if offset == 0 {
        let stream = runtime
            .publication
            .lock()
            .map_err(|_| "Snapshot lock failed")?;
        // WHY: every window reads from this one copy. A read of the same revision reuses it, so a second
        // window starting does not end the first one's transfer, and the copy stays after a read finishes.
        if transfer
            .as_ref()
            .is_none_or(|(version, _)| *version != stream.revision)
        {
            let value = stream.snapshot().ok_or("Snapshot unavailable")?;
            *transfer = Some((stream.revision, value.to_string()));
        }
    }
    let changed = || {
        crate::error::AppError::new(
            crate::error::ErrorCode::StateChanged,
            "Snapshot transfer changed",
        )
    };
    let (version, data) = transfer.as_ref().ok_or_else(changed)?;
    if offset > 0
        && (revision != Some(*version) || offset >= data.len() || !data.is_char_boundary(offset))
    {
        return Err(changed());
    }
    let mut end = offset.saturating_add(SNAPSHOT_CHUNK_BYTES).min(data.len());
    while !data.is_char_boundary(end) {
        end -= 1;
    }
    let next = (end < data.len()).then_some(end);
    Ok(json!({"revision": version, "offset": offset, "data": &data[offset..end], "next": next}))
}
#[tauri::command]
fn get_startup_phase(startup: State<Startup>) -> StartupPhase {
    startup.phase()
}
#[tauri::command]
async fn detect_directory(app: tauri::AppHandle) -> crate::error::CommandResult<Option<String>> {
    if !app.state::<Startup>().begin_discovery() {
        return Err(crate::error::AppError::new(
            crate::error::ErrorCode::Throttled,
            "Journal discovery is already running",
        ));
    }
    tauri::async_runtime::spawn_blocking(move || {
        let directory = journal::default_directory()
            .filter(|p| p.is_dir())
            .map(|p| p.to_string_lossy().into_owned());
        app.state::<Startup>().end_discovery();
        directory
    })
    .await
    .map_err(|_| "Journal discovery failed".into())
}
#[tauri::command]
fn connect_journal(app: tauri::AppHandle, directory: String) -> crate::error::CommandResult<()> {
    app.state::<JournalWorker>()
        .connect(PathBuf::from(directory))
        .map_err(Into::into)
}
#[tauri::command]
fn disconnect_journal(app: tauri::AppHandle) {
    app.state::<JournalWorker>().disconnect();
    connection(&app, Connection::default());
}
fn read_explorer_history<T>(
    runtime: &Runtime,
    commander: &str,
    read: impl FnOnce(&rusqlite::Connection) -> Result<T>,
) -> crate::error::CommandResult<T> {
    let simulated = runtime.simulated.load(Ordering::Acquire);
    let db = if simulated {
        &runtime.replay
    } else {
        &runtime.disk
    };
    let db = db.lock().map_err(|_| "Database lock failed")?;
    if !db.state.commanders.contains_key(commander) {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::NotFound,
            Message::CommanderSelectRecorded,
        ));
    }
    if simulated {
        return Ok(read(&db.connection)?);
    }
    drop(db);
    let reader = rusqlite::Connection::open_with_flags(
        &runtime.database_path,
        rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
    )
    .map_err(|error| error.to_string())?;
    reader
        .busy_timeout(Duration::from_millis(250))
        .map_err(|error| error.to_string())?;
    Ok(read(&reader)?)
}

/// Complete filtered exports still use the existing observation format.
#[tauri::command]
fn explorer_history(
    runtime: State<Runtime>,
    commander: String,
) -> crate::error::CommandResult<Vec<crate::explorer_records::Observation>> {
    read_explorer_history(&runtime, &commander, |connection| {
        history::observations(connection, &commander)
    })
}

#[tauri::command]
fn explorer_history_page(
    runtime: State<Runtime>,
    commander: String,
    filter: history::ExplorerHistoryFilter,
) -> crate::error::CommandResult<history::ExplorerHistoryPage> {
    if [
        (&commander, 150),
        (&filter.search, 512),
        (&filter.category, 200),
        (&filter.date, 32),
    ]
    .into_iter()
    .any(|(value, max)| value.len() > max)
    {
        return Err("Invalid Explorer history filters".into());
    }
    read_explorer_history(&runtime, &commander, |connection| {
        history::page(connection, &commander, &filter)
    })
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
    preferences: State<Preferences>,
    key: String,
) -> crate::error::CommandResult<Option<Value>> {
    preferences.read(&key).map_err(Into::into)
}

#[tauri::command]
fn get_journal_settings(runtime: State<Runtime>) -> crate::error::CommandResult<JournalSettings> {
    let control = runtime
        .archive_control
        .lock()
        .map_err(|_| "Journal settings lock failed")?;
    Ok(control.settings)
}

#[tauri::command]
fn update_journal_settings(
    runtime: State<Runtime>,
    preferences: State<Preferences>,
    change: JournalSettingsChange,
) -> crate::error::CommandResult<JournalSettings> {
    if !matches!(change, JournalSettingsChange::Configure { .. }) {
        let status = runtime.status.lock().map_err(|_| "Status lock failed")?;
        let active = status.archive.is_some()
            || matches!(
                status.status,
                ConnectionStatus::Watching | ConnectionStatus::Importing
            );
        let can_retry = status.archive.as_ref().is_some_and(|archive| {
            matches!(archive.phase, ArchivePhase::Degraded | ArchivePhase::Failed)
        });
        if !active || (matches!(change, JournalSettingsChange::Retry) && !can_retry) {
            return Err("The journal archive is unavailable for this action".into());
        }
    }
    // Both commands run on the preferences lane. Release the signal mutex before SQLite I/O.
    let mut next = *runtime
        .archive_control
        .lock()
        .map_err(|_| "Journal settings lock failed")?;
    let saved = next.settings;
    next.apply(change);
    if next.settings != saved {
        preferences.write(crate::journal_scheduler::PREF, &json!(next.settings))?;
    }
    *runtime
        .archive_control
        .lock()
        .map_err(|_| "Journal settings lock failed")? = next;
    Ok(next.settings)
}
#[tauri::command]
fn set_preference(
    app: tauri::AppHandle,
    preferences: State<Preferences>,
    key: String,
    value: Value,
) -> crate::error::CommandResult<()> {
    if key.len() > 100 || value.to_string().len() > 1_000_000 {
        return Err("Preference exceeds size limit".into());
    }
    if crate::db::is_backend_preference(&key) {
        return Err("This setting is managed by the app and cannot be changed here".into());
    }
    if key == "tactical_hud_v1" {
        if app.state::<Startup>().phase() != StartupPhase::Ready {
            return Err(crate::error::AppError::new(
                crate::error::ErrorCode::Unavailable,
                "Tactical HUD is starting",
            ));
        }
        let runtime = app.state::<Runtime>();
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        db.set_pref(&key, &value)?;
        crate::tactical_hud_desktop::update_preferences(&app, &db, &value);
    } else {
        preferences.write(&key, &value)?;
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
    app.state::<JournalWorker>().disconnect();
    let mut db = r.replay.lock().map_err(|_| "Database lock failed")?;
    // The replay goes through the same import as real journals, so its searchable indexes are built the same way.
    *db = crate::db::demo(None)?;
    drop(db);
    r.simulated.store(true, Ordering::Release);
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
    app: tauri::AppHandle,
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
    let response = trace::fetch(
        &app,
        trace::Operation::Canonn,
        crate::exobiology_provider::fetch(&system, &address),
    )
    .await;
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
    app: tauri::AppHandle,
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
    let response = trace::fetch(
        &app,
        trace::Operation::RouteSystems,
        crate::route_knowledge::fetch(&systems),
    )
    .await;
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
    app: tauri::AppHandle,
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
    let response = trace::fetch(
        &app,
        trace::Operation::Edsm,
        providers::edsm(&kind, &system, radius),
    )
    .await;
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
async fn market_history(
    runtime: State<'_, Runtime>,
    scope: String,
    request: Value,
) -> crate::error::CommandResult<Value> {
    let owner = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        let owner = db
            .get_pref("selected_commander")?
            .and_then(|v| v.as_str().map(str::to_owned))
            .or_else(|| db.state.active.clone())
            .ok_or("No commander")?;
        if runtime.simulated.load(Ordering::SeqCst)
            || scope != format!("market-workspace:live:{owner}")
            || !db.state.commanders.contains_key(&owner)
        {
            return Err("Invalid history scope".into());
        }
        if request["action"] == "record" {
            let rows = request["rows"]
                .as_array()
                .filter(|v| v.len() <= 500)
                .ok_or("Invalid market batch")?;
            if rows.iter().any(|r| r["source"] == "Journal") {
                let profile = db.state.commanders.get(&owner).ok_or("Missing commander")?;
                if db.state.active.as_ref() != Some(&owner)
                    || !crate::market_history::matches_snapshot(&profile.companion, rows)
                {
                    return Err("Market snapshot changed".into());
                }
            } else if owner.ends_with(":Legacy") {
                return Err("Different game environment".into());
            }
        }
        owner
    };
    let path = runtime
        .database_path
        .with_file_name("market-history.sqlite");
    tauri::async_runtime::spawn_blocking(move || {
        crate::market_history::run(&path, &owner, &request)
    })
    .await
    .map_err(|_| "History task failed")?
    .map_err(Into::into)
}

#[tauri::command]
async fn query_markets(
    app: tauri::AppHandle,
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
    let key = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        let owner = db
            .get_pref("selected_commander")?
            .and_then(|v| v.as_str().map(str::to_owned))
            .or_else(|| db.state.active.clone());
        crate::markets::cache_key(&search, owner.as_deref())?
    };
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
        let cached =
            provider_cache::read(&db, &key)?.filter(|r| crate::markets::compatible(&search, r));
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
                .map(|mut c| {
                    c.data["throttled"] = json!(true);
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
        match trace::fetch(
            &app,
            trace::Operation::Markets,
            crate::markets::fetch(&search, &provider),
        )
        .await
        {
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
                crate::provider_cache::trim_markets(&db)?;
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
    app: tauri::AppHandle,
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
    let response = trace::fetch(&app, trace::Operation::Spansh, providers::spansh(&search)).await;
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

fn initialize(app: &tauri::AppHandle) -> Result<()> {
    let started = Instant::now();
    if let Ok(directory) = app.path().app_log_dir() {
        if let Some(guard) = crate::logging::init(&directory) {
            app.manage(guard);
        }
    }
    tracing::info!("Opening local storage");
    let override_key = if cfg!(feature = "preview") {
        "FRAMESHIFT_PREVIEW_DATA_DIR"
    } else {
        "FRAMESHIFT_DATA_DIR"
    };
    let dir = std::env::var_os(override_key).map(PathBuf::from).unwrap_or(
        app.path()
            .app_data_dir()
            .map_err(|error| error.to_string())?,
    );
    std::fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    app.manage(crate::flight_recorder::Recorder::start(&dir));
    let database_path = dir.join("frameshift.sqlite");
    let fresh_database = !database_path.exists();
    let connection = Database::prepare_file(&database_path)?;
    let startup = app.state::<Startup>();
    if startup.stopping() {
        return Ok(());
    }
    let saved = Database::read_pref(&connection, "journal_directory")?
        .and_then(|v| v.as_str().map(PathBuf::from));
    app.manage(Preferences::open(&database_path)?);
    app.manage(crate::localization_desktop::initial(
        &connection,
        fresh_database,
        saved.as_deref(),
    ));
    Startup::update(app, StartupPhase::LoadingCache);

    let database = Database::load_prepared(connection)?;
    if startup.stopping() {
        return Ok(());
    }
    app.manage(Runtime::new(database, database_path)?);
    #[cfg(windows)]
    if let Some(window) = app.get_webview_window("main") {
        if let Err(error) = crate::renderer_recovery::install(&window) {
            tracing::warn!(%error, "Could not install renderer recovery");
        }
    }
    crate::credentials::migrate_legacy_preview_ai_key();
    crate::tactical_hud_desktop::initialize(app);
    crate::explorer_overlay::initialize(app)?;
    crate::carrier_overlay::initialize(app)?;
    crate::navigation_overlay::initialize(app)?;
    crate::voice::initialize(app)?;
    if startup.stopping() {
        return Ok(());
    }
    let handle = app.clone();
    let journal = JournalWorker::start(move |directory, cancelled| {
        run_journal(&handle, directory, cancelled)
    })
    .map_err(|error| error.to_string())?;
    app.manage(journal);
    if startup.stopping() {
        app.state::<JournalWorker>().shutdown(Instant::now());
        return Ok(());
    }
    if let Some(directory) = saved {
        app.state::<JournalWorker>().connect(directory)?;
    }
    tracing::info!(
        elapsed_ms = started.elapsed().as_millis(),
        "Local runtime ready"
    );
    app.state::<crate::flight_recorder::Recorder>().ready();
    Startup::update(app, StartupPhase::Ready);
    Ok(())
}
pub fn run() {
    let commands = Arc::new(
        Commands::new(tauri::generate_handler![
            get_startup_phase,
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
            explorer_history_page,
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
            get_journal_settings,
            update_journal_settings,
            journal_game_terms,
            journal_learned_names,
            crate::localization_desktop::get_localization,
            crate::localization_desktop::set_localization,
            set_explorer_workspace,
            diagnostics,
            crate::flight_recorder::flight_recorder,
            crate::flight_recorder::bundle::review_bundle,
            crate::flight_recorder::bundle::save_bundle,
            crate::flight_recorder::trace::recorder_boundary,
            export_backup,
            start_demo,
            advance_demo,
            query_galaxy,
            query_route_systems,
            query_exobiology,
            clear_exobiology_cache,
            query_spansh,
            market_history,
            query_markets,
            save_build,
            delete_build,
            list_builds,
            set_api_key,
            api_key_configured,
            ask_ai
        ])
        .expect("Could not start desktop command workers"),
    );
    let builder = tauri::Builder::default()
        .manage(Startup::default())
        .manage(commands.clone())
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
            if let Err(error) = Startup::start(app.handle(), initialize) {
                tracing::error!(%error, "Could not start desktop worker");
                Startup::update(app.handle(), StartupPhase::Error);
            }
            Ok(())
        })
        .invoke_handler(move |invoke| commands.dispatch(invoke))
        .build(tauri::generate_context!())
        .expect(
            "FrameShift Command failed to initialize. See database recovery guidance in README.",
        )
        .run(|app, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                let startup = app.state::<Startup>();
                let commands = app.state::<Arc<Commands>>();
                startup.stop();
                commands.stop();
                crate::tactical_hud_desktop::request_shutdown(app);
                crate::voice::request_shutdown(app);
                let deadline = Instant::now() + Duration::from_secs(2);
                if let Some(journal) = app.try_state::<JournalWorker>() {
                    journal.shutdown(deadline);
                }
                startup.join(deadline);
                commands.join(deadline);
                crate::tactical_hud_desktop::join(app, deadline);
                crate::voice::join(app, deadline);
                if let Some(recorder) = app.try_state::<crate::flight_recorder::Recorder>() {
                    recorder.shutdown(deadline);
                }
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

#[cfg(test)]
mod journal_settings_tests {
    use super::*;
    use crate::{journal_scheduler::PREF, snapshot_stream::SnapshotStream};

    #[test]
    fn archive_settings_round_trip_through_the_existing_preferences_database() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("frameshift.sqlite");
        let db = Database::open(&path).unwrap();
        let runtime = Runtime::new(db, path.clone()).unwrap();
        let default = runtime.archive_control.lock().unwrap().settings;
        assert_eq!(
            json!(default),
            json!({
                "profile": "Balanced", "scope": "All", "auto_resume": true, "paused": false,
            })
        );
        drop(runtime);
        let prefs = Preferences::open(&path).unwrap();
        prefs.write("another_setting", &json!("preserved")).unwrap();
        let saved =
            json!({"profile": "Eco", "scope": "Last30Days", "auto_resume": false, "paused": true});
        prefs.write(PREF, &saved).unwrap();
        drop(prefs);
        let runtime = Runtime::new(Database::open(&path).unwrap(), path.clone()).unwrap();
        assert_eq!(
            json!(runtime.archive_control.lock().unwrap().settings),
            saved
        );
        let prefs = Preferences::open(&path).unwrap();
        assert_eq!(
            prefs.read("another_setting").unwrap(),
            Some(json!("preserved"))
        );
        assert!(crate::db::is_backend_preference(PREF));
    }

    #[test]
    fn archive_frames_are_coalesced_independently_of_live_snapshots() {
        let start = Instant::now();
        let mut publication = ArchivePublication::new(start);
        let mut status = Connection::new(ConnectionStatus::Watching);
        let mut stream = SnapshotStream::default();
        let state = crate::state::GalaxyState::default();
        stream.publish(&state, false, json!(status)).unwrap();
        let mut sizes = Vec::new();
        for ms in 0..10_000 {
            if publication.update(start + Duration::from_millis(ms), &mut status, || {
                ArchiveProgress {
                    phase: if ms == 9_800 {
                        ArchivePhase::Degraded
                    } else {
                        ArchivePhase::Indexing
                    },
                    job: 1,
                    discovered: 40_000,
                    examined: ms as u32,
                    committed_bytes: ms * 128_000,
                    bytes_per_second: 2_500_000,
                    error: (ms == 9_800).then(|| "é".repeat(240)),
                    ..ArchiveProgress::default()
                }
            }) {
                let frame = stream.publish_connection(json!(status)).unwrap();
                assert!(frame["patch"]["fields"]["state"].is_null());
                sizes.push(serde_json::to_vec(&frame).unwrap().len());
            }
            if ms % 50 == 0 {
                status.last_sync = Some(ms.to_string());
                let frame = stream.publish(&state, false, json!(status)).unwrap();
                assert!(frame["patch"]["fields"]["connection"]["fields"]["archive"].is_null());
            }
        }
        assert_eq!(sizes.len(), 29);
        assert!(sizes.iter().all(|size| *size < 1024));
        println!(
            "{} archive frames in 10 s, min/max {} / {} bytes",
            sizes.len(),
            sizes.iter().min().unwrap(),
            sizes.iter().max().unwrap()
        );
    }
}
