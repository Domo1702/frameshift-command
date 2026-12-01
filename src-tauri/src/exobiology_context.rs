//! Independently represented factual context filters; no OD implementation dependency.
use crate::reference_data::{ContextRule, ExobiologyContext};
use serde_json::Value;

/// A name compared across the reference tables and the journal: letters and digits only, British spelling of
/// sulphur (the tables use it, the journal does not).
pub(crate) fn norm(v: &str) -> String {
    crate::journal_fields::normalized(v).replace("sulfur", "sulphur")
}
/// A star class for matching: every white dwarf (D...) and Wolf-Rayet (W...) class counts as one.
pub(crate) fn star(v: &str) -> String {
    let n = norm(v);
    if n.starts_with('d') {
        "d".into()
    } else if n.starts_with('w') {
        "w".into()
    } else {
        n
    }
}
fn table() -> &'static ExobiologyContext {
    crate::reference_data::exobiology_context()
}
/// The species' context conditions; a species without any has none to meet.
pub fn rule(id: &str) -> &'static ContextRule {
    static NONE: ContextRule = ContextRule {
        regions: None,
        pressure_min: None,
        pressure_max: None,
        gravity_min: None,
        gravity_max: None,
        no_volcanism: false,
        composition_any: None,
        variant_stars: Vec::new(),
        variant_materials: Vec::new(),
    };
    table().species.get(id).unwrap_or(&NONE)
}
pub fn version() -> &'static str {
    &table().version
}
pub fn region(coords: &Value) -> Option<(u64, &'static str)> {
    let map = crate::reference_data::galactic_region_map();
    let pos = coords.as_array()?;
    if pos.len() != 3
        || pos
            .iter()
            .any(|v| v.as_f64().is_none_or(|n| !n.is_finite()))
    {
        return None;
    }
    let x = ((pos[0].as_f64()? + 49985.0) * 83.0 / 4096.0).floor();
    let z = ((pos[2].as_f64()? + 24105.0) * 83.0 / 4096.0).floor();
    if x < 0.0 || z < 0.0 {
        return None;
    }
    let row = map.regionmap.get(z as usize)?;
    let mut end = 0.0;
    for (length, id) in row {
        end += length;
        if x < end {
            return Some((*id, map.regions.get(*id as usize)?.as_deref()?));
        }
    }
    None
}
/// None excludes; Some(missing) explains which required inputs remain unknown.
pub fn evaluate(id: &str, body: &Value, stars: &[&Value], coords: &Value) -> Option<Vec<String>> {
    let r = rule(id);
    let mut missing = vec![];
    if let Some(regions) = &r.regions {
        if let Some((id, _)) = region(coords) {
            if !regions.contains(&id) {
                return None;
            }
        } else {
            missing.push("Galactic region unavailable".into());
        }
    }
    for (field, scale, lo, hi, label) in [
        (
            "SurfacePressure",
            101325.0,
            r.pressure_min,
            r.pressure_max,
            "Surface pressure",
        ),
        (
            "SurfaceGravity",
            9.80665,
            r.gravity_min,
            r.gravity_max,
            "Gravity",
        ),
    ] {
        if lo.is_none() && hi.is_none() {
            continue;
        }
        if let Some(n) = body[field].as_f64().filter(|n| n.is_finite() && *n >= 0.0) {
            let n = n / scale;
            if lo.is_some_and(|v| n < v) || hi.is_some_and(|v| n > v) {
                return None;
            }
        } else {
            missing.push(format!("{label} unavailable"));
        }
    }
    if r.no_volcanism {
        if let Some(v) = body["Volcanism"].as_str() {
            if !["", "none", "novolcanism"].contains(&norm(v).as_str()) {
                return None;
            }
        } else {
            missing.push("Volcanism unavailable".into());
        }
    }
    if let Some(choices) = &r.composition_any {
        if let Some(composition) = body["AtmosphereComposition"]
            .as_array()
            .filter(|a| !a.is_empty())
        {
            if !choices.iter().any(|c| {
                composition.iter().any(|v| {
                    norm(v["Name"].as_str().unwrap_or("")) == norm(&c.name)
                        && v["Percent"].as_f64().is_some_and(|p| {
                            p.is_finite()
                                && (0.0..=100.0).contains(&p)
                                && p + 0.0001 >= c.min.unwrap_or(f64::INFINITY)
                        })
                })
            }) {
                return None;
            }
        } else {
            missing.push("Atmospheric composition unavailable".into());
        }
    }
    if let Some(choices) = Some(&r.variant_stars).filter(|a| !a.is_empty()) {
        if stars.is_empty() {
            missing.push("Parent star class unavailable".into());
        } else if !stars.iter().any(|s| {
            choices
                .iter()
                .any(|v| star(v) == star(s["StarType"].as_str().unwrap_or("")))
        }) {
            return None;
        }
    }
    if let Some(choices) = Some(&r.variant_materials).filter(|a| !a.is_empty()) {
        if let Some(materials) = body["Materials"].as_array() {
            if !materials.iter().any(|m| {
                m["Percent"]
                    .as_f64()
                    .is_some_and(|p| p.is_finite() && p > 0.0 && p <= 100.0)
                    && choices
                        .iter()
                        .any(|v| norm(v) == norm(m["Name"].as_str().unwrap_or("")))
            }) {
                return None;
            }
        } else {
            missing.push("Surface material composition unavailable".into());
        }
    }
    Some(missing)
}
