//! Independently represented factual context filters; no OD implementation dependency.
use serde_json::Value;
use std::sync::OnceLock;

fn norm(v: &str) -> String {
    v.to_ascii_lowercase()
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .collect::<String>()
        .replace("sulfur", "sulphur")
}
fn star(v: &str) -> String {
    let n = norm(v);
    if n.starts_with('d') {
        "d".into()
    } else if n.starts_with('w') {
        "w".into()
    } else {
        n
    }
}
fn table() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| {
        serde_json::from_str(include_str!("../../data/exobiology-context.json")).unwrap()
    })
}
pub fn rule(id: &str) -> &'static Value {
    &table()["species"][id]
}
pub fn version() -> &'static str {
    table()["version"].as_str().unwrap()
}
pub fn region(coords: &Value) -> Option<(u64, &'static str)> {
    static MAP: OnceLock<Value> = OnceLock::new();
    let map = MAP.get_or_init(|| {
        serde_json::from_str(include_str!("../../data/galactic-region-map.json")).unwrap()
    });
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
    let row = map["regionmap"].as_array()?.get(z as usize)?.as_array()?;
    let mut end = 0.0;
    for run in row {
        end += run[0].as_f64()?;
        if x < end {
            let id = run[1].as_u64()?;
            return Some((id, map["regions"][id as usize].as_str()?));
        }
    }
    None
}
/// None excludes; Some(missing) explains which required inputs remain unknown.
pub fn evaluate(id: &str, body: &Value, stars: &[&Value], coords: &Value) -> Option<Vec<String>> {
    let r = rule(id);
    let mut missing = vec![];
    if let Some(regions) = r["regions"].as_array() {
        if let Some((id, _)) = region(coords) {
            if !regions.iter().any(|v| v.as_u64() == Some(id)) {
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
            "pressureMin",
            "pressureMax",
            "Surface pressure",
        ),
        (
            "SurfaceGravity",
            9.80665,
            "gravityMin",
            "gravityMax",
            "Gravity",
        ),
    ] {
        if r[lo].is_null() && r[hi].is_null() {
            continue;
        }
        if let Some(n) = body[field].as_f64().filter(|n| n.is_finite() && *n >= 0.0) {
            let n = n / scale;
            if r[lo].as_f64().is_some_and(|v| n < v) || r[hi].as_f64().is_some_and(|v| n > v) {
                return None;
            }
        } else {
            missing.push(format!("{label} unavailable"));
        }
    }
    if r["noVolcanism"] == true {
        if let Some(v) = body["Volcanism"].as_str() {
            if !["", "none", "novolcanism"].contains(&norm(v).as_str()) {
                return None;
            }
        } else {
            missing.push("Volcanism unavailable".into());
        }
    }
    if let Some(choices) = r["compositionAny"].as_array() {
        if let Some(composition) = body["AtmosphereComposition"]
            .as_array()
            .filter(|a| !a.is_empty())
        {
            if !choices.iter().any(|c| {
                composition.iter().any(|v| {
                    norm(v["Name"].as_str().unwrap_or("")) == norm(c["name"].as_str().unwrap_or(""))
                        && v["Percent"].as_f64().is_some_and(|p| {
                            p.is_finite()
                                && (0.0..=100.0).contains(&p)
                                && p + 0.0001 >= c["min"].as_f64().unwrap_or(f64::INFINITY)
                        })
                })
            }) {
                return None;
            }
        } else {
            missing.push("Atmospheric composition unavailable".into());
        }
    }
    if let Some(choices) = r["variantStars"].as_array().filter(|a| !a.is_empty()) {
        if stars.is_empty() {
            missing.push("Parent star class unavailable".into());
        } else if !stars.iter().any(|s| {
            choices.iter().any(|v| {
                star(v.as_str().unwrap_or("")) == star(s["StarType"].as_str().unwrap_or(""))
            })
        }) {
            return None;
        }
    }
    if let Some(choices) = r["variantMaterials"].as_array().filter(|a| !a.is_empty()) {
        if let Some(materials) = body["Materials"].as_array() {
            if !materials.iter().any(|m| {
                m["Percent"]
                    .as_f64()
                    .is_some_and(|p| p.is_finite() && p > 0.0 && p <= 100.0)
                    && choices.iter().any(|v| {
                        norm(v.as_str().unwrap_or("")) == norm(m["Name"].as_str().unwrap_or(""))
                    })
            }) {
                return None;
            }
        } else {
            missing.push("Surface material composition unavailable".into());
        }
    }
    Some(missing)
}
