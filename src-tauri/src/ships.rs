//! The commander's ships as the journal reports them (LoadGame, Loadout, StoredShips, ShipyardSwap/New), keyed by
//! `ShipID`. Field names are the journal's. Every struct keeps the journal fields it does not declare in `other`, so
//! a record passed on (to the build planner, SLEF export or the AI tools) keeps everything the game wrote.
use crate::state::Evidence;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Ship {
    /// Hull symbol (`python`, `cobramkiii`).
    #[serde(rename = "Ship", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub ship: Option<String>,
    #[serde(rename = "ShipID", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub ship_id: Option<u64>,
    #[serde(rename = "ShipName", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub ship_name: Option<String>,
    #[serde(rename = "ShipIdent", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub ship_ident: Option<String>,
    /// StoredShips: the hull symbol and its display name, and the ship's name.
    #[serde(rename = "ShipType", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub ship_type: Option<String>,
    #[serde(
        rename = "ShipType_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub ship_type_localised: Option<String>,
    #[serde(rename = "Name", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub name: Option<String>,
    /// The station a stored ship is kept at, when the record names it.
    #[serde(
        rename = "StationName",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_name: Option<String>,
    /// Where the ship is (or was last seen).
    #[serde(
        rename = "StarSystem",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub star_system: Option<String>,
    #[serde(
        rename = "CargoCapacity",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub cargo_capacity: Option<u64>,
    #[serde(
        rename = "FuelCapacity",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub fuel_capacity: Option<FuelCapacity>,
    #[serde(
        rename = "MaxJumpRange",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub max_jump_range: Option<f64>,
    #[serde(
        rename = "UnladenMass",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub unladen_mass: Option<f64>,
    #[serde(
        rename = "HullHealth",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub hull_health: Option<f64>,
    #[serde(rename = "Rebuy", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub rebuy: Option<u64>,
    /// The fitted modules from the last Loadout; absent for a ship only seen in the shipyard list.
    #[serde(rename = "Modules", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub modules: Option<Vec<ShipModule>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub timestamp: Option<String>,
    /// How far the recorded loadout can be trusted ("Verified at event time", "Changed since last Loadout; cached").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub loadout_status: Option<String>,
    /// Readings ("range", "dps", "shield") that an engineering change made since the Loadout has made stale.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub loadout_stale_stats: Option<Vec<String>>,
    /// The journal time after which fuel readings reflect the last refuel or jump.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub fuel_reading_after: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    /// Journal fields not declared above (hull and module values, transfer details and so on).
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct FuelCapacity {
    #[serde(rename = "Main", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub main: Option<f64>,
    #[serde(rename = "Reserve", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub reserve: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct ShipModule {
    #[serde(rename = "Slot")]
    pub slot: String,
    /// The module symbol, lower case (`int_hyperdrive_size5_class5`).
    #[serde(rename = "Item")]
    pub item: String,
    #[serde(rename = "On", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub on: Option<bool>,
    #[serde(rename = "Priority", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub priority: Option<u64>,
    #[serde(rename = "Health", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub health: Option<f64>,
    /// Purchase value in credits.
    #[serde(rename = "Value", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub value: Option<u64>,
    #[serde(
        rename = "AmmoInClip",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub ammo_in_clip: Option<u64>,
    #[serde(
        rename = "AmmoInHopper",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub ammo_in_hopper: Option<u64>,
    #[serde(
        rename = "Engineering",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub engineering: Option<Engineering>,
    /// Journal fields not declared above.
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Engineering {
    #[serde(rename = "Engineer", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub engineer: Option<String>,
    #[serde(
        rename = "EngineerID",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub engineer_id: Option<u64>,
    #[serde(
        rename = "BlueprintID",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub blueprint_id: Option<u64>,
    #[serde(
        rename = "BlueprintName",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub blueprint_name: Option<String>,
    #[serde(rename = "Level", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub level: Option<u64>,
    #[serde(rename = "Quality", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub quality: Option<f64>,
    #[serde(
        rename = "ExperimentalEffect",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub experimental_effect: Option<String>,
    #[serde(
        rename = "ExperimentalEffect_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub experimental_effect_localised: Option<String>,
    #[serde(rename = "Modifiers", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub modifiers: Option<Vec<Modifier>>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// One engineered attribute: numeric (`Value`, `OriginalValue`, `LessIsGood`) or text (`ValueStr`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Modifier {
    #[serde(rename = "Label", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub label: Option<String>,
    #[serde(
        rename = "Label_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub label_localised: Option<String>,
    #[serde(rename = "Value", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub value: Option<f64>,
    #[serde(
        rename = "OriginalValue",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub original_value: Option<f64>,
    /// 1 when a lower value is the improvement.
    #[serde(
        rename = "LessIsGood",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub less_is_good: Option<u64>,
    #[serde(rename = "ValueStr", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub value_str: Option<String>,
    #[serde(
        rename = "ValueStr_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub value_str_localised: Option<String>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

impl Ship {
    /// A ship read from a journal record (a Loadout event or a StoredShips row), or none when a declared field has an
    /// unexpected type.
    pub fn from_record(record: &Value) -> Option<Self> {
        serde_json::from_value(record.clone())
            .map_err(
                |e| tracing::warn!(error = %e, "Ship record with an unexpected shape was ignored"),
            )
            .ok()
    }

    fn status_has(&self, word: &str) -> bool {
        self.loadout_status
            .as_deref()
            .unwrap_or_default()
            .to_lowercase()
            .contains(word)
    }

    /// An engineering change to one fitted module (EngineerCraft): mark the readings it makes stale when the change
    /// can be pinned to exactly one module of a trusted loadout, otherwise drop the per-reading marks; either way the
    /// loadout is now changed since it was recorded.
    pub fn invalidate_engineered_readings(&mut self, craft: &Value) {
        let scoped = !self.status_has("changed") && !self.status_has("incomplete")
            || self.loadout_stale_stats.is_some();
        let slot = craft["Slot"].as_str().unwrap_or_default();
        let symbol = craft["Module"].as_str().unwrap_or_default();
        let matched = !slot.is_empty()
            && !symbol.is_empty()
            && self.modules.as_ref().is_some_and(|modules| {
                modules
                    .iter()
                    .filter(|m| {
                        m.slot.eq_ignore_ascii_case(slot) && m.item.eq_ignore_ascii_case(symbol)
                    })
                    .count()
                    == 1
            });
        if scoped && matched {
            let mut stale = self.loadout_stale_stats.take().unwrap_or_default();
            let lower_slot = slot.to_lowercase();
            let lower_symbol = symbol.to_lowercase();
            for stat in [
                Some("range"),
                [
                    "smallhardpoint",
                    "mediumhardpoint",
                    "largehardpoint",
                    "hugehardpoint",
                ]
                .iter()
                .any(|s| lower_slot.starts_with(s))
                .then_some("dps"),
                lower_symbol.contains("shield").then_some("shield"),
            ]
            .into_iter()
            .flatten()
            {
                if !stale.iter().any(|s| s == stat) {
                    stale.push(stat.into());
                }
            }
            self.loadout_stale_stats = Some(stale);
        } else {
            self.loadout_stale_stats = None;
        }
        self.loadout_status = Some("Changed since last Loadout; cached".into());
    }
}
