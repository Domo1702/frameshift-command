//! Reference data bundled with the app (`data/*.json`), each file parsed once into a typed struct and shared by every
//! module that reads it. Only the fields Rust reads are declared; the front end reads the same files and may use more.
//! A file that does not match names itself and the failing field in the panic, and the test below parses every
//! file, so a bad edit fails CI rather than the app.

use serde::{de::DeserializeOwned, Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::BTreeMap;
use std::sync::OnceLock;

macro_rules! bundled {
    ($(#[$doc:meta])* $name:ident: $ty:ty = $file:literal) => {
        $(#[$doc])*
        pub fn $name() -> &'static $ty {
            static DATA: OnceLock<$ty> = OnceLock::new();
            DATA.get_or_init(|| parse($file, include_str!(concat!("../../data/", $file))))
        }
    };
}

fn parse<T: DeserializeOwned>(file: &str, text: &str) -> T {
    serde_json::from_str(text)
        .unwrap_or_else(|e| panic!("Bundled data/{file} does not match its expected shape: {e}"))
}

bundled!(
    /// Ships, modules and blueprints.
    catalog: Catalog = "catalog.json"
);
bundled!(
    /// Market commodities.
    commodities: Vec<Commodity> = "commodities.json"
);
bundled!(
    /// Rare commodities, sold at one station each.
    rare_commodities: Vec<Commodity> = "rare-commodities.json"
);
bundled!(
    /// Exobiology species facts and base values.
    exobiology_reference: ExobiologyReference = "exobiology-reference.json"
);
bundled!(
    /// Exobiology prediction rules.
    exobiology_rules: ExobiologyRules = "exobiology-rules.json"
);
bundled!(
    /// Exobiology species context conditions.
    exobiology_context: ExobiologyContext = "exobiology-context.json"
);
bundled!(
    /// Galactic region lookup grid.
    galactic_region_map: GalacticRegionMap = "galactic-region-map.json"
);
bundled!(
    /// High Grade Emissions faction-state rules.
    hge_rules: Vec<HgeRule> = "hge-rules.json"
);
bundled!(
    /// Mineable resources and ring types.
    mining: MiningReference = "mining.json"
);

/// `catalog.json`. Ship definitions stay JSON: the AI catalog tool passes their properties and slots on as they are,
/// and the build planner in the front end owns their shape.
#[derive(Debug, Deserialize)]
pub struct Catalog {
    pub version: String,
    pub source: String,
    pub retrieved: String,
    pub ships: Map<String, Value>,
    pub modules: Vec<CatalogModule>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogModule {
    pub id: String,
    pub name: String,
    pub symbol: String,
    /// Frontier's module id, when known; needed for outfitting searches.
    #[serde(rename = "edID")]
    pub ed_id: Option<u64>,
    /// Present on engineer reward modules, which no station sells.
    pub pre_engineered: Option<Value>,
    /// The module's other facts (class, rating, mass, power and so on), passed on as they are.
    #[serde(flatten)]
    pub facts: Map<String, Value>,
}

/// One market commodity; rare ones also name the market that sells them.
#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Commodity {
    pub id: u64,
    pub symbol: String,
    pub category: String,
    pub name: String,
    pub market_id: Option<u64>,
    #[serde(default)]
    pub rare: bool,
}

/// `exobiology-reference.json`.
#[derive(Debug, Deserialize)]
pub struct ExobiologyReference {
    pub species: Vec<SpeciesFact>,
    pub genera: Vec<GenusFact>,
}

impl ExobiologyReference {
    pub fn species(&self, id: &str) -> Option<&SpeciesFact> {
        self.species.iter().find(|s| s.id == id)
    }
}

#[derive(Debug, Deserialize)]
pub struct GenusFact {
    pub id: String,
    /// The distance in metres between samples of one colony.
    pub distance: f64,
}

#[derive(Debug, Deserialize)]
pub struct SpeciesFact {
    /// The journal codex id without its `$Codex_Ent_` and `_Name;` parts, lower case (`stratum_07`).
    pub id: String,
    pub name: String,
    pub genus: String,
    /// Base sale value in credits.
    pub value: u64,
}

/// `exobiology-rules.json`.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExobiologyRules {
    pub version: String,
    pub source: String,
    pub prediction_policy: PredictionPolicy,
    pub rules: Vec<SpeciesRule>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PredictionPolicy {
    /// Reasons that may stand without making a prediction tentative-only.
    pub allowed_advisories: Vec<String>,
}

/// Where one species (or, inside `branches`, one alternative) can occur. Unknown fields are refused: the front end
/// evaluates the same rules, and a condition only one engine understood would make them disagree.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SpeciesRule {
    pub species: Option<String>,
    // WHY: not read here (the screens show the reference name), but declared so the strict check accepts the field.
    #[allow(dead_code)]
    pub name: Option<String>,
    #[serde(default)]
    pub bodies: Vec<String>,
    #[serde(default)]
    pub atmospheres: Vec<String>,
    #[serde(default)]
    pub gravity: Range,
    #[serde(default)]
    pub pressure: Range,
    #[serde(default)]
    pub temperature: Range,
    #[serde(default)]
    pub arrival: Range,
    #[serde(default)]
    pub nebula: Range,
    pub composition: Option<Composition>,
    pub volcanic: Option<bool>,
    #[serde(default)]
    pub volcanism: Vec<String>,
    #[serde(default)]
    pub required_system_stars: Vec<String>,
    pub system_address: Option<u64>,
    /// Why the species is not predicted at all.
    pub disabled: Option<String>,
    /// Outside the temperature band is a tentative possibility, not an exclusion.
    #[serde(default)]
    pub temperature_advisory: bool,
    /// Alternatives; the species qualifies when any branch does.
    #[serde(default)]
    pub branches: Vec<SpeciesRule>,
}

/// A numeric band. The minimum is inclusive and the maximum exclusive unless the flags say otherwise.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Range {
    pub min: Option<f64>,
    pub max: Option<f64>,
    #[serde(default)]
    pub strict_min: bool,
    #[serde(default)]
    pub max_inclusive: bool,
}

/// A required atmosphere component, in percent.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Composition {
    pub name: String,
    pub min: f64,
    #[serde(default)]
    pub strict_min: bool,
}

/// `exobiology-context.json`.
#[derive(Debug, Deserialize)]
pub struct ExobiologyContext {
    pub version: String,
    pub species: BTreeMap<String, ContextRule>,
}

/// Extra conditions for one species. Unknown fields are refused, as for [`SpeciesRule`].
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ContextRule {
    /// Galactic region ids where the species occurs.
    pub regions: Option<Vec<u64>>,
    pub pressure_min: Option<f64>,
    pub pressure_max: Option<f64>,
    pub gravity_min: Option<f64>,
    pub gravity_max: Option<f64>,
    #[serde(default)]
    pub no_volcanism: bool,
    /// The atmosphere must hold at least one of these components.
    pub composition_any: Option<Vec<CompositionChoice>>,
    #[serde(default)]
    pub variant_stars: Vec<String>,
    #[serde(default)]
    pub variant_materials: Vec<String>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CompositionChoice {
    #[serde(default)]
    pub name: String,
    pub min: Option<f64>,
}

/// `galactic-region-map.json`: region names by id, and per galactic row the runs of (length, region id).
#[derive(Debug, Deserialize)]
pub struct GalacticRegionMap {
    pub regions: Vec<Option<String>>,
    pub regionmap: Vec<Vec<(f64, u64)>>,
}

/// The faction states and allegiances that produce one High Grade Emissions material.
#[derive(Debug, Deserialize)]
pub struct HgeRule {
    pub material: String,
    pub states: Vec<String>,
    pub allegiances: Vec<String>,
}

/// `mining.json`.
#[derive(Debug, Deserialize)]
pub struct MiningReference {
    pub commodities: Vec<MiningCommodity>,
    pub raw: Vec<RawMaterial>,
}

#[derive(Debug, Deserialize)]
pub struct MiningCommodity {
    pub name: String,
    /// Whether ring hotspots for it are indexed.
    pub hotspot: bool,
    /// Ring types it is mined from.
    pub rings: Vec<String>,
}

#[derive(Debug, Deserialize)]
pub struct RawMaterial {
    pub name: String,
    /// Whether planetary compositions for it are indexed.
    pub indexed: bool,
}

#[cfg(test)]
mod tests {
    #[test]
    fn every_bundled_file_parses() {
        assert!(!super::catalog().modules.is_empty());
        assert!(!super::commodities().is_empty());
        assert!(super::rare_commodities().iter().all(|c| c.rare));
        assert!(!super::exobiology_reference().species.is_empty());
        assert!(!super::exobiology_rules().rules.is_empty());
        assert!(!super::exobiology_context().species.is_empty());
        assert!(!super::galactic_region_map().regionmap.is_empty());
        assert!(!super::hge_rules().is_empty());
        assert!(!super::mining().commodities.is_empty());
    }
}
