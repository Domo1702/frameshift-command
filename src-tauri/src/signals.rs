//! Signals the commander has seen in the current system (FSSSignalDiscovered), the nav beacon scan and the last
//! supercruise entry or exit that place them, and ring hotspots (SAASignalsFound). Field names are the journal's,
//! except the ones FrameShift adds (`system`, `in_supercruise`, `evidence`); fields not declared stay in `other`.
use crate::state::Evidence;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

/// One discovered signal: a station, carrier, USS (with its expiry in `evidence.expires_at`) or other source.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Signal {
    #[serde(
        rename = "SignalName",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub signal_name: Option<String>,
    #[serde(
        rename = "SignalName_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub signal_name_localised: Option<String>,
    #[serde(
        rename = "SignalType",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub signal_type: Option<String>,
    #[serde(rename = "USSType", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub uss_type: Option<String>,
    #[serde(
        rename = "USSType_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub uss_type_localised: Option<String>,
    #[serde(rename = "IsStation", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub is_station: Option<bool>,
    #[serde(
        rename = "SystemAddress",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub system_address: Option<u64>,
    /// Seconds the signal had left when discovered.
    #[serde(
        rename = "TimeRemaining",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub time_remaining: Option<f64>,
    #[serde(
        rename = "ThreatLevel",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub threat_level: Option<u64>,
    /// The faction a USS belongs to.
    #[serde(
        rename = "SpawningFaction",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub spawning_faction: Option<String>,
    #[serde(
        rename = "SpawningFaction_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub spawning_faction_localised: Option<String>,
    /// When the signal was discovered.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub timestamp: Option<String>,
    /// The system it was seen in; null while a discovery for another address waits for its Location.
    pub system: Option<String>,
    pub evidence: Evidence,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// The last NavBeaconScan in the current system.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct NavBeaconScan {
    #[serde(
        rename = "SystemAddress",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub system_address: Option<u64>,
    #[serde(rename = "NumBodies", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub num_bodies: Option<u64>,
    pub system: Option<String>,
    pub evidence: Evidence,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// The last SupercruiseEntry or SupercruiseExit in the current system.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct SignalFlight {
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
    pub system: Option<String>,
    /// True after SupercruiseEntry, false after SupercruiseExit.
    pub in_supercruise: bool,
    pub evidence: Evidence,
    /// Journal fields not declared above (body, taxi, multicrew).
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// One kind of ring hotspot (SAASignalsFound on a ring).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Hotspot {
    pub system: Option<String>,
    #[ts(type = "number | null")]
    pub system_address: Option<u64>,
    /// The ring's body name.
    pub body: String,
    /// The commodity, as the game names it for display.
    #[serde(rename = "type")]
    pub kind: String,
    #[ts(type = "number | null")]
    pub count: Option<u64>,
    pub evidence: Evidence,
}

/// Whether a record from (`address`, `system`) belongs to the location (`at_address`, `at_system`): by address
/// when both have one, otherwise by a non-empty system name.
pub fn same_location(
    address: Option<u64>,
    system: Option<&str>,
    at_address: Option<u64>,
    at_system: Option<&str>,
) -> bool {
    match (address, at_address) {
        (Some(a), Some(b)) => a == b,
        _ => system.is_some_and(|s| !s.is_empty() && Some(s) == at_system),
    }
}

#[cfg(test)]
mod tests {
    use super::same_location;

    #[test]
    fn location_matches_by_address_then_by_name() {
        assert!(same_location(Some(1), Some("A"), Some(1), Some("B")));
        assert!(!same_location(Some(1), Some("A"), Some(2), Some("A")));
        assert!(same_location(None, Some("A"), Some(2), Some("A")));
        assert!(same_location(Some(1), Some("A"), None, Some("A")));
        assert!(!same_location(None, Some(""), None, Some("")));
        assert!(!same_location(None, None, None, None));
    }
}
