//! Independent evaluation of the shared factual occurrence table.
use crate::reference_data::{Range, SpeciesRule};
use serde_json::Value;
fn norm(v: &Value) -> String {
    norm_text(v.as_str().unwrap_or(""))
}
fn norm_text(v: &str) -> String {
    v.to_ascii_lowercase()
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .collect::<String>()
        .replace("sulfur", "sulphur")
}
fn star(v: &Value) -> String {
    star_text(v.as_str().unwrap_or(""))
}
fn star_text(v: &str) -> String {
    let s = norm_text(v);
    if s.starts_with('d') {
        "d".into()
    } else if s.starts_with('w') {
        "w".into()
    } else {
        s
    }
}
pub fn evaluate(r: &SpeciesRule, b: &Value, system: &[&Value]) -> Option<Vec<String>> {
    let mut missing = vec![];
    if r.disabled.is_some() {
        return None;
    }
    if r.system_address.is_some()
        && b.get("SystemAddress")
            .or_else(|| b.get("system_address"))
            .is_none()
    {
        return None;
    }
    if (r.temperature.min.is_some() || r.temperature.max.is_some())
        && !b["SurfaceTemperature"].is_number()
    {
        return None;
    }
    for (choices, field) in [(&r.bodies, "PlanetClass"), (&r.atmospheres, "Atmosphere")] {
        if !choices.is_empty() && !choices.iter().any(|v| norm_text(v) == norm(&b[field])) {
            return None;
        }
    }
    let ranges: [(&Range, &str, f64, &str); 5] = [
        (&r.gravity, "SurfaceGravity", 9.80665, "Gravity"),
        (&r.pressure, "SurfacePressure", 101325.0, "Surface pressure"),
        (
            &r.temperature,
            "SurfaceTemperature",
            1.0,
            "Surface temperature",
        ),
        (&r.arrival, "DistanceFromArrivalLS", 1.0, "Arrival distance"),
        (&r.nebula, "DistanceToNebula", 1.0, "Nebula distance"),
    ];
    for (range, field, scale, label) in ranges {
        if range.min.is_none() && range.max.is_none() {
            continue;
        }
        let Some(v) = b[field]
            .as_f64()
            .filter(|v| v.is_finite() && *v >= 0.0)
            .map(|v| (v / scale * 1e12).round() / 1e12)
        else {
            missing.push(format!("{label} unavailable"));
            continue;
        };
        let outside = range
            .min
            .is_some_and(|m| if range.strict_min { v <= m } else { v < m })
            || range
                .max
                .is_some_and(|m| if range.max_inclusive { v > m } else { v >= m });
        if outside {
            if field == "SurfaceTemperature" && r.temperature_advisory {
                missing.push(
                    "Outside published temperature band; tentative OD-style possibility".into(),
                );
            } else {
                return None;
            }
        }
    }
    if let Some(c) = &r.composition {
        if let Some(rows) = b["AtmosphereComposition"]
            .as_array()
            .filter(|a| !a.is_empty())
        {
            let v = rows
                .iter()
                .find(|v| norm(&v["Name"]) == norm_text(&c.name))
                .and_then(|v| v["Percent"].as_f64())
                .unwrap_or(0.0);
            if !v.is_finite()
                || !(0.0..=100.0).contains(&v)
                || (if c.strict_min { v <= c.min } else { v < c.min })
            {
                return None;
            }
        } else {
            missing.push("Atmospheric composition unavailable".into());
        }
    }
    if r.volcanic.is_some() || !r.volcanism.is_empty() {
        if b["Volcanism"].is_string() {
            let v = norm(&b["Volcanism"]);
            let active = !["", "none", "novolcanism"].contains(&v.as_str());
            if r.volcanic.is_some_and(|a| a != active) {
                return None;
            }
            if !r.volcanism.is_empty() && !r.volcanism.iter().any(|x| norm_text(x) == v) {
                return None;
            }
        } else {
            return None;
        }
    }
    if !r.required_system_stars.is_empty() {
        let stars: Vec<_> = system
            .iter()
            .filter(|s| s["StarType"].is_string())
            .collect();
        if stars.is_empty() {
            missing.push("System star classes unavailable".into());
        } else if !stars.iter().any(|s| {
            r.required_system_stars
                .iter()
                .any(|t| star_text(t) == star(&s["StarType"]))
        }) {
            return None;
        }
    }
    if let Some(required) = r.system_address {
        let address = b.get("SystemAddress").or_else(|| b.get("system_address"));
        if let Some(address) = address {
            if address
                .as_u64()
                .or_else(|| address.as_str().and_then(|s| s.parse().ok()))
                != Some(required)
            {
                return None;
            }
        } else {
            missing.push("System address unavailable".into());
        }
    }
    if !r.branches.is_empty() {
        let mut viable: Vec<_> = r
            .branches
            .iter()
            .filter_map(|r| evaluate(r, b, system))
            .collect();
        viable.sort_by_key(Vec::len);
        missing.extend(viable.into_iter().next()?);
    }
    missing.sort();
    missing.dedup();
    Some(missing)
}
