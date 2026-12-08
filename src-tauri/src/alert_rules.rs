//! Which journal observations become gameplay alerts, and how serious each is (maintainer decision D4: Rust owns
//! alert rules). The Tactical HUD cards, the Operations popup and voice all take their decision from here; the
//! front end only displays an alert and handles the commander's response.

use crate::mining_intel::{CargoLevel, CargoReading, ScanFinding};
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, ts_rs::TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum Severity {
    Info,
    Success,
    Warning,
    Critical,
}

/// The Operations area an alert belongs to.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, ts_rs::TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum AlertCategory {
    Mining,
    Combat,
}

/// One alert decision. `kind` is stable (voice phrasing, cooldowns and deduplication key on it).
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Alert {
    pub kind: String,
    /// Which Operations settings choose its delivery channels.
    pub category: AlertCategory,
    pub severity: Severity,
    pub title: String,
    pub detail: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub localized_detail: Option<crate::localization::LocalizedMessage>,
    /// A material or commodity the alert is about, for voice.
    #[ts(optional = nullable)]
    pub name: Option<String>,
    /// Credits awarded, for voice.
    #[ts(type = "number", optional = nullable)]
    pub value: Option<u64>,
}

fn alert(
    kind: &str,
    category: AlertCategory,
    severity: Severity,
    title: &str,
    detail: String,
) -> Alert {
    Alert {
        kind: kind.into(),
        category,
        severity,
        title: title.into(),
        detail,
        localized_detail: None,
        name: None,
        value: None,
    }
}

/// Ship-safety and combat alerts from one journal event. `mining` is whether a mining session is running with no
/// attack recorded, which files heat under mining rather than combat.
pub fn journal(v: &Value, mining: bool) -> Option<Alert> {
    journal_with_hull_threshold(v, mining, 40)
}

pub fn journal_with_hull_threshold(v: &Value, mining: bool, hull_warning: u8) -> Option<Alert> {
    use Severity::{Critical, Success, Warning};
    let event = v["event"].as_str()?;
    match event {
        "ShieldState" => Some(if v["ShieldsUp"].as_bool()? {
            alert(
                "shield-up",
                AlertCategory::Combat,
                Success,
                "Shields restored",
                String::new(),
            )
        } else {
            alert(
                "shield-down",
                AlertCategory::Combat,
                Critical,
                "Shields offline",
                "Ship shields lost".into(),
            )
        }),
        // Only the ship you are flying: not a fighter, an SRV, or the ship while you are away from its controls.
        "HullDamage" if v["PlayerPilot"] == true && v["Fighter"] != true && v["SRV"] != true => {
            let health = v["Health"].as_f64().filter(|n| (0. ..=1.).contains(n))?;
            let severity = if health <= 0.25 {
                Critical
            } else if health <= f64::from(hull_warning) / 100. {
                Warning
            } else {
                return None;
            };
            let percent = (health * 100.).round();
            let mut found = alert(
                "hull",
                AlertCategory::Combat,
                severity,
                "Hull damage",
                format!("Hull at {percent}%"),
            );
            found.localized_detail =
                Some(crate::localization::LocalizedMessage::OperationHullAt { percent });
            Some(found)
        }
        "HeatWarning" | "HeatDamage" => {
            let (kind, category) = if mining {
                ("heat-mining", AlertCategory::Mining)
            } else {
                ("heat", AlertCategory::Combat)
            };
            let title = if event == "HeatDamage" {
                "Heat damage"
            } else {
                "Overheating warning"
            };
            Some(alert(
                kind,
                category,
                Warning,
                title,
                "Check your ship".into(),
            ))
        }
        "UnderAttack" => Some(alert(
            "attack",
            AlertCategory::Combat,
            Critical,
            "Under attack",
            match v["Target"].as_str() {
                Some("Fighter") => "Attack reported against fighter",
                Some("Mothership") => "Attack reported against mothership",
                Some("You") => "Attack reported against your vehicle",
                _ => "Incoming attack reported",
            }
            .into(),
        )),
        "Interdicted" => Some(alert(
            "interdicted",
            AlertCategory::Combat,
            Warning,
            "Interdicted",
            match v["Submitted"].as_bool() {
                Some(true) => "Submission reported",
                Some(false) => "Forced drop reported",
                None => "Interdiction outcome reported",
            }
            .into(),
        )),
        "EscapeInterdiction" => Some(alert(
            "interdiction-escape",
            AlertCategory::Combat,
            Success,
            "Escaped interdiction",
            "Escape reported".into(),
        )),
        "FighterDestroyed" => Some(alert(
            "fighter-destroyed",
            AlertCategory::Combat,
            Warning,
            "Fighter destroyed",
            "Fighter loss reported".into(),
        )),
        "Bounty" | "FactionKillBond" | "CapShipBond" => {
            let credits = v["TotalReward"].as_u64().or_else(|| v["Reward"].as_u64())?;
            let (kind, title) = if event == "Bounty" {
                ("bounty", "Bounty awarded")
            } else {
                ("bond", "Combat bond awarded")
            };
            let mut found = alert(
                kind,
                AlertCategory::Combat,
                Success,
                title,
                format!("{credits} Cr · awarded, not redeemed"),
            );
            found.value = Some(credits);
            Some(found)
        }
        _ => None,
    }
}

/// Highest-priority status advisory for the small defensive card. Journal notifications are decided separately.
pub fn combat_status_advisory(status: u64) -> Option<&'static str> {
    use crate::status_flags::{flags, is_set};
    let active = |flag| is_set(status, flag);
    if active(flags::BEING_INTERDICTED) {
        Some("Being interdicted")
    } else if active(flags::OVERHEATING) {
        Some(if active(flags::SILENT_RUNNING) {
            "Heat warning · silent running"
        } else {
            "Heat warning"
        })
    } else if active(flags::LOW_FUEL) {
        Some("Low fuel")
    } else if active(flags::IN_DANGER) {
        Some("Danger flag reported")
    } else if active(flags::SILENT_RUNNING) {
        Some("Silent running")
    } else {
        None
    }
}

/// A prospector scan worth an alert: an asteroid core, or a scan the active mining profile rates Recommended or
/// better (its per-mineral thresholds).
pub fn scan(finding: &ScanFinding) -> Option<Alert> {
    if let Some(material) = &finding.motherlode {
        let mut found = alert(
            "core",
            AlertCategory::Mining,
            Severity::Success,
            "Asteroid core detected",
            material.clone(),
        );
        found.name = Some(material.clone());
        return Some(found);
    }
    if !finding.worth_mining {
        return None;
    }
    let (name, percent) = finding.best.clone()?;
    let mut found = alert(
        "composition",
        AlertCategory::Mining,
        if finding.excellent {
            Severity::Success
        } else {
            Severity::Info
        },
        if finding.excellent {
            "Excellent prospector composition"
        } else {
            "Recommended prospector composition"
        },
        format!("{name} · {percent:.1}% reported"),
    );
    found.name = Some(name);
    Some(found)
}

/// A hold that has just become fuller than before ("filling", then "full").
pub fn cargo(previous: CargoLevel, now: &CargoReading) -> Option<Alert> {
    let detail = format!("{} / {} t", now.used, now.capacity);
    match (previous, now.level) {
        (CargoLevel::Normal, CargoLevel::Filling) => Some(alert(
            "cargo",
            AlertCategory::Mining,
            Severity::Warning,
            "Cargo hold filling",
            detail,
        )),
        (CargoLevel::Normal | CargoLevel::Filling, CargoLevel::Full) => Some(alert(
            "cargo-full",
            AlertCategory::Mining,
            Severity::Critical,
            "Cargo hold full",
            detail,
        )),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use Severity::*;

    fn severity(v: Value) -> Option<Severity> {
        journal(&v, false).map(|a| a.severity)
    }

    #[test]
    fn hull_alerts_only_for_the_flown_ship_at_40_and_25_percent() {
        let hull = |health: f64, extra: Value| {
            let mut v =
                json!({"event":"HullDamage","Health":health,"PlayerPilot":true,"Fighter":false});
            for (k, val) in extra.as_object().unwrap() {
                v[k] = val.clone();
            }
            severity(v)
        };
        assert_eq!(hull(0.8, json!({})), None);
        assert_eq!(hull(0.4, json!({})), Some(Warning));
        assert_eq!(hull(0.25, json!({})), Some(Critical));
        assert_eq!(hull(0.2, json!({"Fighter":true})), None);
        assert_eq!(hull(0.2, json!({"SRV":true})), None);
        assert_eq!(hull(0.2, json!({"PlayerPilot":false})), None);
    }

    #[test]
    fn combat_events_map_to_one_severity_each() {
        assert_eq!(
            severity(json!({"event":"ShieldState","ShieldsUp":false})),
            Some(Critical)
        );
        assert_eq!(
            severity(json!({"event":"ShieldState","ShieldsUp":true})),
            Some(Success)
        );
        assert_eq!(severity(json!({"event":"UnderAttack"})), Some(Critical));
        assert_eq!(severity(json!({"event":"Interdicted"})), Some(Warning));
        assert_eq!(severity(json!({"event":"HeatWarning"})), Some(Warning));
        assert_eq!(
            journal(&json!({"event":"HeatDamage"}), true).unwrap().kind,
            "heat-mining"
        );
        let bond = journal(&json!({"event":"FactionKillBond","Reward":5000}), false).unwrap();
        assert_eq!((bond.kind.as_str(), bond.value), ("bond", Some(5000)));
        let bounty = journal(&json!({"event":"Bounty","TotalReward":800}), false).unwrap();
        assert_eq!((bounty.kind.as_str(), bounty.value), ("bounty", Some(800)));
        assert_eq!(
            severity(json!({"event":"Bounty"})),
            None,
            "no value, no alert"
        );
    }

    #[test]
    fn scans_alert_for_cores_and_profile_rated_compositions() {
        let finding = |motherlode: Option<&str>, worth: bool, excellent: bool| ScanFinding {
            motherlode: motherlode.map(str::to_owned),
            excellent,
            worth_mining: worth,
            best: Some(("Platinum".into(), 31.5)),
        };
        assert_eq!(
            scan(&finding(Some("Painite"), false, false)).unwrap().kind,
            "core"
        );
        assert!(scan(&finding(None, false, false)).is_none());
        let good = scan(&finding(None, true, false)).unwrap();
        assert_eq!((good.kind.as_str(), good.severity), ("composition", Info));
        assert_eq!(good.detail, "Platinum · 31.5% reported");
        assert_eq!(scan(&finding(None, true, true)).unwrap().severity, Success);
    }

    #[test]
    fn cargo_alerts_when_the_hold_gets_fuller() {
        let reading = |level| CargoReading {
            level,
            used: 90,
            capacity: 100,
        };
        use CargoLevel::*;
        assert_eq!(cargo(Normal, &reading(Filling)).unwrap().kind, "cargo");
        assert_eq!(cargo(Filling, &reading(Full)).unwrap().kind, "cargo-full");
        assert_eq!(cargo(Normal, &reading(Full)).unwrap().severity, Critical);
        assert!(cargo(Filling, &reading(Filling)).is_none());
        assert!(cargo(Full, &reading(Filling)).is_none());
    }
}
