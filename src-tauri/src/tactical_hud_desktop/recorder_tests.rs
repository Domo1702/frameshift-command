//! In-memory helper transport. Exercises the real gate, encoder, response parser and watchdog.
use super::*;
use crate::{
    db::Database,
    journal::{self, ReadPlan, TailCut},
};
use std::{fs, io::Write};

pub(crate) fn exercise(dir: &std::path::Path) {
    let mut db = Database::memory().unwrap();
    let path = dir.join("Journal.2026-01-02T000000.01.log");
    let mut input = fs::File::create(&path).unwrap();
    let cut = TailCut::capture(&path).unwrap();
    let stamp = chrono::Utc::now() - chrono::Duration::seconds(2);
    let at = stamp.timestamp_millis();
    writeln!(input,"{}",serde_json::json!({"event":"LoadGame","timestamp":stamp,"FID":"CANARY-FID","Commander":"CANARY-NAME","ShipID":1})).unwrap();
    writeln!(input, "malformed-CANARY").unwrap();
    writeln!(input,"{}",serde_json::json!({"event":"ReceiveText","timestamp":stamp-chrono::Duration::minutes(10),"Message":"CANARY-TEXT"})).unwrap();
    drop(input);
    let batch =
        journal::read_slice(&mut db, dir, &path, ReadPlan::Tail(&cut, 0), &|| false).unwrap();
    assert_eq!(batch.added, 2);
    assert_eq!(batch.live_added, 1);
    let runtime = HudRuntime {
        shared: Arc::new(Shared::default()),
        worker: Mutex::new(None),
    };
    let (tx, commands) = mpsc::sync_channel(4);
    let (responses, rx) = mpsc::sync_channel(4);
    let now = Instant::now();
    let mut running = Running {
        child: (),
        tx,
        rx,
        created: now,
        last_message: now,
        last_sent: now,
        last_scene: None,
        last_gate: (false, false, 0, 0, 0, 0),
        pending: VecDeque::new(),
        last_sample: None,
        reported: None,
        emergency_sent: false,
        id: 0,
        ready: false,
    };
    let mut observation = None;
    for (index, charging) in [false, true, false, true, false].into_iter().enumerate() {
        let status = serde_json::json!({"event":"Status","timestamp":if index==0 {stamp-chrono::Duration::seconds(1)}else{stamp},
            "Flags":16777216,"Flags2":if charging{524288}else{0},"GuiFocus":0});
        runtime.observe(Poll {
            db: &db,
            directory: dir,
            status: Some(&status),
            session_ms: at,
            historical: false,
            history_reconciled: false,
            journal_changed: index == 0,
            clock_correction_ms: 0,
        });
        let mut state = runtime.shared.state.lock().unwrap();
        if index == 0 {
            assert!(state.telemetry.gui_focus.is_none());
            continue;
        }
        let adaptive = &state.production.adaptive.view;
        state.frame=Some(Presentation{enabled:true,configuration:false,configuration_monitor:None,mode:adaptive.layout.wire().to_owned(),visibility:serde_json::from_value(serde_json::json!({
            "galaxy":true,"system":true,"services":true,"panels":true,"communications":true,"scanners":true,
            "other":true,"inactive":true,"hyperspace":true,"surface":false
        })).unwrap(),monitor:0,hotkey:String::new(),fixture_eligible:false,fixture_reason:"CANARY".into(),
        production_session_ms:at,production_revision:state.production.revision(),adaptive_revision:adaptive.presentation_revision,
        vr:None,cards:vec![],fixture_cards:vec![]});
        state.frame_revision += 1;
        observation = state.observation;
        trace::parent(None);
        trace::helper_epoch(1);
        if index == 1 {
            responses
                .send("READY\t2\tD3D11/DirectComposition".into())
                .unwrap();
            responses
                .send("VRSTATUS\t2\tsubmission-failed\t1\t1\t0\t1\t0\t1\t1.2\t4".into())
                .unwrap();
            responses
                .send(format!(
                    "STATUS\t2\t1\t1\t0\t0\t1\t{at}\t1.5\t60\t32\tok\t1"
                ))
                .unwrap();
            running.read_messages(&mut state).unwrap();
        }
        running.send(&mut state, Run::Game).unwrap();
        let line = commands.try_recv().unwrap();
        assert_eq!(
            line.split('\t').nth(5),
            Some(if charging { "0" } else { "1" })
        );
        responses.send(format!("ACK\t2\t{index}\tok")).unwrap();
        running.read_messages(&mut state).unwrap();
    }
    assert!(observation.is_some());
    let mut state = runtime.shared.state.lock().unwrap();
    for (id, focused, minimized, process) in [
        (5, 0, 0, at),
        (6, 1, 1, at),
        (7, 1, 0, at + 4000),
        (8, 1, 0, at),
    ] {
        responses
            .send(format!(
                "STATUS\t2\t1\t{focused}\t{minimized}\t0\t1\t{process}\t1.5\t60\t32\tok\t1"
            ))
            .unwrap();
        running.read_messages(&mut state).unwrap();
        if id == 8 {
            state.frame.as_mut().unwrap().adaptive_revision += 1;
        }
        state.frame_revision += 1;
        running.send(&mut state, Run::Game).unwrap();
        assert_eq!(commands.try_recv().unwrap().split('\t').nth(5), Some("0"));
        responses.send(format!("ACK\t2\t{id}\tok")).unwrap();
        running.read_messages(&mut state).unwrap();
    }
    // A configuration preview can be visible even when the gameplay gate is closed.
    let frame = state.frame.as_mut().unwrap();
    frame.enabled = false;
    frame.configuration = true;
    frame.configuration_monitor = Some(2);
    state.frame_revision += 1;
    running.send(&mut state, Run::Game).unwrap();
    let preview = commands.try_recv().unwrap();
    let fields: Vec<_> = preview.split('\t').collect();
    assert_eq!(&fields[4..6], &["1", "1"]);
    assert_eq!(&fields[7..9], &["0", "2"]);
    responses.send("ACK\t2\t9\tok".into()).unwrap();
    running.read_messages(&mut state).unwrap();
    responses.send("EMERGENCY\t2".into()).unwrap();
    running.read_messages(&mut state).unwrap();
    running.send(&mut state, Run::Game).unwrap();
    assert!(commands.try_recv().unwrap().contains("Emergency\t1"));
    responses.send("ACK\t2\t92\tok".into()).unwrap();
    assert!(running.read_messages(&mut state).is_err());
    assert!(state.status.emergency);
    trace::helper_epoch(2);
    running.id = 0;
    running.emergency_sent = false;
    running.send(&mut state, Run::Game).unwrap();
    assert!(commands.try_recv().unwrap().contains("Emergency\t1"));
    running.pending.front_mut().unwrap().1 = Instant::now() - Duration::from_secs(2);
    assert!(running.read_messages(&mut state).is_err());
    assert!(state.status.emergency);
}
