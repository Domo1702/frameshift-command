//! Accepted missions as the journal reports them (MissionAccepted, the Missions snapshot and progress events), keyed by
//! `MissionID`. Field names are the journal's; fields not declared here stay in `other`, so the mission screen's text
//! search and the AI tools still see everything the game wrote.
use crate::state::Evidence;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

/// Where a mission stands, as far as the journal says.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub enum MissionStatus {
    Active,
    /// It was active, but the game's latest list of active missions no longer includes it.
    #[serde(rename = "Not in latest active snapshot")]
    NotInLatestSnapshot,
    Completed,
    Failed,
    Abandoned,
    #[serde(other)]
    Unknown,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Mission {
    #[serde(rename = "MissionID", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub mission_id: Option<u64>,
    /// The mission symbol (`Mission_Delivery_name`).
    #[serde(rename = "Name", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub name: Option<String>,
    #[serde(
        rename = "LocalisedName",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub localised_name: Option<String>,
    #[serde(rename = "Faction", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub faction: Option<String>,
    #[serde(
        rename = "DestinationSystem",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub destination_system: Option<String>,
    #[serde(
        rename = "DestinationStation",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub destination_station: Option<String>,
    /// The deadline (RFC 3339), from MissionAccepted or computed from the snapshot's `Expires` seconds.
    #[serde(rename = "Expiry", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub expiry: Option<String>,
    #[serde(rename = "Reward", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub reward: Option<u64>,
    #[serde(rename = "Commodity", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub commodity: Option<String>,
    #[serde(
        rename = "Commodity_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub commodity_localised: Option<String>,
    #[serde(rename = "Count", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub count: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub status: Option<MissionStatus>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    /// The last progress event as the journal wrote it (MissionCompleted, MissionFailed, CargoDepot and so on).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub last_progress: Option<crate::companion::Snapshot>,
    /// Journal fields not declared above (influence, reputation, passengers, targets and so on).
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

impl Mission {
    /// A mission read from a journal record, or none when a declared field has an unexpected type.
    pub fn from_record(record: &Value) -> Option<Self> {
        serde_json::from_value(record.clone())
            .map_err(|e| tracing::warn!(error = %e, "Mission record with an unexpected shape was ignored"))
            .ok()
    }

    pub fn is_active(&self) -> bool {
        self.status == Some(MissionStatus::Active)
    }
}
