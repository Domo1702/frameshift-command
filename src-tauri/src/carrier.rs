//! Owned-carrier projection. No game commands or wall-clock completion inference.
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Fleet {
    pub owned_id: Option<String>,
    pub ownership_at: i64,
    pub carriers: BTreeMap<String, Carrier>,
    #[serde(default)]
    pub sightings: BTreeMap<String, Value>,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Carrier {
    pub id: String,
    pub name: Option<String>,
    pub callsign: Option<String>,
    pub location: Option<String>,
    pub stats: Value,
    pub services: BTreeMap<String, Value>,
    pub jump: Value,
    pub history: Vec<Value>,
    pub updated: String,
    clocks: BTreeMap<String, i64>,
}
fn string(v: &Value, key: &str) -> Option<String> {
    v[key].as_str().filter(|s| !s.is_empty()).map(str::to_owned)
}
fn identity(v: &Value, key: &str) -> Option<String> {
    v[key]
        .as_u64()
        .map(|n| n.to_string())
        .or_else(|| string(v, key))
}
fn fresh(c: &mut Carrier, field: &str, at: i64) -> bool {
    if c.clocks.get(field).is_some_and(|old| *old >= at) {
        return false;
    }
    c.clocks.insert(field.into(), at);
    true
}
pub fn apply(fleet: &mut Fleet, v: &Value) {
    let event = v["event"].as_str().unwrap_or("");
    if !event.starts_with("Carrier") && !matches!(event, "Location" | "Docked") {
        return;
    }
    let Some(at) = v["timestamp"]
        .as_str()
        .and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok())
        .map(|d| d.timestamp_millis())
    else {
        return;
    };
    // Squadron carriers are not the Commander's personal carrier.
    if v["CarrierType"]
        .as_str()
        .is_some_and(|s| s.to_lowercase().contains("squadron"))
    {
        return;
    }
    let Some(id) = identity(v, "CarrierID").or_else(|| {
        (v["StationType"] == "FleetCarrier")
            .then(|| identity(v, "MarketID"))
            .flatten()
    }) else {
        return;
    };
    let ownership = matches!(event, "CarrierStats" | "CarrierBuy");
    if matches!(event, "Location" | "Docked" | "CarrierJump") && v["StarSystem"].is_string() {
        let newer = fleet
            .sightings
            .get(&id)
            .and_then(|s| s["timestamp"].as_str())
            .and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok())
            .is_none_or(|old| old.timestamp_millis() < at);
        if newer {
            fleet.sightings.insert(id.clone(),json!({"event":event,"timestamp":v["timestamp"],
            "CarrierID":v["CarrierID"],"MarketID":v["MarketID"],"StationType":v["StationType"],"StarSystem":v["StarSystem"]}));
        }
    }
    if ownership && at >= fleet.ownership_at {
        fleet.owned_id = Some(id.clone());
        fleet.ownership_at = at;
    }
    // Location records may describe a visited carrier; they cannot establish ownership.
    if !ownership
        && fleet.owned_id.as_deref() != Some(&id)
        && !matches!(event, "CarrierJumpRequest" | "CarrierJumpCancelled")
    {
        return;
    }
    let c = fleet.carriers.entry(id.clone()).or_insert_with(|| Carrier {
        id: id.clone(),
        ..Default::default()
    });
    if fresh(c, "updated", at) {
        c.updated = v["timestamp"].as_str().unwrap_or_default().into();
    }
    match event {
        "CarrierBuy" | "CarrierStats" => {
            if fresh(c, "identity", at) {
                if let Some(name) = string(v, "Name") {
                    c.name = Some(name);
                }
                if let Some(callsign) = string(v, "Callsign") {
                    c.callsign = Some(callsign);
                }
            }
            if event == "CarrierStats" {
                if fresh(c, "stats", at) {
                    let mut stats = v.clone();
                    for (key, clock) in [("FuelLevel", "fuel"), ("DockingAccess", "access")] {
                        if !fresh(c, clock, at) {
                            stats[key] = c.stats[key].clone();
                        }
                    }
                    c.stats = stats;
                }
                if let Some(crew) = v["Crew"].as_array() {
                    for row in crew {
                        if let Some(role) = string(row, "CrewRole") {
                            if fresh(c, &format!("service:{role}"), at) {
                                c.services.insert(role, row.clone());
                            }
                        }
                    }
                }
            }
            if let Some(system) = string(v, "StarSystem").or_else(|| string(v, "Location")) {
                if fresh(c, "location", at) {
                    c.location = Some(system);
                }
            }
        }
        "CarrierNameChanged" => {
            if fresh(c, "identity", at) {
                c.name = string(v, "Name").or_else(|| c.name.clone());
            }
        }
        "CarrierJumpRequest" | "CarrierJumpCancelled" | "CarrierJump" => {
            // Journal timestamps can have one-second precision. A cancellation
            // in the request's second still wins; an equal-time old request
            // must never revive a cancelled/completed schedule.
            let previous = c.clocks.get("jump").copied();
            if previous.is_some_and(|old| old > at)
                || (previous == Some(at)
                    && event == "CarrierJumpRequest"
                    && c.jump["status"] != "scheduled")
                || (previous == Some(at)
                    && event == "CarrierJumpCancelled"
                    && c.jump["status"] == "completed")
            {
                return;
            }
            c.clocks.insert("jump".into(), at);
            if event == "CarrierJumpRequest" {
                c.jump = json!({"status":"scheduled","destination":v["SystemName"],"body":v["Body"],
                    "origin":c.location,"departure":v["DepartureTime"],"requested":v["timestamp"]});
            } else if event == "CarrierJumpCancelled" {
                c.jump["status"] = json!("cancelled");
            } else {
                let destination = string(v, "StarSystem");
                // A mismatched completion updates location but cannot finish a newer route.
                if c.jump["status"] != "scheduled"
                    || c.jump["destination"].as_str() == destination.as_deref()
                {
                    c.jump["status"] = json!("completed");
                }
                if fresh(c, "location", at) {
                    c.location = destination;
                }
            }
            c.history.insert(0, json!({"event":event,"timestamp":v["timestamp"],"destination":c.jump["destination"],"status":c.jump["status"]}));
            c.history.truncate(50);
        }
        "Location" | "Docked" => {
            if let Some(system) = string(v, "StarSystem") {
                if fresh(c, "location", at) {
                    c.location = Some(system);
                }
            }
        }
        "CarrierCrewServices" => {
            if let Some(role) = string(v, "CrewRole") {
                if fresh(c, &format!("service:{role}"), at) {
                    let row = c
                        .services
                        .entry(role.clone())
                        .or_insert(json!({"CrewRole":role}));
                    match v["Operation"]
                        .as_str()
                        .unwrap_or("")
                        .to_lowercase()
                        .as_str()
                    {
                        "activate" => {
                            row["Activated"] = json!(true);
                            row["Enabled"] = json!(true);
                        }
                        "deactivate" => {
                            row["Activated"] = json!(false);
                            row["Enabled"] = json!(false);
                        }
                        "pause" => row["Enabled"] = json!(false),
                        "resume" => row["Enabled"] = json!(true),
                        _ => {}
                    }
                }
            }
        }
        "CarrierDepositFuel" => {
            if fresh(c, "fuel", at) {
                c.stats["FuelLevel"] = v["Total"].clone();
            }
        }
        "CarrierDockingPermission" => {
            if fresh(c, "access", at) {
                c.stats["DockingAccess"] = v["DockingAccess"].clone();
            }
        }
        _ => {}
    }
    // Login Location may precede CarrierStats; join by ID after ownership is known.
    if ownership {
        if let Some(sighting) = fleet.sightings.get(&id).cloned() {
            apply(fleet, &sighting);
        }
    }
}
pub fn owned(fleet: &Fleet) -> Option<&Carrier> {
    fleet
        .owned_id
        .as_ref()
        .and_then(|id| fleet.carriers.get(id))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn event(f: &mut Fleet, name: &str, minute: u32, extra: Value) {
        let mut v = json!({"event":name,"CarrierID":42,"timestamp":format!("2026-10-30T12:{minute:02}:00Z")});
        v.as_object_mut()
            .unwrap()
            .extend(extra.as_object().unwrap().clone());
        apply(f, &v);
    }
    #[test]
    fn lifecycle_is_ordered_persistent_and_never_clock_completed() {
        let mut f = Fleet::default();
        event(
            &mut f,
            "CarrierStats",
            0,
            json!({"Name":"QA","Callsign":"ABC-123","StarSystem":"Sol"}),
        );
        event(
            &mut f,
            "CarrierJumpRequest",
            1,
            json!({"SystemName":"Sirius","DepartureTime":"2026-10-30T12:17:00Z"}),
        );
        assert_eq!(owned(&f).unwrap().jump["origin"], "Sol");
        event(&mut f, "CarrierJumpCancelled", 2, json!({}));
        event(&mut f, "CarrierJumpRequest", 1, json!({"SystemName":"Old"}));
        assert_eq!(owned(&f).unwrap().jump["status"], "cancelled");
        event(
            &mut f,
            "CarrierJumpRequest",
            3,
            json!({"SystemName":"Deciat"}),
        );
        let restored: Fleet = serde_json::from_str(&serde_json::to_string(&f).unwrap()).unwrap();
        assert_eq!(owned(&restored).unwrap().jump["status"], "scheduled");
        event(&mut f, "CarrierJump", 4, json!({"StarSystem":"Deciat"}));
        event(&mut f, "CarrierJumpRequest", 3, json!({"SystemName":"Old"}));
        assert_eq!(owned(&f).unwrap().jump["status"], "completed");
        assert_eq!(owned(&f).unwrap().location.as_deref(), Some("Deciat"));
    }
    #[test]
    fn visits_squadron_and_other_carriers_never_replace_owner() {
        let mut f = Fleet::default();
        event(&mut f, "CarrierStats", 0, json!({"Name":"Owned"}));
        event(
            &mut f,
            "Docked",
            1,
            json!({"CarrierID":null,"MarketID":55,"StationType":"FleetCarrier","StarSystem":"Other"}),
        );
        event(
            &mut f,
            "CarrierStats",
            2,
            json!({"CarrierID":99,"CarrierType":"SquadronCarrier","Name":"Squadron"}),
        );
        event(
            &mut f,
            "CarrierJump",
            3,
            json!({"CarrierID":null,"MarketID":55,"StationType":"FleetCarrier","StarSystem":"Other"}),
        );
        assert_eq!(f.owned_id.as_deref(), Some("42"));
        assert!(owned(&f).unwrap().location.is_none());
    }
    #[test]
    fn services_use_known_states_and_older_stats_do_not_undo_changes() {
        let mut f = Fleet::default();
        event(
            &mut f,
            "CarrierStats",
            0,
            json!({"Crew":[{"CrewRole":"Repair","Activated":true,"Enabled":true}]}),
        );
        event(
            &mut f,
            "CarrierCrewServices",
            3,
            json!({"CrewRole":"Repair","Operation":"Pause"}),
        );
        event(
            &mut f,
            "CarrierStats",
            1,
            json!({"Crew":[{"CrewRole":"Repair","Activated":true,"Enabled":true}]}),
        );
        assert_eq!(owned(&f).unwrap().services["Repair"]["Enabled"], false);
        assert!(!owned(&f).unwrap().services.contains_key("Outfitting"));
    }
    #[test]
    fn login_location_before_stats_is_joined_by_market_id() {
        let mut f = Fleet::default();
        event(
            &mut f,
            "Location",
            0,
            json!({"CarrierID":null,"MarketID":42,"StationType":"FleetCarrier","StarSystem":"Sol"}),
        );
        assert!(owned(&f).is_none());
        event(&mut f, "CarrierStats", 1, json!({"Name":"Owned"}));
        assert_eq!(owned(&f).unwrap().location.as_deref(), Some("Sol"));
    }
    #[test]
    fn equal_second_cancel_beats_request_and_cannot_be_revived() {
        let mut f = Fleet::default();
        event(&mut f, "CarrierStats", 0, json!({"Name":"Owned"}));
        event(
            &mut f,
            "CarrierJumpRequest",
            1,
            json!({"SystemName":"Sirius"}),
        );
        event(&mut f, "CarrierJumpCancelled", 1, json!({}));
        event(
            &mut f,
            "CarrierJumpRequest",
            1,
            json!({"SystemName":"Sirius"}),
        );
        assert_eq!(owned(&f).unwrap().jump["status"], "cancelled");
    }
}
