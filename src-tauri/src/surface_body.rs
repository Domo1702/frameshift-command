//! What the commander has learned about one body (not a ring): its Scan facts, mapping, surface signals and genera.
//! Field names in capitals are the journal's; the others are FrameShift's. Rows are written field by field by the
//! journal import (`state.rs`) and the Explorer (`explorer.rs`); a later partial scan never erases an earlier fact.
use crate::state::Evidence;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::BTreeMap;

/// A share of an atmosphere or of the surface materials.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Proportion {
    #[serde(rename = "Name")]
    pub name: String,
    #[serde(rename = "Percent")]
    pub percent: f64,
}

/// A body's bulk composition, as fractions.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct BodyComposition {
    #[serde(rename = "Ice")]
    pub ice: f64,
    #[serde(rename = "Rock")]
    pub rock: f64,
    #[serde(rename = "Metal")]
    pub metal: f64,
}

/// A ring or belt around a body.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct BodyRing {
    #[serde(rename = "Name")]
    pub name: String,
    #[serde(rename = "RingClass", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub ring_class: Option<String>,
    /// Megatonnes.
    #[serde(rename = "MassMT", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub mass_mt: Option<f64>,
    /// Metres.
    #[serde(rename = "InnerRad", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub inner_rad: Option<f64>,
    #[serde(rename = "OuterRad", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub outer_rad: Option<f64>,
}

/// A count of one kind of surface signal (FSSBodySignals, SAASignalsFound).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct BodySignal {
    #[serde(rename = "Type")]
    pub kind: String,
    #[serde(
        rename = "Type_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub kind_localised: Option<String>,
    #[serde(rename = "Count")]
    #[ts(type = "number")]
    pub count: u64,
}

/// A genus found on the surface (SAASignalsFound).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct BodyGenus {
    #[serde(rename = "Genus")]
    pub genus: String,
    #[serde(
        rename = "Genus_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub genus_localised: Option<String>,
}

/// One body's record (see the module documentation).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct SurfaceBody {
    /// The body name; empty while the body is known only by its ID.
    pub body: String,
    /// The system name; null when the body was scanned from elsewhere and its system is not yet named.
    pub system: Option<String>,
    #[ts(type = "number | null")]
    pub system_address: Option<u64>,
    /// The Explorer's key for the system (`explorer.systems`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub explorer_system_key: Option<String>,
    #[serde(rename = "BodyID", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub body_id: Option<u64>,

    // Scan facts (Explorer).
    #[serde(rename = "StarType", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub star_type: Option<String>,
    #[serde(rename = "Subclass", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub subclass: Option<u64>,
    #[serde(
        rename = "Luminosity",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub luminosity: Option<String>,
    #[serde(
        rename = "PlanetClass",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub planet_class: Option<String>,
    /// The orbit chain, nearest parent first (`{"Planet": 3}`, `{"Star": 0}`).
    #[serde(rename = "Parents", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "Array<Record<string, number>>")]
    pub parents: Option<Vec<BTreeMap<String, u64>>>,
    #[serde(
        rename = "DistanceFromArrivalLS",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub distance_from_arrival_ls: Option<f64>,
    #[serde(rename = "MassEM", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub mass_em: Option<f64>,
    #[serde(
        rename = "StellarMass",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub stellar_mass: Option<f64>,
    /// Metres.
    #[serde(rename = "Radius", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub radius: Option<f64>,
    /// m/s².
    #[serde(
        rename = "SurfaceGravity",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub surface_gravity: Option<f64>,
    /// Kelvin.
    #[serde(
        rename = "SurfaceTemperature",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub surface_temperature: Option<f64>,
    #[serde(
        rename = "Atmosphere",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub atmosphere: Option<String>,
    #[serde(
        rename = "AtmosphereType",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub atmosphere_type: Option<String>,
    #[serde(
        rename = "AtmosphereComposition",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub atmosphere_composition: Option<Vec<Proportion>>,
    /// Pascals.
    #[serde(
        rename = "SurfacePressure",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub surface_pressure: Option<f64>,
    #[serde(rename = "Volcanism", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub volcanism: Option<String>,
    #[serde(rename = "Landable", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub landable: Option<bool>,
    #[serde(
        rename = "TerraformState",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub terraform_state: Option<String>,
    #[serde(
        rename = "Composition",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub composition: Option<BodyComposition>,
    #[serde(
        rename = "WasDiscovered",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub was_discovered: Option<bool>,
    #[serde(rename = "WasMapped", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub was_mapped: Option<bool>,
    #[serde(rename = "Rings", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub rings: Option<Vec<BodyRing>>,
    #[serde(rename = "Materials", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub materials: Option<Vec<Proportion>>,
    #[serde(
        rename = "ReserveLevel",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub reserve_level: Option<String>,
    /// The last Scan's `ScanType` (AutoScan, Detailed, NavBeaconDetail…).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub scan_type: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub scanned_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub body_evidence: Option<Evidence>,

    /// When the composition (Materials) was reported.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub composition_evidence: Option<Evidence>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub ring_evidence: Option<Evidence>,

    // Detailed surface scan (SAAScanComplete).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub mapped_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub mapping_evidence: Option<Evidence>,
    #[serde(
        rename = "ProbesUsed",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub probes_used: Option<u64>,
    #[serde(
        rename = "EfficiencyTarget",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub efficiency_target: Option<u64>,

    // Surface signals (FSSBodySignals, SAASignalsFound).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub signals: Option<Vec<BodySignal>>,
    /// The event the signals came from.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub signals_event: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub genuses: Option<Vec<BodyGenus>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub signal_evidence: Option<Evidence>,

    /// Fields an older version stored that this one no longer writes.
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

impl SurfaceBody {
    /// A new row: the name and system as an event gives them.
    pub fn new(body: &str, system: Option<String>, system_address: Option<u64>) -> Self {
        Self {
            body: body.to_owned(),
            system,
            system_address,
            ..Default::default()
        }
    }
    /// Settles a stored row from a version that also kept lowercase copies (`landable`, `surface_gravity`,
    /// `volcanism`, `materials`, `rings`, `reserve_level`) of the journal-named fields: a copy fills its field when
    /// the field is missing, then is dropped.
    pub fn from_stored(mut row: Value) -> serde_json::Result<Self> {
        if let Some(fields) = row.as_object_mut() {
            for (copy, field) in [
                ("landable", "Landable"),
                ("surface_gravity", "SurfaceGravity"),
                ("volcanism", "Volcanism"),
                ("materials", "Materials"),
                ("rings", "Rings"),
                ("reserve_level", "ReserveLevel"),
            ] {
                if let Some(value) = fields.remove(copy) {
                    fields.entry(field).or_insert(value);
                }
            }
        }
        serde_json::from_value(row)
    }
    /// Fills every fact this row lacks from `other` (a rebuild from history keeps what was observed live). The name
    /// and system stay as they are.
    pub fn fill_missing(&mut self, other: &Self) {
        macro_rules! fill {
            ($($field:ident),*) => {$(
                if self.$field.is_none() {
                    self.$field.clone_from(&other.$field);
                }
            )*};
        }
        fill!(
            body_id,
            star_type,
            subclass,
            luminosity,
            planet_class,
            parents,
            distance_from_arrival_ls,
            mass_em,
            stellar_mass,
            radius,
            surface_gravity,
            surface_temperature,
            atmosphere,
            atmosphere_type,
            atmosphere_composition,
            surface_pressure,
            volcanism,
            landable,
            terraform_state,
            composition,
            was_discovered,
            was_mapped,
            rings,
            materials,
            reserve_level,
            scan_type,
            scanned_at,
            body_evidence,
            composition_evidence,
            ring_evidence,
            mapped_at,
            mapping_evidence,
            probes_used,
            efficiency_target,
            signals,
            signals_event,
            genuses,
            signal_evidence,
            explorer_system_key
        );
        for (key, value) in &other.other {
            self.other
                .entry(key.clone())
                .or_insert_with(|| value.clone());
        }
    }
    /// The biological signal count, when surface signals were reported (0 when none of them is biological).
    pub fn biological_signals(&self) -> Option<u64> {
        let rows = self.signals.as_ref()?;
        Some(
            rows.iter()
                .filter(|s| s.kind.to_ascii_lowercase().contains("biological"))
                .map(|s| s.count)
                .sum(),
        )
    }
}

/// Field `key` of a journal event read as `T`, or none when absent or of another type (the row keeps what it had).
pub fn field<T: serde::de::DeserializeOwned>(event: &Value, key: &str) -> Option<T> {
    event
        .get(key)
        .and_then(|v| serde_json::from_value(v.clone()).ok())
}

/// Replaces `slot` when the event gave a value, so a partial record never erases an earlier one.
pub fn set<T>(slot: &mut Option<T>, value: Option<T>) {
    if value.is_some() {
        *slot = value;
    }
}

#[cfg(test)]
mod tests {
    use super::SurfaceBody;
    use serde_json::json;

    #[test]
    fn stored_lowercase_copies_fill_missing_fields_and_are_dropped() {
        let row = SurfaceBody::from_stored(json!({"body":"A 1","system":"A","system_address":1,
            "landable":true,"reserve_level":"Pristine","Landable":false,"materials":[{"Name":"iron","Percent":20}]}))
        .unwrap();
        // The journal-named field wins; a copy only fills a missing one.
        assert_eq!(row.landable, Some(false));
        assert_eq!(row.reserve_level.as_deref(), Some("Pristine"));
        assert_eq!(row.materials.as_ref().map(Vec::len), Some(1));
        let written = serde_json::to_value(&row).unwrap();
        assert!(written.get("landable").is_none() && written.get("reserve_level").is_none());
    }
}
