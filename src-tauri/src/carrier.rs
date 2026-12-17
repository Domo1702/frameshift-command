//! Owned-carrier projection. No game commands or wall-clock completion inference.
use crate::journal_fields::{id, non_empty};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;

/// The commander's fleet carriers: the owned one, and where carriers were last seen (to place the owned one once
/// its CarrierStats names it).
#[derive(Debug, Clone, Serialize, Deserialize, Default, ts_rs::TS)]
#[ts(export)]
pub struct Fleet {
    pub owned_id: Option<String>,
    #[ts(type = "number")]
    pub ownership_at: i64,
    pub carriers: BTreeMap<String, Carrier>,
    #[serde(default, deserialize_with = "crate::state::lenient_map")]
    pub sightings: BTreeMap<String, CarrierSighting>,
}
/// Where a carrier was last seen (Location, Docked or CarrierJump at it), as the event named it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct CarrierSighting {
    pub event: String,
    pub timestamp: Option<String>,
    #[serde(rename = "CarrierID")]
    #[ts(type = "number | null")]
    pub carrier_id: Option<u64>,
    #[serde(rename = "MarketID")]
    #[ts(type = "number | null")]
    pub market_id: Option<u64>,
    #[serde(rename = "StationType")]
    pub station_type: Option<String>,
    #[serde(rename = "StarSystem")]
    pub star_system: Option<String>,
}
/// The owned carrier's last CarrierStats, with fuel and docking access kept current by later events. Kept in the
/// event's shape: navigation reads it as a CarrierStats event. Fields not declared stay in `other`.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct CarrierStats {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub event: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub timestamp: Option<String>,
    #[serde(rename = "Name", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub name: Option<String>,
    #[serde(rename = "Callsign", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub callsign: Option<String>,
    /// Tritium in the tank, in tonnes.
    #[serde(rename = "FuelLevel", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub fuel_level: Option<u64>,
    #[serde(
        rename = "DockingAccess",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub docking_access: Option<String>,
    /// Capacity figures in tonnes (TotalCapacity, Crew, Cargo, FreeSpace and so on).
    #[serde(
        rename = "SpaceUsage",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, number>")]
    pub space_usage: Option<Map<String, Value>>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}
/// A crew service on the carrier (the Crew list of CarrierStats, kept current by CarrierCrewServices).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct CrewService {
    #[serde(rename = "CrewRole", default)]
    pub crew_role: String,
    #[serde(rename = "Activated", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub activated: Option<bool>,
    #[serde(rename = "Enabled", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub enabled: Option<bool>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}
/// The carrier's last jump: requested, cancelled or completed.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct CarrierJump {
    /// "scheduled", "cancelled" or "completed".
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub destination: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub body: Option<String>,
    /// Where the carrier was when the jump was requested.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub origin: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub departure: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub requested: Option<String>,
}
/// One jump event in the carrier's history, with the jump's state after it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct CarrierJumpLog {
    pub event: String,
    pub timestamp: Option<String>,
    pub destination: Option<String>,
    pub status: String,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default, ts_rs::TS)]
#[ts(export)]
pub struct Carrier {
    pub id: String,
    pub name: Option<String>,
    pub callsign: Option<String>,
    pub location: Option<String>,
    #[serde(default, deserialize_with = "crate::state::lenient")]
    pub stats: Option<CarrierStats>,
    #[serde(default, deserialize_with = "crate::state::lenient_map")]
    pub services: BTreeMap<String, CrewService>,
    #[serde(default, deserialize_with = "crate::state::lenient")]
    pub jump: Option<CarrierJump>,
    #[serde(default)]
    pub history: Vec<CarrierJumpLog>,
    pub updated: String,
    /// When each part was last updated, so an older event never overwrites a newer one.
    #[ts(skip)]
    clocks: BTreeMap<String, i64>,
}
impl Carrier {
    fn jump_status(&self) -> Option<&str> {
        self.jump.as_ref().map(|j| j.status.as_str())
    }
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
    let Some(id) = id(v, "CarrierID").or_else(|| {
        (v["StationType"] == "FleetCarrier")
            .then(|| id(v, "MarketID"))
            .flatten()
    }) else {
        return;
    };
    let ownership = matches!(event, "CarrierStats" | "CarrierBuy");
    if matches!(event, "Location" | "Docked" | "CarrierJump") && v["StarSystem"].is_string() {
        let newer = fleet
            .sightings
            .get(&id)
            .and_then(|s| s.timestamp.as_deref())
            .and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok())
            .is_none_or(|old| old.timestamp_millis() < at);
        if newer {
            fleet.sightings.insert(
                id.clone(),
                CarrierSighting {
                    event: event.into(),
                    timestamp: v["timestamp"].as_str().map(str::to_owned),
                    carrier_id: v["CarrierID"].as_u64(),
                    market_id: v["MarketID"].as_u64(),
                    station_type: v["StationType"].as_str().map(str::to_owned),
                    star_system: v["StarSystem"].as_str().map(str::to_owned),
                },
            );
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
                if let Some(name) = non_empty(v, "Name") {
                    c.name = Some(name);
                }
                if let Some(callsign) = non_empty(v, "Callsign") {
                    c.callsign = Some(callsign);
                }
            }
            if event == "CarrierStats" {
                if fresh(c, "stats", at) {
                    if let Some(mut stats) =
                        crate::state::typed::<CarrierStats>(v.clone(), "CarrierStats")
                    {
                        let previous = c.stats.take().unwrap_or_default();
                        // Fuel and access reported by a newer event than this one are kept.
                        if !fresh(c, "fuel", at) {
                            stats.fuel_level = previous.fuel_level;
                        }
                        if !fresh(c, "access", at) {
                            stats.docking_access = previous.docking_access;
                        }
                        c.stats = Some(stats);
                    }
                }
                if let Some(crew) = v["Crew"].as_array() {
                    for row in crew {
                        if let Some(role) = non_empty(row, "CrewRole") {
                            if fresh(c, &format!("service:{role}"), at) {
                                if let Some(service) =
                                    crate::state::typed(row.clone(), "Crew service")
                                {
                                    c.services.insert(role, service);
                                }
                            }
                        }
                    }
                }
            }
            if let Some(system) = non_empty(v, "StarSystem").or_else(|| non_empty(v, "Location")) {
                if fresh(c, "location", at) {
                    c.location = Some(system);
                }
            }
        }
        "CarrierNameChanged" => {
            if fresh(c, "identity", at) {
                c.name = non_empty(v, "Name").or_else(|| c.name.clone());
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
                    && c.jump_status() != Some("scheduled"))
                || (previous == Some(at)
                    && event == "CarrierJumpCancelled"
                    && c.jump_status() == Some("completed"))
            {
                return;
            }
            c.clocks.insert("jump".into(), at);
            if event == "CarrierJumpRequest" {
                c.jump = Some(CarrierJump {
                    status: "scheduled".into(),
                    destination: v["SystemName"].as_str().map(str::to_owned),
                    body: v["Body"].as_str().map(str::to_owned),
                    origin: c.location.clone(),
                    departure: v["DepartureTime"].as_str().map(str::to_owned),
                    requested: v["timestamp"].as_str().map(str::to_owned),
                });
            } else if event == "CarrierJumpCancelled" {
                c.jump.get_or_insert_with(Default::default).status = "cancelled".into();
            } else {
                let destination = non_empty(v, "StarSystem");
                // A mismatched completion updates location but cannot finish a newer route.
                if c.jump_status() != Some("scheduled")
                    || c.jump.as_ref().and_then(|j| j.destination.as_deref())
                        == destination.as_deref()
                {
                    c.jump.get_or_insert_with(Default::default).status = "completed".into();
                }
                if fresh(c, "location", at) {
                    c.location = destination;
                }
            }
            let jump = c.jump.clone().unwrap_or_default();
            c.history.insert(
                0,
                CarrierJumpLog {
                    event: event.into(),
                    timestamp: v["timestamp"].as_str().map(str::to_owned),
                    destination: jump.destination,
                    status: jump.status,
                },
            );
            c.history.truncate(50);
        }
        "Location" | "Docked" => {
            if let Some(system) = non_empty(v, "StarSystem") {
                if fresh(c, "location", at) {
                    c.location = Some(system);
                }
            }
        }
        "CarrierCrewServices" => {
            if let Some(role) = non_empty(v, "CrewRole") {
                if fresh(c, &format!("service:{role}"), at) {
                    let row = c
                        .services
                        .entry(role.clone())
                        .or_insert_with(|| CrewService {
                            crew_role: role,
                            ..Default::default()
                        });
                    match v["Operation"]
                        .as_str()
                        .unwrap_or("")
                        .to_lowercase()
                        .as_str()
                    {
                        "activate" => {
                            row.activated = Some(true);
                            row.enabled = Some(true);
                        }
                        "deactivate" => {
                            row.activated = Some(false);
                            row.enabled = Some(false);
                        }
                        "pause" => row.enabled = Some(false),
                        "resume" => row.enabled = Some(true),
                        _ => {}
                    }
                }
            }
        }
        "CarrierDepositFuel" => {
            if fresh(c, "fuel", at) {
                c.stats.get_or_insert_with(Default::default).fuel_level = v["Total"].as_u64();
            }
        }
        "CarrierDockingPermission" if fresh(c, "access", at) => {
            c.stats.get_or_insert_with(Default::default).docking_access =
                v["DockingAccess"].as_str().map(str::to_owned);
        }
        _ => {}
    }
    // Login Location may precede CarrierStats; join by ID after ownership is known.
    if ownership {
        if let Some(sighting) = fleet.sightings.get(&id).cloned() {
            apply(fleet, &json!(sighting));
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
        assert_eq!(
            owned(&f).unwrap().jump.as_ref().unwrap().origin.as_deref(),
            Some("Sol")
        );
        event(&mut f, "CarrierJumpCancelled", 2, json!({}));
        event(&mut f, "CarrierJumpRequest", 1, json!({"SystemName":"Old"}));
        assert_eq!(
            owned(&f).unwrap().jump.as_ref().unwrap().status,
            "cancelled"
        );
        event(
            &mut f,
            "CarrierJumpRequest",
            3,
            json!({"SystemName":"Deciat"}),
        );
        let restored: Fleet = serde_json::from_str(&serde_json::to_string(&f).unwrap()).unwrap();
        assert_eq!(
            owned(&restored).unwrap().jump.as_ref().unwrap().status,
            "scheduled"
        );
        event(&mut f, "CarrierJump", 4, json!({"StarSystem":"Deciat"}));
        event(&mut f, "CarrierJumpRequest", 3, json!({"SystemName":"Old"}));
        assert_eq!(
            owned(&f).unwrap().jump.as_ref().unwrap().status,
            "completed"
        );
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
        assert_eq!(owned(&f).unwrap().services["Repair"].enabled, Some(false));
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
        assert_eq!(
            owned(&f).unwrap().jump.as_ref().unwrap().status,
            "cancelled"
        );
    }
}
