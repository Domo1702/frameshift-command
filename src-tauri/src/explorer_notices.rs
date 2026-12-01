use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::{HashMap, HashSet},
    sync::OnceLock,
};

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ValueEstimate {
    pub credits: u64,
    pub basis: &'static str,
}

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

pub fn cartographic_value(b: &Value) -> Option<u64> {
    if b["scanned_at"].as_str().is_none()
        || b["scan_type"]
            .as_str()
            .unwrap_or("")
            .to_ascii_lowercase()
            .contains("navbeacon")
    {
        return None;
    }
    if let Some(star) = b["StarType"].as_str() {
        if ![
            "O", "B", "A", "F", "G", "K", "M", "L", "T", "Y", "TTS", "AeBe",
        ]
        .contains(&star)
        {
            return None;
        }
        return b["StellarMass"]
            .as_f64()
            .filter(|m| m.is_finite() && *m >= 0.0)
            .map(|m| (1200.0 * (1.0 + m / 66.25)).round() as u64);
    }
    if b["PlanetClass"]
        .as_str()
        .filter(|s| !s.is_empty())
        .is_none()
    {
        return None;
    }
    let Some(m) = b["MassEM"].as_f64().filter(|m| m.is_finite() && *m >= 0.0) else {
        return None;
    };
    let Some(t) = b["TerraformState"].as_str() else {
        return None;
    };
    let kind = b["PlanetClass"].as_str().unwrap_or("").to_ascii_lowercase();
    let kind: String = kind.chars().filter(char::is_ascii_alphabetic).collect();
    let mut k = if kind.contains("ammonia") {
        96932.0
    } else if kind.contains("earthlike") || kind.contains("waterworld") {
        64831.0
    } else if kind.contains("metalrich") {
        21790.0
    } else if kind.contains("highmetal") || kind.contains("classiigas") {
        9654.0
    } else if kind.contains("classigas") {
        1656.0
    } else {
        300.0
    };
    if ["terraformable", "terraformed"].contains(&t.to_ascii_lowercase().as_str()) {
        k += if kind.contains("water") || kind.contains("earthlike") {
            116295.0
        } else if kind.contains("highmetal") {
            100677.0
        } else {
            93328.0
        };
    }
    let mut estimate = k * (1.0 + m.powf(0.2) * 0.56591828);
    if b["mapped_at"].as_str().is_some() {
        estimate *= 10.0 / 3.0;
        if b["ProbesUsed"]
            .as_f64()
            .zip(b["EfficiencyTarget"].as_f64())
            .is_some_and(|(p, t)| p <= t)
        {
            estimate *= 1.25
        }
    }
    Some(estimate.round().max(500.0) as u64)
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase", deny_unknown_fields)]
pub struct OverlaySettings {
    pub enabled: bool,
    pub mode: String,
    pub position: String,
    pub size: String,
    pub display: String,
    pub x_offset: u32,
    pub y_offset: u32,
}
impl Default for OverlaySettings {
    fn default() -> Self {
        Self {
            enabled: true,
            mode: "game".into(),
            position: "top-right".into(),
            size: "medium".into(),
            display: "game".into(),
            x_offset: 40,
            y_offset: 20,
        }
    }
}
impl OverlaySettings {
    pub fn validate(&self) -> Result<(), String> {
        if !["game", "app", "both"].contains(&self.mode.as_str())
            || ![
                "top-left",
                "top-centre",
                "top-right",
                "bottom-left",
                "bottom-centre",
                "bottom-right",
            ]
            .contains(&self.position.as_str())
            || !["small", "medium", "large"].contains(&self.size.as_str())
            || self.display.len() > 200
            || self.display.is_empty()
            || self.x_offset > 1000
            || self.y_offset > 1000
        {
            return Err("Invalid game notification settings".into());
        }
        Ok(())
    }
    pub fn dimensions(&self) -> (u32, u32) {
        match self.size.as_str() {
            "small" => (340, 150),
            "large" => (540, 200),
            _ => (440, 176),
        }
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Notice {
    pub id: String,
    pub scope: String,
    pub kind: String,
    pub title: String,
    pub detail: String,
    pub test: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub estimated_value: Option<ValueEstimate>,
}

// This gate runs in the journal publisher, independently of a hidden/minimised WebView.
#[derive(Default)]
pub struct NoticeGate {
    scope: String,
    seen: HashSet<String>,
    watching: bool,
    opportunities: HashSet<String>,
}
impl NoticeGate {
    pub fn inspect(
        &mut self,
        scope: &str,
        recent: &[Value],
        active: bool,
        preferences: &Value,
        now: i64,
        destination: bool,
        values: &HashMap<String, u64>,
    ) -> Vec<Notice> {
        let ids = recent
            .iter()
            .filter_map(|r| r["id"].as_str())
            .map(str::to_string)
            .collect();
        if self.scope != scope || !active || !self.watching {
            if self.scope != scope || !active {
                self.opportunities.clear();
            }
            self.scope = scope.into();
            self.seen = ids;
            self.watching = active;
            return vec![];
        }
        let mut notices = vec![];
        for r in recent {
            let id = r["id"].as_str().unwrap_or("");
            if id.is_empty()
                || self.seen.contains(id)
                || r["evidence"]["classification"] != "LIVE_CONFIRMED"
            {
                continue;
            }
            let Some(stamp) = r["timestamp"]
                .as_str()
                .and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok())
                .map(|d| d.timestamp_millis())
            else {
                continue;
            };
            if now - stamp > 15000 || stamp - now > 5000 {
                continue;
            }
            let candidate = &r["exobiology"];
            let settings = &preferences["intelligence"];
            let predicted = candidate["confirmed"] != true;
            if settings["enabled"] != false
                && settings["notifications"] != false
                && (!predicted || settings["predictions"] != false)
            {
                if let (Some(signature), Some(credits)) =
                    (candidate["signature"].as_str(), candidate["value"].as_u64())
                {
                    if credits >= settings["minimumValue"].as_u64().unwrap_or(10_000_000)
                        && self.opportunities.insert(signature.into())
                    {
                        notices.push(Notice {
                            id: format!("exobiology:{signature}"),
                            scope: scope.into(),
                            kind: if predicted {
                                "exobiology-potential"
                            } else {
                                "exobiology-high"
                            }
                            .into(),
                            title: if predicted {
                                "EXOBIOLOGY · Valuable candidate"
                            } else {
                                "EXOBIOLOGY · High-value species confirmed"
                            }
                            .into(),
                            detail: format!(
                                "{} · {} · {}",
                                candidate["body"].as_str().unwrap_or("Unknown body"),
                                candidate["species"].as_str().unwrap_or("Unknown species"),
                                if predicted {
                                    "Predicted · verify on surface"
                                } else {
                                    "Journal species identification"
                                }
                            ),
                            test: false,
                            estimated_value: Some(ValueEstimate {
                                credits,
                                basis: "organic",
                            }),
                        });
                    }
                }
            }
            let scan = r["scan_type"].as_str().unwrap_or("").to_ascii_lowercase();
            let (kind, title) = match r["event"].as_str().unwrap_or("") {
                "NavRoute" | "Route" => ("route", "Exploration route updated"),
                "ScanOrganic" if scan == "analyse" || scan == "analyze" => {
                    ("analysis", "Genetic analysis complete")
                }
                "ScanOrganic" if scan == "log" => ("sampling", "First genetic sample recorded"),
                "ScanOrganic" if scan == "sample" => ("sampling", "Genetic sample recorded"),
                "SAASignalsFound" | "FSSBodySignals" if r["biological_confirmed"] == true => {
                    ("biology", "Biological signals confirmed")
                }
                "CodexEntry" => ("codex", "Codex entry recorded"),
                "FSDJump" | "CarrierJump" | "Location" if destination => {
                    ("destination", "Exploration destination reached")
                }
                "Scan" | "SAAScanComplete" if values.get(id).is_some_and(|v| *v >= 100000) => {
                    ("value", "High-value body observed")
                }
                _ => continue,
            };
            let default = !["codex", "value"].contains(&kind);
            if !preferences[kind].as_bool().unwrap_or(default) {
                continue;
            }
            let detail = [
                r["species"].as_str().unwrap_or(""),
                r["body"].as_str().unwrap_or(""),
                r["system"].as_str().unwrap_or(""),
            ]
            .into_iter()
            .filter(|s| !s.is_empty())
            .collect::<Vec<_>>()
            .join(" · ");
            notices.push(Notice {
                id: id.into(),
                scope: scope.into(),
                kind: kind.into(),
                title: title.into(),
                detail: detail.chars().take(320).collect(),
                test: false,
                estimated_value: if r["event"] == "ScanOrganic" {
                    organic_base_value(r["species_id"].as_str().unwrap_or("")).map(|credits| {
                        ValueEstimate {
                            credits,
                            basis: "organic",
                        }
                    })
                } else {
                    values.get(id).copied().map(|credits| ValueEstimate {
                        credits,
                        basis: "cartographic",
                    })
                },
            });
        }
        self.seen = ids;
        notices
    }
}

pub fn placement(
    rect: (i32, i32, u32, u32),
    requested: (u32, u32),
    position: &str,
    offsets: (u32, u32),
) -> (i32, i32, u32, u32) {
    let (x, y, w, h) = rect;
    let width = requested.0.min(w);
    let height = requested.1.min(h);
    let ox = offsets.0.min(w.saturating_sub(width));
    let oy = offsets.1.min(h.saturating_sub(height));
    let left = if position.ends_with("left") {
        ox
    } else if position.ends_with("centre") {
        (w - width) / 2
    } else {
        w - width - ox
    };
    let top = if position.starts_with("top") {
        oy
    } else {
        h - height - oy
    };
    (
        x.saturating_add(left as i32),
        y.saturating_add(top as i32),
        width,
        height,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    fn row(id: &str, event: &str) -> Value {
        json!({"id":id,"event":event,"timestamp":"2026-10-23T10:00:00Z","system":"Synthetic","biological_confirmed":true,"evidence":{"classification":"LIVE_CONFIRMED"}})
    }
    #[test]
    fn discovery_values_use_identified_species_and_conservative_body_estimates() {
        assert_eq!(
            organic_base_value("$Codex_Ent_Stratum_07_Name;"),
            Some(19010800)
        );
        assert_eq!(organic_base_value("$Codex_Ent_New_Unknown_Name;"), None);
        assert_eq!(organic_base_value("Stratum Tectonicas"), None);
        let mut b = json!({"scanned_at":"now","PlanetClass":"Earthlike body","MassEM":1.0,"TerraformState":""});
        assert_eq!(cartographic_value(&b), Some(101520));
        b["mapped_at"] = json!("now");
        b["ProbesUsed"] = json!(3);
        b["EfficiencyTarget"] = json!(6);
        assert_eq!(cartographic_value(&b), Some(423000));
        b["scan_type"] = json!("NavBeaconDetail");
        assert_eq!(cartographic_value(&b), None);
        assert_eq!(
            cartographic_value(&json!({"scanned_at":"now","PlanetClass":"Water world"})),
            None
        );
        let mut gate = NoticeGate::default();
        let now = chrono::DateTime::parse_from_rfc3339("2026-10-23T10:00:01Z")
            .unwrap()
            .timestamp_millis();
        let values = HashMap::new();
        gate.inspect("A", &[], true, &json!({}), now, false, &values);
        let mut r = row("new", "ScanOrganic");
        r["scan_type"] = json!("Log");
        r["species_id"] = json!("$Codex_Ent_Stratum_07_Name;");
        let notices = gate.inspect("A", &[r], true, &json!({}), now, false, &values);
        assert_eq!(
            notices[0].estimated_value.as_ref().unwrap().credits,
            19010800
        );
        assert_eq!(
            notices[0].estimated_value.as_ref().unwrap().basis,
            "organic"
        );
    }
    #[test]
    fn gate_rejects_history_replay_duplicates_and_disabled_types() {
        let mut gate = NoticeGate::default();
        let now = chrono::DateTime::parse_from_rfc3339("2026-10-23T10:00:01Z")
            .unwrap()
            .timestamp_millis();
        let v = HashMap::new();
        let p = json!({});
        assert!(gate
            .inspect(
                "A",
                &[row("old", "SAASignalsFound")],
                true,
                &p,
                now,
                false,
                &v
            )
            .is_empty());
        let rows = vec![row("old", "SAASignalsFound"), row("new", "SAASignalsFound")];
        assert_eq!(gate.inspect("A", &rows, true, &p, now, false, &v).len(), 1);
        assert!(gate
            .inspect("A", &rows, true, &p, now, false, &v)
            .is_empty());
        assert!(gate
            .inspect(
                "A",
                &[row("disabled", "SAASignalsFound")],
                true,
                &json!({"biology":false}),
                now,
                false,
                &v
            )
            .is_empty());
        assert!(gate
            .inspect(
                "B",
                &[row("profile", "SAASignalsFound")],
                true,
                &p,
                now,
                false,
                &v
            )
            .is_empty());
        assert!(gate
            .inspect(
                "B",
                &[row("replay", "SAASignalsFound")],
                false,
                &p,
                now,
                false,
                &v
            )
            .is_empty());
        assert!(gate
            .inspect(
                "B",
                &[row("reconnect", "SAASignalsFound")],
                true,
                &p,
                now,
                false,
                &v
            )
            .is_empty());
        assert!(gate
            .inspect(
                "B",
                &[row("stale", "SAASignalsFound")],
                true,
                &p,
                now + 16000,
                false,
                &v
            )
            .is_empty());
        let mut cached = row("cached", "SAASignalsFound");
        cached["evidence"]["classification"] = json!("CACHED");
        assert!(gate
            .inspect("B", &[cached], true, &p, now, false, &v)
            .is_empty());
    }
    #[test]
    fn sampling_and_genuine_biology_only() {
        let mut gate = NoticeGate::default();
        let now = chrono::DateTime::parse_from_rfc3339("2026-10-23T10:00:01Z")
            .unwrap()
            .timestamp_millis();
        let p = json!({});
        let v = HashMap::new();
        gate.inspect("A", &[], true, &p, now, false, &v);
        let mut r = row("a", "ScanOrganic");
        r["scan_type"] = json!("Analyse");
        assert_eq!(
            gate.inspect("A", &[r], true, &p, now, false, &v)[0].kind,
            "analysis"
        );
        let mut r = row("b", "SAASignalsFound");
        r["biological_confirmed"] = json!(false);
        assert!(gate.inspect("A", &[r], true, &p, now, false, &v).is_empty());
    }
    #[test]
    fn positions_clamp_to_game_and_negative_origin_monitors() {
        assert_eq!(
            placement((-1920, 0, 1920, 1080), (440, 176), "bottom-right", (40, 20)),
            (-480, 884, 440, 176)
        );
        assert_eq!(
            placement((100, 100, 300, 120), (540, 200), "top-left", (1000, 1000)),
            (100, 100, 300, 120)
        );
        assert_eq!(
            placement((0, -1080, 1920, 1080), (440, 176), "top-centre", (40, 20)),
            (740, -1060, 440, 176)
        );
        let mut s = OverlaySettings::default();
        s.position = "bad".into();
        assert!(s.validate().is_err());
    }
    #[test]
    fn opportunity_notices_use_thresholds_and_deduplicate_without_dropping_other_events() {
        let mut gate = NoticeGate::default();
        let now = chrono::DateTime::parse_from_rfc3339("2026-10-23T10:00:01Z")
            .unwrap()
            .timestamp_millis();
        let prefs = json!({"intelligence":{"minimumValue":10000000}});
        gate.inspect("A", &[], true, &prefs, now, false, &HashMap::new());
        let mut scan = row("one", "Scan");
        scan["exobiology"] = json!({"signature":"1:2:stratum:predicted","species":"Stratum Tectonicas", "body":"A 1","value":19010800,"confirmed":false});
        let notices = gate.inspect(
            "A",
            &[scan.clone()],
            true,
            &prefs,
            now,
            false,
            &HashMap::new(),
        );
        assert_eq!(notices.len(), 1);
        assert_eq!(notices[0].kind, "exobiology-potential");
        scan["id"] = json!("two");
        assert!(gate
            .inspect(
                "A",
                &[scan.clone()],
                true,
                &prefs,
                now,
                false,
                &HashMap::new()
            )
            .is_empty());
        scan["id"] = json!("three");
        scan["event"] = json!("ScanOrganic");
        scan["scan_type"] = json!("Log");
        scan["exobiology"]["confirmed"] = json!(true);
        scan["exobiology"]["signature"] = json!("1:2:stratum:confirmed");
        let notices = gate.inspect(
            "A",
            &[scan.clone()],
            true,
            &prefs,
            now,
            false,
            &HashMap::new(),
        );
        assert_eq!(notices.len(), 2);
        assert_eq!(notices[0].kind, "exobiology-high");
        assert_eq!(notices[1].kind, "sampling");
        scan["id"] = json!("four");
        scan["exobiology"]["signature"] = json!("1:3:other:confirmed");
        let quiet = json!({"sampling":false,"intelligence":{"minimumValue":20000000}});
        assert!(gate
            .inspect("A", &[scan], true, &quiet, now, false, &HashMap::new())
            .is_empty());
    }
}
