//! Pure replay of the captured policy inputs. Never reconstruct redacted game data.
use super::{
    trace::{Boundary, Fact, Helper, Operation, Outcome},
    Event, Payload,
};
use crate::tactical_hud::{decision, Decision, Game, Telemetry};
use serde::Serialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, VecDeque},
    io,
};

fn invalid() -> io::Error {
    io::ErrorKind::InvalidData.into()
}

#[derive(Default)]
struct Session {
    ordinal: usize,
    last: u64,
    full_prefix: bool,
    drops: u64,
    operations: BTreeMap<u64, (Operation, u64)>,
    admissions: BTreeMap<u64, u64>,
    pending: BTreeMap<u64, VecDeque<u64>>,
}

#[derive(Serialize, Clone, Copy)]
struct Id {
    session: usize,
    sequence: u64,
}

#[derive(Default, Serialize)]
struct Counts {
    events: u32,
    gates: u32,
    checkpoints: u32,
    acknowledgements: u32,
    divergences: u32,
    failed_ack: u32,
    missing_links: u32,
    unresolved_commands: usize,
    linked_applications: u32,
    losses: u64,
    gaps: u32,
    interrupted: u32,
    timeline_only: u32,
}

pub(super) struct Replay {
    compiled: Option<&'static str>,
    source: String,
    exact: bool,
    sessions: BTreeMap<[u8; 16], Session>,
    counts: Counts,
    digest: Sha256,
    timeline: Vec<Value>,
    first: Option<Value>,
    include_gate: bool,
    gate: Option<Value>,
}
impl Replay {
    pub fn new(compiled: Option<&'static str>, include_gate: bool) -> Self {
        Self {
            compiled,
            include_gate,
            source: String::new(),
            exact: false,
            sessions: BTreeMap::new(),
            counts: Counts::default(),
            digest: Sha256::new(),
            timeline: Vec::new(),
            first: None,
            gate: None,
        }
    }

    pub fn accept(&mut self, revision: &str, event: Event) -> io::Result<()> {
        if self.source.is_empty() {
            self.source = revision.into();
            self.exact = self.compiled == Some(revision);
        }
        let ordinal = self.sessions.len() + 1;
        let session = self
            .sessions
            .entry(event.session)
            .or_insert_with(|| Session {
                ordinal,
                full_prefix: true,
                ..Default::default()
            });
        let id = Id {
            session: session.ordinal,
            sequence: event.sequence,
        };
        let c = &mut self.counts;
        if event.sequence <= session.last {
            return Err(invalid());
        }
        if event.sequence - session.last != 1 {
            session.full_prefix = false;
            session.pending.clear();
            session.admissions.clear();
            session.operations.clear();
            c.gaps += 1;
        }
        session.last = event.sequence;
        c.events += 1;
        let observation = event.observation;
        let context = observation.context;
        let mut mismatch = None;
        let mut checked = false;
        let mut detail = Value::Null;
        let kind = match observation.payload {
            Payload::Gap { count } => {
                c.losses = c.losses.saturating_add(count);
                session.drops = session.drops.checked_add(count).ok_or_else(invalid)?;
                session.pending.clear();
                session.admissions.clear();
                session.operations.clear();
                "gap"
            }
            Payload::Recovered { interrupted, .. } => {
                c.interrupted = c.interrupted.saturating_add(interrupted);
                "recovery"
            }
            Payload::Checkpoint { scope, digest } => {
                if scope.version != 1 {
                    return Err(invalid());
                }
                if self.exact && session.full_prefix {
                    checked = true;
                    c.checkpoints += 1;
                    let actual = Payload::checkpoint_for(session.drops, scope.preview)?;
                    if actual != (Payload::Checkpoint { scope, digest }) {
                        mismatch = Some("checkpoint")
                    }
                }
                "checkpoint"
            }
            Payload::Trace { fact } => match fact {
                Fact::Gate {
                    enabled,
                    emergency,
                    disabled,
                    policy,
                    gui,
                    supported,
                    surface,
                    srv,
                    hyperspace,
                    detected,
                    focused,
                    minimized,
                    process_known,
                    session_delta_ms,
                    stale,
                    test,
                    decision: expected,
                    visible,
                    ..
                } => {
                    if !(-1001..=0).contains(&session_delta_ms) || gui.is_some_and(|g| g > 11) {
                        return Err(invalid());
                    }
                    if self.exact && !test {
                        // Only the threshold relative to process start is observable.
                        let started_ms = if process_known { 2000 } else { 0 };
                        let game = Game {
                            detected,
                            focused,
                            minimized,
                            started_ms,
                        };
                        let telemetry = Telemetry {
                            gui_focus: gui,
                            session_ms: started_ms + session_delta_ms,
                            player_supported: supported,
                            surface,
                            srv,
                            hyperspace,
                        };
                        let actual =
                            decision(enabled, emergency, disabled, policy, telemetry, game);
                        let show = actual == Decision::Eligible && !stale;
                        checked = true;
                        c.gates += 1;
                        detail = json!({"recorded":expected,"actual":actual,"visible":show,"recorded_visible":visible});
                        if actual != expected || show != visible {
                            mismatch = Some("desktop_gate");
                            if self.include_gate && self.gate.is_none() {
                                self.gate = Some(json!({
                                    "schema":1,"id":id,"enabled":enabled,"emergency":emergency,
                                    "disabled":disabled,"policy":policy,"gui":gui,"supported":supported,
                                    "surface":surface,"srv":srv,"hyperspace":hyperspace,
                                    "detected":detected,"focused":focused,"minimized":minimized,
                                    "process_known":process_known,"session_delta_ms":session_delta_ms,
                                    "stale":stale,"expected":expected,"visible":visible
                                }));
                            }
                        }
                    }
                    "gate"
                }
                Fact::Helper(stage) => {
                    detail = json!(stage);
                    if let Some(epoch) = context.helper_epoch {
                        if matches!(
                            stage,
                            Helper::Frame | Helper::Gate | Helper::Hide | Helper::Resume
                        ) {
                            if let Some(request) = context.request {
                                session.pending.entry(epoch).or_default().push_back(request);
                            }
                        }
                    }
                    "helper"
                }
                Fact::Ack {
                    expected,
                    received,
                    ok,
                    ..
                } => {
                    if !ok {
                        c.failed_ack += 1
                    }
                    let pending = context
                        .helper_epoch
                        .and_then(|epoch| session.pending.get_mut(&epoch))
                        .and_then(VecDeque::pop_front);
                    if pending.is_none() {
                        c.missing_links += 1
                    } else if self.exact {
                        c.acknowledgements += 1;
                        checked = true;
                        if expected != pending || (ok && pending != received) {
                            mismatch = Some("ack_order")
                        }
                    }
                    detail = json!({"ok":ok,"matched":expected.is_some()&&expected==received});
                    "ack"
                }
                Fact::Operation {
                    kind,
                    outcome,
                    elapsed_us,
                } => {
                    let started = if outcome == Outcome::Started {
                        if let Some(token) = context.token {
                            if session
                                .operations
                                .insert(token, (kind, id.sequence))
                                .is_some()
                            {
                                return Err(invalid());
                            }
                        }
                        None
                    } else {
                        let prior = context
                            .cause
                            .and_then(|token| session.operations.remove(&token));
                        match prior {
                            Some((original, sequence)) if original == kind => Some(sequence),
                            _ => {
                                c.missing_links += 1;
                                None
                            }
                        }
                    };
                    detail = json!({"operation":kind,"outcome":outcome,"elapsed_us":elapsed_us,"started_sequence":started});
                    "operation"
                }
                Fact::Projection {
                    kind,
                    present,
                    notifications,
                } => {
                    detail = json!({"domain":kind,"present":present,"notifications":notifications});
                    "projection"
                }
                Fact::Vr {
                    state,
                    visible,
                    tracking,
                    ..
                } => {
                    detail = json!({"state":state,"visible":visible,"tracking":tracking});
                    "vr_observed"
                }
                Fact::Playback { stage, test } => {
                    detail = json!({"stage":stage,"test":test});
                    "playback"
                }
                Fact::Status {
                    focused,
                    minimized,
                    visible,
                    ..
                } => {
                    detail = json!([focused, minimized, visible]);
                    "focus"
                }
                Fact::Action { emergency } => {
                    detail = json!(emergency);
                    "user_action"
                }
                Fact::Admission { fresh, silent, .. } => {
                    if let Some(token) = context.token {
                        if session.admissions.insert(token, id.sequence).is_some() {
                            return Err(invalid());
                        }
                    }
                    detail = json!([fresh, silent]);
                    "admission"
                }
                Fact::Applied { event, .. } => {
                    let admitted = context
                        .cause
                        .and_then(|cause| session.admissions.remove(&cause));
                    if admitted.is_some() {
                        c.linked_applications += 1
                    } else {
                        c.missing_links += 1
                    }
                    detail = json!({"event":event,"admitted_sequence":admitted});
                    "applied"
                }
                Fact::Rejected { .. } => "rejected",
                Fact::Production { valid, failed, .. } => {
                    detail = json!([valid, failed]);
                    "production"
                }
                Fact::Boundary(Boundary::Intel { stage, .. }) => {
                    detail = json!(stage);
                    "intel"
                }
                Fact::Boundary(Boundary::Snapshot { stage, .. }) => {
                    detail = json!(stage);
                    "snapshot"
                }
                Fact::Boundary(Boundary::Loss { count }) => {
                    c.losses = c.losses.saturating_add(count.into());
                    "web_loss"
                }
                _ => "observation",
            },
            _ => "lifecycle",
        };
        if !checked {
            c.timeline_only += 1
        }
        let row =
            json!({"id":id,"kind":kind,"detail":detail,"checked":checked,"divergence":mismatch});
        if mismatch.is_some() {
            c.divergences += 1;
            if self.first.is_none() {
                self.first = Some(row.clone())
            }
        }
        self.digest.update(serde_json::to_vec(&row)?);
        if self.timeline.len() < 512 {
            self.timeline.push(row)
        }
        Ok(())
    }

    pub fn finish(self) -> io::Result<String> {
        let mut c = self.counts;
        c.unresolved_commands = self
            .sessions
            .values()
            .flat_map(|session| session.pending.values())
            .map(VecDeque::len)
            .sum();
        if c.events == 0 {
            return Err(invalid());
        }
        let incomplete = c.losses > 0
            || c.gaps > 0
            || c.interrupted > 0
            || c.missing_links > 0
            || c.unresolved_commands > 0
            || c.checkpoints == 0;
        let coverage = if !self.exact {
            "timeline_only"
        } else if incomplete {
            "incomplete"
        } else if c.gates + c.acknowledgements > 0 {
            "deterministic_scope"
        } else {
            "timeline_only"
        };
        Ok(json!({
            "schema":1, "export_revision":self.source, "replay_revision":self.compiled,
            "revision_match":self.exact, "coverage":coverage, "complete_session_verified":false,
            "scope":["desktop_gate","ack_order","recorder_lifecycle"],
            "counts":c, "first_divergence":self.first, "gate_fixture":self.gate,
            "digest":format!("{:x}",self.digest.finalize()),
            "timeline_truncated":c.events>512, "timeline":self.timeline
        })
        .to_string())
    }
}

/// Embedded fixture only. No journal filename, path or user-controlled event is accepted.
pub fn fixture() -> io::Result<String> {
    fixture_at(|offset| {
        chrono::DateTime::from_timestamp_millis(1_800_000_000_000 + offset).ok_or_else(invalid)
    })
}

fn fixture_at(
    clock: impl Fn(i64) -> io::Result<chrono::DateTime<chrono::Utc>>,
) -> io::Result<String> {
    let mut db = crate::db::Database::memory().map_err(|_| invalid())?;
    let scenarios: Value =
        serde_json::from_str(include_str!("../../../fixtures/tactical-hud-replay.json"))?;
    let scenario = "Flight and missions";
    let entries = scenarios[scenario].as_array().ok_or_else(invalid)?;
    let mut hash = Sha256::new();
    for (index, entry) in entries.iter().enumerate() {
        let now = clock(entry["offset"].as_i64().ok_or_else(invalid)?)?;
        let mut data = entry["data"].clone();
        data["timestamp"] = json!(now.to_rfc3339());
        db.state
            .apply_at(&data, &format!("fixture-{index}"), true, now);
        let frame = crate::hud_telemetry::replay(scenario, index + 1).map_err(|_| invalid())?;
        let value = serde_json::to_value(frame)?;
        let scoped = json!([
            db.state.events_processed,
            db.state.active.is_some(),
            db.state.commanders.len(),
            value["cursor"],
            value["simulatedAt"],
            value["last"],
            value["view"]["adaptive"]["activity"],
            value["view"]["revision"],
            value["view"]["lifecycle"]
        ]);
        hash.update(serde_json::to_vec(&scoped)?);
    }
    Ok(json!({"schema":1,"fixture":"flight_missions","steps":entries.len(),"applied":db.state.events_processed,"digest":format!("{:x}",hash.finalize())}).to_string())
}

#[cfg(test)]
pub(super) mod tests;
