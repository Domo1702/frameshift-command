use super::*;
use crate::flight_recorder::{
    schema::{Context, Observation},
    Component,
};

pub(crate) fn event(sequence: u64, payload: Payload) -> Event {
    Event {
        schema: 1,
        session: [7; 16],
        sequence,
        observation: Observation {
            component: Component::Hud,
            arrival_utc_ms: 1,
            elapsed_us: sequence,
            context: Context {
                request: Some(3),
                helper_epoch: Some(1),
                ..Default::default()
            },
            payload,
        },
    }
}
pub(crate) fn gate(visible: bool) -> Payload {
    let policy=serde_json::from_value(json!({"galaxy":true,"system":true,"services":true,"panels":true,"communications":true,"scanners":true,"other":true,"inactive":true,"hyperspace":true,"surface":true,"srv":true})).unwrap();
    Payload::Trace {
        fact: Fact::Gate {
            enabled: true,
            emergency: false,
            disabled: false,
            policy,
            gui: Some(0),
            supported: true,
            surface: false,
            srv: false,
            hyperspace: false,
            detected: true,
            focused: true,
            minimized: false,
            process_known: true,
            session_delta_ms: -1000,
            stale: true,
            test: false,
            decision: Decision::Eligible,
            visible,
            vr_permitted: false,
            production_revision: 1,
            frame_revision: 2,
        },
    }
}
fn run(events: Vec<Event>, revision: &str) -> Value {
    let mut replay = Replay::new(Some("current"), true);
    for e in events {
        replay.accept(revision, e).unwrap()
    }
    serde_json::from_str(&replay.finish().unwrap()).unwrap()
}

#[test]
fn detects_stale_frame_defect_and_corrected_outcome() {
    let scenario = |visible| {
        vec![
            event(1, Payload::checkpoint(0).unwrap()),
            event(2, gate(visible)),
            event(3, gate(visible)),
        ]
    };
    let wrong = run(scenario(true), "current");
    assert_eq!(wrong["first_divergence"]["id"]["sequence"], 2);
    assert_eq!(wrong["gate_fixture"]["stale"], true);
    let corrected = run(scenario(false), "current");
    assert!(corrected["first_divergence"].is_null());
    assert_eq!(corrected["coverage"], "deterministic_scope");
    let other = run(scenario(true), "another");
    assert_eq!(other["coverage"], "timeline_only");
    assert_eq!(other["counts"]["gates"], 0);
    assert!(other["first_divergence"].is_null());
}

#[test]
fn missing_events_and_checkpoints_are_never_inferred() {
    let partial = run(
        vec![
            event(3, gate(false)),
            event(5, Payload::checkpoint(7).unwrap()),
        ],
        "current",
    );
    assert_eq!(partial["coverage"], "incomplete");
    assert_eq!(partial["counts"]["checkpoints"], 0);
    let broken = run(
        vec![
            event(1, Payload::Gap { count: 4 }),
            event(2, Payload::checkpoint(0).unwrap()),
        ],
        "current",
    );
    assert_eq!(broken["first_divergence"]["divergence"], "checkpoint");
    let mut replay = Replay::new(Some("current"), false);
    replay.accept("current", event(1, gate(true))).unwrap();
    assert!(replay.accept("current", event(1, gate(true))).is_err());
}

#[test]
fn command_epochs_are_isolated_and_observed_ack_errors_are_not_divergences() {
    let send = || {
        event(
            1,
            Payload::Trace {
                fact: Fact::Helper(Helper::Gate),
            },
        )
    };
    let ack = || {
        event(
            2,
            Payload::Trace {
                fact: Fact::Ack {
                    expected: Some(3),
                    received: Some(4),
                    ok: false,
                    elapsed_us: None,
                },
            },
        )
    };
    let matched = run(vec![send(), ack()], "current");
    assert_eq!(matched["counts"]["failed_ack"], 1);
    assert!(matched["first_divergence"].is_null());
    let mut other = ack();
    other.observation.context.helper_epoch = Some(2);
    assert_eq!(
        run(vec![send(), other], "current")["counts"]["missing_links"],
        1
    );
}

#[test]
fn application_links_require_observed_admission() {
    let mut admitted = event(
        1,
        Payload::Trace {
            fact: Fact::Admission {
                origin: 0,
                fresh: true,
                silent: false,
                position: 1,
            },
        },
    );
    admitted.observation.context.token = Some(17);
    let mut applied = event(
        2,
        Payload::Trace {
            fact: Fact::Applied {
                historical: false,
                event: super::super::trace::JournalKind::JumpEnd,
            },
        },
    );
    applied.observation.context.cause = Some(17);
    let report = run(vec![admitted, applied], "current");
    assert_eq!(report["timeline"][1]["detail"]["admitted_sequence"], 1);
    assert_eq!(report["counts"]["linked_applications"], 1);
}

#[test]
fn operation_links_are_observed_even_across_clock_skew() {
    let make = |sequence, outcome| {
        event(
            sequence,
            Payload::Trace {
                fact: Fact::Operation {
                    kind: Operation::Spansh,
                    outcome,
                    elapsed_us: sequence,
                },
            },
        )
    };
    let mut start = make(1, Outcome::Started);
    start.observation.context.token = Some(19);
    let mut end = make(2, Outcome::Failed);
    end.observation.context.cause = Some(19);
    end.observation.arrival_utc_ms = -900000;
    let report = run(vec![start, end], "current");
    assert_eq!(report["timeline"][1]["detail"]["started_sequence"], 1);
    assert_eq!(report["timeline"][1]["checked"], false);
    assert_eq!(report["counts"]["missing_links"], 0);
}

#[test]
fn replay_core_has_no_io_adapters() {
    for source in [
        include_str!("../replay.rs"),
        include_str!("../bundle/offline.rs"),
    ] {
        for denied in [
            "std::fs",
            "std::net",
            "std::process",
            "reqwest",
            "tauri::",
            "Database::open",
            "keyring",
            "Utc::now",
            "tokio::",
            "std::env::",
        ] {
            assert!(!source.contains(denied), "{denied}");
        }
    }
}
#[test]
fn isolated_fixture_is_repeatable() {
    let first = fixture().unwrap();
    assert_eq!(first, fixture().unwrap());
    assert!(!first.contains("REPLAY01"));
    assert_eq!(serde_json::from_str::<Value>(&first).unwrap()["steps"], 8);
}
