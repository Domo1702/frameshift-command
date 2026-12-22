//! Closed, bounded wire types. No caller-supplied strings or JSON.
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::time::Instant;

#[derive(Clone, Copy, Serialize, Deserialize, Debug, PartialEq, Eq)]
pub(super) enum Component {
    Application,
    Recorder,
    Journal,
    State,
    Snapshot,
    Hud,
    Helper,
    Voice,
    WebView,
    Navigation,
    Provider,
}

#[derive(Clone, Copy, Serialize, Deserialize, Debug, PartialEq, Eq)]
pub(super) enum Coverage {
    RecorderLifecycle,
}

#[derive(Clone, Copy, Serialize, Deserialize, Debug, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub(super) struct Scope {
    pub(super) version: u8,
    coverage: Coverage,
    drops: u64,
    pub(super) preview: bool,
}

#[derive(Clone, Copy, Serialize, Deserialize, Debug, PartialEq, Eq)]
#[serde(tag = "kind", deny_unknown_fields)]
pub(super) enum Payload {
    Trace { fact: super::trace::Fact },
    Started,
    Enabled,
    RuntimeReady,
    Disabled,
    Shutdown,
    Cancelled,
    Recovered { interrupted: u32, truncated: u32 },
    Gap { count: u64 },
    Checkpoint { scope: Scope, digest: [u8; 32] },
}

impl Payload {
    pub(super) fn checkpoint(drops: u64) -> std::io::Result<Self> {
        Self::checkpoint_for(drops, cfg!(feature = "preview"))
    }
    pub(super) fn checkpoint_for(drops: u64, preview: bool) -> std::io::Result<Self> {
        let scope = Scope {
            version: 1,
            coverage: Coverage::RecorderLifecycle,
            drops,
            preview,
        };
        // Struct field order and integer-only encoding are part of checkpoint version 1.
        let digest = Sha256::digest(serde_json::to_vec(&scope)?).into();
        Ok(Self::Checkpoint { scope, digest })
    }
}

#[derive(Clone, Copy, Default, Serialize, Deserialize, Debug, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub(crate) struct Context {
    pub token: Option<u64>,
    pub cause: Option<u64>,
    pub source_utc_ms: Option<i64>,
    pub request: Option<u64>,
    pub connection_epoch: Option<u64>,
    pub helper_epoch: Option<u64>,
    pub revision: Option<u64>,
}

#[derive(Clone, Copy, Serialize, Deserialize, Debug, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub(super) struct Observation {
    pub component: Component,
    pub arrival_utc_ms: i64,
    pub elapsed_us: u64,
    pub context: Context,
    pub payload: Payload,
}

impl Observation {
    pub(super) fn new(start: Instant, component: Component, payload: Payload) -> Self {
        Self {
            component,
            arrival_utc_ms: chrono::Utc::now().timestamp_millis(),
            elapsed_us: start.elapsed().as_micros().try_into().unwrap_or(u64::MAX),
            context: Context::default(),
            payload,
        }
    }
}

#[derive(Serialize, Deserialize, Debug, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub(super) struct Event {
    pub schema: u8,
    pub session: [u8; 16],
    pub sequence: u64,
    pub observation: Observation,
}
