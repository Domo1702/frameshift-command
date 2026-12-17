//! The commander's current star system: the last Location, FSDJump or CarrierJump event (or a Docked event's system
//! when it arrives first), with the docked station's fields while docked. The system's identity is typed; every
//! other field the game wrote (factions, Powerplay, conflicts, economy and, while docked, the station) stays in
//! `other` exactly as written, including the nulls the station routines leave behind.
use crate::state::Evidence;
use crate::system_address::SystemAddress;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct CurrentSystem {
    /// The event the record came from (`Location`, `FSDJump`, `CarrierJump`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub event: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub timestamp: Option<String>,
    #[serde(
        rename = "StarSystem",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub star_system: Option<String>,
    #[serde(
        rename = "SystemAddress",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub system_address: Option<u64>,
    /// Galactic coordinates in light years (x, y, z).
    #[serde(rename = "StarPos", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub star_pos: Option<Vec<f64>>,
    /// The body the ship is at or nearest to.
    #[serde(rename = "Body", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub body: Option<String>,
    #[serde(rename = "BodyID", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub body_id: Option<u64>,
    #[serde(rename = "BodyType", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub body_type: Option<String>,
    /// Whether the ship is docked; absent after LoadGame until the game says.
    #[serde(rename = "Docked", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub docked: Option<bool>,
    #[serde(
        rename = "Population",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub population: Option<u64>,
    #[serde(
        rename = "SystemAllegiance",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub system_allegiance: Option<String>,
    #[serde(
        rename = "SystemEconomy",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub system_economy: Option<String>,
    #[serde(
        rename = "SystemEconomy_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub system_economy_localised: Option<String>,
    #[serde(
        rename = "SystemSecurity",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub system_security: Option<String>,
    #[serde(
        rename = "SystemSecurity_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub system_security_localised: Option<String>,
    /// The controlling faction's state in journals before 3.3; later journals carry it in `SystemFaction`.
    #[serde(
        rename = "SystemState",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub system_state: Option<String>,
    #[serde(
        rename = "SystemFaction",
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "faction"
    )]
    #[ts(optional)]
    pub system_faction: Option<FactionRef>,
    #[serde(rename = "Factions", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub factions: Option<Vec<Faction>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    /// The docked (or on-foot) station; empty when not at one.
    #[serde(flatten)]
    pub station: StationFields,
    /// Every other field, as the game wrote it.
    #[serde(flatten)]
    pub other: Map<String, Value>,
}

impl CurrentSystem {
    /// The system from a journal record. When an identity field has an unexpected type, the fields that do parse are
    /// still typed and the rest stays in `other` as written (and the record is logged), so nothing is lost and the
    /// name and address remain usable.
    pub fn from_record(record: &Value) -> Self {
        serde_json::from_value(record.clone()).unwrap_or_else(|e| {
            tracing::warn!(error = %e, "System record with an unexpected shape was kept partly untyped");
            let mut other = record.as_object().cloned().unwrap_or_default();
            let mut text = |key: &str| {
                let value = other.get(key)?.as_str()?.to_owned();
                other.remove(key);
                Some(value)
            };
            let (event, timestamp, star_system, body, body_type) = (
                text("event"),
                text("timestamp"),
                text("StarSystem"),
                text("Body"),
                text("BodyType"),
            );
            let mut number = |key: &str| {
                let value = other.get(key)?.as_u64()?;
                other.remove(key);
                Some(value)
            };
            let (system_address, body_id) = (number("SystemAddress"), number("BodyID"));
            let star_pos = other
                .get("StarPos")
                .and_then(|v| serde_json::from_value::<Vec<f64>>(v.clone()).ok());
            if star_pos.is_some() {
                other.remove("StarPos");
            }
            Self {
                event,
                timestamp,
                star_system,
                system_address,
                star_pos,
                body,
                body_id,
                body_type,
                other,
                ..Default::default()
            }
        })
    }

    pub fn address(&self) -> Option<SystemAddress> {
        self.system_address.map(SystemAddress)
    }

    /// Name and address as a small journal-shaped record, for helpers that compare it with events.
    pub fn identity(&self) -> Value {
        let mut row = Map::new();
        if let Some(name) = &self.star_system {
            row.insert("StarSystem".into(), Value::from(name.as_str()));
        }
        if let Some(address) = self.system_address {
            row.insert("SystemAddress".into(), Value::from(address));
        }
        Value::Object(row)
    }
}

/// One of a station's economies, with its share.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct StationEconomy {
    /// The economy symbol (`$economy_Industrial;`).
    #[serde(rename = "Name", default)]
    pub name: String,
    #[serde(
        rename = "Name_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub name_localised: Option<String>,
    /// Share of the station's economy, 0 to 1.
    #[serde(
        rename = "Proportion",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub proportion: Option<f64>,
}

/// A system the commander has been in, with its galactic position (from Location, FSDJump and CarrierJump).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct KnownSystem {
    pub name: String,
    /// Galactic coordinates in light years (the journal's `StarPos`).
    pub coords: [f64; 3],
    pub evidence: Evidence,
}

impl KnownSystem {
    /// The system an arrival event names, when it has a name and a complete `StarPos`.
    pub fn from_arrival(event: &Value, evidence: &Evidence) -> Option<Self> {
        let name = event["StarSystem"].as_str().filter(|n| !n.is_empty())?;
        let position = event["StarPos"].as_array().filter(|p| p.len() == 3)?;
        let mut coords = [0.0; 3];
        for (coordinate, value) in coords.iter_mut().zip(position) {
            *coordinate = value.as_f64()?;
        }
        Some(Self {
            name: name.to_owned(),
            coords,
            evidence: evidence.clone(),
        })
    }
}

/// The station the commander is docked at or walking in, as the system record carries it while there.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct StationFields {
    #[serde(
        rename = "StationName",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_name: Option<String>,
    #[serde(
        rename = "StationType",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_type: Option<String>,
    #[serde(rename = "MarketID", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub market_id: Option<u64>,
    /// Service symbols (`dock`, `refuel`, `shipyard` and so on).
    #[serde(
        rename = "StationServices",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_services: Option<Vec<String>>,
    #[serde(
        rename = "StationFaction",
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "faction"
    )]
    #[ts(optional)]
    pub station_faction: Option<FactionRef>,
    #[serde(
        rename = "StationAllegiance",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_allegiance: Option<String>,
    #[serde(
        rename = "StationGovernment",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_government: Option<String>,
    #[serde(
        rename = "StationGovernment_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_government_localised: Option<String>,
    #[serde(
        rename = "StationEconomy",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_economy: Option<String>,
    #[serde(
        rename = "StationEconomy_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_economy_localised: Option<String>,
    #[serde(
        rename = "StationEconomies",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_economies: Option<Vec<StationEconomy>>,
    #[serde(
        rename = "StationState",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_state: Option<String>,
    #[serde(
        rename = "DistFromStarLS",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub dist_from_star_ls: Option<f64>,
    #[serde(
        rename = "LandingPads",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub landing_pads: Option<LandingPads>,
    /// The station whose services were last observed, and when.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub station_services_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub station_evidence: Option<Evidence>,
}

impl StationFields {
    /// The station fields an event carries (Docked, Location, CarrierJump, Disembark), or none when one has an
    /// unexpected type (logged); the station's name and market are still kept.
    pub fn from_event(event: &Value) -> Self {
        serde_json::from_value(event.clone()).unwrap_or_else(|e| {
            tracing::warn!(error = %e, "Station fields with an unexpected shape were dropped");
            Self {
                station_name: event["StationName"].as_str().map(str::to_owned),
                market_id: event["MarketID"].as_u64(),
                ..Default::default()
            }
        })
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct LandingPads {
    #[serde(rename = "Small", default)]
    #[ts(type = "number")]
    pub small: u64,
    #[serde(rename = "Medium", default)]
    #[ts(type = "number")]
    pub medium: u64,
    #[serde(rename = "Large", default)]
    #[ts(type = "number")]
    pub large: u64,
}

/// A faction named by a system or station record.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct FactionRef {
    #[serde(rename = "Name")]
    pub name: String,
    #[serde(
        rename = "FactionState",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub faction_state: Option<String>,
    #[serde(flatten)]
    pub other: Map<String, Value>,
}

/// One faction present in the system, with its influence and states.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Faction {
    #[serde(rename = "Name")]
    pub name: String,
    #[serde(
        rename = "FactionState",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub faction_state: Option<String>,
    #[serde(
        rename = "Government",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub government: Option<String>,
    #[serde(rename = "Influence", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub influence: Option<f64>,
    #[serde(
        rename = "Allegiance",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub allegiance: Option<String>,
    #[serde(rename = "Happiness", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub happiness: Option<String>,
    #[serde(
        rename = "MyReputation",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub my_reputation: Option<f64>,
    #[serde(
        rename = "ActiveStates",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub active_states: Option<Vec<FactionStateRow>>,
    #[serde(
        rename = "PendingStates",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub pending_states: Option<Vec<FactionStateRow>>,
    #[serde(
        rename = "RecoveringStates",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub recovering_states: Option<Vec<FactionStateRow>>,
    /// Other faction fields (localised names, squadron flags and so on).
    #[serde(flatten)]
    pub other: Map<String, Value>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct FactionStateRow {
    #[serde(rename = "State")]
    pub state: String,
    #[serde(rename = "Trend", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub trend: Option<i64>,
}

/// Reads a faction reference written as an object (`{"Name": ...}`) or, in journals before 3.3, as a plain name.
fn faction<'de, D: serde::Deserializer<'de>>(d: D) -> Result<Option<FactionRef>, D::Error> {
    #[derive(Deserialize)]
    #[serde(untagged)]
    enum Written {
        Object(FactionRef),
        Name(String),
    }
    Ok(Option::<Written>::deserialize(d)?.map(|w| match w {
        Written::Object(f) => f,
        Written::Name(name) => FactionRef {
            name,
            faction_state: None,
            other: Map::new(),
        },
    }))
}
