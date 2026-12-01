use crate::{navigation::*, state::Commander};
use serde_json::{json, Value};
#[test]
fn direct_tracking_keeps_paused_progress_and_validates_the_vehicle() {
    let mut c = c("galaxy");
    action(&mut c, "confirm", Value::Null, "2026-11-02T10:01:00Z").unwrap();
    action(&mut c, "pause", Value::Null, "2026-11-02T10:02:00Z").unwrap();
    c.navigation.routes[0].reviewed = false;
    let progress = c.navigation.routes[0].completed.clone();
    assert!(action(&mut c, "activate", json!("r"), "2026-11-02T10:03:00Z").is_err());
    action(&mut c, "track", json!("r"), "2026-11-02T10:04:00Z").unwrap();
    assert_eq!(c.navigation.routes[0].next, 2);
    assert_eq!(
        serde_json::to_value(&c.navigation.routes[0].completed).unwrap(),
        serde_json::to_value(progress).unwrap()
    );
    assert!(c.navigation.routes[0].reviewed);
    action(&mut c, "pause", Value::Null, "2026-11-02T10:05:00Z").unwrap();
    c.current_ship = Some("different".into());
    assert!(action(&mut c, "track", json!("r"), "2026-11-02T10:06:00Z").is_err());
    assert!(c.navigation.active.is_none());
    assert_eq!(c.navigation.routes[0].next, 2);
}
#[test]
fn a_duplicate_can_be_reviewed_and_bound_to_the_current_ship() {
    let mut c = c("galaxy");
    c.current_ship = Some("8".into());
    action(
        &mut c,
        "duplicate",
        json!({"id":"r","new_id":"copy"}),
        "2026-11-02T10:02:00Z",
    )
    .unwrap();
    let copy = c
        .navigation
        .routes
        .iter_mut()
        .find(|r| r.id == "copy")
        .unwrap();
    assert_eq!(copy.ship_id, None);
    assert!(!copy.reviewed);
    copy.reviewed = true;
    action(&mut c, "activate", json!("copy"), "2026-11-02T10:03:00Z").unwrap();
    assert_eq!(
        c.navigation
            .routes
            .iter()
            .find(|r| r.id == "copy")
            .unwrap()
            .ship_id
            .as_deref(),
        Some("8")
    );
}
#[test]
fn database_upgrade_rotation_and_restart_preserve_only_navigation_controls() {
    let mut db = crate::db::Database::memory().unwrap();
    let rows = vec![
        (
            0,
            json!({"event":"LoadGame","timestamp":"2026-11-02T09:58:00Z","FID":"F1","Commander":"Test","ShipID":7,"Ship":"anaconda","Credits":777}),
        ),
        (
            100,
            json!({"event":"Loadout","timestamp":"2026-11-02T09:59:00Z","ShipID":7,"Ship":"anaconda","Modules":[{"Slot":"FrameShiftDrive","Item":"int_hyperdrive_size6_class5","Health":0.94}]}),
        ),
    ];
    db.ingest("Journal.02.log", 200, "keep", &rows, &[], true)
        .unwrap();
    let mut next = db.state.clone();
    let c = next.commanders.get_mut("F1:Live").unwrap();
    c.navigation = self::c("galaxy").navigation;
    action(c, "confirm", Value::Null, "2026-11-02T10:01:00Z").unwrap();
    db.save_state_and_prefs(
        next,
        &[
            ("navigation_projection_version".into(), json!(0)),
            ("test_layout".into(), json!("keep")),
        ],
    )
    .unwrap();
    let mut db = crate::db::Database::open_for_powerplay_test(db.connection).unwrap();
    assert_eq!(
        db.state.commanders["F1:Live"].navigation.telemetry["fsd"]["health"],
        0.94
    );
    assert!(db.state.commanders["F1:Live"]
        .navigation
        .notices
        .iter()
        .all(|n| n["kind"] != "fsd"));
    db.ingest("Journal.01.log",100,"old",&[(0,json!({"event":"LoadGame","timestamp":"2026-11-01T10:00:00Z","FID":"F1","Commander":"Test","ShipID":7,"Credits":500}))],&[],true).unwrap();
    assert_eq!(db.state.commanders["F1:Live"].navigation.routes[0].next, 2);
    let db = crate::db::Database::open_for_powerplay_test(db.connection).unwrap();
    assert_eq!(db.state.commanders["F1:Live"].credits, Some(777));
    assert_eq!(
        db.state.commanders["F1:Live"].navigation.routes[0].completed[0].method,
        CompletionMethod::Manual
    );
    assert_eq!(db.get_pref("test_layout").unwrap(), Some(json!("keep")));
    assert_eq!(
        db.checkpoint("Journal.02.log").unwrap(),
        (200, "keep".into())
    );
}
fn c(kind: &str) -> Commander {
    let mut c = Commander {
        id: "test".into(),
        current_ship: Some("7".into()),
        ..Default::default()
    };
    let r = Route {
        id: "r".into(),
        name: "Test".into(),
        kind: serde_json::from_value(json!(kind)).unwrap(),
        source: "Test import".into(),
        granularity: Granularity::Jumps,
        reviewed: true,
        waypoints: vec![
            Waypoint {
                system: "A".into(),
                ..Default::default()
            },
            Waypoint {
                system: "B".into(),
                ..Default::default()
            },
            Waypoint {
                system: "C".into(),
                ..Default::default()
            },
        ],
        ..Default::default()
    };
    action(&mut c, "save", json!(r), "2026-11-02T10:00:00Z").unwrap();
    action(&mut c, "activate", json!("r"), "2026-11-02T10:00:00Z").unwrap();
    c
}
fn event(c: &mut Commander, mut v: Value, at: &str, source: &str) {
    v["timestamp"] = json!(format!("2026-11-02T10:{at}Z"));
    apply(c, &v, source, false)
}
#[test]
fn target_is_not_arrival_duplicate_and_out_of_order() {
    let mut c = c("neutron");
    event(
        &mut c,
        json!({"event":"FSDTarget","Name":"B"}),
        "01:00",
        "t",
    );
    assert_eq!(c.navigation.routes[0].next, 1);
    event(
        &mut c,
        json!({"event":"FSDJump","StarSystem":"B"}),
        "02:00",
        "j",
    );
    assert_eq!(c.navigation.routes[0].next, 2);
    event(
        &mut c,
        json!({"event":"FSDJump","StarSystem":"B"}),
        "02:00",
        "dup",
    );
    event(
        &mut c,
        json!({"event":"FSDJump","StarSystem":"X"}),
        "01:00",
        "old",
    );
    assert_eq!(c.navigation.routes[0].next, 2);
    assert_eq!(c.navigation.routes[0].observed_jumps, 1);
}
#[test]
fn manual_reconciles_and_completed_route_ignores_further_jumps() {
    let mut c = c("galaxy");
    action(&mut c, "confirm", Value::Null, "2026-11-02T10:01:00Z").unwrap();
    event(
        &mut c,
        json!({"event":"FSDJump","StarSystem":"B"}),
        "02:00",
        "j",
    );
    assert_eq!(c.navigation.routes[0].next, 2);
    assert_eq!(
        c.navigation.routes[0].completed[0].method,
        CompletionMethod::Confirmed
    );
    event(
        &mut c,
        json!({"event":"FSDJump","StarSystem":"C"}),
        "03:00",
        "k",
    );
    event(
        &mut c,
        json!({"event":"FSDJump","StarSystem":"Z"}),
        "04:00",
        "z",
    );
    assert_eq!(c.navigation.routes[0].status, RouteStatus::Completed);
}
#[test]
fn ship_switch_taxi_and_sparse_intermediate() {
    let mut c = c("neutron");
    c.current_ship = Some("8".into());
    event(
        &mut c,
        json!({"event":"FSDJump","StarSystem":"B"}),
        "01:00",
        "other",
    );
    c.current_ship = Some("7".into());
    event(
        &mut c,
        json!({"event":"FSDJump","StarSystem":"B","Taxi":true}),
        "02:00",
        "taxi",
    );
    assert_eq!(c.navigation.routes[0].next, 1);
    c.navigation.routes[0].granularity = Granularity::Waypoints;
    event(
        &mut c,
        json!({"event":"FSDJump","StarSystem":"X"}),
        "03:00",
        "intermediate",
    );
    assert_eq!(c.navigation.routes[0].status, RouteStatus::Active);
    c.navigation.routes[0].granularity = Granularity::Jumps;
    event(
        &mut c,
        json!({"event":"FSDJump","StarSystem":"Y"}),
        "04:00",
        "deviate",
    );
    assert_eq!(c.navigation.routes[0].status, RouteStatus::Deviated);
}
#[test]
fn boost_and_damage_never_invent_health() {
    let mut c = c("neutron");
    event(
        &mut c,
        json!({"event":"JetConeBoost","BoostValue":3.5}),
        "01:00",
        "b",
    );
    assert_eq!(c.navigation.telemetry["boost"]["value"], 3.5);
    event(
        &mut c,
        json!({"event":"JetConeDamage","Module":"FrameShiftDrive"}),
        "02:00",
        "d",
    );
    assert!(c.navigation.telemetry["fsd"]["health"].is_null());
    event(
        &mut c,
        json!({"event":"AfmuRepairs","Module":"FrameShiftDrive","Health":0.92}),
        "03:00",
        "a",
    );
    assert_eq!(c.navigation.telemetry["fsd"]["health"], 0.92);
    assert!(c.navigation.telemetry["warning"].is_null());
    event(&mut c, json!({"event":"RepairAll"}), "04:00", "r");
    assert!(c.navigation.telemetry["fsd"]["health"].is_null());
}
#[test]
fn range_and_reverse_validation() {
    let mut c = c("carrier");
    c.navigation.routes[0].range = Some(450.);
    c.navigation.routes[0].waypoints[1].distance = Some(451.);
    assert!(!range_errors(&c.navigation.routes[0]).is_empty());
    assert!(action(&mut c, "activate", json!("r"), "2026-11-02T11:00:00Z").is_err());
    c.navigation.routes[0].kind = RouteKind::Neutron;
    c.navigation.routes[0].granularity = Granularity::Waypoints;
    assert!(action(
        &mut c,
        "reverse",
        json!({"id":"r","new_id":"copy"}),
        "2026-11-02T11:00:00Z"
    )
    .is_err());
}
#[test]
fn carrier_schedule_cancel_and_observation() {
    let mut c = c("carrier");
    c.carrier.owned_id = Some("99".into());
    c.navigation.routes[0].carrier_id = Some("99".into());
    // Ownership must be backed by a CarrierStats projection, rather than a sighting.
    crate::carrier::apply(
        &mut c.carrier,
        &json!({"event":"CarrierStats","CarrierID":99,"Name":"Test","Callsign":"AAA-AAA","timestamp":"2026-11-02T10:00:00Z"}),
    );
    event(
        &mut c,
        json!({"event":"CarrierJumpRequest","CarrierID":99,"SystemName":"B","DepartureTime":"2026-11-02T10:17:00Z"}),
        "02:00",
        "s",
    );
    assert_eq!(c.navigation.routes[0].next, 1);
    assert_eq!(c.navigation.routes[0].status, RouteStatus::Scheduled);
    event(
        &mut c,
        json!({"event":"CarrierJumpCancelled","CarrierID":99}),
        "03:00",
        "x",
    );
    event(
        &mut c,
        json!({"event":"CarrierJumpRequest","CarrierID":99,"SystemName":"B"}),
        "02:30",
        "late",
    );
    assert_eq!(c.navigation.routes[0].status, RouteStatus::Active);
    event(
        &mut c,
        json!({"event":"CarrierJump","MarketID":98,"StarSystem":"B"}),
        "04:00",
        "wrong",
    );
    assert_eq!(c.navigation.routes[0].next, 1);
    event(
        &mut c,
        json!({"event":"CarrierJump","MarketID":99,"StarSystem":"B"}),
        "05:00",
        "arrival",
    );
    assert_eq!(c.navigation.routes[0].next, 2);
}
#[test]
fn serialized_restart_and_seed_preserve_progress() {
    let mut a = c("galaxy");
    action(&mut a, "confirm", Value::Null, "2026-11-02T10:01:00Z").unwrap();
    let b: Commander = serde_json::from_value(json!(&a)).unwrap();
    assert_eq!(b.navigation.routes[0].next, 2);
    let mut old = crate::state::GalaxyState::default();
    old.commanders.insert(a.id.clone(), a);
    let mut next = crate::state::GalaxyState::default();
    seed(&old, &mut next);
    assert_eq!(
        next.commanders["test"].navigation.routes[0].completed[0].method,
        CompletionMethod::Manual
    );
    assert!(Commander::default().navigation.routes.is_empty());
}
#[test]
fn tracking_a_finished_route_starts_it_over_and_pauses_the_one_tracked_before() {
    let mut c = c("galaxy");
    action(&mut c, "confirm", Value::Null, "2026-11-02T10:01:00Z").unwrap();
    action(&mut c, "confirm", Value::Null, "2026-11-02T10:02:00Z").unwrap();
    assert_eq!(c.navigation.routes[0].status, RouteStatus::Completed);
    action(&mut c, "track", json!("r"), "2026-11-02T10:03:00Z").unwrap();
    let r = &c.navigation.routes[0];
    assert_eq!(
        (r.next, r.status, r.completed.len()),
        (1, RouteStatus::Active, 0)
    );

    let other = Route {
        id: "other".into(),
        ..c.navigation.routes[0].clone()
    };
    action(&mut c, "save", json!(other), "2026-11-02T10:04:00Z").unwrap();
    action(&mut c, "confirm", Value::Null, "2026-11-02T10:05:00Z").unwrap();
    action(&mut c, "track", json!("other"), "2026-11-02T10:06:00Z").unwrap();
    let old = c.navigation.routes.iter().find(|r| r.id == "r").unwrap();
    assert_eq!((old.status, old.next), (RouteStatus::Paused, 2));
    assert_eq!(c.navigation.active.as_deref(), Some("other"));
    let kinds: Vec<_> = c.navigation.history[..2]
        .iter()
        .map(|h| h["kind"].clone())
        .collect();
    assert_eq!(kinds, [json!("resumed"), json!("pause")]);
    assert_eq!(c.navigation.history[1]["detail"]["id"], "r");
}
#[test]
fn waypoints_saved_before_the_tritium_fields_read_them_as_unknown() {
    let w: Waypoint =
        serde_json::from_value(json!({"system":"A","neutron":false,"refuel":false})).unwrap();
    assert_eq!((w.icy_ring, w.pristine), (None, None));
    let w: Waypoint =
        serde_json::from_value(json!({"system":"A","icy_ring":true,"pristine":false})).unwrap();
    assert_eq!((w.icy_ring, w.pristine), (Some(true), Some(false)));
}
#[test]
fn stored_routes_keep_their_strings_and_unknown_values_still_load() {
    let stored = json!({"id":"r","kind":"carrier","status":"active","granularity":"jumps",
        "completed":[{"index":1,"method":"confirmed"}]});
    let route: Route = serde_json::from_value(stored.clone()).unwrap();
    assert_eq!(
        (route.kind, route.status),
        (RouteKind::Carrier, RouteStatus::Active)
    );
    let again = serde_json::to_value(&route).unwrap();
    for key in ["kind", "status", "granularity"] {
        assert_eq!(again[key], stored[key]);
    }
    assert_eq!(again["completed"][0]["method"], "confirmed");
    let future: Route = serde_json::from_value(json!({"id":"r","status":"archived"})).unwrap();
    assert_eq!(future.status, RouteStatus::Unknown);
}
#[test]
fn navigation_requests_arrive_in_the_shape_the_front_end_sends() {
    let parse = |v: Value| serde_json::from_value::<NavigationAction>(v);
    assert!(
        matches!(parse(json!({"action":"track","value":"r1"})).unwrap(), NavigationAction::Track(id) if id == "r1")
    );
    assert!(matches!(
        parse(json!({"action":"pause","value":null})).unwrap(),
        NavigationAction::Pause
    ));
    assert!(matches!(
        parse(json!({"action":"confirm"})).unwrap(),
        NavigationAction::Confirm
    ));
    assert!(matches!(
        parse(json!({"action":"set_next","value":3})).unwrap(),
        NavigationAction::SetNext(3)
    ));
    assert!(matches!(
        parse(json!({"action":"rename","value":{"id":"r1","name":"Home"}})).unwrap(),
        NavigationAction::Rename { .. }
    ));
    assert!(
        parse(json!({"action":"trak","value":"r1"})).is_err(),
        "misspelt action"
    );
    assert!(
        parse(json!({"action":"set_next","value":"three"})).is_err(),
        "wrong payload"
    );
}

#[test]
fn a_typed_request_behaves_exactly_like_the_old_action() {
    let mut typed = c("galaxy");
    let mut untyped = c("galaxy");
    let at = "2026-11-02T10:01:00Z";
    apply_action(&mut typed, &NavigationAction::Confirm, at).unwrap();
    action(&mut untyped, "confirm", Value::Null, at).unwrap();
    assert_eq!(
        serde_json::to_value(&typed.navigation.routes).unwrap(),
        serde_json::to_value(&untyped.navigation.routes).unwrap()
    );
    apply_action(&mut typed, &NavigationAction::SetNext(1), at).unwrap();
    assert_eq!(typed.navigation.routes[0].next, 1);
}
