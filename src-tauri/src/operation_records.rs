//! The records the mining and combat operations keep: the journal fields an event contributes, readings of hull and
//! shields, the current warning, collector launches and closed session summaries. Field names in capitals are the
//! journal's.
use crate::surface_body::field;
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// A material in a prospected asteroid.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct ProspectedMaterial {
    #[serde(rename = "Name", default)]
    pub name: String,
    #[serde(
        rename = "Name_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub name_localised: Option<String>,
    /// Percent of the asteroid.
    #[serde(rename = "Proportion", default)]
    pub proportion: f64,
}

/// A faction's share of a bounty.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct RewardShare {
    #[serde(rename = "Faction", default)]
    pub faction: String,
    #[serde(rename = "Reward", default)]
    #[ts(type = "number")]
    pub reward: i64,
}

macro_rules! operation_fields {
    ($($(#[$doc:meta])* $json:literal => $name:ident: $ty:ty $(as $ts:literal)?,)*) => {
        /// The journal fields an operations event contributes (only those listed for its event are kept): what a
        /// prospector reported, what a locked target showed at its scan stage, and the rewards, damage and
        /// interdictions of combat.
        #[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
        #[ts(export)]
        pub struct OperationFields {
            #[serde(default, skip_serializing_if = "Option::is_none")]
            #[ts(optional)]
            pub timestamp: Option<String>,
            $(
                $(#[$doc])*
                #[serde(rename = $json, default, skip_serializing_if = "Option::is_none")]
                #[ts(optional $(, type = $ts)?)]
                pub $name: Option<$ty>,
            )*
        }
        impl OperationFields {
            /// The fields named in `keys` that the event has, each read as its type; a value of another type is left
            /// out.
            pub fn from_event(v: &Value, keys: &[&str]) -> Self {
                let mut fields = Self {
                    timestamp: v["timestamp"].as_str().map(str::to_owned),
                    ..Default::default()
                };
                $(
                    if keys.contains(&$json) {
                        fields.$name = field(v, $json);
                    }
                )*
                fields
            }
        }
    };
}

operation_fields! {
    "Materials" => materials: Vec<ProspectedMaterial>,
    "Content" => content: String,
    "Content_Localised" => content_localised: String,
    "MotherlodeMaterial" => motherlode_material: String,
    "MotherlodeMaterial_Localised" => motherlode_material_localised: String,
    /// Percent of the asteroid left.
    "Remaining" => remaining: f64,
    "TargetLocked" => target_locked: bool,
    "Ship" => ship: String,
    "ScanStage" => scan_stage: u64 as "number",
    "PilotName" => pilot_name: String,
    "PilotName_Localised" => pilot_name_localised: String,
    "PilotRank" => pilot_rank: String,
    "ShieldHealth" => shield_health: f64,
    "HullHealth" => hull_health: f64,
    "Faction" => faction: String,
    "LegalStatus" => legal_status: String,
    "Bounty" => bounty: i64 as "number",
    "SubSystem" => sub_system: String,
    "SubSystem_Localised" => sub_system_localised: String,
    "SubSystemHealth" => sub_system_health: f64,
    "Power" => power: String,
    "Type" => kind: String,
    "Type_Localised" => kind_localised: String,
    "Count" => count: u64 as "number",
    "Body" => body: String,
    "TotalReward" => total_reward: i64 as "number",
    "Reward" => reward: i64 as "number",
    "Rewards" => rewards: Vec<RewardShare>,
    "Amount" => amount: i64 as "number",
    "Target" => target: String,
    "Victim" => victim: String,
    "ShieldsUp" => shields_up: bool,
    /// Hull health, 0 to 1 (HullDamage).
    "Health" => health: f64,
    "PlayerPilot" => player_pilot: bool,
    "Fighter" => fighter: bool,
    /// Who was interdicted (Interdiction).
    "Interdicted" => interdicted: String,
    "Interdictor" => interdictor: String,
    "IsPlayer" => is_player: bool,
    "IsThargoid" => is_thargoid: bool,
    "Submitted" => submitted: bool,
    "Success" => success: bool,
}

/// The last hull reading for a ship (Loadout or HullDamage), 0 to 1.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct HullReading {
    pub value: f64,
    pub timestamp: String,
    /// "Loadout" or "HullDamage".
    pub source: String,
    pub ship: Option<String>,
}

/// The last shield state for a ship (ShieldState).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct ShieldReading {
    pub up: bool,
    pub timestamp: String,
    pub ship: Option<String>,
}

/// A combat warning shown for a short time.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct OperationWarning {
    pub event: String,
    pub timestamp: String,
    /// When it stops showing, in event milliseconds.
    #[ts(type = "number")]
    pub expires: i64,
    pub data: OperationFields,
}

/// A collector limpet launch, counted against the session's collected cargo.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct CollectorLaunch {
    /// The journal event's source position.
    pub id: String,
    pub timestamp: String,
    pub ship: Option<String>,
    pub system: Option<String>,
}

/// A closed mining or combat session, for the summaries.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct SessionSummary {
    /// "mining" or "combat".
    pub kind: String,
    pub system: String,
    pub session: crate::operations::Session,
}
