//! Speech uses the canonical reference data shared with visual localization.
use crate::{localization::ENGLISH, voice_core::clean_name};
use serde_json::Value;
use std::sync::LazyLock;

static EDDI: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../src/localization/terminology/eddi.json"))
        .expect("validated terminology resource")
});
static BIO: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../data/exobiology-reference.json"))
        .expect("validated exobiology reference")
});

#[derive(Clone, Debug)]
pub(crate) enum Term {
    Mining(String),
    Species(String),
}

impl Term {
    pub(crate) fn mining(value: String) -> Self {
        Self::Mining(value)
    }

    pub(crate) fn species(value: String) -> Self {
        Self::Species(value)
    }

    pub(crate) fn render(&self, locale: &str) -> Result<String, String> {
        let value = match self {
            Self::Mining(value) | Self::Species(value) => value,
        };
        let label = match self {
            Self::Mining(_) => mining_label(value, locale).unwrap_or(value),
            Self::Species(_) => species_name(value).unwrap_or(value),
        };
        let clean = clean_name(label);
        if clean.is_empty() {
            return Err("A required game term is unavailable for speech.".into());
        }
        Ok(clean)
    }
}

fn mining_label(value: &str, locale: &str) -> Option<&'static str> {
    let rows = ["commodity", "material"]
        .into_iter()
        .filter_map(|category| EDDI["categories"][category]["entries"].as_object())
        .flat_map(|entries| entries.iter());
    let matches_value = |name: &str| name.to_lowercase() == value.to_lowercase();
    let exact = |(id, row): &(&String, &Value)| {
        matches_value(id) || row["english"].as_str().is_some_and(matches_value)
    };
    let mut canonical = rows.clone().filter(exact);
    let row = if let Some((_, row)) = canonical.next() {
        if canonical.next().is_some() {
            return None;
        }
        row
    } else {
        let mut localized = rows.filter(|(_, row)| {
            row["names"].as_object().is_some_and(|names| {
                names
                    .values()
                    .any(|name| name.as_str().is_some_and(matches_value))
            })
        });
        let (_, row) = localized.next()?;
        if localized.next().is_some() {
            return None;
        }
        row
    };
    if locale != ENGLISH {
        if let Some(label) = row["names"][locale]
            .as_str()
            .filter(|name| !name.is_empty())
        {
            return Some(label);
        }
    }
    row["english"].as_str()
}

fn species_name(value: &str) -> Option<&'static str> {
    BIO["species"].as_array()?.iter().find_map(|row| {
        let name = row["name"].as_str()?;
        (name.eq_ignore_ascii_case(value)
            || row["id"]
                .as_str()
                .is_some_and(|id| id.eq_ignore_ascii_case(value)))
        .then_some(name)
    })
}
