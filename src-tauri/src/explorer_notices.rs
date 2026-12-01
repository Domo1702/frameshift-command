//! Exobiology species base values from the bundled reference table.
use serde_json::Value;
use std::{collections::HashMap, sync::OnceLock};

pub fn organic_base_value(species: &str) -> Option<u64> {
    static VALUES: OnceLock<HashMap<String, u64>> = OnceLock::new();
    let values = VALUES.get_or_init(|| {
        // Same licensed factual table used by the Explorer page; no bonus inferred.
        let reference: Value =
            serde_json::from_str(include_str!("../../data/exobiology-reference.json"))
                .expect("bundled biological reference");
        reference["species"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|r| Some((r["id"].as_str()?.to_string(), r["value"].as_u64()?)))
            .collect()
    });
    let id = species.trim().to_ascii_lowercase();
    let id = id.strip_prefix("$codex_ent_").unwrap_or(&id);
    let id = id.strip_suffix("_name;").unwrap_or(id);
    values.get(id).copied()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn organic_base_value_reads_journal_codex_ids_only() {
        assert_eq!(
            organic_base_value("$Codex_Ent_Stratum_07_Name;"),
            Some(19010800)
        );
        assert_eq!(organic_base_value("$Codex_Ent_New_Unknown_Name;"), None);
        assert_eq!(organic_base_value("Stratum Tectonicas"), None);
    }
}
