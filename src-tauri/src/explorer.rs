//! Original, incremental journal projection. Body facts live in the shared
//! surface_bodies index; Explorer retains only system/body keys and observations.
use crate::explorer_records::{
    Collection, ExplorerSystem, NavigationRoute, Observation, Organic, RouteStop, Sale,
    SamplePosition,
};
use crate::journal_fields::{label, text};
use crate::shared::Shared;
use crate::state::{is_ring, Commander, Evidence};
use crate::status_flags::{flags, is_set};
use crate::surface_body::{field, set, SurfaceBody};
use crate::system_address::{body_key, system_key, SystemAddress};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, HashSet};

pub const VERSION: u32 = 1;
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ExplorerState {
    #[serde(default, deserialize_with = "crate::state::lenient_shared_map")]
    pub systems: Shared<BTreeMap<String, ExplorerSystem>>,
    #[serde(default, deserialize_with = "crate::state::lenient_shared_map")]
    pub organics: Shared<BTreeMap<String, Organic>>,
    /// Observations from saves made before the history moved to the `explorer_records` table. Read only, and moved
    /// to the table when the database opens (`db::move_explorer_history`).
    #[serde(default, rename = "history", skip_serializing)]
    pub legacy_history: BTreeMap<String, Value>,
    #[serde(default, deserialize_with = "crate::state::lenient_shared_map")]
    pub sales: Shared<BTreeMap<String, Sale>>,
    #[serde(default, deserialize_with = "crate::explorer_records::stored_route")]
    pub route: Option<NavigationRoute>,
    pub route_updated: String,
    pub active_sample: Option<String>,
    pub revision: u64,
    #[serde(default)]
    pub recent: Vec<Observation>,
    #[serde(default)]
    pub latest_id: String,
    #[serde(default)]
    pub current_system: String,
    /// When the commander last died (unsold exploration and organic data were lost then).
    #[serde(default)]
    pub last_death: String,
    /// The events already applied, by digest (see `apply`). Kept in memory only: rebuilt from `explorer_records` when
    /// the database opens, so it is never saved into the projection or sent to the screens.
    #[serde(skip)]
    pub seen: Shared<HashSet<u128>>,
    /// Observations recorded since the last save; the save writes them to `explorer_records` and clears this.
    #[serde(skip)]
    pub new_history: Vec<(String, Observation)>,
}
/// The compact form of an event digest kept in `ExplorerState::seen`.
pub fn seen_key(digest: &str) -> u128 {
    digest
        .get(..32)
        .and_then(|hex| u128::from_str_radix(hex, 16).ok())
        .unwrap_or_default()
}
pub fn relevant(event: &str) -> bool {
    matches!(
        event,
        "Location"
            | "FSDJump"
            | "CarrierJump"
            | "NavRoute"
            | "Route"
            | "NavRouteClear"
            | "DiscoveryScan"
            | "FSSDiscoveryScan"
            | "FSSAllBodiesFound"
            | "Scan"
            | "SAAScanComplete"
            | "SAASignalsFound"
            | "FSSBodySignals"
            | "ScanOrganic"
            | "CodexEntry"
            | "SellExplorationData"
            | "MultiSellExplorationData"
            | "SellOrganicData"
            | "Died"
            | "Resurrect"
            | "ApproachBody"
            | "LeaveBody"
            | "Touchdown"
            | "Liftoff"
            | "Disembark"
            | "Embark"
    )
}
/// Whether a route stop is the system a location record names: by address when both have one, otherwise by name.
fn same_system(stop: &RouteStop, location: &Value) -> bool {
    match (stop.system_address, location["SystemAddress"].as_u64()) {
        (Some(a), Some(b)) => a == b,
        _ => {
            !stop.star_system.is_empty()
                && stop
                    .star_system
                    .eq_ignore_ascii_case(&text(location, "StarSystem"))
        }
    }
}
/// Marks the stop the commander is at (and when it was reached) on the plotted route.
pub fn reconcile_route(route: &mut Option<NavigationRoute>, location: &Value, stamp: &str) {
    let Some(route) = route.as_mut() else {
        return;
    };
    let mut current = None;
    for (i, stop) in route.stops.iter_mut().enumerate() {
        stop.current = Some(false);
        if same_system(stop, location) {
            current = Some(i);
        }
    }
    if let Some(i) = current {
        route.stops[i].visited_at = Some(stamp.to_owned());
        route.stops[i].current = Some(true);
    }
    route.current_index = current;
}
fn body_row<'a>(
    c: &'a mut Commander,
    event: &Value,
    address: Option<SystemAddress>,
    name: &str,
    system_key: &str,
) -> Option<&'a mut SurfaceBody> {
    let body_id = event.get("BodyID").or_else(|| event.get("Body"));
    let body_name = text(event, "BodyName");
    // Most events use BodyID; ScanOrganic uses Body. Resolve through the shared index.
    let existing = body_id.filter(|id| id.is_number()).and_then(|id| {
        c.explorer
            .systems
            .get(system_key)
            .and_then(|s| s.body_ids.get(&id.to_string()))
            .cloned()
    });
    let named_key = body_key(address, &body_name);
    let key = if !body_name.is_empty() {
        if let Some(old) = existing.as_ref().filter(|key| **key != named_key) {
            if let Some(old_row) = c.surface_bodies.remove(old) {
                c.surface_bodies.entry(named_key.clone()).or_insert(old_row);
            }
            if let Some(sys) = c.explorer.systems.get_mut(system_key) {
                sys.body_keys.remove(old);
            }
        }
        named_key
    } else {
        existing
            .unwrap_or_else(|| body_key(address, format!("#{}", body_id.unwrap_or(&Value::Null))))
    };
    if body_name.is_empty() && body_id.is_none_or(|v| !v.is_number()) {
        return None;
    }
    let sys = c
        .explorer
        .systems
        .entry(system_key.into())
        .or_insert_with(|| ExplorerSystem::new(name, address.map(|a| a.0)));
    sys.body_keys.insert(key.clone(), true);
    if let Some(id) = body_id.filter(|id| id.is_number()) {
        sys.body_ids.insert(id.to_string(), key.clone());
    }
    let row = c.surface_bodies.entry(key).or_insert_with(|| {
        SurfaceBody::new(&body_name, Some(name.to_owned()), address.map(|a| a.0)).into()
    });
    let row = &mut **row;
    row.explorer_system_key = Some(system_key.to_owned());
    if !body_name.is_empty() {
        row.body = body_name;
    }
    if !name.is_empty() {
        row.system = Some(name.to_owned());
    }
    if let Some(id) = body_id.and_then(Value::as_u64) {
        row.body_id = Some(id);
    }
    Some(row)
}
pub fn apply(c: &mut Commander, v: &Value, evidence: &Evidence) {
    let event = text(v, "event");
    if !relevant(&event) {
        return;
    }
    let stamp = text(v, "timestamp");
    // Logical duplicates can occur in copied/imported journals at different paths, and companion files are
    // re-read with unchanged content.
    let event_key = crate::db::digest(v.to_string().as_bytes());
    let mut collection = None;
    if !c.explorer.seen.insert(seen_key(&event_key)) {
        return;
    }
    let address = SystemAddress::of(v).or_else(|| c.system_address());
    let name = if v["StarSystem"].is_string() {
        text(v, "StarSystem")
    } else if v["System"].is_string() {
        text(v, "System")
    } else if address == c.system_address() {
        c.system_name().unwrap_or_default().to_owned()
    } else {
        address
            .and_then(|address| c.explorer.systems.get(&address.to_string()))
            .map(|s| s.name.clone())
            .unwrap_or_default()
    };
    let skey = system_key(address, &name);
    if matches!(event.as_str(), "NavRoute" | "Route" | "NavRouteClear") {
        if !c.explorer.route_updated.is_empty() && stamp < c.explorer.route_updated {
            return;
        }
        if event == "NavRouteClear" || v["Route"].as_array().is_some_and(|a| a.is_empty()) {
            c.explorer.route = None;
            c.explorer.route_updated = stamp.clone();
            c.companion.nav_route.take();
        } else if let Some(rows) = v["Route"].as_array() {
            if rows.len() > 20000 || rows.iter().any(|r| text(r, "StarSystem").is_empty()) {
                return;
            }
            let Some(mut stops) = serde_json::from_value::<Vec<RouteStop>>(Value::Array(
                rows.clone(),
            ))
            .map_err(|e| tracing::warn!(error = %e, "Route with an unexpected shape was ignored"))
            .ok() else {
                return;
            };
            for stop in &mut stops {
                stop.address_id = stop.system_address.map(|a| a.to_string());
            }
            let mut route = Some(NavigationRoute {
                stops,
                timestamp: stamp.clone(),
                source: Some("Journal".into()),
                current_index: None,
                other: Default::default(),
            });
            // Preserve arrivals only for the same plotted snapshot, never across a recalculation.
            let previous = c.explorer.route.take();
            if previous
                .as_ref()
                .is_some_and(|p| v["timestamp"].as_str() == Some(p.timestamp.as_str()))
            {
                route = previous;
            }
            reconcile_route(&mut route, &c.system_identity(), &stamp);
            // The route lives in `explorer.route` only; drop the copy older versions also kept.
            c.companion.nav_route.take();
            c.explorer.route = route;
            c.explorer.route_updated = stamp.clone();
        } else {
            return;
        }
    } else if matches!(event.as_str(), "Location" | "FSDJump" | "CarrierJump") {
        if name.is_empty() {
            return;
        }
        c.explorer.current_system = skey.clone();
        let sys = c
            .explorer
            .systems
            .entry(skey.clone())
            .or_insert_with(|| ExplorerSystem {
                visits: Some(0),
                ..ExplorerSystem::new(&name, address.map(|a| a.0))
            });
        sys.visits = Some(sys.visits.unwrap_or(0) + 1);
        sys.visited_at = Some(stamp.clone());
        sys.evidence = Some(evidence.clone());
        set(&mut sys.coords, field(v, "StarPos"));
        if sys.first_visit.is_none() {
            sys.first_visit = Some(stamp.clone());
        }
        for key in sys.body_keys.keys() {
            if let Some(body) = c.surface_bodies.get_mut(key) {
                body.system = Some(name.clone());
            }
        }
        let prefix = body_key(address, "");
        for (key, organic) in c
            .explorer
            .organics
            .range_mut(prefix.clone()..)
            .take_while(|(key, _)| key.starts_with(&prefix))
        {
            let _ = key;
            organic.system = name.clone();
        }
        reconcile_route(&mut c.explorer.route, v, &stamp);
    } else if matches!(
        event.as_str(),
        "DiscoveryScan" | "FSSDiscoveryScan" | "FSSAllBodiesFound"
    ) {
        let sys = c
            .explorer
            .systems
            .entry(skey.clone())
            .or_insert_with(|| ExplorerSystem::new(&name, address.map(|a| a.0)));
        set(&mut sys.total_bodies, v["BodyCount"].as_u64());
        set(&mut sys.non_bodies, v["NonBodyCount"].as_u64());
        if event == "FSSAllBodiesFound" {
            sys.fss_complete = Some(true);
        }
        sys.survey_at = Some(stamp.clone());
        sys.evidence = Some(evidence.clone());
    } else if matches!(
        event.as_str(),
        "Scan" | "SAAScanComplete" | "SAASignalsFound" | "FSSBodySignals"
    ) {
        let ring = is_ring(&text(v, "BodyName"));
        if !ring {
            if let Some(row) = body_row(c, v, address, &name, &skey) {
                if event == "Scan" {
                    // Merge partial scans; omission must never erase older detailed facts.
                    set(&mut row.star_type, field(v, "StarType"));
                    set(&mut row.subclass, field(v, "Subclass"));
                    set(&mut row.luminosity, field(v, "Luminosity"));
                    set(&mut row.planet_class, field(v, "PlanetClass"));
                    set(&mut row.parents, field(v, "Parents"));
                    set(
                        &mut row.distance_from_arrival_ls,
                        field(v, "DistanceFromArrivalLS"),
                    );
                    set(&mut row.mass_em, field(v, "MassEM"));
                    set(&mut row.stellar_mass, field(v, "StellarMass"));
                    set(&mut row.radius, field(v, "Radius"));
                    set(&mut row.surface_gravity, field(v, "SurfaceGravity"));
                    set(&mut row.surface_temperature, field(v, "SurfaceTemperature"));
                    set(&mut row.atmosphere, field(v, "Atmosphere"));
                    set(&mut row.atmosphere_type, field(v, "AtmosphereType"));
                    set(
                        &mut row.atmosphere_composition,
                        field(v, "AtmosphereComposition"),
                    );
                    set(&mut row.surface_pressure, field(v, "SurfacePressure"));
                    set(&mut row.volcanism, field(v, "Volcanism"));
                    set(&mut row.landable, field(v, "Landable"));
                    set(&mut row.terraform_state, field(v, "TerraformState"));
                    set(&mut row.composition, field(v, "Composition"));
                    set(&mut row.was_discovered, field(v, "WasDiscovered"));
                    set(&mut row.was_mapped, field(v, "WasMapped"));
                    set(&mut row.rings, field(v, "Rings"));
                    set(&mut row.materials, field(v, "Materials"));
                    set(&mut row.reserve_level, field(v, "ReserveLevel"));
                    row.scanned_at = Some(stamp.clone());
                    row.scan_type = v["ScanType"].as_str().map(str::to_owned);
                    row.body_evidence = Some(evidence.clone());
                } else if event == "SAAScanComplete" {
                    row.mapped_at = Some(stamp.clone());
                    row.mapping_evidence = Some(evidence.clone());
                    row.probes_used = v["ProbesUsed"].as_u64();
                    row.efficiency_target = v["EfficiencyTarget"].as_u64();
                } else {
                    if let Some(signals) = field(v, "Signals") {
                        row.signals = Some(signals);
                        row.signals_event = Some(event.clone());
                    }
                    set(&mut row.genuses, field(v, "Genuses"));
                    row.signal_evidence = Some(evidence.clone());
                }
            }
        }
        if !ring && v["BodyID"].is_number() && v["BodyName"].is_string() {
            let prefix = body_key(address, format!("{}:", v["BodyID"]));
            for (_, organic) in c
                .explorer
                .organics
                .range_mut(prefix.clone()..)
                .take_while(|(key, _)| key.starts_with(&prefix))
            {
                organic.body = text(v, "BodyName");
                if !name.is_empty() {
                    organic.system = name.clone();
                }
            }
        }
    } else if event == "ScanOrganic" {
        let Some(system) =
            address.filter(|_| v["Body"].is_number() && !text(v, "Species").is_empty())
        else {
            return;
        };
        let body = body_row(c, v, address, &name, &skey)
            .map(|r| r.body.clone())
            .unwrap_or_default();
        let key = body_key(
            Some(system),
            format!(
                "{}:{}:{}",
                v["Body"],
                text(v, "Species"),
                text(v, "Variant")
            ),
        );
        let kind = text(v, "ScanType").to_lowercase();
        let active = c.explorer.active_sample.as_deref() == Some(&key);
        let row = c
            .explorer
            .organics
            .entry(key.clone())
            .or_insert_with(|| Organic {
                id: key.clone(),
                system: name.clone(),
                system_key: skey.clone(),
                system_address: address.map(|a| a.0),
                body_id: v["Body"].as_u64(),
                body: body.clone(),
                first_recorded: Some(stamp.clone()),
                model_version: Some("explorer-1".into()),
                ..Default::default()
            });
        for (field, value, localised) in [
            ("Genus", &mut row.genus, &mut row.genus_localised),
            ("Species", &mut row.species, &mut row.species_localised),
            ("Variant", &mut row.variant, &mut row.variant_localised),
        ] {
            if let Some(symbol) = v[field].as_str() {
                *value = Some(symbol.to_owned());
                *localised = Some(label(v, field));
            }
        }
        if kind == "log" && !row.complete {
            row.progress = Some(1);
            row.samples.clear();
            row.partial = Some(false);
        } else if kind == "sample" && !row.complete {
            row.progress = row.progress.filter(|_| active).map(|p| (p + 1).min(2));
            if row.progress.is_none() {
                row.partial = Some(true);
            }
        } else if kind == "analyse" || kind == "analyze" {
            row.progress = Some(3);
            row.complete = true;
            row.completed_at = Some(stamp.clone());
        } else if kind != "log" && kind != "sample" {
            return;
        }
        row.last_recorded = Some(stamp.clone());
        row.evidence = Some(evidence.clone());
        collection = Some(Collection {
            progress: row.progress,
            complete: row.complete,
            variant: row.variant_localised.clone(),
            variant_id: row.variant.clone(),
        });
        // Organic events lack coordinates. Only associate a recent same-body Status,
        // never a historical/stale/future position from another planet or session.
        let status = c.companion.status.as_ref();
        if let Some(s) = status.filter(|s| {
            s.frameshift_available == Some(true)
                && s.frameshift_system.as_deref() == Some(name.as_str())
                && s.body_name.as_deref().unwrap_or_default() == body
                && s.latitude.is_some_and(|n| n.abs() <= 90.0)
                && s.longitude.is_some_and(|n| n.abs() <= 180.0)
                && s.flags
                    .is_some_and(|n| is_set(n, flags::HAS_LAT_LONG) && !is_set(n, flags::FSD_JUMP))
        }) {
            if let (Ok(a), Ok(b)) = (
                chrono::DateTime::parse_from_rfc3339(&stamp),
                chrono::DateTime::parse_from_rfc3339(s.timestamp.as_deref().unwrap_or_default()),
            ) {
                if (0..=10).contains(&(a - b).num_seconds()) {
                    if let (Some(latitude), Some(longitude)) = (s.latitude, s.longitude) {
                        if !row
                            .samples
                            .last()
                            .is_some_and(|p| p.latitude == latitude && p.longitude == longitude)
                        {
                            row.samples.push(SamplePosition {
                                latitude,
                                longitude,
                                radius: s.planet_radius,
                                timestamp: stamp.clone(),
                            });
                        }
                    }
                }
            }
        }
        if row.complete {
            c.explorer.active_sample = None;
        } else {
            c.explorer.active_sample = Some(key);
        }
    } else if matches!(
        event.as_str(),
        "SellOrganicData" | "SellExplorationData" | "MultiSellExplorationData"
    ) {
        let total = if event == "SellOrganicData" {
            v["BioData"].as_array().map(|a| {
                a.iter()
                    .map(|r| {
                        r["Value"]
                            .as_i64()
                            .unwrap_or(0)
                            .saturating_add(r["Bonus"].as_i64().unwrap_or(0))
                    })
                    .sum::<i64>()
            })
        } else {
            v["TotalEarnings"].as_i64().or_else(|| {
                v["BaseValue"]
                    .as_i64()
                    .map(|n| n.saturating_add(v["Bonus"].as_i64().unwrap_or(0)))
            })
        };
        c.explorer.sales.insert(
            event_key.clone(),
            Sale {
                id: event_key.clone(),
                event: event.clone(),
                timestamp: stamp.clone(),
                total,
                bio_data: field(v, "BioData"),
                systems: field(v, "Systems"),
                discovered: field(v, "Discovered"),
                evidence: Some(evidence.clone()),
                other: Default::default(),
            },
        );
        // Sales lack per-body IDs. Preserve uncertainty instead of assigning a sale
        // to a guessed organism; UI excludes pre-sale unmatched estimates.
    } else if event == "Died" {
        c.explorer.active_sample = None;
    }
    let body = text(v, "BodyName");
    let biological_confirmed = v["Signals"].as_array().is_some_and(|rows| {
        rows.iter().any(|r| {
            text(r, "Type").to_ascii_lowercase().contains("biological")
                && r["Count"].as_u64().unwrap_or(0) > 0
        })
    });
    let observation = Observation {
        id: event_key.clone(),
        event: event.clone(),
        timestamp: stamp.clone(),
        system: name,
        system_key: skey,
        body,
        body_id: v
            .get("BodyID")
            .or_else(|| v.get("Body"))
            .and_then(Value::as_u64),
        species: label(v, "Species"),
        species_id: v["Species"].as_str().map(str::to_owned),
        name: label(v, "Name"),
        region: label(v, "Region"),
        scan_type: v["ScanType"].as_str().map(str::to_owned),
        biological_confirmed,
        evidence: Some(evidence.clone()),
        collection,
        exobiology: crate::exobiology_intelligence::opportunity(c, v)
            .and_then(|candidate| crate::state::typed(candidate, "Exobiology candidate")),
        other: Default::default(),
    };
    if event == "Died" && stamp > c.explorer.last_death {
        c.explorer.last_death = stamp.clone();
    }
    c.explorer
        .new_history
        .push((event_key.clone(), observation.clone()));
    c.explorer.latest_id = event_key;
    c.explorer.recent.push(observation);
    if c.explorer.recent.len() > 64 {
        c.explorer.recent.remove(0);
    }
    c.explorer.revision = c.explorer.revision.saturating_add(1);
}
