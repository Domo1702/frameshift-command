use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashSet;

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
}

// This gate runs in the journal publisher, independently of a hidden/minimised WebView.
#[derive(Default)]
pub struct NoticeGate {
    scope: String,
    seen: HashSet<String>,
    watching: bool,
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
        valuable: &HashSet<String>,
    ) -> Vec<Notice> {
        let ids = recent
            .iter()
            .filter_map(|r| r["id"].as_str())
            .map(str::to_string)
            .collect();
        if self.scope != scope || !active || !self.watching {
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
                "Scan" if valuable.contains(id) => ("value", "High-value body observed"),
                _ => continue,
            };
            let default = !["codex", "value"].contains(&kind);
            if !preferences[kind].as_bool().unwrap_or(default) {
                continue;
            }
            let detail = [
                r["system"].as_str().unwrap_or(""),
                r["body"]
                    .as_str()
                    .filter(|s| !s.is_empty())
                    .or_else(|| r["species"].as_str())
                    .unwrap_or(""),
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
    fn gate_rejects_history_replay_duplicates_and_disabled_types() {
        let mut gate = NoticeGate::default();
        let now = chrono::DateTime::parse_from_rfc3339("2026-10-23T10:00:01Z")
            .unwrap()
            .timestamp_millis();
        let v = HashSet::new();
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
        let v = HashSet::new();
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
}
