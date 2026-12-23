use crate::{
    hud_adaptive::{HudActivity, HudActivityReason},
    tactical_hud::{Decision, Visibility},
};
use serde::{Deserialize, Serialize};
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
    SpeechUnmatched,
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
    Mirror,
    SeatPosition,
    Scroll,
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
pub(crate) enum Operation {
    RouteSave,
    RouteTrack,
    RouteProgress,
    RouteEdit,
    RouteSettings,
    RouteLookup,
    Canonn,
    RouteSystems,
    Edsm,
    Markets,
    Spansh,
    WebViewReload,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) enum Outcome {
    Started,
    Succeeded,
    Failed,
    Cancelled,
    Cached,
    Abandoned,
    Suppressed,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) enum Projection {
    Mining,
    Exobiology,
    Combat,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) enum Playback {
    Started,
    Completed,
    Cancelled,
    Failed,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) enum VrState {
    Disabled,
    RuntimeUnavailable,
    HeadsetUnavailable,
    TrackingUnavailable,
    Dashboard,
    UnverifiedScene,
    Suppressed,
    Calibration,
    SubmissionFailed,
    Obstructed,
    Visible,
    Empty,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) enum Fact {
    Operation {
        kind: Operation,
        outcome: Outcome,
        elapsed_us: u64,
    },
    Projection {
        kind: Projection,
        present: bool,
        notifications: Option<bool>,
    },
    Playback {
        stage: Playback,
        test: bool,
    },
    Vr {
        state: VrState,
        headset: bool,
        tracking: bool,
        game_scene: bool,
        visible: bool,
        calibrated: bool,
    },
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
