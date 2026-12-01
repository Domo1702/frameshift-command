//! Reference data bundled with the app (`data/*.json`), each file parsed once and shared by every module that
//! reads it. A file that fails to parse names itself in the panic, and the test below parses every file, so a bad
//! edit fails CI rather than the app.

use serde_json::Value;
use std::sync::OnceLock;

macro_rules! bundled {
    ($(#[$doc:meta])* $name:ident, $file:literal) => {
        $(#[$doc])*
        pub fn $name() -> &'static Value {
            static DATA: OnceLock<Value> = OnceLock::new();
            DATA.get_or_init(|| parse($file, include_str!(concat!("../../data/", $file))))
        }
    };
}

fn parse(file: &str, text: &str) -> Value {
    serde_json::from_str(text)
        .unwrap_or_else(|e| panic!("Bundled data/{file} is not valid JSON: {e}"))
}

bundled!(
    /// Ships, modules and blueprints.
    catalog,
    "catalog.json"
);
bundled!(
    /// Market commodities.
    commodities,
    "commodities.json"
);
bundled!(
    /// Rare commodities, sold at one station each.
    rare_commodities,
    "rare-commodities.json"
);
bundled!(
    /// Exobiology species facts and base values.
    exobiology_reference,
    "exobiology-reference.json"
);
bundled!(
    /// Exobiology prediction rules.
    exobiology_rules,
    "exobiology-rules.json"
);
bundled!(
    /// Exobiology species context conditions.
    exobiology_context,
    "exobiology-context.json"
);
bundled!(
    /// Galactic region lookup grid.
    galactic_region_map,
    "galactic-region-map.json"
);
bundled!(
    /// High Grade Emissions faction-state rules.
    hge_rules,
    "hge-rules.json"
);
bundled!(
    /// Mineable resources and ring types.
    mining,
    "mining.json"
);

#[cfg(test)]
mod tests {
    #[test]
    fn every_bundled_file_parses() {
        for data in [
            super::catalog(),
            super::commodities(),
            super::rare_commodities(),
            super::exobiology_reference(),
            super::exobiology_rules(),
            super::exobiology_context(),
            super::galactic_region_map(),
            super::hge_rules(),
            super::mining(),
        ] {
            assert!(data.is_object() || data.is_array());
        }
    }
}
