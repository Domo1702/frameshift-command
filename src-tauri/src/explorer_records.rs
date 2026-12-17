//! What the Explorer keeps: systems visited or surveyed, organic sampling, data sales, the plotted route and the
//! observations behind the history. Field names in capitals are the journal's; the others are FrameShift's. Fields
//! not declared stay in `other`, so a record written by an older version keeps them.
use crate::state::Evidence;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::BTreeMap;

/// A system the Explorer knows: visited, surveyed, or holding a scanned body.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct ExplorerSystem {
    #[serde(default)]
    pub name: String,
    #[ts(type = "number | null")]
    pub address: Option<u64>,
    /// The `surface_bodies` keys of this system's bodies (the value is always true).
    #[serde(default)]
    pub body_keys: BTreeMap<String, bool>,
    /// The `surface_bodies` key of each body, by its journal BodyID.
    #[serde(default)]
    pub body_ids: BTreeMap<String, String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub visits: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub first_visit: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub visited_at: Option<String>,
    /// Galactic coordinates in light years (the journal's StarPos).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub coords: Option<Vec<f64>>,
    /// FSSDiscoveryScan's BodyCount.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub total_bodies: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub non_bodies: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub fss_complete: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub survey_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

impl ExplorerSystem {
    pub fn new(name: &str, address: Option<u64>) -> Self {
        Self {
            name: name.to_owned(),
            address,
            ..Default::default()
        }
    }
}

/// Where a sample was taken, from the Status reading that matched the ScanOrganic event.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct SamplePosition {
    pub latitude: f64,
    pub longitude: f64,
    /// The body's radius in metres, when the reading gave it.
    pub radius: Option<f64>,
    pub timestamp: String,
}

/// One organism (species and variant on one body) and how far its sampling got.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Organic {
    /// `<address>:<body id>:<species>:<variant>`.
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub system: String,
    #[serde(default)]
    pub system_key: String,
    #[serde(default)]
    #[ts(type = "number | null")]
    pub system_address: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub body_id: Option<u64>,
    #[serde(default)]
    pub body: String,
    #[serde(rename = "Genus", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub genus: Option<String>,
    #[serde(
        rename = "Genus_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub genus_localised: Option<String>,
    #[serde(rename = "Species", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub species: Option<String>,
    #[serde(
        rename = "Species_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub species_localised: Option<String>,
    #[serde(rename = "Variant", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub variant: Option<String>,
    #[serde(
        rename = "Variant_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub variant_localised: Option<String>,
    /// Samples taken: 1 after the log, up to 3 after the analysis; null when the count is not known (a sample
    /// whose earlier steps were not seen).
    #[serde(default)]
    #[ts(type = "number | null")]
    pub progress: Option<u64>,
    #[serde(default)]
    pub complete: bool,
    /// Sampled without the earlier steps having been seen.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub partial: Option<bool>,
    #[serde(default)]
    pub samples: Vec<SamplePosition>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub first_recorded: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub last_recorded: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub completed_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub model_version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// An organism in a SellOrganicData event.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct SoldOrganic {
    #[serde(rename = "Genus", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub genus: Option<String>,
    #[serde(rename = "Species", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub species: Option<String>,
    #[serde(
        rename = "Species_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub species_localised: Option<String>,
    #[serde(rename = "Variant", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub variant: Option<String>,
    #[serde(rename = "Value", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub value: Option<i64>,
    #[serde(rename = "Bonus", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub bonus: Option<i64>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// A system whose first discovery was sold (SellExplorationData, MultiSellExplorationData).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct DiscoveredSystem {
    #[serde(rename = "SystemName", default)]
    pub system_name: String,
    #[serde(rename = "NumBodies", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub num_bodies: Option<u64>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// A sale of exploration or organic data. The journal's lists are null when the event had none.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Sale {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub event: String,
    #[serde(default)]
    pub timestamp: String,
    /// Credits earned, bonuses included; null when the event did not say.
    #[serde(default)]
    #[ts(type = "number | null")]
    pub total: Option<i64>,
    #[serde(rename = "BioData", default)]
    pub bio_data: Option<Vec<SoldOrganic>>,
    #[serde(rename = "Systems", default)]
    pub systems: Option<Vec<String>>,
    #[serde(rename = "Discovered", default)]
    pub discovered: Option<Vec<DiscoveredSystem>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// How an organism's sampling stood after a ScanOrganic event.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Collection {
    #[ts(type = "number | null")]
    pub progress: Option<u64>,
    pub complete: bool,
    /// The variant's display name.
    pub variant: Option<String>,
    /// The variant's journal symbol.
    pub variant_id: Option<String>,
}

/// An organism worth sampling on a body: one already sampled there (confirmed) or one the occurrence rules predict.
/// Built by the exobiology engine (`exobiology_intelligence::opportunity`).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct ExobiologyCandidate {
    pub species_id: String,
    pub species: String,
    /// Reference value in credits.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub value: Option<u64>,
    pub confirmed: bool,
    #[serde(default)]
    pub body: String,
    /// Identifies the candidate for de-duplicating notifications: system, body, species, confirmed or predicted.
    #[serde(default)]
    pub signature: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub genus: Option<String>,
    /// Predicted with every required condition known.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub supported: Option<bool>,
    /// Predicted with a condition the journal did not report.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub tentative: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub missing_context: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub model: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub source: Option<String>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// One Explorer event as the history shows it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Observation {
    /// The event's digest.
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub event: String,
    #[serde(default)]
    pub timestamp: String,
    #[serde(default)]
    pub system: String,
    #[serde(default)]
    pub system_key: String,
    #[serde(default)]
    pub body: String,
    #[serde(default)]
    #[ts(type = "number | null")]
    pub body_id: Option<u64>,
    /// The species' display name; empty for other events.
    #[serde(default)]
    pub species: String,
    /// The species' journal symbol.
    #[serde(default)]
    pub species_id: Option<String>,
    /// The codex entry's display name.
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub region: String,
    #[serde(default)]
    pub scan_type: Option<String>,
    #[serde(default)]
    pub biological_confirmed: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub collection: Option<Collection>,
    /// The most valuable organism this event points to on the body, confirmed or predicted.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub exobiology: Option<ExobiologyCandidate>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// One system on the plotted route.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct RouteStop {
    #[serde(rename = "StarSystem", default)]
    pub star_system: String,
    #[serde(
        rename = "SystemAddress",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub system_address: Option<u64>,
    #[serde(rename = "StarPos", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub star_pos: Option<Vec<f64>>,
    #[serde(rename = "StarClass", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub star_class: Option<String>,
    /// The system address as text, the Explorer's key for the system.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub address_id: Option<String>,
    /// Whether this is the system the commander is in.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub current: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub visited_at: Option<String>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// The route plotted in the galaxy map (NavRoute.json, or the Route event of older game versions).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct NavigationRoute {
    #[serde(rename = "Route")]
    pub stops: Vec<RouteStop>,
    pub timestamp: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub source: Option<String>,
    /// The position of the current system on the route, when it is on it.
    #[serde(default)]
    #[ts(type = "number | null")]
    pub current_index: Option<usize>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// The stored route: none when nothing is plotted. Saves before this was typed could hold `{"Route": null}` (an
/// artefact of reconciling an empty route); that reads as none.
pub fn stored_route<'de, D: serde::Deserializer<'de>>(
    d: D,
) -> std::result::Result<Option<NavigationRoute>, D::Error> {
    let value = Value::deserialize(d)?;
    if !value["Route"].is_array() {
        return Ok(None);
    }
    Ok(serde_json::from_value(value)
        .map_err(|e| tracing::warn!(error = %e, "A stored route no longer matches its type and was dropped"))
        .ok())
}
