//! Read-only mining/combat observations. Event snapshots are never simulated telemetry.
use crate::journal_fields::{event_name, text, timestamp_ms};
use crate::operation_records::{
    CollectorLaunch, HullReading, OperationFields, OperationWarning, SessionSummary, ShieldReading,
};
use crate::state::{Commander, GalaxyState};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PriceQuote {
    pub price: f64,
    pub source: String,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct Preferences {
    pub auto_start: bool,
    pub notifications: bool,
    pub speech: bool,
    pub compact: bool,
    pub animations: bool,
    pub estimates: bool,
    pub retention: usize,
    pub hidden: Vec<String>,
    pub price_quotes: BTreeMap<String, PriceQuote>,
    pub collector_capacity: Option<u32>,
    pub collector_lifetime: Option<u32>,
}
impl Default for Preferences {
    fn default() -> Self {
        Self {
            auto_start: true,
            notifications: false,
            speech: false,
            compact: true,
            animations: false,
            estimates: false,
            retention: 100,
            hidden: vec![],
            price_quotes: BTreeMap::new(),
            collector_capacity: None,
            collector_lifetime: None,
        }
    }
}
impl Preferences {
    pub fn normalize(mut self) -> Self {
        self.retention = self.retention.clamp(25, 200);
        self.hidden
            .retain(|s| ["loadout", "activity", "cargo", "history"].contains(&s.as_str()));
        self.hidden.sort();
        self.hidden.dedup();
        self.price_quotes.retain(|key, v| {
            key.len() <= 80
                && !key.is_empty()
                && key
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
                && v.price.is_finite()
                && v.price > 0.
                && v.price <= 1e9
                && v.source.len() <= 160
                && !v.source.chars().any(char::is_control)
                && timestamp_ms(&v.timestamp).is_some()
        });
        while self.price_quotes.len() > 32 {
            self.price_quotes.pop_last();
        }
        self.collector_capacity = self.collector_capacity.filter(|n| *n > 0 && *n <= 128);
        self.collector_lifetime = self.collector_lifetime.filter(|n| *n > 0 && *n <= 3600);
        self
    }
}
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, ts_rs::TS)]
#[serde(default)]
#[ts(export, rename = "OperationSession")]
pub struct Session {
    pub started: Option<String>,
    pub ended: Option<String>,
    #[ts(type = "number")]
    pub floor: i64,
    pub paused: bool,
    #[ts(type = "Record<string, number>")]
    pub counts: BTreeMap<String, u64>,
    #[ts(type = "Record<string, number>")]
    pub refined: BTreeMap<String, u64>,
    #[ts(type = "Record<string, number>")]
    pub collected: BTreeMap<String, u64>,
}
impl Session {
    fn count(&mut self, key: &str, n: u64) {
        let v = self.counts.entry(key.into()).or_default();
        *v = v.saturating_add(n);
    }
    fn active(&mut self, stamp: &str, at: i64, prefs: &Preferences) -> bool {
        if at < self.floor || self.paused {
            return false;
        }
        if self.started.is_none() && prefs.auto_start {
            self.started = Some(stamp.into());
            self.ended = None;
        }
        self.started.is_some() && self.ended.is_none()
    }
}
#[derive(Debug, Clone, Serialize, Deserialize, ts_rs::TS)]
#[ts(export, rename = "OperationRecord")]
pub struct Record {
    pub id: String,
    pub event: String,
    pub kind: String,
    pub timestamp: String,
    pub system: String,
    pub ship: String,
    pub historical: bool,
    pub data: OperationFields,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Operations {
    pub mining_intel: crate::mining_intel::MiningIntel,
    pub exo_hud: crate::hud_exobiology::ExoHud,
    pub combat_intel: crate::shared::Shared<crate::combat_intel::CombatIntel>,
    #[serde(deserialize_with = "crate::state::lenient_vec")]
    pub collector_launches: Vec<CollectorLaunch>,
    pub collector_floor: i64,
    pub mining_settings: Preferences,
    pub combat_settings: Preferences,
    pub mining: Session,
    pub combat: Session,
    #[serde(deserialize_with = "crate::state::lenient_vec")]
    pub sessions: Vec<SessionSummary>,
    pub recent: Vec<Record>,
    #[serde(deserialize_with = "crate::state::lenient_vec")]
    pub targets: Vec<OperationFields>,
    #[serde(deserialize_with = "crate::state::lenient")]
    pub prospector: Option<OperationFields>,
    #[serde(deserialize_with = "crate::state::lenient")]
    pub target: Option<OperationFields>,
    #[serde(deserialize_with = "crate::state::lenient")]
    pub hull: Option<HullReading>,
    #[serde(deserialize_with = "crate::state::lenient")]
    pub shields: Option<ShieldReading>,
    #[serde(deserialize_with = "crate::state::lenient")]
    pub warning: Option<OperationWarning>,
    pub context: String,
    pub body: Option<String>,
    /// Alerts decided here (`alert_rules`), newest first, for the screens and voice to deliver.
    pub alerts: Vec<OperationAlert>,
    /// When each alert kind last fired, in event milliseconds, for the per-kind cooldown.
    pub alert_cooldowns: BTreeMap<String, i64>,
    /// The hold level last seen, so a cargo alert fires only when the hold gets fuller.
    pub cargo_level: crate::mining_intel::CargoLevel,
}
/// An alert ready for delivery: the rule's decision, where it happened, and which channels the commander allows.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct OperationAlert {
    pub id: String,
    pub timestamp: String,
    pub system: String,
    #[serde(flatten)]
    pub alert: crate::alert_rules::Alert,
    pub popup: bool,
    pub speech: bool,
}
/// The same alert kind fires at most once per this many milliseconds.
const ALERT_COOLDOWN_MS: i64 = 30_000;
/// Only events this recent raise alerts; older ones are catching up, not happening now.
const ALERT_MAX_AGE_MS: i64 = 10_000;
fn raise(
    ops: &mut Operations,
    alert: crate::alert_rules::Alert,
    id: String,
    stamp: &str,
    at: i64,
    system: &str,
) {
    let prefs = if alert.category == crate::alert_rules::AlertCategory::Mining {
        &ops.mining_settings
    } else {
        &ops.combat_settings
    };
    let (popup, speech) = (prefs.notifications, prefs.speech);
    if !popup && !speech {
        return;
    }
    let last = ops.alert_cooldowns.get(&alert.kind).copied();
    if last.is_some_and(|last| (0..ALERT_COOLDOWN_MS).contains(&(at - last))) {
        return;
    }
    ops.alert_cooldowns.insert(alert.kind.clone(), at);
    ops.alerts.insert(
        0,
        OperationAlert {
            id,
            timestamp: stamp.into(),
            system: system.into(),
            alert,
            popup,
            speech,
        },
    );
    ops.alerts.truncate(20);
}
fn amount(v: &Value, k: &str) -> Option<u64> {
    v[k].as_u64()
}
fn finish(ops: &mut Operations, kind: &str, stamp: &str) {
    let session = if kind == "mining" {
        &mut ops.mining
    } else {
        &mut ops.combat
    };
    if timestamp_ms(stamp).is_some_and(|at| at < session.floor) {
        return;
    }
    if session.started.is_some() && session.ended.is_none() {
        session.ended = Some(stamp.into());
        ops.sessions.insert(
            0,
            SessionSummary {
                kind: kind.into(),
                system: ops.context.clone(),
                session: session.clone(),
            },
        );
        ops.sessions.truncate(20);
    }
    let floor = session.floor;
    let paused = session.paused;
    *session = Session {
        floor,
        paused,
        ..Default::default()
    };
}
pub fn control(ops: &mut Operations, kind: &str, action: &str, stamp: &str) {
    // Starting an already-running combat session must not discard its awards.
    // Reset remains the explicit way to begin a fresh active session.
    if kind == "combat"
        && action == "start"
        && ops.combat.started.is_some()
        && ops.combat.ended.is_none()
        && !ops.combat.paused
    {
        return;
    }
    finish(ops, kind, stamp);
    let session = if kind == "mining" {
        &mut ops.mining
    } else {
        &mut ops.combat
    };
    *session = Session {
        floor: timestamp_ms(stamp).unwrap_or(0),
        paused: action == "stop",
        started: (action != "stop").then(|| stamp.into()),
        ..Default::default()
    };
    if kind == "mining" {
        ops.prospector = None;
    } else {
        ops.target = None;
        ops.warning = None;
    }
}
/// Rebuild only observations; retain manual reset cutoffs/settings across late-file replays.
pub fn seed_controls(previous: &GalaxyState, next: &mut GalaxyState) {
    for (id, c) in &previous.commanders {
        let mut ops = Operations {
            mining_intel: c.operations.mining_intel.clone(),
            exo_hud: c.operations.exo_hud.clone(),
            mining_settings: c.operations.mining_settings.clone(),
            combat_settings: c.operations.combat_settings.clone(),
            collector_floor: c.operations.collector_floor,
            ..Default::default()
        };
        crate::combat_intel::seed_preferences(&c.operations.combat_intel, &mut ops.combat_intel);
        ops.mining.floor = c.operations.mining.floor;
        ops.mining.paused = c.operations.mining.paused;
        ops.combat.floor = c.operations.combat.floor;
        ops.combat.paused = c.operations.combat.paused;
        // Older manually closed summaries cannot be regenerated below reset cutoffs.
        ops.sessions = c
            .operations
            .sessions
            .iter()
            .filter(|row| {
                let floor = if row.kind == "mining" {
                    ops.mining.floor
                } else {
                    ops.combat.floor
                };
                row.session
                    .ended
                    .as_deref()
                    .and_then(timestamp_ms)
                    .is_some_and(|at| floor > 0 && at <= floor)
            })
            .take(20)
            .cloned()
            .collect();
        // Manual sessions with no activity yet must remain explicitly started.
        if ops.mining.floor > 0 && !ops.mining.paused {
            ops.mining.started = c.operations.mining.started.clone();
        }
        if ops.combat.floor > 0 && !ops.combat.paused {
            ops.combat.started = c.operations.combat.started.clone();
        }
        next.commanders
            .entry(id.clone())
            .or_insert_with(|| Commander::new(id.clone(), c.name.clone(), c.mode))
            .operations = ops;
    }
}
/// `now` is when the event was read (Unix milliseconds), for deciding whether it is recent enough to alert.
pub fn apply(c: &mut Commander, v: &Value, source: &str, historical: bool, now: i64) {
    let stamp = text(v, "timestamp");
    let Some(at) = timestamp_ms(&stamp) else {
        return;
    };
    // Mining facts (scans, motherlodes, refined units) count only when mining intelligence accepted the same event
    // (decision D3); this session keeps its own window, controls and the counts mining intelligence does not keep.
    let mining_fact = crate::mining_intel::observe(c, v, source, historical, at);
    crate::hud_exobiology::observe(c, v, historical, at);
    let event = event_name(v).to_owned();
    let live = !historical && now - at <= ALERT_MAX_AGE_MS;
    let system = c.system_name().unwrap_or_default().to_owned();
    crate::combat_intel::observe(c, v, source, &stamp, at, &system);
    if let Some(reading) = crate::mining_intel::cargo_reading(c) {
        let previous = std::mem::replace(&mut c.operations.cargo_level, reading.level);
        let mining = c.operations.mining.started.is_some() && c.operations.mining.ended.is_none();
        if live && mining {
            if let Some(alert) = crate::alert_rules::cargo(previous, &reading) {
                let id = format!("{source}:{}", alert.kind);
                raise(&mut c.operations, alert, id, &stamp, at, &system);
            }
        }
    }
    let context = format!(
        "{}:{}",
        c.system_name().unwrap_or_default(),
        c.current_ship.as_deref().unwrap_or_default()
    );
    let ops = &mut c.operations;
    let ship_changed = !ops.context.is_empty()
        && ops.context.rsplit(':').next().unwrap_or_default()
            != c.current_ship.as_deref().unwrap_or_default();
    // Events that end the current Operations context (a new place or a new ship). Different from a mining location
    // boundary (`mining_intel::LOCATION_BOUNDARIES`, which also ends on docking) and the game session (`hud_telemetry`).
    let transition = matches!(
        event.as_str(),
        "LoadGame"
            | "Shutdown"
            | "FSDJump"
            | "CarrierJump"
            | "StartJump"
            | "SupercruiseEntry"
            | "ShipyardSwap"
            | "ShipyardNew"
            | "LaunchSRV"
            | "LaunchFighter"
    ) || (!ops.context.is_empty() && ops.context != context);
    if (transition || matches!(event.as_str(), "Docked" | "Died")) && at >= ops.collector_floor {
        ops.collector_launches.clear();
        ops.collector_floor = at;
    }
    if transition {
        finish(ops, "mining", &stamp);
        // Travel invalidates local observations, not a Commander's combat total.
        // Close the combat outing on logout/login, ship replacement or own loss.
        if ship_changed
            || matches!(
                event.as_str(),
                "LoadGame" | "Shutdown" | "ShipyardSwap" | "ShipyardNew"
            )
        {
            finish(ops, "combat", &stamp);
        }
        ops.prospector = None;
        ops.target = None;
        ops.warning = None;
        ops.body = None;
        if matches!(
            event.as_str(),
            "LoadGame" | "ShipyardSwap" | "ShipyardNew" | "Died"
        ) {
            ops.hull = None;
            ops.shields = None;
        }
    }
    ops.context = context;
    if event == "LaunchDrone" {
        if v["Type"] == "Collection"
            && at >= ops.collector_floor
            && v["Taxi"] != true
            && v["Multicrew"] != true
            && !ops.collector_launches.iter().any(|r| r.id == source)
        {
            ops.collector_launches
                .retain(|r| timestamp_ms(&r.timestamp).is_some_and(|t| t >= at - 3_600_000));
            ops.collector_launches.push(CollectorLaunch {
                id: source.into(),
                timestamp: stamp.clone(),
                ship: c.current_ship.clone(),
                system: c.system.as_ref().and_then(|s| s.star_system.clone()),
            });
            if ops.collector_launches.len() > 256 {
                ops.collector_launches.remove(0);
            }
        }
        return;
    }
    if event == "SupercruiseExit" {
        ops.body = v["Body"].as_str().map(str::to_owned);
    }
    if event == "AsteroidCracked" && v["Body"].is_string() {
        ops.body = v["Body"].as_str().map(str::to_owned);
    }
    if event == "Loadout" {
        if v["HullHealth"]
            .as_f64()
            .is_some_and(|n| (0. ..=1.).contains(&n))
        {
            ops.hull = v["HullHealth"].as_f64().map(|value| HullReading {
                value,
                timestamp: stamp.clone(),
                source: "Loadout".into(),
                ship: c.current_ship.clone(),
            });
        }
        return;
    }
    let kind = match event.as_str() {
        "ProspectedAsteroid" | "MiningRefined" | "AsteroidCracked" | "CollectCargo" => "mining",
        "ShipTargeted" | "Bounty" | "FactionKillBond" | "CapShipBond" | "RedeemVoucher"
        | "PVPKill" | "Died" | "UnderAttack" | "ShieldState" | "HullDamage" | "HeatWarning"
        | "HeatDamage" | "Interdicted" | "Interdiction" | "EscapeInterdiction"
        | "FighterDestroyed" => "combat",
        _ => return,
    };
    if ops.recent.iter().any(|r| r.id == source) {
        return;
    }
    let floor = if kind == "mining" {
        ops.mining.floor
    } else {
        ops.combat.floor
    };
    if at < floor {
        return;
    }
    let data = match event.as_str() {
        "ProspectedAsteroid" => {
            let d = OperationFields::from_event(
                v,
                &[
                    "Materials",
                    "Content",
                    "Content_Localised",
                    "MotherlodeMaterial",
                    "MotherlodeMaterial_Localised",
                    "Remaining",
                ],
            );
            ops.prospector = Some(d.clone());
            d
        }
        "ShipTargeted" => {
            let stage = v["ScanStage"].as_u64().unwrap_or(0).min(3);
            let mut keys = vec!["TargetLocked", "Ship", "ScanStage"];
            if stage >= 1 {
                keys.extend(["PilotName", "PilotName_Localised", "PilotRank"]);
            }
            if stage >= 2 {
                keys.extend(["ShieldHealth", "HullHealth"]);
            }
            if stage >= 3 {
                keys.extend([
                    "Faction",
                    "LegalStatus",
                    "Bounty",
                    "SubSystem",
                    "SubSystem_Localised",
                    "SubSystemHealth",
                    "Power",
                ]);
            }
            let d = OperationFields::from_event(v, &keys);
            if v["TargetLocked"] == true {
                ops.target = Some(d.clone());
                ops.targets.insert(0, d.clone());
                ops.targets.truncate(50);
            } else {
                ops.target = None;
            }
            d
        }
        _ => OperationFields::from_event(
            v,
            &[
                "Type",
                "Type_Localised",
                "Count",
                "Body",
                "TotalReward",
                "Reward",
                "Rewards",
                "Amount",
                "Target",
                "Victim",
                "ShieldsUp",
                "Health",
                "PlayerPilot",
                "Fighter",
                "Interdicted",
                "Interdictor",
                "IsPlayer",
                "IsThargoid",
                "Submitted",
                "Success",
            ],
        ),
    };
    // Fighter/suit health must not replace the mothership's last measurement.
    if event == "HullDamage"
        && v["Fighter"] == false
        && v["SRV"] != true
        && v["Health"]
            .as_f64()
            .is_some_and(|n| (0. ..=1.).contains(&n))
    {
        ops.hull = v["Health"].as_f64().map(|value| HullReading {
            value,
            timestamp: stamp.clone(),
            source: "HullDamage".into(),
            ship: c.current_ship.clone(),
        });
    }
    if event == "ShieldState" && v["ShieldsUp"].is_boolean() {
        ops.shields = v["ShieldsUp"].as_bool().map(|up| ShieldReading {
            up,
            timestamp: stamp.clone(),
            ship: c.current_ship.clone(),
        });
    }
    if matches!(
        event.as_str(),
        "UnderAttack"
            | "HeatWarning"
            | "HeatDamage"
            | "HullDamage"
            | "Interdicted"
            | "Interdiction"
            | "Died"
            | "ShieldState"
    ) && !(event == "HullDamage" && v["Fighter"] == true)
    {
        ops.warning = Some(OperationWarning {
            event: event.clone(),
            timestamp: stamp.clone(),
            expires: at + 12000,
            data: data.clone(),
        });
    }
    let active = if kind == "mining" {
        ops.mining.active(&stamp, at, &ops.mining_settings)
    } else {
        ops.combat.active(&stamp, at, &ops.combat_settings)
    };
    if active {
        let session = if kind == "mining" {
            &mut ops.mining
        } else {
            &mut ops.combat
        };
        match event.as_str() {
            "ProspectedAsteroid" if mining_fact => {
                session.count("prospected", 1);
                if v["MotherlodeMaterial"]
                    .as_str()
                    .is_some_and(|s| !s.is_empty())
                {
                    session.count("motherlodes", 1);
                }
            }
            "MiningRefined" if mining_fact => {
                if let Some(mineral) = crate::mining_intel::mineral(&text(v, "Type")) {
                    session.count("refined", 1);
                    *session.refined.entry(mineral).or_default() += 1;
                }
            }
            "AsteroidCracked" => session.count("cracked", 1),
            "CollectCargo" => {
                session.count("pickups", 1);
                if let Some(n) = amount(v, "Count") {
                    *session
                        .collected
                        .entry(text(v, "Type").to_lowercase())
                        .or_default() += n;
                } else {
                    session.count("unknown_pickup_quantity", 1);
                }
            }
            "Bounty" => {
                session.count("bounty_awards", 1);
                if let Some(n) = amount(v, "TotalReward").or_else(|| amount(v, "Reward")) {
                    session.count("bounty_credits", n);
                } else {
                    session.count("unvalued_awards", 1);
                }
            }
            "FactionKillBond" | "CapShipBond" => {
                session.count("bond_awards", 1);
                if let Some(n) = amount(v, "Reward") {
                    session.count("bond_credits", n);
                } else {
                    session.count("unvalued_awards", 1);
                }
            }
            "RedeemVoucher" => {
                let voucher = text(v, "Type").to_lowercase();
                if let Some(n) = amount(v, "Amount") {
                    if voucher == "bounty" {
                        session.count("bounty_redeemed", n);
                    } else if voucher == "combatbond" {
                        session.count("bonds_redeemed", n);
                    }
                }
            }
            "PVPKill" => session.count("pvp_kills", 1),
            "Died" => session.count("own_losses", 1),
            "Interdicted" | "Interdiction" => session.count("interdictions", 1),
            "EscapeInterdiction" => session.count("interdiction_escapes", 1),
            "FighterDestroyed" => session.count("fighters_lost", 1),
            "UnderAttack" => session.count("attacks", 1),
            _ => {}
        }
    }
    if live {
        let mining_heat = ops.mining.started.is_some()
            && ops.mining.ended.is_none()
            && !ops.combat.counts.contains_key("attacks");
        let found = if event == "ProspectedAsteroid" {
            crate::mining_intel::scan_finding(c, at)
                .as_ref()
                .and_then(crate::alert_rules::scan)
        } else {
            crate::alert_rules::journal(v, mining_heat)
        };
        if let Some(alert) = found {
            let id = format!("{source}:{}", alert.kind);
            raise(&mut c.operations, alert, id, &stamp, at, &system);
        }
    }
    let ops = &mut c.operations;
    ops.recent.insert(
        0,
        Record {
            id: source.into(),
            event: event.clone(),
            kind: kind.into(),
            timestamp: stamp.clone(),
            system: c
                .system
                .as_ref()
                .and_then(|s| s.star_system.as_deref())
                .unwrap_or_default()
                .into(),
            ship: c.current_ship.clone().unwrap_or_default(),
            historical,
            data,
        },
    );
    let mut mining_count = 0;
    let mut combat_count = 0;
    ops.recent.retain(|r| {
        let (count, limit) = if r.kind == "mining" {
            (&mut mining_count, ops.mining_settings.retention)
        } else {
            (&mut combat_count, ops.combat_settings.retention)
        };
        *count += 1;
        *count <= limit.clamp(25, 200)
    });
    ops.recent.truncate(200);
    if event == "Died" {
        finish(ops, "mining", &stamp);
        finish(ops, "combat", &stamp);
        ops.prospector = None;
        ops.target = None;
        ops.hull = None;
        ops.shields = None;
        ops.body = None;
    }
}
