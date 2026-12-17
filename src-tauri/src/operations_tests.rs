use crate::{operations, state::GalaxyState};
use serde_json::{json, Value};
fn send(s: &mut GalaxyState, seq: u64, event: &str, extra: Value, historical: bool) {
    let mut v =
        json!({"timestamp":format!("2026-11-01T12:{:02}:{:02}Z",seq/60,seq%60),"event":event});
    v.as_object_mut()
        .unwrap()
        .extend(extra.as_object().unwrap().clone());
    s.apply(&v, &format!("qa:{seq}"), historical);
}
fn state() -> GalaxyState {
    let mut s = GalaxyState::default();
    send(
        &mut s,
        0,
        "LoadGame",
        json!({"FID":"F1","Commander":"QA","ShipID":1,"Ship":"python"}),
        true,
    );
    send(&mut s, 1, "Location", json!({"StarSystem":"Sol"}), true);
    s
}
#[test]
fn collector_launches_are_scoped_idempotent_persistent_and_cleared_on_departure() {
    let mut s = state();
    send(
        &mut s,
        2,
        "LaunchDrone",
        json!({"Type":"Collection"}),
        false,
    );
    send(
        &mut s,
        2,
        "LaunchDrone",
        json!({"Type":"Collection"}),
        false,
    );
    send(
        &mut s,
        3,
        "LaunchDrone",
        json!({"Type":"Prospector"}),
        false,
    );
    assert_eq!(
        s.commanders["F1:Live"].operations.collector_launches.len(),
        1
    );
    let raw = serde_json::to_value(&s).unwrap();
    let mut s: GalaxyState = serde_json::from_value(raw).unwrap();
    assert_eq!(
        s.commanders["F1:Live"].operations.collector_launches[0]
            .ship
            .as_deref(),
        Some("1")
    );
    send(&mut s, 4, "SupercruiseEntry", json!({}), false);
    assert!(s.commanders["F1:Live"]
        .operations
        .collector_launches
        .is_empty());
    send(&mut s, 3, "LaunchDrone", json!({"Type":"Collection"}), true);
    assert!(s.commanders["F1:Live"]
        .operations
        .collector_launches
        .is_empty());
    send(
        &mut s,
        5,
        "LaunchDrone",
        json!({"Type":"Collection"}),
        false,
    );
    send(
        &mut s,
        6,
        "LoadGame",
        json!({"FID":"OTHER","Commander":"Other","ShipID":2}),
        false,
    );
    assert!(s.commanders["OTHER:Live"]
        .operations
        .collector_launches
        .is_empty());
}
#[test]
fn saved_price_and_collector_inputs_are_bounded() {
    let mut p = operations::Preferences {
        collector_capacity: Some(9999),
        collector_lifetime: Some(99999),
        ..Default::default()
    };
    p.price_quotes.insert(
        "tritium".into(),
        operations::PriceQuote {
            price: 123.,
            source: "Manual".into(),
            timestamp: "2026-11-02T10:00:00Z".into(),
        },
    );
    p.price_quotes.insert(
        "bad".into(),
        operations::PriceQuote {
            price: -1.,
            source: "Bad".into(),
            timestamp: "invalid".into(),
        },
    );
    let p = p.normalize();
    assert_eq!(p.collector_capacity, None);
    assert_eq!(p.collector_lifetime, None);
    assert_eq!(p.price_quotes.len(), 1);
}
#[test]
fn mining_reports_replace_and_inventory_does_not_double_count() {
    let mut s = state();
    send(
        &mut s,
        2,
        "ProspectedAsteroid",
        json!({"Materials":[{"Name":"platinum","Proportion":28},{"Name":"painite","Proportion":14}],"Content":"High","Remaining":42,"MotherlodeMaterial":"voidopals"}),
        false,
    );
    send(
        &mut s,
        3,
        "MiningRefined",
        json!({"Type":"platinum"}),
        false,
    );
    send(
        &mut s,
        4,
        "Cargo",
        json!({"Vessel":"Ship","Inventory":[{"Name":"platinum","Count":10}]}),
        false,
    );
    send(&mut s, 5, "CollectCargo", json!({"Type":"painite"}), false);
    send(
        &mut s,
        6,
        "ProspectedAsteroid",
        json!({"Materials":[{"Name":"gold","Proportion":8}]}),
        false,
    );
    let ops = &s.commanders["F1:Live"].operations;
    assert_eq!(ops.mining.counts["refined"], 1);
    assert_eq!(ops.mining.counts["prospected"], 2);
    assert_eq!(ops.mining.counts["motherlodes"], 1);
    assert_eq!(ops.mining.counts["unknown_pickup_quantity"], 1);
    assert!(ops.prospector.as_ref().unwrap().remaining.is_none());
    send(&mut s, 7, "SupercruiseEntry", json!({}), false);
    assert!(s.commanders["F1:Live"].operations.prospector.is_none());
}
#[test]
fn scan_stages_loss_switching_and_health_are_not_merged() {
    let mut s = state();
    for stage in 0..4 {
        send(
            &mut s,
            stage + 2,
            "ShipTargeted",
            json!({"TargetLocked":true,"Ship":"krait_mkii","ScanStage":stage,"PilotName":"Pilot","HullHealth":48,"ShieldHealth":72,"Faction":"Pirates","Bounty":200}),
            false,
        );
        let target = s.commanders["F1:Live"].operations.target.as_ref().unwrap();
        assert_eq!(target.pilot_name.is_some(), stage >= 1);
        assert_eq!(target.hull_health.is_some(), stage >= 2);
        assert_eq!(target.bounty.is_some(), stage >= 3);
    }
    send(
        &mut s,
        6,
        "ShipTargeted",
        json!({"TargetLocked":true,"Ship":"python","ScanStage":0}),
        false,
    );
    assert!(s.commanders["F1:Live"]
        .operations
        .target
        .as_ref()
        .unwrap()
        .pilot_name
        .is_none());
    send(
        &mut s,
        7,
        "ShipTargeted",
        json!({"TargetLocked":false}),
        false,
    );
    assert!(s.commanders["F1:Live"].operations.target.is_none());
    send(
        &mut s,
        8,
        "HullDamage",
        json!({"Health":0.8,"PlayerPilot":true,"Fighter":false}),
        false,
    );
    send(
        &mut s,
        9,
        "HullDamage",
        json!({"Health":0.2,"Fighter":true}),
        false,
    );
    assert_eq!(
        s.commanders["F1:Live"]
            .operations
            .hull
            .as_ref()
            .unwrap()
            .value,
        0.8
    );
    send(&mut s, 10, "ShieldState", json!({"ShieldsUp":false}), false);
    send(&mut s, 11, "ShieldState", json!({"ShieldsUp":true}), false);
    assert!(
        s.commanders["F1:Live"]
            .operations
            .shields
            .as_ref()
            .unwrap()
            .up
    );
}
#[test]
fn awards_redemptions_and_pvp_are_separate_and_bounded() {
    let mut s = state();
    send(&mut s, 2, "Bounty", json!({"TotalReward":230000}), false);
    send(
        &mut s,
        3,
        "FactionKillBond",
        json!({"Reward":350000}),
        false,
    );
    send(
        &mut s,
        4,
        "RedeemVoucher",
        json!({"Type":"bounty","Amount":100000}),
        false,
    );
    send(&mut s, 5, "PVPKill", json!({"Victim":"QA"}), false);
    let counts = &s.commanders["F1:Live"].operations.combat.counts;
    assert_eq!(counts["bounty_credits"], 230000);
    assert_eq!(counts["bond_credits"], 350000);
    assert_eq!(counts["bounty_redeemed"], 100000);
    assert_eq!(counts["pvp_kills"], 1);
    assert!(!counts.contains_key("kills"));
    for n in 6..260 {
        send(&mut s, n, "UnderAttack", json!({"Target":"You"}), true);
    }
    let ops = &s.commanders["F1:Live"].operations;
    assert!(ops.recent.len() <= 200);
    assert!(ops.recent[0].historical);
}
#[test]
fn reset_and_preferences_survive_rebuild_without_old_counts() {
    let mut s = state();
    send(&mut s, 2, "MiningRefined", json!({"Type":"gold"}), false);
    let c = s.commanders.get_mut("F1:Live").unwrap();
    c.operations.mining_settings.auto_start = false;
    operations::control(&mut c.operations, "mining", "reset", "2026-11-01T12:00:03Z");
    let mut rebuilt = GalaxyState::default();
    operations::seed_controls(&s, &mut rebuilt);
    send(
        &mut rebuilt,
        0,
        "LoadGame",
        json!({"FID":"F1","Commander":"QA","ShipID":1}),
        true,
    );
    send(
        &mut rebuilt,
        2,
        "MiningRefined",
        json!({"Type":"gold"}),
        true,
    );
    send(
        &mut rebuilt,
        4,
        "MiningRefined",
        json!({"Type":"gold"}),
        true,
    );
    let ops = &rebuilt.commanders["F1:Live"].operations;
    assert_eq!(ops.mining.counts["refined"], 1);
    assert!(!ops.mining_settings.auto_start);
    let restored: GalaxyState =
        serde_json::from_str(&serde_json::to_string(&rebuilt).unwrap()).unwrap();
    assert_eq!(
        restored.commanders["F1:Live"].operations.mining.counts["refined"],
        1
    );
}

#[test]
fn operations_upgrade_is_idempotent_and_preserves_other_modules_and_offsets() {
    use crate::db::Database;
    let mut db = Database::memory().unwrap();
    let rows = vec![
        (
            0,
            json!({"event":"LoadGame","timestamp":"2026-11-01T12:00:00Z","FID":"F1","Commander":"QA","ShipID":1,"Ship":"python","Credits":777}),
        ),
        (
            100,
            json!({"event":"MiningRefined","timestamp":"2026-11-01T12:00:01Z","Type":"platinum"}),
        ),
    ];
    db.ingest("Journal.Operations.log", 200, "prefix", &rows, &[], true)
        .unwrap();
    let mut old = db.state.clone();
    old.commanders.get_mut("F1:Live").unwrap().operations = Default::default();
    db.save_state_and_prefs(
        old.clone(),
        &[
            ("operations_projection_version".into(), json!(0)),
            ("layout-saved".into(), json!(["keep"])),
        ],
    )
    .unwrap();
    let mut db = Database::open_for_powerplay_test(db.connection).unwrap();
    assert_eq!(
        db.state.commanders["F1:Live"].operations.mining.counts["refined"],
        1
    );
    let mut comparison = db.state.clone();
    comparison.commanders.get_mut("F1:Live").unwrap().operations = Default::default();
    assert_eq!(
        serde_json::to_value(comparison).unwrap(),
        serde_json::to_value(old).unwrap()
    );
    assert_eq!(
        db.checkpoint("Journal.Operations.log").unwrap(),
        (200, "prefix".into())
    );
    assert_eq!(db.get_pref("layout-saved").unwrap(), Some(json!(["keep"])));
    db.ingest("Journal.Operations.log", 200, "prefix", &rows, &[], false)
        .unwrap();
    assert_eq!(
        db.state.commanders["F1:Live"].operations.mining.counts["refined"],
        1
    );
    let before = serde_json::to_value(&db.state).unwrap();
    let db = Database::open_for_powerplay_test(db.connection).unwrap();
    assert_eq!(serde_json::to_value(db.state).unwrap(), before);
}
#[test]
fn own_loss_closes_existing_session_and_manual_archives_survive_rebuild() {
    let mut s = state();
    send(&mut s, 2, "Bounty", json!({"TotalReward":100}), false);
    send(&mut s, 3, "Died", json!({}), false);
    let o = &mut s.commanders.get_mut("F1:Live").unwrap().operations;
    assert_eq!(o.sessions[0].session.counts["own_losses"], 1);
    assert_eq!(o.sessions[0].session.counts["bounty_credits"], 100);
    operations::control(o, "combat", "reset", "2026-11-01T12:00:04Z");
    let mut next = GalaxyState::default();
    operations::seed_controls(&s, &mut next);
    assert_eq!(next.commanders["F1:Live"].operations.sessions.len(), 1);
}

#[test]
fn each_cockpit_retention_limit_applies_without_truncating_the_other_kind() {
    let mut s = state();
    s.commanders
        .get_mut("F1:Live")
        .unwrap()
        .operations
        .mining_settings
        .retention = 25;
    for n in 2..62 {
        send(&mut s, n, "MiningRefined", json!({"Type":"gold"}), false);
    }
    for n in 62..102 {
        send(&mut s, n, "Bounty", json!({"TotalReward":10}), false);
    }
    let o = &s.commanders["F1:Live"].operations;
    assert_eq!(o.recent.iter().filter(|r| r.kind == "mining").count(), 25);
    assert_eq!(o.recent.iter().filter(|r| r.kind == "combat").count(), 40);
    assert_eq!(o.mining.counts["refined"], 60);
}

#[test]
fn combat_outing_keeps_awards_across_travel_but_clears_local_contacts() {
    let mut s = state();
    send(&mut s, 2, "Bounty", json!({"TotalReward":100}), false);
    send(&mut s, 3, "MiningRefined", json!({"Type":"gold"}), false);
    send(
        &mut s,
        4,
        "ShipTargeted",
        json!({"TargetLocked":true,"Ship":"python","ScanStage":3}),
        false,
    );
    let started = s.commanders["F1:Live"].operations.combat.started.clone();
    for (i, event, extra) in [
        (5, "StartJump", json!({"JumpType":"Supercruise"})),
        (6, "SupercruiseEntry", json!({})),
        (7, "SupercruiseExit", json!({"Body":"Sol 1"})),
        (8, "Docked", json!({"StationName":"Test"})),
        (9, "Undocked", json!({})),
        (10, "StartJump", json!({"JumpType":"Hyperspace"})),
        (11, "FSDJump", json!({"StarSystem":"Sirius"})),
        (12, "CarrierJump", json!({"StarSystem":"Sol"})),
    ] {
        send(&mut s, i, event, extra, false);
        let ops = &s.commanders["F1:Live"].operations;
        assert_eq!(ops.combat.counts["bounty_credits"], 100, "{event}");
        assert_eq!(ops.combat.started, started, "{event}");
        assert!(ops.target.is_none());
    }
    assert!(s.commanders["F1:Live"].operations.mining.started.is_none());
    send(&mut s, 13, "Bounty", json!({"TotalReward":200}), false);
    send(
        &mut s,
        14,
        "RedeemVoucher",
        json!({"Type":"bounty","Amount":300}),
        false,
    );
    let ops = &s.commanders["F1:Live"].operations;
    assert_eq!(ops.combat.counts["bounty_credits"], 300);
    assert_eq!(ops.combat.counts["bounty_redeemed"], 300);
    send(&mut s, 15, "Shutdown", json!({}), false);
    let ops = &s.commanders["F1:Live"].operations;
    assert!(ops.combat.started.is_none());
    assert_eq!(ops.sessions[0].session.counts["bounty_credits"], 300);
}

#[test]
fn starting_active_combat_is_idempotent_and_reset_still_excludes_old_awards() {
    let mut s = state();
    send(&mut s, 2, "Bounty", json!({"TotalReward":100}), false);
    let before = serde_json::to_value(&s.commanders["F1:Live"].operations).unwrap();
    operations::control(
        &mut s.commanders.get_mut("F1:Live").unwrap().operations,
        "combat",
        "start",
        "2026-11-01T12:00:03Z",
    );
    assert_eq!(
        serde_json::to_value(&s.commanders["F1:Live"].operations).unwrap(),
        before
    );
    operations::control(
        &mut s.commanders.get_mut("F1:Live").unwrap().operations,
        "combat",
        "reset",
        "2026-11-01T12:00:04Z",
    );
    let mut rebuilt = GalaxyState::default();
    operations::seed_controls(&s, &mut rebuilt);
    send(
        &mut rebuilt,
        0,
        "LoadGame",
        json!({"FID":"F1","Commander":"QA","ShipID":1}),
        true,
    );
    send(
        &mut rebuilt,
        1,
        "Location",
        json!({"StarSystem":"Sol"}),
        true,
    );
    send(&mut rebuilt, 2, "Bounty", json!({"TotalReward":100}), true);
    send(&mut rebuilt, 5, "Bounty", json!({"TotalReward":200}), true);
    send(&mut rebuilt, 6, "SupercruiseEntry", json!({}), true);
    assert_eq!(
        rebuilt.commanders["F1:Live"].operations.combat.counts["bounty_credits"],
        200
    );
    send(
        &mut rebuilt,
        7,
        "ShipyardSwap",
        json!({"ShipID":2,"ShipType":"Mamba"}),
        false,
    );
    assert!(rebuilt.commanders["F1:Live"]
        .operations
        .combat
        .started
        .is_none());
    assert_eq!(
        rebuilt.commanders["F1:Live"].operations.sessions[0]
            .session
            .counts["bounty_credits"],
        200
    );
}

#[test]
fn live_events_raise_one_rust_decided_alert_per_kind_and_cooldown() {
    let mut s = GalaxyState::default();
    let at =
        |offset_s: i64| (chrono::Utc::now() + chrono::Duration::seconds(offset_s)).to_rfc3339();
    let mut send =
        |seq: u64, v: Value, historical: bool| s.apply(&v, &format!("live:{seq}"), historical);
    send(
        0,
        json!({"event":"LoadGame","FID":"F1","Commander":"QA","ShipID":1,"Ship":"python","timestamp":at(-5)}),
        true,
    );
    send(
        1,
        json!({"event":"Location","StarSystem":"Sol","timestamp":at(-5)}),
        true,
    );
    {
        let ops = &mut s.commanders.get_mut("F1:Live").unwrap().operations;
        ops.combat_settings.notifications = true;
    }
    let hull = |health: f64, when: String| json!({"event":"HullDamage","Health":health,"PlayerPilot":true,"Fighter":false,"timestamp":when});
    let mut send =
        |seq: u64, v: Value, historical: bool| s.apply(&v, &format!("live:{seq}"), historical);
    send(2, hull(0.2, at(-4)), true);
    send(3, hull(0.9, at(-3)), false);
    send(4, hull(0.2, at(-2)), false);
    send(5, hull(0.1, at(-1)), false);
    let ops = &s.commanders["F1:Live"].operations;
    assert_eq!(
        ops.alerts.len(),
        1,
        "replayed, above-threshold and cooled-down events add nothing"
    );
    let alert = &ops.alerts[0];
    assert_eq!(alert.id, "live:4:hull");
    assert_eq!(alert.alert.severity, crate::alert_rules::Severity::Critical);
    assert!(alert.popup && !alert.speech);
    assert_eq!(alert.system, "Sol");
}

#[test]
fn alerts_respect_the_commanders_channels() {
    let mut s = state();
    let now = chrono::Utc::now().to_rfc3339();
    s.apply(
        &json!({"event":"UnderAttack","timestamp":now}),
        "live:9",
        false,
    );
    assert!(
        s.commanders["F1:Live"].operations.alerts.is_empty(),
        "both channels off"
    );
}
