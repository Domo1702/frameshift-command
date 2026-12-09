//! Combat observations layered on the shared journal stream and Operations session.
use crate::combat_rewards::{CombatRewardTotals, CombatRewards, CombatTransaction};
use crate::journal_fields::{display_name, event_name, label, timestamp_ms};
use crate::missions::{Mission, MissionStatus};
use crate::operation_records::{HullReading, SessionSummary};
use crate::operations::Session;
use crate::state::Commander;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet, VecDeque};
use ts_rs::TS;

fn name(v: &Value, key: &str) -> Option<String> {
    display_name(&label(v, key), 96)
}

fn percent(v: &Value, key: &str) -> Option<f64> {
    v[key].as_f64().filter(|n| (0. ..=100.).contains(n))
}

/// A complete snapshot for one journal observation. Absent fields are cleared even on same-type targets.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CombatTargetScan {
    pub id: String,
    #[ts(type = "number")]
    pub at: i64,
    pub stage: Option<u8>,
    pub ship: Option<String>,
    pub pilot: Option<String>,
    pub rank: Option<String>,
    pub faction: Option<String>,
    pub legal_status: Option<String>,
    #[ts(type = "number | null")]
    pub bounty: Option<u64>,
    pub shield_percent: Option<f64>,
    pub hull_percent: Option<f64>,
    pub subsystem: Option<String>,
    pub subsystem_percent: Option<f64>,
    pub power: Option<String>,
}

impl CombatTargetScan {
    pub fn from_event(v: &Value, id: &str, at: i64) -> Option<Self> {
        if v["TargetLocked"] != true {
            return None;
        }
        let stage = v["ScanStage"].as_u64().and_then(|n| u8::try_from(n).ok());
        let rank_known = stage.is_some_and(|n| n >= 1);
        let health_known = stage.is_some_and(|n| n >= 2);
        let scan_complete = stage.is_some_and(|n| n >= 3);
        let subsystem = scan_complete
            .then(|| name(v, "Subsystem").or_else(|| name(v, "SubSystem")))
            .flatten();
        let subsystem_percent = subsystem
            .as_ref()
            .and_then(|_| percent(v, "SubsystemHealth").or_else(|| percent(v, "SubSystemHealth")));
        Some(Self {
            id: id.into(),
            at,
            stage,
            ship: name(v, "Ship"),
            pilot: rank_known.then(|| name(v, "PilotName")).flatten(),
            rank: rank_known.then(|| name(v, "PilotRank")).flatten(),
            faction: scan_complete.then(|| name(v, "Faction")).flatten(),
            legal_status: scan_complete.then(|| name(v, "LegalStatus")).flatten(),
            bounty: scan_complete.then(|| v["Bounty"].as_u64()).flatten(),
            shield_percent: health_known.then(|| percent(v, "ShieldHealth")).flatten(),
            hull_percent: health_known.then(|| percent(v, "HullHealth")).flatten(),
            subsystem,
            subsystem_percent,
            power: scan_complete.then(|| name(v, "Power")).flatten(),
        })
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum CombatProfile {
    #[default]
    Balanced,
    Defensive,
    BountyHunting,
    ConflictZone,
    Mission,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(default, rename_all = "camelCase")]
#[ts(export)]
pub struct CombatPreferences {
    pub profile: CombatProfile,
    pub scan_fresh_seconds: u16,
    pub show_stale_scan: bool,
    pub show_mission_strip: bool,
    pub show_pilot_names: bool,
    pub show_target_condition: bool,
    pub show_reported_bounty: bool,
    pub show_pips: bool,
    pub show_wing: bool,
    pub hull_warning_percent: u8,
    pub mission_expiry_minutes: u16,
    #[ts(type = "number")]
    pub high_value_award: u64,
}

impl Default for CombatPreferences {
    fn default() -> Self {
        Self {
            profile: CombatProfile::Balanced,
            scan_fresh_seconds: 20,
            show_stale_scan: false,
            show_mission_strip: true,
            show_pilot_names: false,
            show_target_condition: true,
            show_reported_bounty: true,
            show_pips: true,
            show_wing: true,
            hull_warning_percent: 40,
            mission_expiry_minutes: 10,
            high_value_award: 1_000_000,
        }
    }
}

impl CombatPreferences {
    pub fn normalize(mut self) -> Self {
        self.scan_fresh_seconds = self.scan_fresh_seconds.clamp(5, 120);
        self.hull_warning_percent = self.hull_warning_percent.clamp(25, 100);
        self.mission_expiry_minutes = self.mission_expiry_minutes.min(1440);
        self.high_value_award = self.high_value_award.min(100_000_000);
        self
    }
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, TS)]
#[serde(default, rename_all = "camelCase")]
#[ts(export)]
pub struct CombatCrewContext {
    pub wing: Option<BTreeSet<String>>,
    pub crew_role: Option<String>,
    pub fighter_deployed: Option<bool>,
    pub reported_vehicle: Option<String>,
    pub fighter_hull_percent: Option<f64>,
}

impl CombatCrewContext {
    pub fn observe(&mut self, v: &Value) {
        match event_name(v) {
            "LoadGame" | "Shutdown" | "Died" => *self = Self::default(),
            "WingJoin" => {
                self.wing = v["Others"].as_array().map(|names| {
                    names
                        .iter()
                        .filter_map(|row| display_name(row.as_str()?, 96))
                        .take(12)
                        .collect()
                });
            }
            "WingAdd" => {
                if let Some(name) = name(v, "Name") {
                    let wing = self.wing.get_or_insert_with(BTreeSet::new);
                    if wing.len() < 12 {
                        wing.insert(name);
                    }
                }
            }
            "WingLeave" => self.wing = Some(BTreeSet::new()),
            "JoinACrew" | "ChangeCrewRole" => self.crew_role = name(v, "Role"),
            "QuitACrew" | "EndCrewSession" => self.crew_role = None,
            "VehicleSwitch" => self.reported_vehicle = name(v, "To"),
            "LaunchFighter" | "CrewLaunchFighter" => {
                self.fighter_deployed = Some(true);
                self.fighter_hull_percent = None;
            }
            "DockFighter" | "FighterDestroyed" => {
                self.fighter_deployed = Some(false);
                self.fighter_hull_percent = None;
                self.reported_vehicle = None;
            }
            "HullDamage" if v["Fighter"] == true => {
                self.fighter_hull_percent = v["Health"]
                    .as_f64()
                    .filter(|n| (0. ..=1.).contains(n))
                    .map(|n| n * 100.);
            }
            "ShipyardSwap" | "ShipyardNew" => {
                self.fighter_deployed = None;
                self.fighter_hull_percent = None;
                self.reported_vehicle = None;
            }
            _ => {}
        }
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct CombatIntel {
    pub preferences: CombatPreferences,
    pub crew: CombatCrewContext,
    rewards: CombatRewards,
    scans: VecDeque<CombatTargetScan>,
    estimates: BTreeMap<String, u64>,
    adjustments: VecDeque<CombatProgressAdjustment>,
    saved_profiles: BTreeMap<String, CombatPreferences>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CombatProgressAdjustment {
    pub mission_id: String,
    #[ts(type = "number")]
    pub at: i64,
    #[ts(type = "number")]
    pub reported_progress: u64,
}

#[derive(Deserialize, TS)]
#[serde(tag = "action", rename_all = "camelCase")]
#[ts(export)]
pub enum CombatChange {
    Preferences {
        preferences: CombatPreferences,
    },
    Reconcile {
        #[serde(rename = "missionId")]
        mission_id: String,
        #[serde(rename = "reportedProgress")]
        #[ts(type = "number")]
        reported_progress: u64,
    },
    SaveProfile {
        name: String,
        preferences: CombatPreferences,
    },
    LoadProfile {
        name: String,
    },
    DeleteProfile {
        name: String,
    },
    ResetProfile,
}

pub fn apply_change(
    c: &mut Commander,
    change: CombatChange,
    now: i64,
) -> crate::error::CommandResult<()> {
    use crate::{
        error::{AppError, ErrorCode},
        localization::LocalizedMessage as Message,
    };
    let intel = &mut c.operations.combat_intel;
    match change {
        CombatChange::Preferences { preferences } => intel.preferences = preferences.normalize(),
        CombatChange::SaveProfile { name, preferences } => {
            let name = display_name(&name, 40).ok_or_else(|| {
                AppError::localized(ErrorCode::InvalidInput, Message::CombatProfileName)
            })?;
            if intel.saved_profiles.len() >= 16 && !intel.saved_profiles.contains_key(&name) {
                return Err(AppError::localized(
                    ErrorCode::Refused,
                    Message::CombatProfileLimit,
                ));
            }
            let preferences = preferences.normalize();
            intel.saved_profiles.insert(name, preferences.clone());
            intel.preferences = preferences;
        }
        CombatChange::LoadProfile { name } => {
            intel.preferences = intel.saved_profiles.get(&name).cloned().ok_or_else(|| {
                AppError::localized(ErrorCode::NotFound, Message::CombatProfileNotFound)
            })?;
        }
        CombatChange::DeleteProfile { name } => {
            intel.saved_profiles.remove(&name).ok_or_else(|| {
                AppError::localized(ErrorCode::NotFound, Message::CombatProfileNotFound)
            })?;
        }
        CombatChange::ResetProfile => intel.preferences = CombatPreferences::default(),
        CombatChange::Reconcile {
            mission_id,
            reported_progress,
        } => {
            let mission = c.missions.get(&mission_id).ok_or_else(|| {
                AppError::localized(ErrorCode::NotFound, Message::CombatMissionNotFound)
            })?;
            let row = intel.mission(&mission_id, mission, now).ok_or_else(|| {
                AppError::localized(ErrorCode::NotFound, Message::CombatMissionNotFound)
            })?;
            if !mission.is_active()
                || row.expired
                || reported_progress > row.objective.unwrap_or(10_000)
            {
                return Err(AppError::localized(
                    ErrorCode::InvalidInput,
                    Message::CombatMissionCount,
                ));
            }
            intel.adjustments.push_front(CombatProgressAdjustment {
                mission_id,
                at: now,
                reported_progress,
            });
            intel.adjustments.truncate(100);
        }
    }
    Ok(())
}

pub fn seed_preferences(previous: &CombatIntel, next: &mut CombatIntel) {
    next.preferences = previous.preferences.clone();
    next.adjustments = previous.adjustments.clone();
    next.saved_profiles = previous.saved_profiles.clone();
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum CombatMissionKind {
    Massacre,
    Assassination,
}

fn mission_kind(symbol: &str) -> Option<CombatMissionKind> {
    let symbol = symbol.trim().trim_start_matches('$').to_ascii_lowercase();
    if symbol.starts_with("mission_massacre") {
        Some(CombatMissionKind::Massacre)
    } else if symbol.starts_with("mission_assassinate") {
        Some(CombatMissionKind::Assassination)
    } else {
        None
    }
}

fn objective(m: &Mission) -> Option<u64> {
    m.other
        .get("KillCount")
        .and_then(Value::as_u64)
        .or(m.count)
        .filter(|n| *n > 0)
}

fn mission_share(m: &Mission) -> bool {
    m.other.get("Wing").and_then(Value::as_bool) == Some(true)
}

fn mission_target(m: &Mission) -> Option<&str> {
    m.other
        .get("TargetFaction")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
}

/// An estimate is allowed only for a single eligible solo pirate mission in the recorded system.
fn estimate_match(c: &Commander, v: &Value, at: i64) -> Option<String> {
    let victim = v["VictimFaction"].as_str().filter(|s| !s.is_empty())?;
    let system = c.system_name()?;
    let mut candidates = c.missions.iter().filter(|(_, m)| {
        m.is_active()
            && m.name.as_deref().and_then(mission_kind).is_some()
            && mission_target(m) == Some(victim)
            && m.expiry
                .as_deref()
                .and_then(timestamp_ms)
                .is_none_or(|expiry| expiry > at)
            && m.destination_system
                .as_deref()
                .is_none_or(|destination| destination == system)
    });
    let (id, mission) = candidates.next()?;
    if candidates.next().is_some()
        || mission.other.get("Wing").and_then(Value::as_bool) != Some(false)
        || c.operations
            .combat_intel
            .crew
            .wing
            .as_ref()
            .is_some_and(|wing| !wing.is_empty())
        || mission.destination_system.as_deref() != Some(system)
    {
        return None;
    }
    let symbol = mission.name.as_deref()?.to_ascii_lowercase();
    (mission_kind(&symbol) == Some(CombatMissionKind::Massacre)
        && symbol.split('_').any(|part| part == "pirate")
        && objective(mission).is_some()
        && v["TotalReward"].as_u64().is_some_and(|n| n > 0)
        && v["Target"].as_str().is_some_and(|s| !s.is_empty()))
    .then(|| id.clone())
}

pub fn observe(c: &mut Commander, v: &Value, source: &str, stamp: &str, at: i64, system: &str) {
    let event = event_name(v);
    if !matches!(
        event,
        "ShipTargeted"
            | "WingJoin"
            | "WingAdd"
            | "WingLeave"
            | "JoinACrew"
            | "ChangeCrewRole"
            | "QuitACrew"
            | "EndCrewSession"
            | "LaunchFighter"
            | "CrewLaunchFighter"
            | "FighterDestroyed"
            | "DockFighter"
            | "VehicleSwitch"
            | "HullDamage"
            | "ShipyardSwap"
            | "ShipyardNew"
            | "LoadGame"
            | "Shutdown"
            | "Died"
            | "Bounty"
            | "FactionKillBond"
            | "CapShipBond"
            | "RedeemVoucher"
            | "MissionCompleted"
            | "Resurrect"
            | "Repair"
            | "RepairAll"
            | "RefuelAll"
            | "RefuelPartial"
            | "BuyAmmo"
    ) {
        return;
    }
    let estimate = (event == "Bounty")
        .then(|| estimate_match(c, v, at))
        .flatten();
    let combat_mission = event == "MissionCompleted"
        && (v["Name"].as_str().and_then(mission_kind).is_some()
            || v["MissionID"]
                .as_u64()
                .and_then(|id| c.missions.get(&id.to_string()))
                .and_then(|m| m.name.as_deref())
                .and_then(mission_kind)
                .is_some());
    let id = crate::db::digest(source.as_bytes());
    let intel = &mut c.operations.combat_intel;
    intel.crew.observe(v);
    if let Some(scan) = (event == "ShipTargeted")
        .then(|| CombatTargetScan::from_event(v, &id, at))
        .flatten()
    {
        if !intel.scans.iter().any(|entry| entry.id == scan.id) {
            intel.scans.push_front(scan);
            intel.scans.truncate(80);
        }
    }
    if let Some(mission) = estimate {
        if !intel.rewards.recent().iter().any(|row| row.id == id) {
            let count = intel.estimates.entry(mission).or_default();
            *count = count.saturating_add(1);
        }
    }
    let active = c.operations.combat.started.is_some()
        && c.operations.combat.ended.is_none()
        && !c.operations.combat.paused;
    intel
        .rewards
        .observe(v, &id, stamp, system, combat_mission, active);
}

#[derive(Clone, Debug, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CombatMissionView {
    pub id: String,
    pub name: String,
    pub kind: CombatMissionKind,
    pub issuer: Option<String>,
    pub target_faction: Option<String>,
    pub destination: Option<String>,
    pub status: Option<MissionStatus>,
    pub expires_at: Option<String>,
    pub expired: bool,
    pub wing: bool,
    #[ts(type = "number | null")]
    pub objective: Option<u64>,
    #[ts(type = "number | null")]
    pub estimate: Option<u64>,
    pub adjustment: Option<CombatProgressAdjustment>,
}

impl CombatIntel {
    fn mission(&self, id: &str, m: &Mission, now: i64) -> Option<CombatMissionView> {
        let symbol = m.name.as_deref()?;
        let kind = mission_kind(symbol)?;
        let objective = objective(m);
        Some(CombatMissionView {
            id: id.into(),
            name: m.localised_name.clone().unwrap_or_else(|| match kind {
                CombatMissionKind::Massacre => "Massacre".into(),
                CombatMissionKind::Assassination => "Assassination".into(),
            }),
            kind,
            issuer: m.faction.clone(),
            target_faction: mission_target(m).map(str::to_owned),
            destination: m.destination_system.clone(),
            status: m.status,
            expires_at: m.expiry.clone(),
            expired: m.is_active()
                && m.expiry
                    .as_deref()
                    .and_then(timestamp_ms)
                    .is_some_and(|expiry| expiry <= now),
            wing: mission_share(m),
            objective,
            estimate: self
                .estimates
                .get(id)
                .copied()
                .map(|n| objective.map_or(n, |max| n.min(max))),
            adjustment: self
                .adjustments
                .iter()
                .find(|row| row.mission_id == id)
                .cloned(),
        })
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CombatHudSummary {
    pub preferences: CombatPreferences,
    pub mission: Option<CombatMissionView>,
    pub session: Session,
    pub wing_size: Option<usize>,
    pub fighter_deployed: Option<bool>,
}

pub fn summary(c: &Commander, now: i64) -> CombatHudSummary {
    let intel = &c.operations.combat_intel;
    let mission = c
        .missions
        .iter()
        .filter(|(_, m)| m.is_active())
        .filter_map(|(id, m)| intel.mission(id, m, now))
        .filter(|m| !m.expired)
        .min_by(|a, b| {
            a.expires_at
                .as_deref()
                .unwrap_or("~")
                .cmp(b.expires_at.as_deref().unwrap_or("~"))
        });
    CombatHudSummary {
        preferences: intel.preferences.clone(),
        mission,
        session: c.operations.combat.clone(),
        wing_size: intel.crew.wing.as_ref().map(BTreeSet::len),
        fighter_deployed: intel.crew.fighter_deployed,
    }
}

#[derive(Clone, Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CombatIntelligenceView {
    pub scope: String,
    pub summary: CombatHudSummary,
    pub hull: Option<HullReading>,
    pub crew: CombatCrewContext,
    pub loadout: Option<crate::ships::Ship>,
    pub scans: Vec<CombatTargetScan>,
    pub missions: Vec<CombatMissionView>,
    pub transactions: Vec<CombatTransaction>,
    pub totals: CombatRewardTotals,
    #[ts(type = "number | null")]
    pub estimated_pending_credits: Option<u64>,
    pub sessions: Vec<SessionSummary>,
    pub adjustments: Vec<CombatProgressAdjustment>,
    pub saved_profiles: BTreeMap<String, CombatPreferences>,
    pub engagements: Vec<crate::operations::Record>,
}

pub fn view(c: &Commander, now: i64) -> CombatIntelligenceView {
    let intel = &c.operations.combat_intel;
    let mut missions: Vec<_> = c
        .missions
        .iter()
        .filter_map(|(id, m)| intel.mission(id, m, now))
        .collect();
    missions.sort_by_key(|m| {
        (
            m.status != Some(MissionStatus::Active),
            m.expired,
            m.expires_at.clone(),
        )
    });
    missions.truncate(100);
    CombatIntelligenceView {
        scope: c.id.clone(),
        summary: summary(c, now),
        hull: c.operations.hull.clone(),
        crew: intel.crew.clone(),
        loadout: c
            .current_ship
            .as_ref()
            .and_then(|id| c.ships.get(id))
            .cloned(),
        scans: intel.scans.iter().cloned().collect(),
        missions,
        transactions: intel.rewards.recent().iter().cloned().collect(),
        totals: intel.rewards.totals().clone(),
        estimated_pending_credits: intel.rewards.pending(),
        sessions: c
            .operations
            .sessions
            .iter()
            .filter(|s| s.kind == "combat")
            .cloned()
            .collect(),
        adjustments: intel.adjustments.iter().cloned().collect(),
        saved_profiles: intel.saved_profiles.clone(),
        engagements: c
            .operations
            .recent
            .iter()
            .filter(|row| {
                matches!(
                    row.event.as_str(),
                    "Interdicted"
                        | "Interdiction"
                        | "EscapeInterdiction"
                        | "PVPKill"
                        | "UnderAttack"
                        | "Died"
                        | "FighterDestroyed"
                )
            })
            .take(80)
            .cloned()
            .collect(),
    }
}
