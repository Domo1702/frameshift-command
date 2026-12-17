use crate::{db::Database, powerplay::ActivityDetail, state::GalaxyState};
use serde_json::{json, Value};
fn init() -> GalaxyState {
    let mut s = GalaxyState::default();
    s.apply(
        &json!({"event":"Fileheader","gameversion":"4.4","timestamp":"2026-10-23T10:00:00Z"}),
        "header",
        true,
    );
    s.apply(
        &json!({"event":"LoadGame","FID":"P1","Commander":"SYNTHETIC POWERPLAY QA"}),
        "load",
        true,
    );
    s
}
fn event(s: &mut GalaxyState, id: &str, mut v: Value) {
    v["timestamp"] = json!("2026-10-23T10:00:00Z");
    s.apply(&v, id, false);
}
#[test]
fn totals_reconcile_without_adding_awards_and_pledges_are_not_system_controllers() {
    let mut s = init();
    event(
        &mut s,
        "pledge",
        json!({"event":"Powerplay","Power":"Aisling Duval","Rank":34,"Merits":247000}),
    );
    event(
        &mut s,
        "location",
        json!({"event":"FSDJump","StarSystem":"Synthetic Rival","SystemAddress":1,"StarPos":[1,2,3],"ControllingPower":"Jerome Archer","PowerplayState":"Stronghold","PowerplayStateReinforcement":0}),
    );
    event(
        &mut s,
        "merits",
        json!({"event":"PowerplayMerits","Power":"Aisling Duval","MeritsGained":1000,"TotalMerits":247500}),
    );
    event(
        &mut s,
        "merits",
        json!({"event":"PowerplayMerits","Power":"Aisling Duval","MeritsGained":1000,"TotalMerits":247500}),
    );
    event(
        &mut s,
        "duplicate-total",
        json!({"event":"PowerplayMerits","Power":"Aisling Duval","MeritsGained":1000,"TotalMerits":247500}),
    );
    let c = &s.commanders["P1:Live"];
    assert_eq!(c.powerplay.merits, Some(247500));
    assert_eq!(c.powerplay.observed_change, 500);
    assert_eq!(c.powerplay.power.as_deref(), Some("Aisling Duval"));
    assert_eq!(
        c.powerplay.systems["1"].power.as_deref(),
        Some("Jerome Archer")
    );
    assert_eq!(c.powerplay.systems["1"].reinforcement, Some(0));
    assert!(c.powerplay.recent.last().unwrap().system.is_none());
    assert_eq!(
        c.companion.powerplay.as_ref().unwrap().power.as_deref(),
        Some("Aisling Duval")
    );
    event(
        &mut s,
        "correction",
        json!({"event":"PowerplayMerits","Power":"Aisling Duval","TotalMerits":247400}),
    );
    assert_eq!(s.commanders["P1:Live"].powerplay.observed_change, 400);
}
#[test]
fn switching_leaving_missing_fields_rank_and_legacy_are_safe() {
    let mut s = init();
    event(
        &mut s,
        "join",
        json!({"event":"PowerplayJoin","Power":"Aisling Duval"}),
    );
    assert_eq!(s.commanders["P1:Live"].powerplay.merits, None);
    event(
        &mut s,
        "first-total",
        json!({"event":"PowerplayMerits","Power":"Aisling Duval","MeritsGained":500,"TotalMerits":500}),
    );
    assert!(s.commanders["P1:Live"]
        .powerplay
        .recent
        .last()
        .unwrap()
        .delta
        .is_none());
    event(
        &mut s,
        "rank",
        json!({"event":"PowerplayRank","Power":"Aisling Duval","Rank":2}),
    );
    event(
        &mut s,
        "collect",
        json!({"event":"PowerplayCollect","Power":"Aisling Duval","Count":100,"Type":"Test resource"}),
    );
    event(
        &mut s,
        "deliver",
        json!({"event":"PowerplayDeliver","Power":"Aisling Duval","Count":100}),
    );
    assert_eq!(s.commanders["P1:Live"].powerplay.merits, Some(500));
    let details: Vec<_> = s.commanders["P1:Live"]
        .powerplay
        .recent
        .iter()
        .map(|row| row.detail.clone())
        .collect();
    assert_eq!(
        details,
        [
            None,
            Some(ActivityDetail::Reconciled),
            None,
            Some(ActivityDetail::Quantity {
                amount: 100,
                kind: "Test resource".into()
            }),
            Some(ActivityDetail::QuantityUnknown),
        ]
    );
    event(
        &mut s,
        "missing",
        json!({"event":"PowerplayMerits","Power":"Aisling Duval","MeritsGained":500}),
    );
    assert_eq!(s.commanders["P1:Live"].powerplay.merits, Some(500));
    event(
        &mut s,
        "defect",
        json!({"event":"PowerplayDefect","FromPower":"Aisling Duval","ToPower":"Nakato Kaine"}),
    );
    assert!(s.commanders["P1:Live"].powerplay.rank.is_none());
    assert!(s.commanders["P1:Live"].powerplay.merits.is_none());
    event(
        &mut s,
        "late-old",
        json!({"event":"PowerplayMerits","Power":"Aisling Duval","TotalMerits":999}),
    );
    assert!(s.commanders["P1:Live"].powerplay.merits.is_none());
    event(
        &mut s,
        "leave",
        json!({"event":"PowerplayLeave","Power":"Nakato Kaine"}),
    );
    event(
        &mut s,
        "late-left",
        json!({"event":"PowerplayRank","Power":"Nakato Kaine","Rank":90}),
    );
    assert!(s.commanders["P1:Live"].powerplay.power.is_none());
    assert!(s.commanders["P1:Live"].powerplay.rank.is_none());
    s.apply(
        &json!({"event":"Fileheader","gameversion":"3.8","timestamp":"2026-10-23T10:00:00Z"}),
        "legacy-header",
        true,
    );
    s.apply(
        &json!({"event":"LoadGame","FID":"P1","Commander":"SYNTHETIC QA"}),
        "legacy-load",
        true,
    );
    event(
        &mut s,
        "legacy-power",
        json!({"event":"Powerplay","Power":"Zachary Hudson","Rank":4,"Merits":10000}),
    );
    assert_eq!(s.commanders["P1:Legacy"].powerplay.model, "legacy");
    assert!(s.commanders["P1:Live"].powerplay.power.is_none());
}
#[test]
fn new_visits_do_not_inherit_missing_power_fields_and_profiles_are_isolated() {
    let mut s = init();
    event(
        &mut s,
        "a",
        json!({"event":"Location","StarSystem":"A","SystemAddress":1,"StarPos":[0,0,0],"ControllingPower":"Aisling Duval","PowerplayState":"Fortified","PowerplayStateControlProgress":0.5}),
    );
    event(
        &mut s,
        "b",
        json!({"event":"FSDJump","StarSystem":"B","SystemAddress":2,"StarPos":[2,0,0]}),
    );
    assert!(s.commanders["P1:Live"].powerplay.systems["2"]
        .power
        .is_none());
    event(
        &mut s,
        "a2",
        json!({"event":"FSDJump","StarSystem":"A","SystemAddress":1,"StarPos":[0,0,0]}),
    );
    assert!(s.commanders["P1:Live"].powerplay.systems["1"]
        .state
        .is_none());
    event(
        &mut s,
        "second",
        json!({"event":"LoadGame","FID":"P2","Commander":"SECOND SYNTHETIC"}),
    );
    assert!(s.commanders["P2:Live"].powerplay.systems.is_empty());
}
#[test]
fn indexed_history_restart_and_upgrade_preserve_inventory_preferences_and_offsets() {
    let mut db = Database::memory().unwrap();
    let mut events = vec![
        json!({"event":"Fileheader","gameversion":"4.4","timestamp":"2026-10-23T10:00:00Z"}),
        json!({"event":"LoadGame","FID":"P1","Commander":"SYNTHETIC POWERPLAY QA","Credits":123}),
        json!({"event":"Materials","Raw":[{"Name":"iron","Count":10}]}),
        json!({"event":"Powerplay","Power":"Aisling Duval","Merits":0,"Rank":1,"timestamp":"2026-10-23T10:00:00Z"}),
    ];
    for i in 1..=200 {
        events.push(json!({"event":"PowerplayMerits","Power":"Aisling Duval","TotalMerits":i*10,"MeritsGained":10,"timestamp":"2026-10-23T10:00:01Z"}));
    }
    let lines: Vec<_> = events
        .into_iter()
        .enumerate()
        .map(|(i, v)| (i as u64, v))
        .collect();
    db.ingest("Journal.01.log", 1000, "keep-offset", &lines, &[], true)
        .unwrap();
    assert_eq!(db.state.commanders["P1:Live"].powerplay.recent.len(), 150);
    let count: i64 = db
        .connection
        .query_row("SELECT count(*) FROM powerplay_activity", [], |r| r.get(0))
        .unwrap();
    assert_eq!(count, 201);
    assert_eq!(
        db.ingest("Journal.01.log", 1000, "keep-offset", &lines, &[], true)
            .unwrap(),
        0
    );
    assert_eq!(db.state.commanders["P1:Live"].powerplay.merits, Some(2000));
    db.set_pref(
        "powerplay_workspace:live:P1:Live",
        &json!({"targets":[{"note":"Keep my plan"}]}),
    )
    .unwrap();
    db.set_pref("powerplay_projection_version", &json!(0))
        .unwrap();
    db.state.commanders.get_mut("P1:Live").unwrap().powerplay = Default::default();
    db.save_state(db.state.clone()).unwrap();
    let db = Database::open_for_powerplay_test(db.connection);
    let db = db.unwrap();
    assert_eq!(db.state.commanders["P1:Live"].credits, Some(123));
    assert_eq!(db.state.commanders["P1:Live"].materials["iron"].count, 10);
    assert_eq!(db.state.commanders["P1:Live"].powerplay.merits, Some(2000));
    assert_eq!(
        db.checkpoint("Journal.01.log").unwrap(),
        (1000, "keep-offset".into())
    );
    assert_eq!(
        db.get_pref("powerplay_workspace:live:P1:Live")
            .unwrap()
            .unwrap()["targets"][0]["note"],
        "Keep my plan"
    );
}
#[test]
fn activities_saved_with_english_details_still_load() {
    let mut saved = json!({"id":"j:1","timestamp":"2026-10-23T10:00:00Z","session":"s","event":"PowerplayMerits",
        "power":null,"system":null,"location_context":null,"delta":null,"total":null,"reported_gain":null,
        "detail":"Merit balance reconciled; activity attribution unavailable",
        "evidence":{"provider":"Journal","classification":"LIVE_CONFIRMED","observed_at":"2026-10-23T10:00:00Z",
            "retrieved_at":"2026-10-23T10:00:00Z","source_id":"j:1"}});
    let row: crate::powerplay::Activity = serde_json::from_value(saved.clone()).unwrap();
    assert_eq!(row.detail, None);
    saved["detail"] = json!({"code":"quantity","amount":3,"kind":"Goods"});
    let row: crate::powerplay::Activity = serde_json::from_value(saved).unwrap();
    assert_eq!(
        row.detail,
        Some(ActivityDetail::Quantity {
            amount: 3,
            kind: "Goods".into()
        })
    );
}
