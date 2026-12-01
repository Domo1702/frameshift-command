//! Independent evaluation of the shared factual occurrence table.
use serde_json::Value;
fn norm(v: &Value) -> String {
    v.as_str()
        .unwrap_or("")
        .to_ascii_lowercase()
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .collect::<String>()
        .replace("sulfur", "sulphur")
}
fn star(v: &Value) -> String {
    let s = norm(v);
    if s.starts_with('d') {
        "d".into()
    } else if s.starts_with('w') {
        "w".into()
    } else {
        s
    }
}
pub fn evaluate(r: &Value, b: &Value, system: &[&Value]) -> Option<Vec<String>> {
    let mut missing = vec![];
    if r["disabled"].is_string() {
        return None;
    }
    if r["systemAddress"].is_number()
        && b.get("SystemAddress")
            .or_else(|| b.get("system_address"))
            .is_none()
    {
        return None;
    }
    if (r["temperature"]["min"].is_number() || r["temperature"]["max"].is_number())
        && !b["SurfaceTemperature"].is_number()
    {
        return None;
    }
    for (key, field) in [("bodies", "PlanetClass"), ("atmospheres", "Atmosphere")] {
        if r[key]
            .as_array()
            .is_some_and(|a| !a.is_empty() && !a.iter().any(|v| norm(v) == norm(&b[field])))
        {
            return None;
        }
    }
    for (key, field, scale, label) in [
        ("gravity", "SurfaceGravity", 9.80665, "Gravity"),
        ("pressure", "SurfacePressure", 101325.0, "Surface pressure"),
        (
            "temperature",
            "SurfaceTemperature",
            1.0,
            "Surface temperature",
        ),
        ("arrival", "DistanceFromArrivalLS", 1.0, "Arrival distance"),
        ("nebula", "DistanceToNebula", 1.0, "Nebula distance"),
    ] {
        let range = &r[key];
        if range["min"].is_null() && range["max"].is_null() {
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
        let outside = range["min"].as_f64().is_some_and(|m| {
            if range["strictMin"] == true {
                v <= m
            } else {
                v < m
            }
        }) || range["max"].as_f64().is_some_and(|m| {
            if range["maxInclusive"] == true {
                v > m
            } else {
                v >= m
            }
        });
        if outside {
            if key == "temperature" && r["temperatureAdvisory"] == true {
                missing.push(
                    "Outside published temperature band; tentative OD-style possibility".into(),
                );
            } else {
                return None;
            }
        }
    }
    if let Some(c) = r["composition"].as_object() {
        if let Some(rows) = b["AtmosphereComposition"]
            .as_array()
            .filter(|a| !a.is_empty())
        {
            let v = rows
                .iter()
                .find(|v| norm(&v["Name"]) == norm(&c["name"]))
                .and_then(|v| v["Percent"].as_f64())
                .unwrap_or(0.0);
            let min = c["min"].as_f64()?;
            if !v.is_finite()
                || !(0.0..=100.0).contains(&v)
                || (if c.get("strictMin") == Some(&Value::Bool(true)) {
                    v <= min
                } else {
                    v < min
                })
            {
                return None;
            }
        } else {
            missing.push("Atmospheric composition unavailable".into());
        }
    }
    if r["volcanic"].is_boolean() || r["volcanism"].as_array().is_some_and(|a| !a.is_empty()) {
        if b["Volcanism"].is_string() {
            let v = norm(&b["Volcanism"]);
            let active = !["", "none", "novolcanism"].contains(&v.as_str());
            if r["volcanic"].as_bool().is_some_and(|a| a != active) {
                return None;
            }
            if r["volcanism"]
                .as_array()
                .is_some_and(|a| !a.is_empty() && !a.iter().any(|x| norm(x) == v))
            {
                return None;
            }
        } else {
            return None;
        }
    }
    if let Some(types) = r["requiredSystemStars"]
        .as_array()
        .filter(|a| !a.is_empty())
    {
        let stars: Vec<_> = system
            .iter()
            .filter(|s| s["StarType"].is_string())
            .collect();
        if stars.is_empty() {
            missing.push("System star classes unavailable".into());
        } else if !stars
            .iter()
            .any(|s| types.iter().any(|t| star(t) == star(&s["StarType"])))
        {
            return None;
        }
    }
    if let Some(required) = r["systemAddress"].as_u64() {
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
    if let Some(branches) = r["branches"].as_array().filter(|a| !a.is_empty()) {
        let mut viable: Vec<_> = branches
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
