//! Opt-in diagnostics. The worker owns storage mutations. Export reads a bounded inventory separately.
pub(crate) mod bundle;
mod schema;
pub(crate) mod trace;
mod wire;
pub(crate) use schema::Context;
mod storage;
#[cfg(test)]
mod tests;

use schema::{Component, Event, Observation, Payload};
use std::{
    io,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        mpsc::{self, SyncSender},
        Arc, Mutex,
    },
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};
use storage::{Segment, Store};

const CAPACITY: usize = 4096;

#[derive(Clone, Copy, Debug, serde::Deserialize, ts_rs::TS)]
#[ts(export)]
pub(crate) enum RecorderAction {
    Status,
    Enable,
    Disable,
    Clear,
}

#[derive(Clone, Copy, Default, Debug, serde::Serialize, ts_rs::TS)]
#[ts(export)]
pub(crate) struct RecorderStatus {
    enabled: bool,
    recording: bool,
    failed: bool,
    bytes: u32,
    dropped: u32,
    generation: u32,
}

impl RecorderStatus {
    fn unavailable() -> Self {
        Self {
            failed: true,
            ..Self::default()
        }
    }
}

enum Message {
    Inventory(SyncSender<Option<bundle::Inventory>>),
    Control(RecorderAction, SyncSender<RecorderStatus>),
    Data(u64, Observation),
    Wake,
}

#[derive(Default)]
struct Health {
    generation: AtomicU64,
    lost: AtomicU64,
    next_token: AtomicU64,
    web_budget: AtomicU64,
    stopping: AtomicBool,
    bundles: bundle::Cache,
}

pub(crate) struct Recorder {
    start: Instant,
    health: Arc<Health>,
    sender: SyncSender<Message>,
    worker: Mutex<Option<JoinHandle<()>>>,
}

impl Recorder {
    pub(crate) fn start(dir: &Path) -> Self {
        let start = Instant::now();
        let root = dir.join(if cfg!(feature = "preview") {
            "flight-recorder-preview-v1"
        } else {
            "flight-recorder-v1"
        });
        let (sender, receiver) = mpsc::sync_channel(CAPACITY);
        let health = Arc::new(Health::default());
        let shared = health.clone();
        let worker = thread::Builder::new()
            .name("flight-recorder".into())
            .spawn(move || {
                Worker::new(root, start, shared).run(receiver);
            })
            .map_err(|_| tracing::warn!("Flight recorder worker unavailable"))
            .ok();
        Self {
            start,
            health,
            sender,
            worker: Mutex::new(worker),
        }
    }

    fn control(&self, action: RecorderAction) -> RecorderStatus {
        let (reply, rx) = mpsc::sync_channel(1);
        if self
            .sender
            .try_send(Message::Control(action, reply))
            .is_err()
        {
            return RecorderStatus::unavailable();
        }
        rx.recv_timeout(Duration::from_secs(2))
            .unwrap_or_else(|_| RecorderStatus::unavailable())
    }

    fn emit(&self, payload: Payload) {
        let generation = self.health.generation.load(Ordering::Acquire);
        self.observe(
            generation,
            Component::Application,
            payload,
            Context::default(),
        );
    }

    pub(crate) fn ready(&self) {
        self.emit(Payload::RuntimeReady);
    }

    pub(crate) fn shutdown(&self, deadline: Instant) {
        self.health.stopping.store(true, Ordering::Release);
        let _ = self.sender.try_send(Message::Wake);
        crate::journal_worker::join_before(&self.worker, deadline, "flight-recorder");
    }
}

#[tauri::command]
pub(crate) fn flight_recorder(
    window: tauri::WebviewWindow,
    recorder: tauri::State<'_, Recorder>,
    action: RecorderAction,
) -> RecorderStatus {
    if window.label() != "main" {
        return RecorderStatus::unavailable();
    }
    recorder.control(action)
}

struct Session {
    id: [u8; 16],
    sequence: u64,
    segment: Segment,
    last_checkpoint: Instant,
    dropped: u64,
}

struct Worker {
    root: PathBuf,
    start: Instant,
    health: Arc<Health>,
    store: Option<Store>,
    session: Option<Session>,
    generation: u64,
    failed: bool,
    last_rotation: Instant,
}

impl Worker {
    fn new(root: PathBuf, start: Instant, health: Arc<Health>) -> Self {
        Self {
            root,
            start,
            health,
            store: None,
            session: None,
            generation: 0,
            failed: false,
            last_rotation: start,
        }
    }

    fn store(&mut self) -> io::Result<&mut Store> {
        self.store
            .as_mut()
            .ok_or_else(|| io::ErrorKind::NotConnected.into())
    }

    fn begin(&mut self, reason: Payload) -> io::Result<()> {
        let store = self.store()?;
        let (interrupted, truncated) = store.recover()?;
        let mut id = [0; 16];
        getrandom::fill(&mut id).map_err(|_| io::ErrorKind::Other)?;
        let segment = Segment::open(store, id, 1)?;
        self.session = Some(Session {
            id,
            sequence: 0,
            segment,
            last_checkpoint: Instant::now(),
            dropped: 0,
        });
        self.last_rotation = Instant::now();
        self.record(reason)?;
        if interrupted > 0 {
            self.record(Payload::Recovered {
                interrupted,
                truncated,
            })?;
        }
        self.record(Payload::checkpoint(0)?)?;
        self.generation += 1;
        self.health
            .generation
            .store(self.generation, Ordering::Release);
        Ok(())
    }

    fn write(&mut self, observation: Observation) -> io::Result<()> {
        let (Some(store), Some(session)) = (&mut self.store, &mut self.session) else {
            return Err(io::ErrorKind::NotConnected.into());
        };
        session.sequence += 1;
        session.segment.write(
            store,
            &Event {
                schema: 1,
                session: session.id,
                sequence: session.sequence,
                observation,
            },
        )
    }

    fn record(&mut self, payload: Payload) -> io::Result<()> {
        self.write(Observation::new(self.start, Component::Recorder, payload))
    }

    fn maintain(&mut self) -> io::Result<()> {
        self.health.bundles.expire();
        let Some(session) = self.session.as_mut() else {
            if self.last_rotation.elapsed() >= Duration::from_secs(3600) {
                if let Some(store) = self.store.as_mut() {
                    store.prune(0, false)?;
                }
                self.last_rotation = Instant::now();
            }
            return Ok(());
        };
        let count = self.health.lost.swap(0, Ordering::AcqRel);
        session.dropped += count;
        let dropped = session.dropped;
        let checkpoint = session.last_checkpoint.elapsed() >= Duration::from_secs(60);
        if checkpoint {
            session.last_checkpoint = Instant::now();
        }
        if count > 0 {
            self.record(Payload::Gap { count })?;
        }
        if checkpoint {
            self.record(Payload::checkpoint(dropped)?)?;
        }
        if self.last_rotation.elapsed() >= Duration::from_secs(3600) {
            if let (Some(session), Some(store)) = (&mut self.session, &mut self.store) {
                session.segment.finish()?;
                session.segment = Segment::open(store, session.id, session.sequence + 1)?;
                self.last_rotation = Instant::now();
            }
        }
        Ok(())
    }

    fn end(&mut self, reason: Payload) -> io::Result<()> {
        self.health.generation.store(0, Ordering::Release);
        if self.session.is_some() {
            self.maintain()?;
            self.record(reason)?;
            if let Some(session) = self.session.take() {
                session.segment.finish()?;
            }
        }
        Ok(())
    }

    fn act(&mut self, action: RecorderAction) -> io::Result<()> {
        if self.store.is_none() {
            self.store = Store::open(&self.root, matches!(action, RecorderAction::Enable))?;
        }
        match action {
            RecorderAction::Status => self.maintain()?,
            RecorderAction::Enable => {
                if self.session.is_none() {
                    self.begin(Payload::Enabled)?;
                    self.store()?.consent(true)?;
                }
                self.failed = false;
            }
            RecorderAction::Disable | RecorderAction::Clear => {
                if self.store.is_some() {
                    self.store()?.consent(false)?;
                    self.end(Payload::Disabled)?;
                    if matches!(action, RecorderAction::Clear) {
                        self.store()?.prune(0, true)?;
                    }
                }
                self.failed = false;
            }
        }
        Ok(())
    }

    fn status(&self) -> io::Result<RecorderStatus> {
        Ok(RecorderStatus {
            enabled: self
                .store
                .as_ref()
                .map(Store::enabled)
                .transpose()?
                .unwrap_or(false),
            recording: self.session.is_some(),
            generation: self
                .health
                .generation
                .load(Ordering::Acquire)
                .try_into()
                .unwrap_or(0),
            failed: self.failed,
            bytes: self.store.as_ref().map_or(0, |s| s.bytes as u32),
            dropped: self
                .session
                .as_ref()
                .map_or(0, |s| s.dropped.try_into().unwrap_or(u32::MAX)),
        })
    }

    fn fail(&mut self) {
        self.health.generation.store(0, Ordering::Release);
        self.session = None;
        if !self.failed {
            tracing::warn!("Flight recorder storage unavailable");
        }
        self.failed = true;
    }

    fn initialize(&mut self) -> io::Result<()> {
        self.store = Store::open(&self.root, false)?;
        if self.status()?.enabled {
            self.begin(Payload::Started)?;
        }
        Ok(())
    }

    fn run(mut self, receiver: mpsc::Receiver<Message>) {
        if self.initialize().is_err() {
            self.fail();
        }
        let mut last_service = Instant::now();
        loop {
            if last_service.elapsed() >= Duration::from_secs(1) {
                if self.maintain().is_err() {
                    self.fail();
                }
                last_service = Instant::now();
            }
            let result = match receiver.recv_timeout(Duration::from_secs(1)) {
                Ok(Message::Inventory(reply)) => {
                    let inventory = self
                        .store
                        .as_ref()
                        .and_then(|store| store.files().ok())
                        .map(|files| bundle::Inventory {
                            files,
                            session: self.session.as_ref().map(|s| s.id),
                            at: chrono::Utc::now().timestamp_millis(),
                        });
                    let _ = reply.try_send(inventory);
                    Ok(())
                }
                Ok(Message::Control(action, reply)) => {
                    if matches!(action, RecorderAction::Clear) {
                        self.health.bundles.invalidate();
                    }
                    if self.act(action).is_err() {
                        self.fail();
                    }
                    let _ = reply.try_send(
                        self.status()
                            .unwrap_or_else(|_| RecorderStatus::unavailable()),
                    );
                    Ok(())
                }
                Ok(Message::Data(generation, event))
                    if generation == self.generation && self.session.is_some() =>
                {
                    self.write(event)
                }
                Ok(Message::Data(..) | Message::Wake) => Ok(()),
                Err(mpsc::RecvTimeoutError::Timeout) => Ok(()),
                Err(mpsc::RecvTimeoutError::Disconnected) => {
                    if self.end(Payload::Cancelled).is_err() {
                        self.fail();
                    }
                    break;
                }
            };
            if result.is_err() {
                self.fail();
            }
            if self.health.stopping.load(Ordering::Acquire) {
                self.health.generation.store(0, Ordering::Release);
                while let Ok(message) = receiver.try_recv() {
                    if let Message::Data(generation, event) = message {
                        if generation == self.generation
                            && self.session.is_some()
                            && self.write(event).is_err()
                        {
                            self.fail();
                        }
                    }
                }
                if self.end(Payload::Shutdown).is_err() {
                    self.fail();
                }
                break;
            }
        }
    }
}
