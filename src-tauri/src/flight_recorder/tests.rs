use super::*;
use std::{fs, io::Write};
use tempfile::tempdir;
use RecorderAction::*;

impl Recorder {
    pub(crate) fn synthetic_comparison(work: impl Fn()) {
        for enabled in [false, true] {
            let temp = tempdir().unwrap();
            let recorder = Self::start(temp.path());
            trace::attach(recorder.producer());
            assert_eq!(
                recorder
                    .control(if enabled { Enable } else { Status })
                    .recording,
                enabled
            );
            work();
            let status = recorder.control(Status);
            stop(&recorder);
            assert!(!status.failed);
            println!(
                "recorder={enabled} drops={} bytes={}",
                status.dropped, status.bytes
            );
            assert_eq!(status.dropped, 0);
        }
    }
}

fn stop(recorder: &Recorder) {
    recorder.shutdown(Instant::now() + Duration::from_secs(5));
    assert!(recorder.worker.lock().unwrap().is_none());
}

fn events(root: &Path) -> Vec<Event> {
    let mut result = Vec::new();
    for entry in fs::read_dir(root).unwrap() {
        let path = entry.unwrap().path();
        if path.extension().is_some_and(|s| s == "segment")
            && path.file_stem().is_some_and(|v| v.len() == 48)
        {
            let bytes = fs::read(path).unwrap();
            let mut data = &bytes[..];
            while !data.is_empty() {
                let size = u32::from_be_bytes(data[..4].try_into().unwrap()) as usize;
                result.push(serde_json::from_slice::<Event>(&data[4..4 + size]).unwrap());
                data = &data[size + 36..];
            }
        }
    }
    result.sort_by_key(|e| (e.session, e.sequence));
    result
}

fn directory(path: &Path) -> PathBuf {
    fs::read_dir(path).unwrap().next().unwrap().unwrap().path()
}

#[test]
fn disabled_is_inert_and_clear_is_scoped() {
    let temp = tempdir().unwrap();
    let recorder = Recorder::start(temp.path());
    assert!(!recorder.control(Status).enabled);
    recorder.ready();
    assert_eq!(fs::read_dir(temp.path()).unwrap().count(), 0);
    assert!(recorder.control(Enable).recording);
    let root = directory(temp.path());
    let other = root.join("unrelated.segment");
    fs::write(&other, b"unrelated").unwrap();
    recorder.ready();
    assert!(!recorder.control(Disable).enabled);
    let before = events(&root);
    recorder.ready();
    assert!(before
        .iter()
        .any(|e| e.observation.payload == Payload::RuntimeReady));
    assert_eq!(events(&root), before);
    assert_eq!(recorder.control(Clear).bytes, 0);
    assert!(events(&root).is_empty());
    assert_eq!(fs::read(other).unwrap(), b"unrelated");
    stop(&recorder);
}

#[test]
fn recovery_preserves_valid_frames_and_reports_truncation() {
    let temp = tempdir().unwrap();
    let first = Recorder::start(temp.path());
    assert!(first.control(Enable).recording);
    stop(&first);
    let root = directory(temp.path());
    let file = fs::read_dir(&root)
        .unwrap()
        .flatten()
        .map(|e| e.path())
        .find(|p| p.extension().is_some_and(|s| s == "segment"))
        .unwrap();
    let original = fs::read(&file).unwrap();
    let partial = file.with_extension("partial");
    fs::rename(&file, &partial).unwrap();
    fs::OpenOptions::new()
        .append(true)
        .open(partial)
        .unwrap()
        .write_all(b"broken")
        .unwrap();
    fs::write(root.join("recovery.tmp"), b"interrupted repair").unwrap();
    let second = Recorder::start(temp.path());
    assert!(second.control(Status).recording);
    assert!(!root.join("recovery.tmp").exists());
    stop(&second);
    assert_eq!(fs::read(file).unwrap(), original);
    let log = events(&root);
    assert!(log.iter().any(|e| e.observation.payload
        == Payload::Recovered {
            interrupted: 1,
            truncated: 1
        }));
    assert!(log
        .iter()
        .any(|e| e.observation.payload == Payload::Started));
}

#[test]
fn concurrent_submission_has_one_durable_order_and_accounts_for_loss() {
    let temp = tempdir().unwrap();
    let recorder = Recorder::start(temp.path());
    assert!(recorder.control(Enable).recording);
    thread::scope(|scope| {
        for _ in 0..8 {
            scope.spawn(|| {
                for _ in 0..4000 {
                    recorder.ready();
                }
            });
        }
    });
    stop(&recorder);
    let log = events(&directory(temp.path()));
    let mut tokens = std::collections::HashSet::new();
    let mut observed = 0;
    let mut lost = 0;
    for (index, event) in log.iter().enumerate() {
        assert_eq!(event.sequence, index as u64 + 1);
        match event.observation.payload {
            Payload::RuntimeReady => {
                assert!(tokens.insert(event.observation.context.token.unwrap()));
                observed += 1;
            }
            Payload::Gap { count } => lost += count,
            _ => {}
        }
    }
    assert_eq!(observed + lost, 32000);
    assert_eq!(log.last().unwrap().observation.payload, Payload::Shutdown);
}

#[test]
fn channel_isolation_and_path_canary_survive_restart() {
    let temp = tempdir().unwrap();
    let dir = temp.path().join("CANARY-FID-1234");
    fs::create_dir(&dir).unwrap();
    let (active, other) = if cfg!(feature = "preview") {
        ("flight-recorder-preview-v1", "flight-recorder-v1")
    } else {
        ("flight-recorder-v1", "flight-recorder-preview-v1")
    };
    fs::create_dir(dir.join(active)).unwrap();
    fs::write(dir.join(active).join("enabled-v2"), b"").unwrap();
    fs::create_dir(dir.join(other)).unwrap();
    fs::write(dir.join(other).join("enabled-v3"), b"").unwrap();
    let recorder = Recorder::start(&dir);
    assert!(!recorder.control(Status).enabled);
    assert!(recorder.control(Enable).recording);
    recorder.ready();
    stop(&recorder);
    for entry in fs::read_dir(dir.join(active)).unwrap() {
        let bytes = fs::read(entry.unwrap().path()).unwrap();
        assert!(!String::from_utf8_lossy(&bytes).contains("CANARY"));
    }
    let next = Recorder::start(&dir);
    assert!(next.control(Status).recording);
    assert!(!next.control(Clear).enabled);
    stop(&next);
    assert!(dir.join(other).join("enabled-v3").exists());
    let last = Recorder::start(&dir);
    assert!(!last.control(Status).recording);
    stop(&last);
}

#[test]
fn operation_outcomes_are_linked_once_and_do_not_cross_consent() {
    use trace::{Fact, Operation, Outcome, Span};
    let temp = tempdir().unwrap();
    let recorder = Recorder::start(temp.path());
    let mut disabled = Span::begin(Some(&recorder), Operation::Canonn);
    recorder.control(Enable);
    disabled.finish(Outcome::Succeeded);
    let mut lookup = Span::begin(Some(&recorder), Operation::RouteLookup);
    lookup.finish(Outcome::Failed);
    lookup.finish(Outcome::Succeeded);
    drop(Span::begin(Some(&recorder), Operation::Markets));
    let mut old = Span::begin(Some(&recorder), Operation::WebViewReload);
    recorder.control(Disable);
    recorder.control(Enable);
    old.finish(Outcome::Succeeded);
    stop(&recorder);
    let log = events(&directory(temp.path()));
    let ops: Vec<_> = log
        .iter()
        .filter_map(|row| match row.observation.payload {
            Payload::Trace {
                fact: Fact::Operation { kind, outcome, .. },
            } => Some((kind, outcome, row.observation.context)),
            _ => None,
        })
        .collect();
    assert_eq!(ops.len(), 5);
    assert_eq!(ops[0].0, Operation::RouteLookup);
    assert_eq!(ops[1].1, Outcome::Failed);
    assert!(ops[0].2.token.is_some());
    assert_eq!(ops[1].2.cause, ops[0].2.token);
    assert_eq!(ops[3].1, Outcome::Abandoned);
    assert_eq!(ops[4].1, Outcome::Started);
}

#[test]
fn full_queue_never_waits_for_a_consumer() {
    let (sender, _receiver) = mpsc::sync_channel(1);
    let recorder = Recorder {
        start: Instant::now(),
        sender,
        health: Arc::new(Health::default()),
        worker: Mutex::new(None),
    };
    recorder.health.generation.store(1, Ordering::Release);
    recorder.ready();
    recorder.ready();
    assert_eq!(recorder.health.lost.load(Ordering::Acquire), 1);
    assert!(std::mem::size_of::<Message>() * CAPACITY <= 1024 * 1024);
}

#[test]
fn closed_schema_rejects_canaries_and_has_reproducible_checkpoints() {
    let observation = Observation::new(
        Instant::now(),
        Component::Recorder,
        Payload::checkpoint(3).unwrap(),
    );
    assert_eq!(observation.payload, Payload::checkpoint(3).unwrap());
    assert_ne!(observation.payload, Payload::checkpoint(4).unwrap());
    let mut value = serde_json::to_value(observation).unwrap();
    value["context"]["fid"] = "CANARY-FID".into();
    assert!(serde_json::from_value::<Observation>(value).is_err());
    assert!(
        serde_json::from_str::<Payload>(r#"{"kind":"Gap","count":1,"error":"CANARY"}"#).is_err()
    );
}

#[test]
fn unknown_schema_is_preserved_and_capture_stops() {
    use sha2::{Digest, Sha256};
    let temp = tempdir().unwrap();
    let first = Recorder::start(temp.path());
    assert!(first.control(Enable).recording);
    stop(&first);
    let root = directory(temp.path());
    let event = Event {
        schema: 2,
        session: [0; 16],
        sequence: 1,
        observation: Observation::new(Instant::now(), Component::Recorder, Payload::Enabled),
    };
    let body = serde_json::to_vec(&event).unwrap();
    let mut frame = (body.len() as u32).to_be_bytes().to_vec();
    frame.extend_from_slice(&body);
    frame.extend_from_slice(&Sha256::digest(&body));
    let path = root.join(format!("{:048x}.partial", 1));
    fs::write(&path, &frame).unwrap();
    let next = Recorder::start(temp.path());
    let status = next.control(Status);
    assert!(status.failed && !status.recording);
    assert_eq!(fs::read(path).unwrap(), frame);
    assert!(!next.control(Clear).failed);
    stop(&next);
}

#[test]
fn invalid_storage_and_competing_writer_fail_closed() {
    let temp = tempdir().unwrap();
    let first = Recorder::start(temp.path());
    assert!(first.control(Enable).recording);
    let second = Recorder::start(temp.path());
    assert!(second.control(Clear).failed);
    assert!(first.control(Status).recording);
    stop(&second);
    stop(&first);
    let file = temp.path().join("unusable");
    fs::write(&file, b"preserve").unwrap();
    let invalid = Recorder::start(&file);
    assert!(invalid.control(Enable).failed);
    stop(&invalid);
    assert_eq!(fs::read(file).unwrap(), b"preserve");
}

#[test]
#[ignore = "local timing probe"]
fn measure_emission() {
    let temp = tempdir().unwrap();
    let recorder = Recorder::start(temp.path());
    for action in [Status, Enable] {
        let status = recorder.control(action);
        assert!(!status.failed);
        let mut times = Vec::with_capacity(10000);
        for _ in 0..100 {
            for _ in 0..100 {
                let start = Instant::now();
                recorder.ready();
                times.push(start.elapsed().as_nanos());
            }
            thread::sleep(Duration::from_millis(5));
        }
        times.sort_unstable();
        println!(
            "{action:?} ns p50={} p95={} p99={} max={} dropped={}",
            times[4999],
            times[9499],
            times[9899],
            times[9999],
            recorder.control(Status).dropped
        );
    }
    stop(&recorder);
}

#[test]
fn journal_to_gate_and_ack_is_linked_and_redacted() {
    use crate::tactical_hud::Decision;
    use trace::{Fact, Helper};
    let temp = tempdir().unwrap();
    let input = tempdir().unwrap();
    let recorder = Recorder::start(temp.path());
    assert!(recorder.control(Enable).recording);
    trace::attach(recorder.producer());
    crate::tactical_hud_desktop::recorder_tests::exercise(input.path());
    stop(&recorder);
    let log = events(&directory(temp.path()));
    assert!(!serde_json::to_string(&log).unwrap().contains("CANARY"));
    let traces: Vec<_> = log
        .iter()
        .filter_map(|row| match row.observation.payload {
            Payload::Trace { fact } => Some((fact, row.observation.context)),
            _ => None,
        })
        .collect();
    let has = |probe: fn(Fact) -> bool| traces.iter().any(|(fact, _)| probe(*fact));
    assert!(has(|f| matches!(
        f,
        Fact::Vr {
            state: trace::VrState::SubmissionFailed,
            visible: false,
            ..
        }
    )));
    for expected in [
        trace::Projection::Combat,
        trace::Projection::Mining,
        trace::Projection::Exobiology,
    ] {
        assert!(
            traces
                .iter()
                .any(|(fact, _)| matches!(fact,Fact::Projection{kind,..} if *kind==expected)),
            "missing {expected:?}"
        );
    }
    assert!(has(|f| matches!(f, Fact::Batch { invalid: 1, .. })));
    assert!(has(|f| matches!(
        f,
        Fact::Admission {
            fresh: false,
            silent: true,
            ..
        }
    )));
    assert!(has(|f| matches!(f, Fact::Applied { .. })));
    assert!(has(|f| matches!(
        f,
        Fact::Production {
            status_before_session: true,
            valid: false,
            ..
        }
    )));
    assert!(has(|f| matches!(
        f,
        Fact::Ack {
            expected: Some(10),
            received: Some(92),
            ok: false,
            ..
        }
    )));
    assert!(has(|f| matches!(f, Fact::Helper(Helper::Watchdog))));
    assert!(traces
        .iter()
        .any(|(f, c)| matches!(f, Fact::Helper(Helper::Hide))
            && c.helper_epoch == Some(2)
            && c.request == Some(1)));
    assert!(has(|f| matches!(
        f,
        Fact::Gate {
            stale: true,
            visible: false,
            ..
        }
    )));
    assert!(has(|f| matches!(
        f,
        Fact::Gate {
            decision: Decision::FeatureDisabled,
            test: true,
            visible: true,
            ..
        }
    )));
    let gates: Vec<_> = traces
        .iter()
        .filter_map(|(f, _)| {
            if let Fact::Gate { decision, .. } = f {
                Some(*decision)
            } else {
                None
            }
        })
        .collect();
    assert_eq!(
        gates,
        [
            Decision::Hyperspace,
            Decision::Eligible,
            Decision::Hyperspace,
            Decision::Eligible,
            Decision::GameInactive,
            Decision::GameMinimized,
            Decision::WaitingForSession,
            Decision::Eligible,
            Decision::FeatureDisabled
        ]
    );
    for (_, context) in traces
        .iter()
        .filter(|(f, _)| matches!(f, Fact::Ack { ok: true, .. }))
    {
        let parent = |c: Context| {
            traces
                .iter()
                .find(|(_, p)| p.token == c.cause && p.token.is_some())
                .copied()
                .unwrap()
        };
        let (sent, command) = parent(*context);
        assert!(matches!(sent, Fact::Helper(Helper::Frame)));
        let (decision, gate) = parent(command);
        assert!(matches!(decision, Fact::Gate { .. }));
        assert!(matches!(parent(gate).0, Fact::Production { .. }));
    }
}

#[test]
fn boundary_is_closed_bounded_and_session_specific() {
    use trace::{Boundary, SnapshotStage};
    let temp = tempdir().unwrap();
    let recorder = Recorder::start(temp.path());
    let frame = Boundary::Snapshot {
        stage: SnapshotStage::Accepted,
        revision: Some(32),
        base: Some(31),
    };
    assert!(!recorder.boundary(0, frame));
    let first = recorder.control(Enable).generation;
    assert!(recorder.boundary(first, frame));
    assert!(!recorder.control(Clear).enabled);
    let second = recorder.control(Enable).generation;
    assert!(!recorder.boundary(first, frame));
    for _ in 0..400 {
        assert!(recorder.boundary(second, frame));
    }
    assert!(recorder.control(Status).dropped > 0);
    stop(&recorder);
    for input in [
        r#"{"Intel":{"stage":"ToolCall","epoch":1,"id":"CANARY"}}"#,
        r#"{"Snapshot":{"stage":"Accepted","revision":-2}}"#,
        r#"{"Snapshot":{"stage":"Unknown"}}"#,
    ] {
        assert!(serde_json::from_str::<Boundary>(input).is_err());
    }
}
