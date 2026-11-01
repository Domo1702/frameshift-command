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
    assert!(ops.prospector.as_ref().unwrap().get("Remaining").is_none());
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
        assert_eq!(target.get("PilotName").is_some(), stage >= 1);
        assert_eq!(target.get("HullHealth").is_some(), stage >= 2);
        assert_eq!(target.get("Bounty").is_some(), stage >= 3);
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
        .get("PilotName")
        .is_none());
    send(
        &mut s,
        7,
        "ShipTargeted",
        json!({"TargetLocked":false}),
        false,
    );
    assert!(s.commanders["F1:Live"].operations.target.is_none());
    send(&mut s, 8, "HullDamage", json!({"Health":0.8}), false);
    send(
        &mut s,
        9,
        "HullDamage",
        json!({"Health":0.2,"Fighter":true}),
        false,
    );
    assert_eq!(
        s.commanders["F1:Live"].operations.hull.as_ref().unwrap()["value"],
        0.8
    );
    send(&mut s, 10, "ShieldState", json!({"ShieldsUp":false}), false);
    send(&mut s, 11, "ShieldState", json!({"ShieldsUp":true}), false);
    assert_eq!(
        s.commanders["F1:Live"].operations.shields.as_ref().unwrap()["up"],
        true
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
