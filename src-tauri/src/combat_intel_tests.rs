use crate::combat_intel::{apply_change, view, CombatChange, CombatTargetScan};
use crate::combat_rewards::{CombatRewards, CombatTransactionKind};
use crate::db::Database;
use crate::missions::MissionStatus;
use crate::state::GalaxyState;
use serde_json::{json, Value};

const STAMP: &str = "2027-01-15T08:00:00Z";
const TIME: i64 = 1_800_000_000_000;

#[test]
fn scan_fields_follow_stage_and_observation_even_on_identical_ship_and_pilot() {
    let full = json!({"TargetLocked":true,"Ship":"gunship","PilotName":"Same Pilot", "ScanStage":3,
        "ShieldHealth":42,"HullHealth":78,"LegalStatus":"Wanted","Bounty":2460000,
        "Subsystem":"PowerPlant","Subsystem_Localised":"Power Plant","SubsystemHealth":63});
    let scan = CombatTargetScan::from_event(&full, "first", TIME).unwrap();
    assert_eq!(scan.subsystem.as_deref(), Some("Power Plant"));
    assert_eq!(scan.subsystem_percent, Some(63.));
    assert_eq!(scan.bounty, Some(2_460_000));
    let mut partial = full.clone();
    partial["ScanStage"] = json!(1);
    let next = CombatTargetScan::from_event(&partial, "second", TIME + 100).unwrap();
    assert_ne!(scan.id, next.id);
    assert_eq!(next.pilot, scan.pilot);
    assert_eq!(next.bounty, None);
    assert_eq!(next.shield_percent, None);
    assert_eq!(next.legal_status, None);
    assert_eq!(next.subsystem, None);
    partial["TargetLocked"] = json!(false);
    assert!(CombatTargetScan::from_event(&partial, "released", TIME + 200).is_none());
    let legacy = json!({"TargetLocked":true,"ScanStage":3,"SubSystem":"Drives","SubSystemHealth":39,"HullHealth":101});
    let scan = CombatTargetScan::from_event(&legacy, "legacy", TIME).unwrap();
    assert_eq!(scan.subsystem_percent, Some(39.));
    assert_eq!(scan.hull_percent, None);
}

#[test]
fn ledger_matches_by_faction_tracks_net_cash_and_keeps_loss_uncertain() {
    let mut ledger = CombatRewards::default();
    let award = json!({"event":"Bounty","TotalReward":300,"Rewards":[{"Faction":"A","Reward":100},{"Faction":"B","Reward":200}]});
    for id in ["award", "award"] {
        ledger.observe(&award, id, STAMP, "Sol", false, false);
    }
    let partial = json!({"event":"RedeemVoucher","Type":"bounty","Amount":100,"Factions":[{"Faction":"A","Amount":100}]});
    ledger.observe(&partial, "redeemed", STAMP, "Sol", false, false);
    assert_eq!(ledger.pending(), Some(200));
    assert_eq!(
        ledger.recent()[0].kind,
        CombatTransactionKind::MatchedRedemption
    );
    let brokered = json!({"event":"RedeemVoucher","Type":"Bounty","Amount":25,"BrokerPercentage":25,"Factions":[{"Faction":"B","Amount":100}]});
    ledger.observe(&brokered, "broker", STAMP, "Sol", false, false);
    assert_eq!(ledger.pending(), None);
    assert_eq!(ledger.totals().bounties_redeemed, 125);
    assert_eq!(ledger.totals().bounties_earned, 300);
    assert_eq!(ledger.totals().bounty_awards, 1);
    ledger.observe(
        &json!({"event":"FactionKillBond","Reward":700,"AwardingFaction":"C"}),
        "bond",
        STAMP,
        "Sol",
        false,
        false,
    );
    ledger.observe(
        &json!({"event":"Died"}),
        "death",
        STAMP,
        "Sol",
        false,
        false,
    );
    assert_eq!(ledger.totals().uncertain_after_loss, 700);
    assert_eq!(ledger.totals().bonds_redeemed, 0);
    let saved = serde_json::to_value(&ledger).unwrap();
    let restored: CombatRewards = serde_json::from_value(saved).unwrap();
    assert_eq!(restored.totals(), ledger.totals());
}

fn event(state: &mut GalaxyState, id: &str, data: Value) {
    let mut data = data;
    data["timestamp"] = json!(STAMP);
    state.apply(&data, id, true);
}

#[test]
fn mission_estimate_never_counts_overlaps_and_manual_count_never_completes_mission() {
    let mut state = GalaxyState::default();
    event(
        &mut state,
        "start",
        json!({"event":"LoadGame","Commander":"Fixture","FID":"PHASE4","Ship":"CobraMkIV","ShipID":1}),
    );
    event(
        &mut state,
        "system",
        json!({"event":"Location","StarSystem":"Sol"}),
    );
    let mut mission = json!({"event":"MissionAccepted","MissionID":4,"Name":"Mission_Massacre_Pirate","TargetFaction":"Raiders","DestinationSystem":"Sol","KillCount":2,"Wing":false});
    event(&mut state, "mission4", mission.clone());
    let award = json!({"event":"Bounty","TotalReward":100,"Target":"cobra","VictimFaction":"Raiders","Rewards":[{"Faction":"A","Reward":100}]});
    event(&mut state, "award-1", award.clone());
    mission["MissionID"] = json!(5);
    event(&mut state, "mission5", mission);
    event(&mut state, "award-2", award);
    let active = state.active.clone().unwrap();
    let c = state.commanders.get_mut(&active).unwrap();
    apply_change(
        c,
        CombatChange::Reconcile {
            mission_id: "4".into(),
            reported_progress: 2,
        },
        TIME + 100,
    )
    .unwrap();
    let details = view(c, TIME + 100);
    let first = details.missions.iter().find(|row| row.id == "4").unwrap();
    assert_eq!(first.estimate, Some(1));
    assert_eq!(first.adjustment.as_ref().unwrap().reported_progress, 2);
    assert_eq!(first.status, Some(MissionStatus::Active));
    assert_eq!(
        details
            .missions
            .iter()
            .find(|row| row.id == "5")
            .unwrap()
            .estimate,
        None
    );
    assert_eq!(details.totals.bounties_earned, 200);
}

#[test]
fn upgrades_retained_journals_without_resetting_existing_commander_preferences() {
    let temp = tempfile::tempdir().unwrap();
    let database = temp.path().join("phase4.sqlite");
    let award = json!({"timestamp":STAMP,"event":"Bounty","TotalReward":200,"Rewards":[{"Faction":"Authority","Reward":200}]});
    let mut db = Database::open(&database).unwrap();
    db.ingest("Journal.001.log", 1000, "fixture", &[(0, json!({"timestamp":STAMP,"event":"LoadGame","Commander":"Fixture","FID":"PHASE4","ShipID":1})), (100, award)], &[], true).unwrap();
    let scope = db.state.active.clone().unwrap();
    let mut previous = db.state.clone();
    let old = previous.commanders.get_mut(&scope).unwrap();
    old.operations.combat_settings.auto_start = false;
    old.operations.combat_intel = Default::default();
    db.save_state_and_prefs(
        previous,
        &[("operations_projection_version".into(), json!(2))],
    )
    .unwrap();
    drop(db);
    for _ in 0..2 {
        let db = Database::open(&database).unwrap();
        let c = &db.state.commanders[&scope];
        assert!(!c.operations.combat_settings.auto_start);
        let restored = view(c, TIME);
        assert_eq!(restored.totals.bounties_earned, 200);
        assert_eq!(restored.transactions.len(), 1);
        assert_eq!(restored.estimated_pending_credits, Some(200));
    }
}
