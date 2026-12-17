//! Read-only Tactical HUD activity detection. Presentation and desktop visibility have separate lifecycles.
use crate::status_flags::{flags, flags2, is_set};
use crate::tactical_hud::Telemetry;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, VecDeque};
use ts_rs::TS;

pub const HISTORY_LIMIT: usize = 96;
#[cfg(feature = "desktop")]
pub const HISTORY_PREF: &str = "tactical_hud_activity_history_v1";

#[derive(
    Clone, Copy, Debug, Default, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, TS,
)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum HudActivity {
    #[default]
    Unknown,
    Idle,
    Travel,
    Exploration,
    Mining,
    Exobiology,
    Combat,
    Trading,
    StationActivity,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum HudMode {
    #[default]
    Automatic,
    Mining,
    Exobiology,
    Combat,
    Notifications,
    Minimal,
    Disabled,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum HudInterruptionPolicy {
    Disabled,
    Notifications,
    #[default]
    Hybrid,
    Combat,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(default, rename_all = "camelCase")]
#[ts(export)]
pub struct AdaptiveHudSettings {
    pub fallback: HudMode,
    pub mining: bool,
    pub exobiology: bool,
    pub combat: bool,
    pub travel: bool,
    pub confirmation_seconds: u16,
    pub minimum_seconds: u16,
    pub cooldown_seconds: u16,
    pub mining_seconds: u16,
    pub exobiology_seconds: u16,
    pub combat_seconds: u16,
    pub interruption: HudInterruptionPolicy,
    pub interruption_seconds: u16,
    pub restoration_seconds: u16,
    pub restore_previous: bool,
    pub manual_defence: bool,
    pub contextual_notices: bool,
    pub transition_notices: bool,
    pub mappings: BTreeMap<HudActivity, HudMode>,
    pub layout_profiles: BTreeMap<HudActivity, String>,
}

impl Default for AdaptiveHudSettings {
    fn default() -> Self {
        Self {
            fallback: HudMode::Notifications,
            mining: true,
            exobiology: true,
            combat: true,
            travel: true,
            confirmation_seconds: 2,
            minimum_seconds: 10,
            cooldown_seconds: 5,
            mining_seconds: 180,
            exobiology_seconds: 300,
            combat_seconds: 30,
            interruption: HudInterruptionPolicy::Hybrid,
            interruption_seconds: 12,
            restoration_seconds: 10,
            restore_previous: true,
            manual_defence: false,
            contextual_notices: false,
            transition_notices: false,
            mappings: BTreeMap::new(),
            layout_profiles: BTreeMap::new(),
        }
    }
}

impl AdaptiveHudSettings {
    pub fn normalize(mut self) -> Self {
        if !matches!(self.fallback, HudMode::Minimal | HudMode::Notifications) {
            self.fallback = HudMode::Notifications;
        }
        self.confirmation_seconds = self.confirmation_seconds.min(30);
        self.minimum_seconds = self.minimum_seconds.min(120);
        self.cooldown_seconds = self.cooldown_seconds.min(60);
        self.mining_seconds = self.mining_seconds.clamp(15, 600);
        self.exobiology_seconds = self.exobiology_seconds.clamp(15, 900);
        self.combat_seconds = self.combat_seconds.clamp(5, 180);
        self.interruption_seconds = self.interruption_seconds.clamp(3, 60);
        self.restoration_seconds = self.restoration_seconds.min(60);
        self.mappings
            .retain(|_, mode| !matches!(mode, HudMode::Automatic | HudMode::Disabled));
        self.layout_profiles.retain(|_, name| {
            (1..=24).contains(&name.len())
                && name
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || matches!(c, b' ' | b'_' | b'-'))
        });
        self
    }

    fn layout(&self, activity: HudActivity) -> HudMode {
        self.mappings
            .get(&activity)
            .copied()
            .unwrap_or(match activity {
                HudActivity::Mining => HudMode::Mining,
                HudActivity::Exobiology => HudMode::Exobiology,
                HudActivity::Combat => HudMode::Combat,
                HudActivity::Travel => HudMode::Minimal,
                _ => self.fallback,
            })
    }
}

impl HudMode {
    pub const fn wire(self) -> &'static str {
        match self {
            Self::Automatic => "automatic",
            Self::Mining => "mining",
            Self::Exobiology => "exobiology",
            Self::Combat => "combat",
            Self::Notifications => "notifications",
            Self::Minimal => "minimal",
            Self::Disabled => "disabled",
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum HudVehicle {
    #[default]
    Unknown,
    MainShip,
    Fighter,
    Srv,
    PlanetaryFoot,
    StationFoot,
    Unsupported,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum HudMovement {
    #[default]
    Unknown,
    NormalSpace,
    Landed,
    Docked,
    Supercruise,
    Hyperspace,
    Surface,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct HudGameplayContext {
    pub vehicle: HudVehicle,
    pub movement: HudMovement,
    pub gui_focus: Option<u8>,
    pub system: Option<String>,
    pub body: Option<String>,
    pub station: Option<String>,
}

impl HudGameplayContext {
    pub fn observed(status: Option<&Value>, session: i64) -> Self {
        let Some(status) = status else {
            return Self::default();
        };
        let telemetry = Telemetry::from_status(status, session);
        if telemetry.gui_focus.is_none() {
            return Self::default();
        }
        let f = status["Flags"].as_u64().unwrap_or_default();
        let f2 = status["Flags2"].as_u64().unwrap_or_default();
        let vehicle = if is_set(f2, flags2::ON_FOOT_IN_STATION) {
            HudVehicle::StationFoot
        } else if !telemetry.player_supported {
            HudVehicle::Unsupported
        } else if telemetry.surface && is_set(f2, flags2::ON_FOOT_ON_PLANET) {
            HudVehicle::PlanetaryFoot
        } else if telemetry.srv {
            HudVehicle::Srv
        } else if is_set(f, flags::IN_FIGHTER) {
            HudVehicle::Fighter
        } else if is_set(f, flags::IN_MAIN_SHIP) {
            HudVehicle::MainShip
        } else {
            HudVehicle::Unsupported
        };
        let movement = if telemetry.hyperspace {
            HudMovement::Hyperspace
        } else if is_set(f, flags::DOCKED) {
            HudMovement::Docked
        } else if is_set(f, flags::SUPERCRUISE) {
            HudMovement::Supercruise
        } else if is_set(f, flags::LANDED) {
            HudMovement::Landed
        } else if matches!(vehicle, HudVehicle::PlanetaryFoot | HudVehicle::Srv) {
            HudMovement::Surface
        } else {
            HudMovement::NormalSpace
        };
        Self {
            vehicle,
            movement,
            gui_focus: telemetry.gui_focus,
            ..Self::default()
        }
    }

    fn permits(&self, activity: HudActivity) -> bool {
        use HudActivity as A;
        use HudMovement as M;
        use HudVehicle as V;
        match activity {
            A::Mining => self.vehicle == V::MainShip && self.movement == M::NormalSpace,
            A::Exobiology => {
                matches!(self.vehicle, V::PlanetaryFoot | V::Srv)
                    || (self.vehicle == V::MainShip
                        && self.body.is_some()
                        && matches!(self.movement, M::Landed | M::NormalSpace))
            }
            A::Combat => {
                matches!(self.vehicle, V::Fighter | V::MainShip) && self.movement == M::NormalSpace
            }
            A::Exploration => {
                self.vehicle == V::MainShip && !matches!(self.movement, M::Docked | M::Hyperspace)
            }
            A::Trading => self.movement == M::Docked || self.vehicle == V::StationFoot,
            _ => true,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
enum Signal {
    Prospect,
    Refine,
    Core,
    Sample,
    Attack,
    Reward,
    Survey,
    Market,
    Jump,
}

struct Rule {
    signal: Signal,
    events: &'static [&'static str],
    activity: HudActivity,
    explanation: HudActivityReason,
    strong: bool,
}

const RULES: &[Rule] = &[
    Rule {
        signal: Signal::Prospect,
        events: &["ProspectedAsteroid"],
        activity: HudActivity::Mining,
        explanation: HudActivityReason::ProspectorResult,
        strong: true,
    },
    Rule {
        signal: Signal::Refine,
        events: &["MiningRefined"],
        activity: HudActivity::Mining,
        explanation: HudActivityReason::MiningRefined,
        strong: true,
    },
    Rule {
        signal: Signal::Core,
        events: &["AsteroidCracked"],
        activity: HudActivity::Mining,
        explanation: HudActivityReason::AsteroidCracked,
        strong: true,
    },
    Rule {
        signal: Signal::Sample,
        events: &["ScanOrganic"],
        activity: HudActivity::Exobiology,
        explanation: HudActivityReason::GeneticSample,
        strong: true,
    },
    Rule {
        signal: Signal::Attack,
        events: &["UnderAttack"],
        activity: HudActivity::Combat,
        explanation: HudActivityReason::AttackReported,
        strong: true,
    },
    Rule {
        signal: Signal::Reward,
        events: &["Bounty", "FactionKillBond", "CapShipBond"],
        activity: HudActivity::Combat,
        explanation: HudActivityReason::CombatAward,
        strong: true,
    },
    Rule {
        signal: Signal::Survey,
        events: &["FSSDiscoveryScan"],
        activity: HudActivity::Exploration,
        explanation: HudActivityReason::SystemSurvey,
        strong: false,
    },
    Rule {
        signal: Signal::Market,
        events: &["MarketBuy", "MarketSell"],
        activity: HudActivity::Trading,
        explanation: HudActivityReason::CommodityTransaction,
        strong: false,
    },
    Rule {
        signal: Signal::Jump,
        events: &["StartJump", "FSDJump"],
        activity: HudActivity::Travel,
        explanation: HudActivityReason::RecentTravel,
        strong: true,
    },
];

/// Why the HUD shows the activity and layout it does. The screens put it into words through
/// `overlay:hudTerms.activityReason.<code>`.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum HudActivityReason {
    // WHY: the saved transition history (`HISTORY_PREF`) named its reasons in English before they were codes.
    #[serde(alias = "Valid prospector result")]
    ProspectorResult,
    #[serde(alias = "Mining refinery reported production")]
    MiningRefined,
    #[serde(alias = "Asteroid core was cracked")]
    AsteroidCracked,
    #[serde(alias = "Genetic sampler reported a scan")]
    GeneticSample,
    #[serde(alias = "The journal reported an attack")]
    AttackReported,
    #[serde(alias = "The journal reported a bounty or bond award")]
    CombatAward,
    #[serde(alias = "System survey recorded discovered bodies")]
    SystemSurvey,
    #[serde(alias = "A commodity transaction was reported")]
    CommodityTransaction,
    #[serde(alias = "Recent ship travel")]
    RecentTravel,
    #[serde(alias = "Travel reported by Status")]
    TravelStatus,
    #[serde(alias = "Commodity transaction while docked")]
    DockedTrade,
    #[serde(alias = "Station or docking context")]
    StationContext,
    #[serde(alias = "Recent attack during an ongoing activity")]
    AttackDuringActivity,
    #[serde(alias = "Waiting for a valid Status update")]
    WaitingForStatus,
    #[serde(alias = "No recent specialist activity evidence")]
    NoSpecialistEvidence,
    #[serde(alias = "No compatible current activity evidence")]
    NoCompatibleEvidence,
    #[default]
    WaitingForEvidence,
    EvidenceSettling,
    TemporaryDisplay,
    ManualMode,
    DefensiveAssistance,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum HudConfidence {
    #[default]
    Unknown,
    Low,
    Medium,
    High,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct HudActivityEvidence {
    /// The journal events that are this evidence.
    #[ts(type = "Array<string>")]
    pub events: &'static [&'static str],
    pub activity: HudActivity,
    pub explanation: HudActivityReason,
    #[ts(type = "number")]
    pub observed_at: i64,
    #[ts(type = "number")]
    pub expires_at: i64,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct HudActivityTransition {
    pub from: HudActivity,
    pub to: HudActivity,
    #[ts(type = "number")]
    pub at: i64,
    pub reason: HudActivityReason,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    #[ts(skip)]
    pub scope: String,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct AdaptiveHudView {
    pub context: HudGameplayContext,
    pub activity: HudActivity,
    pub candidate: Option<HudActivity>,
    pub confidence: HudConfidence,
    pub requested: HudMode,
    pub temporary_mode: Option<HudMode>,
    pub layout: HudMode,
    pub layout_profile: Option<String>,
    pub hybrid: bool,
    pub previous_activity: Option<HudActivity>,
    pub reason: HudActivityReason,
    pub evidence: Vec<HudActivityEvidence>,
    pub history: Vec<HudActivityTransition>,
    #[ts(type = "number")]
    pub presentation_revision: u64,
    #[ts(type = "number")]
    pub context_generation: u64,
}

#[derive(Clone, Copy)]
struct Observation {
    game_ms: i64,
    tick: u64,
    lifetime: u64,
}

#[derive(Default)]
pub struct AdaptiveHud {
    settings: AdaptiveHudSettings,
    requested: HudMode,
    temporary: Option<(HudMode, u64)>,
    current: HudActivity,
    candidate: Option<(HudActivity, u64)>,
    switched: u64,
    signals: BTreeMap<Signal, Observation>,
    interruption: Option<(HudActivity, u64)>,
    spatial: (Option<String>, Option<String>),
    pub history: VecDeque<HudActivityTransition>,
    pub history_dirty: bool,
    pub view: AdaptiveHudView,
}

impl AdaptiveHud {
    pub fn configure(&mut self, requested: HudMode, settings: AdaptiveHudSettings) {
        if self.requested != requested || self.settings.interruption != settings.interruption {
            self.interruption = None;
            self.signals.remove(&Signal::Attack);
        }
        if self.requested != requested {
            self.temporary = None;
        }
        self.requested = requested;
        self.settings = settings.normalize();
    }

    pub fn reset(&mut self) {
        self.current = HudActivity::Unknown;
        self.candidate = None;
        self.switched = 0;
        self.signals.clear();
        self.interruption = None;
        self.temporary = None;
        self.spatial = (None, None);
        self.view = AdaptiveHudView {
            requested: self.requested,
            layout: if self.requested == HudMode::Automatic {
                self.settings.fallback
            } else {
                self.requested
            },
            reason: HudActivityReason::WaitingForEvidence,
            presentation_revision: self.view.presentation_revision.wrapping_add(1),
            context_generation: self.view.context_generation.wrapping_add(1),
            ..Default::default()
        };
    }

    #[cfg(feature = "desktop")]
    pub fn temporary(
        &mut self,
        mode: Option<HudMode>,
        tick: u64,
    ) -> Result<(), crate::localization::LocalizedMessage> {
        if self.requested == HudMode::Disabled
            || matches!(mode, Some(HudMode::Automatic | HudMode::Disabled))
        {
            return Err(crate::localization::LocalizedMessage::HudTemporaryLayout);
        }
        self.temporary = mode.map(|mode| (mode, tick.saturating_add(60_000)));
        self.interruption = None;
        self.signals.remove(&Signal::Attack);
        Ok(())
    }

    pub fn invalidate_body(&mut self) {
        self.signals.remove(&Signal::Sample);
    }

    fn lifetime(&self, signal: Signal) -> u64 {
        u64::from(match signal {
            Signal::Prospect | Signal::Refine | Signal::Core => self.settings.mining_seconds,
            Signal::Sample => self.settings.exobiology_seconds,
            Signal::Attack => self
                .settings
                .combat_seconds
                .max(self.settings.interruption_seconds + self.settings.restoration_seconds),
            Signal::Reward => self.settings.combat_seconds,
            Signal::Survey => 60,
            Signal::Market => 90,
            Signal::Jump => 15,
        }) * 1000
    }

    pub fn observe(
        &mut self,
        event: &str,
        raw: &Value,
        at: i64,
        game_now: i64,
        tick: u64,
        historical: bool,
    ) {
        if historical {
            return;
        }
        match event {
            "StartJump" | "FSDJump" | "CarrierJump" | "SupercruiseEntry" | "Docked" => {
                self.signals.clear();
                self.candidate = None;
                self.interruption = None;
            }
            "Undocked" => {
                self.signals.remove(&Signal::Market);
            }
            "LeaveBody" => {
                self.signals.remove(&Signal::Sample);
            }
            _ => {}
        }
        let signal = match event {
            "ProspectedAsteroid"
                if raw["Remaining"]
                    .as_f64()
                    .is_some_and(|n| (0. ..=100.).contains(&n))
                    && raw["Materials"].is_array() =>
            {
                Signal::Prospect
            }
            "MiningRefined" if raw["Type"].as_str().is_some_and(|n| !n.is_empty()) => {
                Signal::Refine
            }
            "AsteroidCracked" if raw["Body"].as_str().is_some_and(|n| !n.is_empty()) => {
                Signal::Core
            }
            "ScanOrganic"
                if matches!(raw["ScanType"].as_str(), Some("Log" | "Sample" | "Analyse"))
                    && raw["Species"].as_str().is_some_and(|n| !n.is_empty())
                    && raw["SystemAddress"].is_u64()
                    && raw["Body"].is_u64() =>
            {
                Signal::Sample
            }
            "UnderAttack"
                if matches!(
                    raw["Target"].as_str(),
                    Some("You" | "Mothership" | "Fighter")
                ) =>
            {
                Signal::Attack
            }
            "Bounty" if raw["TotalReward"].as_u64().is_some_and(|n| n > 0) => Signal::Reward,
            "FactionKillBond" | "CapShipBond" if raw["Reward"].as_u64().is_some_and(|n| n > 0) => {
                Signal::Reward
            }
            "FSSDiscoveryScan" if raw["BodyCount"].as_u64().is_some_and(|n| n > 0) => {
                Signal::Survey
            }
            "MarketBuy" | "MarketSell" if raw["Count"].as_u64().is_some_and(|n| n > 0) => {
                Signal::Market
            }
            "StartJump" | "FSDJump" | "CarrierJump" | "SupercruiseEntry" => Signal::Jump,
            _ => return,
        };
        // WHY: TTL starts at the reported observation, including delayed delivery, then uses monotonic elapsed time.
        // A replayed or older same-kind snapshot never adds weight or extends the lifetime.
        let age = u64::try_from(game_now.saturating_sub(at)).unwrap_or(0);
        let lifetime = self.lifetime(signal).saturating_sub(age);
        if lifetime > 0 && self.signals.get(&signal).is_none_or(|old| old.game_ms < at) {
            self.signals.insert(
                signal,
                Observation {
                    game_ms: at,
                    tick,
                    lifetime,
                },
            );
        }
    }

    fn enabled(&self, activity: HudActivity) -> bool {
        match activity {
            HudActivity::Mining => self.settings.mining,
            HudActivity::Exobiology => self.settings.exobiology,
            HudActivity::Combat => self.settings.combat,
            HudActivity::Travel => self.settings.travel,
            _ => true,
        }
    }

    pub fn evaluate(
        &mut self,
        context: HudGameplayContext,
        tick: u64,
        wall_ms: i64,
        scope: &str,
        record: bool,
    ) -> bool {
        use HudActivity as A;
        use HudMovement as M;
        use HudVehicle as V;
        self.temporary = self.temporary.filter(|(_, deadline)| *deadline > tick);
        let temporary_mode = self.temporary.map(|(mode, _)| mode);
        let requested = temporary_mode.unwrap_or(self.requested);
        let system_changed = self
            .spatial
            .0
            .as_ref()
            .zip(context.system.as_ref())
            .is_some_and(|(a, b)| a != b);
        let body_changed = self
            .spatial
            .1
            .as_ref()
            .zip(context.body.as_ref())
            .is_some_and(|(a, b)| a != b);
        if system_changed || body_changed {
            // WHY: an arrival batch can contain a newer reading for the new location. Drop readings from prior
            // polls, while retaining same-poll events already ordered after the journal location boundary.
            self.signals
                .retain(|_, observation| observation.tick == tick);
            self.interruption = None;
            self.candidate = None;
        }
        if context.movement != self.view.context.movement
            && matches!(context.movement, M::Docked | M::Hyperspace | M::Supercruise)
        {
            self.signals.retain(|signal, _| {
                matches!(signal, Signal::Jump | Signal::Market | Signal::Survey)
            });
            self.interruption = None;
        }
        self.signals
            .retain(|_, o| tick.saturating_sub(o.tick) < o.lifetime);
        if context.vehicle != V::Unknown && !context.permits(A::Combat) {
            self.signals.remove(&Signal::Attack);
            self.signals.remove(&Signal::Reward);
        }
        self.spatial = (context.system.clone(), context.body.clone());
        let eligible: Vec<_> = RULES
            .iter()
            .filter_map(|rule| {
                let observation = self.signals.get(&rule.signal)?;
                (self.enabled(rule.activity) && context.permits(rule.activity))
                    .then_some((rule, *observation))
            })
            .collect();
        let travel =
            self.settings.travel && matches!(context.movement, M::Hyperspace | M::Supercruise);
        let station = context.movement == M::Docked || context.vehicle == V::StationFoot;
        let attack = context
            .permits(A::Combat)
            .then(|| self.signals.get(&Signal::Attack).copied())
            .flatten();
        let previous_valid = eligible.iter().any(|(r, _)| r.activity == self.current)
            && matches!(self.current, A::Mining | A::Exobiology);
        let mut interrupted = false;
        if !travel && !station && previous_valid && requested == HudMode::Automatic {
            if let Some(attack) = attack {
                let age = tick.saturating_sub(attack.tick);
                let end = u64::from(
                    self.settings.interruption_seconds + self.settings.restoration_seconds,
                ) * 1000;
                if age < end && self.settings.interruption != HudInterruptionPolicy::Disabled {
                    self.interruption = Some((self.current, attack.tick));
                    interrupted = true;
                }
            }
        }
        let mut expired_previous = None;
        if !interrupted {
            if let Some((previous, _)) = self.interruption.take() {
                if !self.settings.restore_previous {
                    expired_previous = Some(previous);
                }
            }
        }
        let best = eligible
            .iter()
            .filter(|(r, _)| {
                Some(r.activity) != expired_previous
                    && !(r.signal == Signal::Attack
                        && (previous_valid || expired_previous.is_some()))
            })
            .max_by_key(|(r, o)| (r.strong, o.game_ms, r.signal));
        let (want, strength, explanation) = if travel {
            (
                A::Travel,
                HudConfidence::High,
                HudActivityReason::TravelStatus,
            )
        } else if station {
            if eligible.iter().any(|(rule, _)| rule.activity == A::Trading) {
                (
                    A::Trading,
                    HudConfidence::Medium,
                    HudActivityReason::DockedTrade,
                )
            } else {
                (
                    A::StationActivity,
                    HudConfidence::High,
                    HudActivityReason::StationContext,
                )
            }
        } else if interrupted {
            (
                self.current,
                HudConfidence::High,
                HudActivityReason::AttackDuringActivity,
            )
        } else if context.vehicle == V::Unknown
            && self.signals.keys().any(|signal| {
                RULES
                    .iter()
                    .any(|rule| rule.signal == *signal && rule.activity == self.current)
            })
        {
            (
                self.current,
                HudConfidence::Medium,
                HudActivityReason::WaitingForStatus,
            )
        } else if let Some((r, _)) = best {
            (
                r.activity,
                if r.strong {
                    HudConfidence::High
                } else {
                    HudConfidence::Medium
                },
                r.explanation,
            )
        } else if context.vehicle == V::MainShip && context.movement == M::NormalSpace {
            (
                A::Idle,
                HudConfidence::Low,
                HudActivityReason::NoSpecialistEvidence,
            )
        } else {
            (
                A::Unknown,
                HudConfidence::Unknown,
                HudActivityReason::NoCompatibleEvidence,
            )
        };

        let before = self.current;
        let allowed = eligible.iter().any(|(rule, _)| rule.activity == before)
            && context.permits(before)
            && self.enabled(before);
        if want == before {
            self.candidate = None;
        } else {
            let since = match self.candidate {
                Some((pending, since)) if pending == want => since,
                _ => tick,
            };
            self.candidate = Some((want, since));
            let elapsed = tick.saturating_sub(self.switched);
            let interval = u64::from(
                self.settings
                    .minimum_seconds
                    .max(self.settings.cooldown_seconds),
            ) * 1000;
            let confirmation =
                tick.saturating_sub(since) >= u64::from(self.settings.confirmation_seconds) * 1000;
            let ordinary_ready = elapsed >= interval || !allowed;
            let fallback = matches!(want, A::Unknown | A::Idle);
            let accepted = travel
                || station
                || system_changed
                || body_changed
                || (ordinary_ready
                    && (strength == HudConfidence::High || fallback || confirmation));
            if accepted {
                self.current = want;
                self.switched = tick;
                self.candidate = None;
            }
        }
        if expired_previous.is_some() {
            self.signals.retain(|signal, _| {
                !RULES
                    .iter()
                    .any(|r| r.signal == *signal && Some(r.activity) == expired_previous)
            });
        }
        let manual_defence = requested != HudMode::Automatic
            && requested != HudMode::Combat
            && requested != HudMode::Disabled
            && self.settings.manual_defence
            && self.settings.interruption != HudInterruptionPolicy::Disabled
            && attack.is_some_and(|o| {
                tick.saturating_sub(o.tick) < u64::from(self.settings.interruption_seconds) * 1000
            });
        let hybrid = manual_defence
            || interrupted && self.settings.interruption == HudInterruptionPolicy::Hybrid;
        let layout = if requested != HudMode::Automatic {
            requested
        } else if interrupted && self.settings.interruption == HudInterruptionPolicy::Combat {
            HudMode::Combat
        } else {
            self.settings.layout(self.current)
        };
        let profile = (requested == HudMode::Automatic)
            .then(|| self.settings.layout_profiles.get(&self.current).cloned())
            .flatten();
        let reason = if hybrid {
            HudActivityReason::DefensiveAssistance
        } else if want != self.current {
            HudActivityReason::EvidenceSettling
        } else if temporary_mode.is_some() {
            HudActivityReason::TemporaryDisplay
        } else if requested != HudMode::Automatic {
            HudActivityReason::ManualMode
        } else {
            explanation
        };
        let changed_activity = before != self.current;
        if record && !scope.is_empty() && changed_activity {
            self.history.push_front(HudActivityTransition {
                from: before,
                to: self.current,
                at: wall_ms,
                reason: explanation,
                scope: scope.into(),
            });
            self.history.truncate(HISTORY_LIMIT);
            self.history_dirty = true;
        }
        let presentation_changed = self.view.layout != layout
            || self.view.hybrid != hybrid
            || self.view.layout_profile != profile;
        let mut next = AdaptiveHudView {
            context,
            activity: self.current,
            candidate: self.candidate.map(|(activity, _)| activity),
            confidence: if want == self.current {
                strength
            } else {
                HudConfidence::Medium
            },
            requested: self.requested,
            temporary_mode,
            layout,
            layout_profile: profile,
            hybrid,
            previous_activity: self.interruption.map(|(activity, _)| activity),
            reason,
            evidence: eligible
                .iter()
                .map(|(rule, o)| HudActivityEvidence {
                    events: rule.events,
                    activity: rule.activity,
                    explanation: rule.explanation,
                    observed_at: o.game_ms,
                    expires_at: o.game_ms.saturating_add(
                        i64::try_from(self.lifetime(rule.signal)).unwrap_or(i64::MAX),
                    ),
                })
                .collect(),
            history: self
                .history
                .iter()
                .filter(|row| row.scope == scope)
                .take(32)
                .cloned()
                .map(|mut row| {
                    row.scope.clear();
                    row
                })
                .collect(),
            presentation_revision: self.view.presentation_revision,
            context_generation: self.view.context_generation,
        };
        if presentation_changed || system_changed || body_changed {
            next.presentation_revision = next.presentation_revision.wrapping_add(1);
        }
        if system_changed || body_changed {
            next.context_generation = next.context_generation.wrapping_add(1);
        }
        let changed = self.view != next;
        self.view = next;
        changed
    }

    pub fn transition_notices(&self) -> bool {
        self.settings.transition_notices
            && self.view.requested == HudMode::Automatic
            && self.temporary.is_none()
    }
    pub fn allows_visual_notice(&self, category: &str) -> bool {
        if self.requested != HudMode::Automatic
            || self.temporary.is_some()
            || !self.settings.contextual_notices
        {
            return true;
        }
        match self.view.layout {
            HudMode::Combat => !matches!(
                category,
                "mining" | "exobiology" | "materials" | "exploration"
            ),
            HudMode::Mining => !matches!(category, "exploration" | "exobiology"),
            HudMode::Exobiology => !matches!(category, "mining" | "materials"),
            _ => true,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn cockpit() -> HudGameplayContext {
        HudGameplayContext {
            vehicle: HudVehicle::MainShip,
            movement: HudMovement::NormalSpace,
            gui_focus: Some(0),
            system: Some("A".into()),
            ..Default::default()
        }
    }

    fn tick(hud: &mut AdaptiveHud, context: HudGameplayContext, ms: u64) {
        hud.evaluate(context, ms, i64::try_from(ms).unwrap(), "fixture", true);
    }

    fn prospect(hud: &mut AdaptiveHud, ms: u64, historical: bool) {
        let stamp = i64::try_from(ms).unwrap();
        hud.observe(
            "ProspectedAsteroid",
            &json!({"Remaining":50, "Materials":[]}),
            stamp,
            stamp,
            ms,
            historical,
        );
    }

    fn attack(hud: &mut AdaptiveHud, ms: u64) {
        let stamp = i64::try_from(ms).unwrap();
        hud.observe(
            "UnderAttack",
            &json!({"Target":"You"}),
            stamp,
            stamp,
            ms,
            false,
        );
    }

    #[test]
    fn history_and_duplicate_data_cannot_confirm_or_extend_mining() {
        let mut hud = AdaptiveHud::default();
        hud.configure(
            HudMode::Automatic,
            AdaptiveHudSettings {
                mining_seconds: 15,
                ..Default::default()
            },
        );
        prospect(&mut hud, 100, true);
        tick(&mut hud, cockpit(), 100);
        assert_eq!(hud.view.layout, HudMode::Notifications);
        prospect(&mut hud, 200, false);
        tick(&mut hud, cockpit(), 200);
        assert_eq!(hud.view.layout, HudMode::Mining);
        hud.observe(
            "ProspectedAsteroid",
            &json!({"Remaining":50,"Materials":[]}),
            200,
            201,
            14000,
            false,
        );
        tick(&mut hud, HudGameplayContext::default(), 15000);
        assert_eq!(hud.view.activity, HudActivity::Mining);
        tick(&mut hud, cockpit(), 15200);
        assert_eq!(hud.view.activity, HudActivity::Idle);
    }

    #[test]
    fn mode_lock_full_interruption_and_clear_never_restore_an_obsolete_choice() {
        let mut hud = AdaptiveHud::default();
        let mut settings = AdaptiveHudSettings {
            interruption: HudInterruptionPolicy::Combat,
            ..Default::default()
        };
        hud.configure(HudMode::Automatic, settings.clone());
        prospect(&mut hud, 100, false);
        tick(&mut hud, cockpit(), 100);
        attack(&mut hud, 1000);
        tick(&mut hud, cockpit(), 1000);
        assert_eq!(hud.view.layout, HudMode::Combat);
        assert_eq!(hud.view.activity, HudActivity::Mining);
        hud.configure(HudMode::Exobiology, settings.clone());
        tick(&mut hud, cockpit(), 1100);
        assert_eq!(hud.view.layout, HudMode::Exobiology);
        assert_eq!(hud.view.previous_activity, None);
        attack(&mut hud, 1200);
        tick(&mut hud, cockpit(), 1200);
        assert!(!hud.view.hybrid);
        settings.manual_defence = true;
        hud.configure(HudMode::Exobiology, settings);
        tick(&mut hud, cockpit(), 1300);
        assert!(hud.view.hybrid);
        assert_eq!(hud.view.layout, HudMode::Exobiology);
        tick(&mut hud, cockpit(), 30000);
        assert_eq!(hud.view.layout, HudMode::Exobiology);
        assert!(!hud.view.hybrid);
    }

    #[test]
    fn incidental_activity_is_confirmed_and_context_changes_override_holds() {
        let mut hud = AdaptiveHud::default();
        hud.observe(
            "FSSDiscoveryScan",
            &json!({"BodyCount":5}),
            100,
            100,
            100,
            false,
        );
        tick(&mut hud, cockpit(), 100);
        assert_eq!(hud.view.candidate, Some(HudActivity::Exploration));
        tick(&mut hud, cockpit(), 2200);
        assert_eq!(hud.view.activity, HudActivity::Exploration);
        prospect(&mut hud, 2300, false);
        tick(&mut hud, cockpit(), 2300);
        assert_eq!(hud.view.candidate, Some(HudActivity::Mining));
        tick(&mut hud, cockpit(), 12300);
        assert_eq!(hud.view.activity, HudActivity::Mining);
        let mut other = cockpit();
        other.system = Some("B".into());
        other.movement = HudMovement::Supercruise;
        tick(&mut hud, other, 12301);
        assert_eq!(hud.view.activity, HudActivity::Travel);
        assert_eq!(hud.view.layout, HudMode::Minimal);
        assert!(!hud
            .view
            .evidence
            .iter()
            .any(|e| e.activity == HudActivity::Mining));
    }
}
