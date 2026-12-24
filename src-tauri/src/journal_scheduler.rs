//! One file reader owns the durable cursor. Watcher messages are only hints.
use crate::{
    db::{
        journal_projection::{self, Step, Transfer},
        Database, Result, BUSY_TIMEOUT,
    },
    journal::{self, JournalBatch, JournalStore, Origin, ReadBudget, ReadPlan, TailCut},
    journal_index,
};
use chrono::{Days, Months, NaiveDate, NaiveDateTime, Utc};
use std::{
    cmp::Ordering as Cmp,
    collections::VecDeque,
    fs::{self, ReadDir},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicU32, Ordering},
        mpsc, Arc,
    },
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};

mod settings;
#[cfg(feature = "desktop")]
use crate::flight_recorder::trace::{self, Fact, Job};
use settings::ArchiveScope;
pub(crate) use settings::{ArchiveControl, JournalSettings, JournalSettingsChange, PREF};

#[cfg(test)]
mod benchmark;
#[cfg(test)]
mod tests;

const DISCOVERY_SLICE: usize = 64;
const RECENT_FILES: usize = 4;
const REPAIR_INTERVAL: Duration = Duration::from_secs(30);
const MAX_RETRY_PATHS: usize = 32;
const ARCHIVE_BUSY_TIMEOUT: Duration = Duration::from_millis(50);
static PROJECTION_WORKER_BUSY: AtomicBool = AtomicBool::new(false);
static NEXT_JOB: AtomicU32 = AtomicU32::new(1);

#[cfg(feature = "desktop")]
#[derive(Default)]
struct ArchiveMetrics {
    transactions: u32,
    transaction_sum: Duration,
    transaction_max: Duration,
    writer_wait_max: Duration,
    checkpoint_backlog: u64,
}

struct ProjectionPermit;

impl Drop for ProjectionPermit {
    fn drop(&mut self) {
        PROJECTION_WORKER_BUSY.store(false, Ordering::Release);
    }
}

/// Optional history returns to the supervisor promptly if another SQLite connection holds the writer lock.
struct ArchiveStore<'a, T>(&'a mut T);

impl<T: JournalStore> JournalStore for ArchiveStore<'_, T> {
    fn access<R>(&mut self, work: impl FnOnce(&mut Database) -> Result<R>) -> Result<R> {
        self.0.access(|db| {
            db.connection
                .busy_timeout(ARCHIVE_BUSY_TIMEOUT)
                .map_err(|error| error.to_string())?;
            let result = work(db);
            db.connection
                .busy_timeout(BUSY_TIMEOUT)
                .map_err(|error| error.to_string())?;
            result
        })
    }
}

#[derive(Clone, Debug, Default, PartialEq, Eq, serde::Serialize, ts_rs::TS)]
#[ts(export)]
pub(crate) struct ArchiveProgress {
    pub(crate) phase: ArchivePhase,
    pub(crate) job: u32,
    pub(crate) scope: ArchiveScope,
    pub(crate) discovered: u32,
    pub(crate) examined: u32,
    #[ts(type = "number")]
    pub(crate) committed_bytes: u64,
    #[ts(type = "number")]
    pub(crate) bytes_per_second: u64,
    pub(crate) failed_files: u32,
    pub(crate) targeted: bool,
    pub(crate) projected: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub(crate) from_utc: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub(crate) last_success: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub(crate) error: Option<String>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, serde::Serialize, ts_rs::TS)]
#[ts(export)]
pub(crate) enum ArchivePhase {
    #[default]
    Discovering,
    Indexing,
    Reconciling,
    Ready,
    Degraded,
    Paused,
    Retrying,
    Failed,
}

struct Tail {
    path: PathBuf,
    cut: Option<TailCut>,
    bootstrapped: bool,
    wait_for_rebuild: bool,
}

struct Discovery {
    entries: ReadDir,
    newest: Vec<PathBuf>,
}

struct Backfill {
    entries: Option<ReadDir>,
    recent: VecDeque<PathBuf>,
    recent_set: Vec<PathBuf>,
    current: Option<(PathBuf, Origin)>,
}

struct Builder {
    cancel: Arc<AtomicBool>,
    reply: mpsc::Receiver<Result<Option<Transfer>>>,
    thread: Option<JoinHandle<()>>,
}

impl Drop for Builder {
    fn drop(&mut self) {
        self.cancel.store(true, Ordering::Release);
        // A cancelled WAL reader checks at each event. Avoid tying a live journal reconnect
        // to an OS syscall or to serialization already in progress on the private database.
        if self.thread.as_ref().is_some_and(JoinHandle::is_finished) {
            if let Some(thread) = self.thread.take() {
                let _ = thread.join();
            }
        }
    }
}

pub(crate) struct Scheduler {
    directory: PathBuf,
    database: PathBuf,
    tail: Option<Tail>,
    discovery: Option<Discovery>,
    backfill: Option<Backfill>,
    builder: Option<Builder>,
    transfer: Option<Transfer>,
    progress: ArchiveProgress,
    refresh_after: Instant,
    projection_after: Instant,
    repair_queued: bool,
    session_changed: bool,
    control: ArchiveControl,
    awaiting_resume: bool,
    paused_since: Option<Instant>,
    job_started: Instant,
    archive_after: Instant,
    filter: ScopeFilter,
    failures: Vec<PathBuf>,
    retrying: bool,
    /// Retry asked for lines an older version rejected to be read again.
    reparse: bool,
    // Keep the latest settled result visible during routine rescans until the sweep finds changes.
    receipt: Option<ArchiveProgress>,
    #[cfg(feature = "desktop")]
    metrics: ArchiveMetrics,
    #[cfg(test)]
    last_archive_batch: Option<JournalBatch>,
}

impl Scheduler {
    pub(crate) fn open(directory: PathBuf, database: PathBuf) -> Result<Self> {
        let discovery = Some(Self::discover(&directory)?);
        let mut scheduler = Self {
            directory,
            database,
            tail: None,
            discovery,
            backfill: None,
            builder: None,
            transfer: None,
            progress: ArchiveProgress::default(),
            refresh_after: Instant::now() + REPAIR_INTERVAL,
            projection_after: Instant::now(),
            repair_queued: false,
            session_changed: false,
            control: ArchiveControl::default(),
            awaiting_resume: false,
            paused_since: None,
            job_started: Instant::now(),
            archive_after: Instant::now(),
            filter: ScopeFilter::All,
            failures: Vec::new(),
            retrying: false,
            reparse: false,
            receipt: None,
            #[cfg(feature = "desktop")]
            metrics: ArchiveMetrics::default(),
            #[cfg(test)]
            last_archive_batch: None,
        };
        scheduler.begin_job(false);
        Ok(scheduler)
    }

    fn discover(directory: &Path) -> Result<Discovery> {
        Ok(Discovery {
            entries: fs::read_dir(directory).map_err(|error| error.to_string())?,
            newest: Vec::with_capacity(RECENT_FILES + 1),
        })
    }

    pub(crate) fn start_with(&mut self, control: ArchiveControl) {
        self.control = control;
        self.awaiting_resume = !control.settings.auto_resume;
        self.begin_job(false);
    }

    fn paused(&self) -> bool {
        self.awaiting_resume || self.control.settings.paused
    }

    pub(crate) fn apply_control(&mut self, control: ArchiveControl) -> Result<()> {
        #[cfg(feature = "desktop")]
        let previous_pause = self.paused();
        let old = self.control;
        self.control = control;
        if control.resumes != old.resumes {
            self.awaiting_resume = false;
        }
        if control.settings.profile != old.settings.profile {
            self.archive_after = Instant::now();
        }
        if control.settings.scope != old.settings.scope {
            self.restart_scan(false)?;
        }
        if control.retries != old.retries && !self.paused() && !self.retrying {
            self.retry()?;
        }
        #[cfg(feature = "desktop")]
        if self.paused() != previous_pause {
            self.record_job(if self.paused() {
                Job::ArchivePaused
            } else {
                Job::ArchiveResumed
            });
        }
        let now = Instant::now();
        if self.paused() {
            self.paused_since.get_or_insert(now);
            if !self.rebuilding_current() {
                self.builder = None;
            }
        } else if let Some(since) = self.paused_since.take() {
            self.job_started += now.saturating_duration_since(since);
        }
        Ok(())
    }

    #[cfg(feature = "desktop")]
    fn record_job(&self, stage: Job) {
        trace::record(Fact::Archive {
            stage,
            job: self.progress.job,
            failed_files: self.progress.failed_files,
        });
    }

    fn begin_job(&mut self, targeted: bool) {
        self.filter = ScopeFilter::new(
            self.control.settings.scope,
            Utc::now().date_naive(),
            self.tail.as_ref().map(|tail| tail.path.as_path()),
        );
        self.progress = ArchiveProgress {
            job: NEXT_JOB.fetch_add(1, Ordering::Relaxed),
            scope: self.control.settings.scope,
            from_utc: self.filter.start_utc(),
            last_success: self.progress.last_success.take(),
            targeted,
            ..ArchiveProgress::default()
        };
        self.job_started = Instant::now();
        self.paused_since = self.paused().then_some(self.job_started);
        #[cfg(feature = "desktop")]
        self.record_job(Job::ArchiveStarted);
        self.failures.clear();
        self.retrying = false;
    }

    fn restart_scan(&mut self, quiet: bool) -> Result<()> {
        // WHY: a routine sweep after a partial result shows that result, not "Retrying" from zero.
        // The same unreadable files fail on every sweep, and only new failures change the result.
        let settled = matches!(
            self.progress.phase,
            ArchivePhase::Ready | ArchivePhase::Degraded
        );
        self.receipt = (quiet && settled).then(|| self.progress.clone());
        let error = (quiet && !settled)
            .then(|| self.progress.error.clone())
            .flatten();
        self.backfill = None;
        self.begin_job(false);
        self.retrying = error.is_some();
        self.progress.error = error;
        self.session_changed = false;
        self.discovery = Some(Self::discover(&self.directory)?);
        Ok(())
    }

    fn retry(&mut self) -> Result<()> {
        let error = self.progress.error.clone();
        self.reparse = true;
        if self.progress.phase != ArchivePhase::Degraded
            || self.failures.is_empty()
            || self.progress.failed_files as usize != self.failures.len()
        {
            self.restart_scan(false)?;
        } else {
            let paths = std::mem::take(&mut self.failures);
            self.begin_job(true);
            self.discovery = None;
            self.progress.discovered = paths.len() as u32;
            self.progress.phase = ArchivePhase::Indexing;
            self.backfill = Some(Backfill {
                entries: None,
                recent: paths.into(),
                recent_set: Vec::new(),
                current: None,
            });
        }
        self.retrying = true;
        self.progress.error = error;
        Ok(())
    }

    pub(crate) fn archive(&self) -> ArchiveProgress {
        let mut view = self.receipt.as_ref().unwrap_or(&self.progress).clone();
        if self.paused() {
            view.phase = ArchivePhase::Paused;
        } else if self.retrying {
            view.phase = ArchivePhase::Retrying;
        }
        view
    }

    pub(crate) fn busy(&self) -> bool {
        self.discovery.is_some()
            || self.rebuilding_current()
            || (!self.paused() && (self.backfill.is_some() || self.transfer.is_some()))
    }

    pub(crate) fn polling_delay(&self) -> Duration {
        if self.discovery.is_some() || self.rebuilding_current() {
            Duration::from_millis(2)
        } else {
            self.control.settings.profile.polling_delay()
        }
    }

    #[cfg(feature = "desktop")]
    pub(crate) fn log_metrics(&mut self, notify_depth: usize, overflow: u32) {
        let metrics = std::mem::take(&mut self.metrics);
        if metrics.transactions != 0 || overflow != 0 {
            let progress = self.archive();
            tracing::info!(
                job = progress.job,
                profile = ?self.control.settings.profile,
                phase = ?progress.phase,
                committed_bytes = progress.committed_bytes,
                bytes_per_second = progress.bytes_per_second,
                notify_depth,
                notify_overflow = overflow,
                transactions = metrics.transactions,
                transaction_mean_ms = metrics.transaction_sum.as_secs_f64() * 1_000.0 / f64::from(metrics.transactions.max(1)),
                transaction_max_ms = metrics.transaction_max.as_secs_f64() * 1_000.0,
                writer_wait_max_ms = metrics.writer_wait_max.as_secs_f64() * 1_000.0,
                file_checkpoint_backlog_bytes = metrics.checkpoint_backlog,
                "Journal archive performance"
            );
        }
    }

    fn rebuilding_current(&self) -> bool {
        self.tail.as_ref().is_some_and(|tail| tail.wait_for_rebuild)
    }

    pub(crate) fn live_ready(&self) -> bool {
        self.tail
            .as_ref()
            .is_none_or(|tail| tail.bootstrapped && !tail.wait_for_rebuild)
            && (self.tail.is_some() || self.discovery.is_none())
    }

    /// Higher priority for newer files. A notification can move the tail before the next directory sweep.
    pub(crate) fn hint(&mut self, path: &Path) {
        if path.parent() != Some(self.directory.as_path()) || !journal_path(path) || !path.is_file()
        {
            return;
        }
        if self.tail.is_none() {
            if let Some(discovery) = self.discovery.as_mut() {
                include_candidate(discovery, path.to_owned());
                return;
            }
        }
        if self
            .tail
            .as_ref()
            .is_none_or(|tail| order(path, &tail.path).is_gt())
        {
            if self.control.settings.scope != ArchiveScope::All {
                let next = ScopeFilter::new(
                    self.control.settings.scope,
                    Utc::now().date_naive(),
                    Some(path),
                );
                self.session_changed |= self.tail.is_some() && self.filter != next;
            }
            self.tail = Some(Tail {
                path: path.into(),
                cut: TailCut::capture(path).ok(),
                bootstrapped: false,
                wait_for_rebuild: false,
            });
        } else if self.tail.as_ref().is_some_and(|tail| tail.path != path) {
            // A closing write to an older file is eligible for the next silent repair sweep.
            if self.discovery.is_none() && self.backfill.is_none() {
                self.refresh_after = self
                    .refresh_after
                    .min(Instant::now() + Duration::from_secs(1));
            }
        }
    }

    pub(crate) fn recover(&mut self) {
        self.refresh_after = Instant::now();
        self.repair_queued |= self.backfill.is_some();
        // Scout for live rotation even while a long backfill is running or paused.
        if self.backfill.is_some() && self.discovery.is_none() {
            self.discovery = Self::discover(&self.directory).ok();
        }
    }

    pub(crate) fn live_slice(
        &mut self,
        store: &mut impl JournalStore,
        correction: i64,
        cancelled: &impl Fn() -> bool,
    ) -> Result<JournalBatch> {
        let Some(tail) = self.tail.as_mut() else {
            return Ok(JournalBatch::default());
        };
        if tail
            .cut
            .as_ref()
            .is_none_or(|cut| !cut.still_matches(&tail.path))
        {
            let cut = TailCut::capture(&tail.path)?;
            tail.cut = Some(cut);
            tail.bootstrapped = false;
        }
        let plan = if tail.wait_for_rebuild {
            ReadPlan::Backfill(Origin::RebuildTail, ReadBudget::LIVE)
        } else {
            ReadPlan::Tail(tail.cut.as_ref().expect("tail extent captured"), correction)
        };
        let batch = journal::read_slice(store, &self.directory, &tail.path, plan, cancelled)?;
        if !cancelled()
            && !tail.bootstrapped
            && !tail.wait_for_rebuild
            && !batch.pending
            && batch.added == 0
        {
            tail.wait_for_rebuild =
                store.access(|db| journal_projection::select_warm_scope(db, &self.directory))?;
        }
        tail.bootstrapped |= !batch.pending;
        tail.wait_for_rebuild |= batch.reconciled;
        Ok(batch)
    }

    /// Run one lower priority quantum. The caller services the watcher and live tail first.
    pub(crate) fn lower_slice(
        &mut self,
        store: &mut impl JournalStore,
        cancelled: &impl Fn() -> bool,
    ) -> Result<bool> {
        if cancelled() {
            return Ok(false);
        }
        if std::mem::take(&mut self.reparse) {
            let scope = self.directory.to_string_lossy();
            store.access(|db| journal_index::reparse_rejected(&db.connection, &scope))?;
        }
        let now = Instant::now();
        if self.session_changed && self.discovery.is_none() {
            self.restart_scan(false)?;
        }
        // WHY: a sweep during the history rebuild would reset its progress and pause its copy step.
        if self.discovery.is_none()
            && self.backfill.is_none()
            && self.progress.phase != ArchivePhase::Reconciling
            && now >= self.refresh_after
        {
            self.restart_scan(true)?;
            self.refresh_after = now + REPAIR_INTERVAL;
        }
        if self.discovery.is_some() {
            self.discovery_slice()?;
            return Ok(false);
        }
        let rebuilding_current = self.rebuilding_current();
        if self.progress.phase == ArchivePhase::Failed && !rebuilding_current {
            return Ok(false);
        }
        if self.paused() && !rebuilding_current {
            self.builder = None;
            return Ok(false);
        }
        if !rebuilding_current {
            if now < self.archive_after {
                return Ok(false);
            }
            self.archive_after = now + self.control.settings.profile.interval();
        }
        if self.backfill.is_some() && !rebuilding_current {
            self.archive_slice(store, cancelled)?;
            return Ok(false);
        }
        if let Some(transfer) = self.transfer.as_mut() {
            let step = if rebuilding_current {
                transfer.step(store, false)?
            } else {
                transfer.step(&mut ArchiveStore(store), true)?
            };
            match step {
                Step::More => {}
                Step::Stale => self.transfer = None,
                Step::Published => {
                    self.transfer = None;
                    if let Some(tail) = self.tail.as_mut().filter(|tail| tail.wait_for_rebuild) {
                        tail.cut = Some(TailCut::capture(&tail.path)?);
                        tail.wait_for_rebuild = false;
                    }
                    if self.backfill.is_some() {
                        self.progress.phase = ArchivePhase::Indexing;
                    } else {
                        self.finish_job();
                    }
                    return Ok(true);
                }
            }
            return Ok(false);
        }
        if let Some(builder) = self.builder.as_mut() {
            match builder.reply.try_recv() {
                Ok(result) => {
                    self.builder = None;
                    self.transfer = result?;
                }
                Err(mpsc::TryRecvError::Disconnected) => {
                    self.builder = None;
                    return Err("The journal projection worker stopped unexpectedly".into());
                }
                Err(mpsc::TryRecvError::Empty) => {}
            }
            return Ok(false);
        }
        let work = store.access(|db| journal_projection::work(db))?;
        if work.revision != work.published && Instant::now() >= self.projection_after {
            self.progress.phase = ArchivePhase::Reconciling;
            if PROJECTION_WORKER_BUSY
                .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
                .is_err()
            {
                return Ok(false);
            }
            let permit = ProjectionPermit;
            let seed = store.access(|db| Ok(db.state.clone()))?;
            let path = self.database.clone();
            let directory = self.directory.clone();
            let cancel = Arc::new(AtomicBool::new(false));
            let flag = cancel.clone();
            let (send, reply) = mpsc::sync_channel(1);
            let thread = thread::Builder::new()
                .name("journal-projection".into())
                .spawn(move || {
                    let _permit = permit;
                    let result = journal_projection::build(&path, seed, work, &directory, &flag);
                    let _ = send.send(result);
                })
                .map_err(|error| error.to_string())?;
            self.builder = Some(Builder {
                cancel,
                reply,
                thread: Some(thread),
            });
        } else if work.revision == work.published {
            self.finish_job();
        }
        Ok(false)
    }

    pub(crate) fn lower_failed(&mut self, error: String) {
        self.receipt = None;
        self.retrying = false;
        self.progress.error = Some(bounded_error(&error));
        self.progress.phase = ArchivePhase::Failed;
        self.projection_after = Instant::now() + Duration::from_secs(2);
        self.transfer = None;
        self.builder = None;
        self.discovery = None;
        self.backfill = None;
        self.refresh_after = Instant::now() + REPAIR_INTERVAL;
    }

    fn finish_job(&mut self) {
        if matches!(
            self.progress.phase,
            ArchivePhase::Ready | ArchivePhase::Degraded | ArchivePhase::Failed
        ) {
            return;
        }
        self.retrying = false;
        let unchanged = self.receipt.as_ref().is_some_and(|receipt| {
            receipt.discovered == self.progress.discovered
                && receipt.examined == self.progress.examined
                && receipt.from_utc == self.progress.from_utc
                && self.progress.committed_bytes == 0
                && self.progress.failed_files == receipt.failed_files
        });
        #[cfg(feature = "desktop")]
        self.record_job(if unchanged {
            Job::ArchiveUnchanged
        } else {
            Job::ArchiveFinished
        });
        if unchanged {
            self.progress = self.receipt.take().expect("unchanged receipt");
            return;
        }
        self.receipt = None;
        self.progress.projected = true;
        if self.progress.failed_files > 0 {
            self.progress.phase = ArchivePhase::Degraded;
        } else {
            self.progress.phase = ArchivePhase::Ready;
            self.progress.error = None;
            self.progress.last_success = Some(Utc::now().to_rfc3339());
        }
    }

    fn discovery_slice(&mut self) -> Result<()> {
        let discovery = self.discovery.as_mut().expect("discovery pending");
        for _ in 0..DISCOVERY_SLICE {
            let Some(entry) = discovery.entries.next() else {
                let complete = self.discovery.take().expect("discovery finished");
                if let Some(newest) = complete.newest.first() {
                    if self.tail.as_ref().is_some_and(|tail| !tail.path.is_file()) {
                        self.tail = None;
                    }
                    self.hint(newest);
                } else if self.tail.as_ref().is_some_and(|tail| !tail.path.is_file()) {
                    self.tail = None;
                }
                let filter = ScopeFilter::new(
                    self.control.settings.scope,
                    Utc::now().date_naive(),
                    self.tail.as_ref().map(|tail| tail.path.as_path()),
                );
                if self.backfill.is_some() {
                    if self.filter != filter {
                        self.restart_scan(false)?;
                    }
                    return Ok(());
                }
                let recent: Vec<_> = complete.newest.into_iter().skip(1).collect();
                self.filter = filter;
                self.session_changed = false;
                self.progress.from_utc = self.filter.start_utc();
                self.progress.phase = ArchivePhase::Indexing;
                self.backfill = Some(Backfill {
                    entries: Some(
                        fs::read_dir(&self.directory).map_err(|error| error.to_string())?,
                    ),
                    recent: recent.iter().cloned().collect(),
                    recent_set: recent,
                    current: None,
                });
                return Ok(());
            };
            let path = entry.map_err(|error| error.to_string())?.path();
            if !journal_path(&path) || !path.is_file() {
                continue;
            }
            if self.backfill.is_none() {
                self.progress.discovered = self.progress.discovered.saturating_add(1);
            }
            include_candidate(discovery, path);
        }
        Ok(())
    }

    fn archive_slice(
        &mut self,
        store: &mut impl JournalStore,
        cancelled: &impl Fn() -> bool,
    ) -> Result<()> {
        let backfill = self.backfill.as_mut().expect("archive pending");
        let tail = self.tail.as_ref().map(|tail| tail.path.as_path());
        if backfill.current.is_none() {
            if let Some(path) = backfill.recent.pop_front() {
                backfill.current = Some((path, Origin::Recent));
            } else {
                for _ in 0..DISCOVERY_SLICE {
                    let Some(entry) = backfill.entries.as_mut().and_then(Iterator::next) else {
                        self.backfill = None;
                        if std::mem::take(&mut self.repair_queued) {
                            self.refresh_after = Instant::now();
                        } else {
                            self.refresh_after = Instant::now() + REPAIR_INTERVAL;
                        }
                        return Ok(());
                    };
                    let path = entry.map_err(|error| error.to_string())?.path();
                    if journal_path(&path) && !backfill.recent_set.contains(&path) && path.is_file()
                    {
                        backfill.current = Some((path, Origin::History));
                        break;
                    }
                }
            }
        }
        let Some((path, origin)) = backfill.current.as_ref() else {
            return Ok(());
        };
        // A recovery iterator may see a rotation before notify or the next discovery pass.
        // Assign its cut before archive intake can establish a silent cursor for that file.
        if tail.is_none_or(|current| order(path, current).is_gt()) {
            let candidate = path.clone();
            backfill.current = None;
            self.hint(&candidate);
            return Ok(());
        }
        if tail != Some(path.as_path()) && self.filter.includes(path) {
            let path = path.clone();
            match journal::read_slice(
                &mut ArchiveStore(store),
                &self.directory,
                &path,
                ReadPlan::Backfill(*origin, self.control.settings.profile.budget()),
                cancelled,
            ) {
                Ok(batch) => {
                    #[cfg(feature = "desktop")]
                    if !batch.transaction.is_zero() {
                        self.metrics.transactions += 1;
                        self.metrics.transaction_sum += batch.transaction;
                        self.metrics.transaction_max =
                            self.metrics.transaction_max.max(batch.transaction);
                        self.metrics.writer_wait_max =
                            self.metrics.writer_wait_max.max(batch.writer_wait);
                        self.metrics.checkpoint_backlog = batch.checkpoint_backlog;
                    }
                    #[cfg(test)]
                    {
                        self.last_archive_batch = Some(JournalBatch {
                            body_bytes: batch.body_bytes,
                            fingerprint_bytes: batch.fingerprint_bytes,
                            parsed_lines: batch.parsed_lines,
                            committed_bytes: batch.committed_bytes,
                            transaction: batch.transaction,
                            writer_wait: batch.writer_wait,
                            checkpoint_backlog: batch.checkpoint_backlog,
                            ..JournalBatch::default()
                        });
                    }
                    self.progress.committed_bytes = self
                        .progress
                        .committed_bytes
                        .saturating_add(batch.committed_bytes);
                    if batch.committed_bytes > 0 {
                        self.receipt = None;
                        let elapsed = self.job_started.elapsed().max(Duration::from_micros(1));
                        self.progress.bytes_per_second =
                            (self.progress.committed_bytes as f64 / elapsed.as_secs_f64()) as u64;
                    }
                    if batch.pending {
                        return Ok(());
                    }
                    if batch.incomplete {
                        self.mark_failed(
                            path,
                            "A journal contains an unfinished or unreadable record.",
                        );
                    }
                }
                Err(error) => {
                    self.mark_failed(path, &error);
                }
            }
            self.progress.examined = self.progress.examined.saturating_add(1);
        }
        self.backfill.as_mut().expect("archive pending").current = None;
        Ok(())
    }

    fn mark_failed(&mut self, path: PathBuf, error: &str) {
        self.progress.failed_files = self.progress.failed_files.saturating_add(1);
        if self
            .receipt
            .as_ref()
            .is_some_and(|receipt| self.progress.failed_files > receipt.failed_files)
        {
            self.receipt = None;
        }
        if self.progress.failed_files == 1 {
            let name = path.file_name().unwrap_or_default().to_string_lossy();
            self.progress.error = Some(bounded_error(&format!("{name} · {error}")));
        }
        if self.failures.len() < MAX_RETRY_PATHS {
            self.failures.push(path);
        }
    }
}

fn bounded_error(error: &str) -> String {
    error
        .chars()
        .take(240)
        .map(|character| {
            if character.is_control() {
                ' '
            } else {
                character
            }
        })
        .collect()
}

#[derive(PartialEq, Eq)]
enum ScopeFilter {
    All,
    Dates {
        from: NaiveDate,
        through: NaiveDate,
        earlier_session: Option<NaiveDateTime>,
    },
    Session(Option<NaiveDateTime>),
}

impl ScopeFilter {
    fn new(scope: ArchiveScope, today: NaiveDate, tail: Option<&Path>) -> Self {
        match scope {
            ArchiveScope::All => Self::All,
            ArchiveScope::Last12Months | ArchiveScope::Last30Days => {
                let from = if scope == ArchiveScope::Last12Months {
                    today.checked_sub_months(Months::new(12))
                } else {
                    today.checked_sub_days(Days::new(29))
                }
                .unwrap_or(NaiveDate::MIN);
                let earlier_session = tail
                    .and_then(journal::journal_name_order)
                    .map(|(time, _)| time)
                    .filter(|time| time.date() < from);
                Self::Dates {
                    from,
                    through: today,
                    earlier_session,
                }
            }
            ArchiveScope::CurrentSession => Self::Session(
                tail.and_then(journal::journal_name_order)
                    .map(|(time, _)| time),
            ),
        }
    }

    fn start_utc(&self) -> Option<String> {
        match self {
            Self::All | Self::Session(None) => None,
            Self::Dates { from, .. } => Some(from.to_string()),
            Self::Session(Some(time)) => Some(time.and_utc().to_rfc3339()),
        }
    }

    fn includes(&self, path: &Path) -> bool {
        match self {
            Self::All => true,
            Self::Dates {
                from,
                through,
                earlier_session,
            } => journal::journal_name_order(path).is_some_and(|(time, _)| {
                (*from..=*through).contains(&time.date()) || Some(time) == *earlier_session
            }),
            Self::Session(stamp) => {
                journal::journal_name_order(path).is_some_and(|(time, _)| Some(time) == *stamp)
            }
        }
    }
}

fn journal_path(path: &Path) -> bool {
    path.file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| name.starts_with("Journal.") && name.ends_with(".log"))
}

fn include_candidate(discovery: &mut Discovery, path: PathBuf) {
    if discovery.newest.contains(&path) {
        return;
    }
    discovery.newest.push(path);
    discovery
        .newest
        .sort_by(|first, second| order(second, first));
    discovery.newest.truncate(RECENT_FILES + 1);
}

fn order(first: &Path, second: &Path) -> Cmp {
    journal::journal_name_order(first)
        .cmp(&journal::journal_name_order(second))
        .then_with(|| first.cmp(second))
}
