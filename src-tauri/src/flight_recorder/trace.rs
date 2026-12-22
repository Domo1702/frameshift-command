//! Closed observations at the journal, HUD, helper and WebView boundaries.
use super::{
    schema::{Component, Context, Observation, Payload},
    Health, Message, Recorder,
};
use crate::{
    hud_adaptive::{HudActivity, HudActivityReason},
    tactical_hud::{Decision, Visibility},
};
use serde::{Deserialize, Serialize};
use std::{
    cell::RefCell,
    sync::{atomic::Ordering, mpsc::SyncSender, Arc},
    time::{Duration, Instant},
};
use tauri::Manager;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, ts_rs::TS, Serialize)]
#[ts(export)]
pub(crate) enum SnapshotStage {
    BridgeStarted,
    Listening,
    ListenFailed,
    Received,
    Accepted,
    Stale,
    BaseMismatch,
    Refresh,
    RefreshFailed,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, ts_rs::TS, Serialize)]
#[ts(export)]
pub(crate) enum IntelStage {
    Connecting,
    Registering,
    Registered,
    Refused,
    Disconnect,
    SocketError,
    RegistrationTimeout,
    ConnectionTimeout,
    ToolCall,
    Duplicate,
    ToolOk,
    ToolError,
    Timeout,
    Aborted,
    Late,
    SendFailed,
    SpeechSent,
    SpeechAccepted,
    SpeechFinished,
    SpeechFailed,
    SpeechCancelled,
    Undelivered,
    SpeechDisconnected,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, ts_rs::TS, Serialize)]
#[serde(deny_unknown_fields)]
#[ts(export)]
pub(crate) enum Boundary {
    Snapshot {
        stage: SnapshotStage,
        revision: Option<u32>,
        base: Option<u32>,
    },
    Intel {
        stage: IntelStage,
        tool: Option<IntelTool>,
        epoch: u32,
        request: Option<u32>,
        duration_ms: Option<u32>,
    },
    Loss {
        count: u32,
    },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub(crate) enum IntelTool {
    Page,
    Hge,
    ListBuilds,
    BuildParts,
    BuildEngineering,
    FindEngineer,
    PowerTargets,
    ListRoutes,
    RouteWaypoints,
    TrackRoute,
    TacticalHud,
    HudMode,
    Unsupported,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) enum Job {
    Started,
    Watching,
    Retry,
    LiveFailed,
    ArchiveFailed,
    Cutover,
    Cancelled,
    Stopped,
    PublishFailed,
    WatchOverflow,
    CursorConflict,
    ArchiveStarted,
    ArchiveFinished,
    ArchiveUnchanged,
    ArchivePaused,
    ArchiveResumed,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) enum Route {
    Disabled,
    Expired,
    Filtered,
    Aggregated,
    Duplicate,
    Hidden,
    Policy,
    Capacity,
    Visible,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) enum Helper {
    Open,
    Ready,
    Error,
    Emergency,
    Watchdog,
    Failed,
    Restart,
    Stopped,
    Blocked,
    Frame,
    Gate,
    Hide,
    Resume,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) enum JournalKind {
    Session,
    Shutdown,
    JumpStart,
    JumpEnd,
    Other,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) enum Fact {
    Job(Job),
    WatchSample {
        queue: usize,
        dropped: u32,
        ready: bool,
        pending: bool,
    },
    Archive {
        stage: Job,
        job: u32,
        failed_files: u32,
    },
    Unchanged {
        cursor: u64,
    },
    Batch {
        origin: i64,
        cursor: u64,
        parsed: usize,
        invalid: usize,
        staged: bool,
    },
    Commit {
        end: u64,
        added: usize,
        live: usize,
        reconciled: bool,
        elapsed_us: u64,
    },
    Rejected {
        failed: bool,
    },
    Admission {
        origin: i64,
        fresh: bool,
        silent: bool,
        position: u64,
    },
    Applied {
        historical: bool,
        event: JournalKind,
    },
    Scheduler {
        pending: bool,
        ready: bool,
        backlog: u64,
        wait_us: u64,
        transaction_us: u64,
    },
    Snapshot {
        published: bool,
        patch: bool,
        base: Option<u64>,
        fetch_required: bool,
    },
    Production {
        historical: bool,
        status_present: bool,
        status_before_session: bool,
        valid: bool,
        eligible: bool,
        failed: bool,
        changed: bool,
        activity: HudActivity,
        reason: HudActivityReason,
    },
    Adaptive {
        activity: HudActivity,
        reason: HudActivityReason,
    },
    Ingest {
        invalid: u64,
        out_of_order: u64,
        replayed: u64,
        received: u64,
    },
    Notice(Route),
    Action {
        emergency: bool,
    },
    Gate {
        enabled: bool,
        emergency: bool,
        disabled: bool,
        policy: Visibility,
        gui: Option<u8>,
        supported: bool,
        surface: bool,
        srv: bool,
        hyperspace: bool,
        detected: bool,
        focused: bool,
        minimized: bool,
        process_known: bool,
        session_delta_ms: i64,
        stale: bool,
        test: bool,
        decision: Decision,
        visible: bool,
        vr_permitted: bool,
        production_revision: u64,
        frame_revision: u64,
    },
    Helper(Helper),
    Ack {
        expected: Option<u64>,
        received: Option<u64>,
        ok: bool,
        elapsed_us: Option<u64>,
    },
    Status {
        detected: bool,
        focused: bool,
        minimized: bool,
        visible: bool,
        empty: bool,
        hotkey: bool,
    },
    Performance {
        frame_us: u32,
        fps: u32,
        memory_mib: u32,
    },
    LocalFallback,
    Boundary(Boundary),
}

impl Fact {
    fn component(self) -> Component {
        match self {
            Self::WatchSample { .. }
            | Self::Archive { .. }
            | Self::Unchanged { .. }
            | Self::Batch { .. }
            | Self::Commit { .. }
            | Self::Rejected { .. }
            | Self::Admission { .. }
            | Self::Job(_)
            | Self::Scheduler { .. } => Component::Journal,
            Self::Applied { .. } => Component::State,
            Self::Snapshot { .. } => Component::Snapshot,
            Self::Production { .. }
            | Self::Adaptive { .. }
            | Self::Ingest { .. }
            | Self::Notice(_)
            | Self::Action { .. }
            | Self::Gate { .. } => Component::Hud,
            Self::Helper(_) | Self::Ack { .. } | Self::Status { .. } | Self::Performance { .. } => {
                Component::Helper
            }
            Self::LocalFallback => Component::Voice,
            Self::Boundary(_) => Component::WebView,
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub(crate) struct Link {
    generation: u64,
    token: u64,
}

#[derive(Clone)]
pub(crate) struct Producer {
    start: Instant,
    sender: SyncSender<Message>,
    health: Arc<Health>,
}

impl Recorder {
    pub(crate) fn producer(&self) -> Producer {
        Producer {
            start: self.start,
            sender: self.sender.clone(),
            health: self.health.clone(),
        }
    }
    pub(super) fn observe(
        &self,
        generation: u64,
        component: Component,
        payload: Payload,
        context: Context,
    ) -> Option<Link> {
        submit(
            self.start,
            &self.sender,
            &self.health,
            generation,
            component,
            payload,
            context,
        )
    }
}

// A producer token is allocated before submission. Only successfully queued tokens become parents.
fn submit(
    start: Instant,
    sender: &SyncSender<Message>,
    health: &Health,
    generation: u64,
    component: Component,
    payload: Payload,
    mut context: Context,
) -> Option<Link> {
    if generation == 0 || health.generation.load(Ordering::Acquire) != generation {
        return None;
    }
    let token = health.next_token.fetch_add(1, Ordering::Relaxed) + 1;
    context.token = Some(token);
    let mut observation = Observation::new(start, component, payload);
    observation.context = context;
    if sender
        .try_send(Message::Data(generation, observation))
        .is_err()
    {
        health.lost.fetch_add(1, Ordering::Relaxed);
        return None;
    }
    Some(Link { generation, token })
}

#[derive(Default)]
struct ThreadContext {
    producer: Option<Producer>,
    parent: Option<Link>,
    helper: Option<u64>,
}
thread_local! { static LOCAL:RefCell<ThreadContext>=RefCell::new(ThreadContext::default()); }

// Only the dedicated journal and supervisor threads install this. Projection tests and
// replay callers do not acquire a desktop handle, initialize a recorder or touch disk.
pub(crate) fn attach(producer: Producer) {
    LOCAL.with_borrow_mut(|local| {
        *local = ThreadContext {
            producer: Some(producer),
            ..Default::default()
        }
    });
}
pub(crate) fn enabled() -> bool {
    LOCAL.with_borrow(|local| {
        local
            .producer
            .as_ref()
            .is_some_and(|p| p.health.generation.load(Ordering::Acquire) != 0)
    })
}

pub(crate) fn parent(link: Option<Link>) {
    LOCAL.with_borrow_mut(|local| local.parent = link);
}
pub(crate) fn during<T>(link: Option<Link>, work: impl FnOnce() -> T) -> T {
    let outer = LOCAL.with_borrow(|local| local.parent);
    parent(link);
    let result = work();
    parent(outer);
    result
}
pub(crate) fn helper_epoch(epoch: u64) {
    LOCAL.with_borrow_mut(|local| local.helper = Some(epoch));
}

pub(crate) fn micros(elapsed: Duration) -> u64 {
    elapsed.as_micros().try_into().unwrap_or(u64::MAX)
}

pub(crate) fn record(fact: Fact) -> Option<Link> {
    event(fact, Context::default())
}
pub(crate) fn event(fact: Fact, mut context: Context) -> Option<Link> {
    LOCAL.with_borrow(|local| {
        let p = local.producer.as_ref()?;
        let generation = p.health.generation.load(Ordering::Acquire);
        context.helper_epoch = local.helper;
        context.cause = local
            .parent
            .filter(|l| l.generation == generation)
            .map(|l| l.token);
        submit(
            p.start,
            &p.sender,
            &p.health,
            generation,
            fact.component(),
            Payload::Trace { fact },
            context,
        )
    })
}

pub(crate) fn direct(app: &tauri::AppHandle, fact: Fact, revision: Option<u64>) {
    if let Some(recorder) = app.try_state::<Recorder>() {
        let generation = recorder.health.generation.load(Ordering::Acquire);
        let cause = LOCAL.with_borrow(|local| {
            local
                .parent
                .filter(|l| l.generation == generation)
                .map(|l| l.token)
        });
        recorder.observe(
            generation,
            fact.component(),
            Payload::Trace { fact },
            Context {
                revision,
                cause,
                ..Default::default()
            },
        );
    }
}

impl Recorder {
    pub(super) fn boundary(&self, generation: u32, boundary: Boundary) -> bool {
        let generation = u64::from(generation);
        if generation == 0 || self.health.generation.load(Ordering::Acquire) != generation {
            return false;
        }
        // One atomic window for the main WebView. A malformed or noisy sender cannot
        // reserve the entire recorder queue. Never wait for a token.
        let window = self.start.elapsed().as_secs() << 16;
        let previous = self.health.web_budget.load(Ordering::Relaxed);
        let next = if previous < window {
            window + 1
        } else {
            previous + 1
        };
        if next.saturating_sub(window) > 128
            || self
                .health
                .web_budget
                .compare_exchange(previous, next, Ordering::Relaxed, Ordering::Relaxed)
                .is_err()
        {
            self.health.lost.fetch_add(1, Ordering::Relaxed);
            return true;
        }
        let mut context = Context::default();
        match boundary {
            Boundary::Snapshot { revision, .. } => context.revision = revision.map(u64::from),
            Boundary::Intel { epoch, request, .. } => {
                context.connection_epoch = Some(epoch.into());
                context.request = request.map(u64::from);
            }
            Boundary::Loss { .. } => {}
        }
        self.observe(
            generation,
            Component::WebView,
            Payload::Trace {
                fact: Fact::Boundary(boundary),
            },
            context,
        );
        true
    }
}

#[tauri::command]
pub(crate) fn recorder_boundary(
    window: tauri::WebviewWindow,
    recorder: tauri::State<'_, Recorder>,
    generation: u32,
    boundary: Boundary,
) -> bool {
    window.label() == "main" && recorder.boundary(generation, boundary)
}
