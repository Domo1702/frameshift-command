use crate::{db::Database, journal, state::GalaxyState};
use serde_json::{json, Value};
#[test]
fn ring_hotspot_events_cannot_rename_or_remap_the_parent_planet_or_reannounce_biology() {
    let mut s = setup();
    run(&mut s, jump("A", 1, "2026-10-23T10:00:00Z"));
    run(
        &mut s,
        json!({"event":"Scan","SystemAddress":1,"BodyID":2,"BodyName":"A 2","Radius":1000000,"Landable":true}),
    );
    run(
        &mut s,
        json!({"event":"SAASignalsFound","SystemAddress":1,"BodyID":2,"BodyName":"A 2","Signals":[{"Type":"$SAA_SignalType_Biological;","Count":2}]}),
    );
    run(
        &mut s,
        json!({"event":"SAASignalsFound","SystemAddress":1,"BodyID":2,"BodyName":"A 2 A Ring","Signals":[{"Type":"Platinum","Count":1}]}),
    );
    let c = &s.commanders["F1:Live"];
    assert!(c.surface_bodies.contains_key("1:A 2"));
    assert_eq!(c.surface_bodies["1:A 2"].body, "A 2");
    assert_eq!(c.explorer.systems["1"].body_ids["2"], "1:A 2");
    assert_eq!(c.hotspots.len(), 1);
    assert!(!c.explorer.recent.last().unwrap().biological_confirmed);
}
fn setup() -> GalaxyState {
    let mut s = GalaxyState::default();
    s.apply(&json!({"event":"LoadGame","FID":"F1","Commander":"Explorer","timestamp":"2026-10-23T10:00:00Z"}),"test",false);
    s
}
fn run(s: &mut GalaxyState, event: Value) {
    s.apply(&event, "test", false);
}
fn jump(name: &str, id: u64, t: &str) -> Value {
    json!({"event":"FSDJump","StarSystem":name,"SystemAddress":id,"StarPos":[id,0,0],"timestamp":t})
}
fn route() -> Value {
    json!({"event":"NavRoute","timestamp":"2026-10-23T10:01:00Z","Route":[{"StarSystem":"A","SystemAddress":1},{"StarSystem":"B","SystemAddress":2},{"StarSystem":"C","SystemAddress":3},{"StarSystem":"D","SystemAddress":4}]})
}
#[test]
fn route_reconciliation_marks_only_actual_arrivals_and_clears() {
    let mut s = setup();
    run(&mut s, jump("A", 1, "2026-10-23T10:00:30Z"));
    run(&mut s, route());
    run(
        &mut s,
        json!({"event":"CarrierJump","StarSystem":"D","SystemAddress":4,"timestamp":"2026-10-23T10:02:00Z"}),
    );
    let r = s.commanders["F1:Live"].explorer.route.as_ref().unwrap();
    assert_eq!(r.current_index, Some(3));
    assert!(r.stops[1].visited_at.is_none());
    assert!(r.stops[2].visited_at.is_none());
    assert!(r.stops[3].visited_at.is_some());
    run(
        &mut s,
        json!({"event":"NavRouteClear","timestamp":"2026-10-23T10:03:00Z"}),
    );
    assert!(s.commanders["F1:Live"].explorer.route.is_none());
    assert!(s.commanders["F1:Live"].companion.nav_route.is_none());
    assert_eq!(s.commanders["F1:Live"].explorer.systems.len(), 2);
}
#[test]
fn addresses_override_names_and_recalculation_does_not_retain_future_visits() {
    let mut s = setup();
    run(&mut s, jump("A", 9, "2026-10-23T10:00:30Z"));
    run(&mut s, route());
    assert_eq!(
        s.commanders["F1:Live"]
            .explorer
            .route
            .as_ref()
            .unwrap()
            .current_index,
        None
    );
    run(&mut s, jump("B", 2, "2026-10-23T10:02:00Z"));
    let mut r = route();
    r["timestamp"] = json!("2026-10-23T10:03:00Z");
    r["Route"] = json!([{"StarSystem":"B","SystemAddress":2},{"StarSystem":"E","SystemAddress":5}]);
    run(&mut s, r);
    let c = &s.commanders["F1:Live"];
    let route = c.explorer.route.as_ref().unwrap();
    assert_eq!(route.stops.len(), 2);
    assert_eq!(route.current_index, Some(0));
}
#[test]
fn companion_route_older_than_last_journal_event_is_valid_but_not_older_than_clear() {
    let dir = tempfile::tempdir().unwrap();
    let mut db = Database::memory().unwrap();
    db.state = setup();
    run(&mut db.state, jump("A", 1, "2026-10-23T10:02:00Z"));
    std::fs::write(dir.path().join("NavRoute.json"), route().to_string()).unwrap();
    assert!(journal::reconcile_companions(&mut db, dir.path()).unwrap());
    assert_eq!(
        db.state.commanders["F1:Live"]
            .explorer
            .route
            .as_ref()
            .unwrap()
            .current_index,
        Some(0)
    );
    run(
        &mut db.state,
        json!({"event":"NavRouteClear","timestamp":"2026-10-23T10:03:00Z"}),
    );
    assert!(!journal::reconcile_companions(&mut db, dir.path()).unwrap());
    assert!(db.state.commanders["F1:Live"].explorer.route.is_none());
}
#[test]
fn scan_merges_partial_physical_fields_with_mapping_and_signals() {
    let mut s = setup();
    run(&mut s, jump("A", 1, "2026-10-23T10:00:30Z"));
    for v in [
        json!({"event":"SAAScanComplete","SystemAddress":1,"BodyID":2,"BodyName":"A 2","timestamp":"2026-10-23T10:01:00Z"}),
        json!({"event":"Scan","SystemAddress":1,"BodyID":2,"BodyName":"A 2","Radius":1000000,"SurfaceTemperature":190,"Landable":true,"timestamp":"2026-10-23T10:02:00Z"}),
        json!({"event":"SAASignalsFound","SystemAddress":1,"BodyID":2,"BodyName":"A 2","Signals":[{"Type":"$SAA_SignalType_Biological;","Count":4}],"Genuses":[{"Genus":"$Codex_Ent_Stratum_Genus_Name;"}],"timestamp":"2026-10-23T10:03:00Z"}),
        json!({"event":"Scan","SystemAddress":1,"BodyID":2,"BodyName":"A 2","Landable":true,"timestamp":"2026-10-23T10:04:00Z"}),
    ] {
        run(&mut s, v);
    }
    let b = &s.commanders["F1:Live"].surface_bodies["1:A 2"];
    assert_eq!(b.radius, Some(1_000_000.0));
    assert_eq!(b.biological_signals(), Some(4));
    assert!(b.mapped_at.is_some());
    assert_eq!(b.genuses.as_ref().map(Vec::len), Some(1));
}
fn organic(kind: &str, body: u64, t: &str) -> Value {
    json!({"event":"ScanOrganic","ScanType":kind,"SystemAddress":1,"Body":body,"Genus":"$Codex_Ent_Stratum_Genus_Name;","Species":"$Codex_Ent_Stratum_07_Name;","Variant":"$Codex_Ent_Stratum_07_A_Name;","timestamp":t})
}
#[test]
fn organic_transitions_duplicates_partial_history_body_isolation_and_analysis() {
    let mut s = setup();
    run(&mut s, jump("A", 1, "2026-10-23T10:00:30Z"));
    let log = organic("Log", 2, "2026-10-23T10:01:00Z");
    run(&mut s, log.clone());
    assert_eq!(
        s.commanders["F1:Live"]
            .explorer
            .recent
            .last()
            .unwrap()
            .species_id
            .as_deref(),
        log["Species"].as_str()
    );
    run(&mut s, log);
    run(&mut s, organic("Sample", 2, "2026-10-23T10:02:00Z"));
    run(&mut s, organic("Sample", 3, "2026-10-23T10:03:00Z"));
    let c = &s.commanders["F1:Live"];
    assert_eq!(c.explorer.organics.len(), 2);
    assert_eq!(
        c.explorer
            .organics
            .values()
            .find(|r| r.body_id == Some(2))
            .unwrap()
            .progress,
        Some(2)
    );
    assert!(c
        .explorer
        .organics
        .values()
        .find(|r| r.body_id == Some(3))
        .unwrap()
        .progress
        .is_none());
    run(&mut s, organic("Analyze", 2, "2026-10-23T10:04:00Z"));
    assert_eq!(
        s.commanders["F1:Live"]
            .explorer
            .organics
            .values()
            .find(|r| r.body_id == Some(2))
            .unwrap()
            .progress,
        Some(3)
    );
}
#[test]
fn organic_positions_require_recent_same_planet_status() {
    let mut s = setup();
    run(&mut s, jump("A", 1, "2026-10-23T10:00:30Z"));
    run(
        &mut s,
        json!({"event":"Scan","SystemAddress":1,"BodyID":2,"BodyName":"A 2","timestamp":"2026-10-23T10:01:00Z"}),
    );
    run(
        &mut s,
        json!({"event":"Status","BodyName":"A 3","Latitude":0,"Longitude":179.9,"PlanetRadius":1000000,"Flags":2097152,"timestamp":"2026-10-23T10:02:00Z"}),
    );
    run(&mut s, organic("Log", 2, "2026-10-23T10:02:01Z"));
    assert!(s.commanders["F1:Live"]
        .explorer
        .organics
        .values()
        .next()
        .unwrap()
        .samples
        .is_empty());
    run(
        &mut s,
        json!({"event":"Status","BodyName":"A 2","Latitude":0,"Longitude":179.9,"PlanetRadius":1000000,"Flags":2097152,"timestamp":"2026-10-23T10:03:00Z"}),
    );
    run(&mut s, organic("Sample", 2, "2026-10-23T10:03:01Z"));
    assert_eq!(
        s.commanders["F1:Live"]
            .explorer
            .organics
            .values()
            .next()
            .unwrap()
            .samples
            .len(),
        1
    );
}
#[test]
fn sales_and_commanders_are_idempotent_and_isolated() {
    let mut s = setup();
    let sale = json!({"event":"SellOrganicData","timestamp":"2026-10-23T10:01:00Z","BioData":[{"Value":100,"Bonus":400}]});
    run(&mut s, sale.clone());
    run(&mut s, sale);
    assert_eq!(s.commanders["F1:Live"].explorer.sales.len(), 1);
    assert_eq!(
        s.commanders["F1:Live"]
            .explorer
            .sales
            .values()
            .next()
            .unwrap()
            .total,
        Some(500)
    );
    run(
        &mut s,
        json!({"event":"LoadGame","FID":"F2","Commander":"Other"}),
    );
    assert!(s.commanders["F2:Live"].explorer.sales.is_empty());
}
#[test]
fn projection_upgrade_and_restart_preserve_inventory_offsets_and_index() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("qa.sqlite");
    {
        let mut db = Database::open(&path).unwrap();
        let events = [
            json!({"event":"LoadGame","FID":"F1","Commander":"Explorer","Credits":123}),
            jump("A", 1, "2026-10-23T10:00:30Z"),
            route(),
            organic("Analyse", 2, "2026-10-23T10:02:00Z"),
        ];
        db.ingest(
            "Journal.1.log",
            999,
            "prefix",
            &events
                .into_iter()
                .enumerate()
                .map(|(i, v)| (i as u64, v))
                .collect::<Vec<_>>(),
            &[],
            true,
        )
        .unwrap();
        db.set_pref("keep", &json!("layout")).unwrap();
        db.set_pref("explorer_projection_version", &json!(0))
            .unwrap();
    }
    let db = Database::open(&path).unwrap();
    let c = &db.state.commanders["F1:Live"];
    assert_eq!(c.credits, Some(123));
    assert_eq!(c.explorer.organics.len(), 1);
    assert_eq!(
        db.checkpoint("Journal.1.log").unwrap(),
        (999, "prefix".into())
    );
    assert_eq!(db.get_pref("keep").unwrap(), Some(json!("layout")));
    let count: i64 = db
        .connection
        .query_row(
            "SELECT COUNT(*) FROM explorer_records WHERE commander='F1:Live' AND kind='history'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    assert!(count >= 3);
}
#[test]
fn status_updates_do_not_reindex_history() {
    let mut s = setup();
    for i in 0..1000 {
        run(
            &mut s,
            jump(
                &format!("System {i}"),
                i,
                &format!("2026-10-23T10:{:02}:{:02}Z", i / 60, i % 60),
            ),
        );
    }
    let before = s.commanders["F1:Live"].explorer.revision;
    for _ in 0..100 {
        run(&mut s, json!({"event":"Status","Latitude":0,"Longitude":0}));
    }
    assert_eq!(s.commanders["F1:Live"].explorer.revision, before);
    assert_eq!(s.commanders["F1:Live"].explorer.systems.len(), 1000);
}
#[test]
fn history_from_an_older_save_moves_to_the_records_table_and_still_counts_as_seen() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("old.sqlite");
    let mut db = Database::open(&path).unwrap();
    let died = json!({"event":"Died","timestamp":"2026-11-01T10:00:00Z"});
    db.state.apply(
        &json!({"event":"LoadGame","FID":"F1","Commander":"QA","timestamp":"2026-11-01T09:00:00Z"}),
        "test",
        true,
    );
    db.state.apply(&died, "test", true);
    let mut old = db.state.clone();
    // An older save kept the history inside the projection.
    let key = crate::db::digest(died.to_string().as_bytes());
    let c = old.commanders.get_mut("F1:Live").unwrap();
    c.explorer.new_history.clear();
    c.explorer.last_death = String::new();
    let mut raw = serde_json::to_value(&old).unwrap();
    raw["commanders"]["F1:Live"]["explorer"]["history"] = json!({ key.clone(): {"id":key,"event":"Died","timestamp":"2026-11-01T10:00:00Z","system":""} });
    db.connection
        .execute(
            "INSERT INTO projection(id,data) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
            [raw.to_string()],
        )
        .unwrap();
    drop(db);
    let mut db = Database::open(&path).unwrap();
    assert_eq!(
        db.state.commanders["F1:Live"].explorer.last_death,
        "2026-11-01T10:00:00Z"
    );
    assert_eq!(db.explorer_history("F1:Live").unwrap().len(), 1);
    // The same event again is recognised as already applied.
    let mut next = db.state.clone();
    next.apply(&died, "again", true);
    assert!(next.commanders["F1:Live"].explorer.new_history.is_empty());
    db.save_state(next).unwrap();
    assert_eq!(db.explorer_history("F1:Live").unwrap().len(), 1);
    // A new observation is written to the table, not the projection.
    let mut next = db.state.clone();
    next.apply(
        &json!({"event":"Died","timestamp":"2026-11-02T10:00:00Z"}),
        "new",
        true,
    );
    db.save_state(next).unwrap();
    assert_eq!(db.explorer_history("F1:Live").unwrap().len(), 2);
    assert_eq!(
        db.state.commanders["F1:Live"].explorer.last_death,
        "2026-11-02T10:00:00Z"
    );
    let projection: String = db
        .connection
        .query_row("SELECT data FROM projection WHERE id=1", [], |r| r.get(0))
        .unwrap();
    let projection: Value = serde_json::from_str(&projection).unwrap();
    assert!(projection["commanders"]["F1:Live"]["explorer"]
        .get("history")
        .is_none());
}
