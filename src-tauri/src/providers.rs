use crate::{
    error::{AppError, CommandResult as Result, ErrorCode},
    localization::LocalizedMessage as Message,
};
use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

/// A nearby search the front end sends to Spansh. Fields left out take their defaults.
#[derive(Clone, Serialize, Deserialize, Debug, ts_rs::TS)]
#[ts(export)]
#[serde(deny_unknown_fields)]
pub struct NearbySearch {
    pub kind: String,
    pub system: String,
    pub radius: u32,
    #[serde(default)]
    #[ts(as = "Option<String>", optional)]
    pub category: String,
    #[serde(default)]
    #[ts(as = "Option<String>", optional)]
    pub state: String,
    #[serde(default)]
    #[ts(as = "Option<Vec<String>>", optional)]
    pub allegiances: Vec<String>,
    #[serde(default)]
    #[ts(as = "Option<String>", optional)]
    pub mineral: String,
    #[serde(default)]
    #[ts(as = "Option<bool>", optional)]
    pub large_pad: bool,
    #[serde(default)]
    #[ts(as = "Option<bool>", optional)]
    pub exclude_planetary: bool,
    #[serde(default)]
    #[ts(as = "Option<bool>", optional)]
    pub exclude_permit: bool,
    #[serde(default)]
    #[ts(as = "Option<u32>", optional)]
    pub page: u32,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    #[ts(as = "Option<String>", optional)]
    pub module_id: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    #[ts(as = "Option<String>", optional)]
    pub name: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    #[ts(as = "Option<String>", optional)]
    pub allegiance: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    #[ts(as = "Option<String>", optional)]
    pub economy: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    #[ts(as = "Option<String>", optional)]
    pub government: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    #[ts(as = "Option<String>", optional)]
    pub security: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    #[ts(as = "Option<String>", optional)]
    pub power: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(as = "Option<Vec<String>>", optional)]
    pub services: Vec<String>,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    #[ts(as = "Option<String>", optional)]
    pub service_match: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    #[ts(as = "Option<String>", optional)]
    pub pad: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub population_min: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub population_max: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub permit: Option<bool>,
}
// Only bundled regular modules can form outfitting queries. FDevIDs supplies
// Spansh's display name; the returned ed_symbol proves the exact variant.
fn outfitting_module(q: &NearbySearch) -> Result<(String, String, String, String, String)> {
    let catalog = crate::reference_data::catalog();
    let module = catalog
        .modules
        .iter()
        .find(|m| m.id == q.module_id)
        .ok_or("Unknown catalog module")?;
    if module.pre_engineered.is_some() {
        return Err(AppError::localized(
            ErrorCode::InvalidInput,
            Message::SearchPreEngineered,
        ));
    }
    let id = module
        .ed_id
        .ok_or("No verified outfitting identity for this module")?
        .to_string();
    for line in include_str!("../../data/outfitting.csv").lines().skip(1) {
        if !line.starts_with(&format!("{id},")) {
            continue;
        }
        let mut fields = Vec::new();
        let mut field = String::new();
        let mut quoted = false;
        let mut chars = line.chars().peekable();
        while let Some(c) = chars.next() {
            match c {
                '"' if quoted && chars.peek() == Some(&'"') => {
                    field.push('"');
                    chars.next();
                }
                '"' => quoted = !quoted,
                ',' if !quoted => fields.push(std::mem::take(&mut field)),
                _ => field.push(c),
            }
        }
        fields.push(field);
        if fields.len() >= 9
            && fields[1].eq_ignore_ascii_case(&module.symbol)
            && fields[2] != "mercgear"
        {
            return Ok((
                fields[1].clone(),
                fields[3].clone(),
                fields[7].clone(),
                fields[8].clone(),
                fields[2].clone(),
            ));
        }
    }
    Err(AppError::localized(
        ErrorCode::InvalidInput,
        Message::SearchNoOutfittingIdentity,
    ))
}
pub fn spansh_payload(q: &NearbySearch) -> Result<(&'static str, Value)> {
    if matches!(
        q.kind.as_str(),
        "hge" | "hotspots" | "markets" | "rings" | "raw" | "planetary"
    ) {
        if ![100, 250, 500, 1000, 5000].contains(&q.radius) {
            return Err(AppError::localized(
                ErrorCode::InvalidInput,
                Message::SearchRadius,
            ));
        }
    } else {
        radius(Some(q.radius))?;
    }
    if q.system.trim().is_empty()
        || [
            q.system.len(),
            q.category.len(),
            q.state.len(),
            q.mineral.len(),
            q.module_id.len(),
        ]
        .iter()
        .any(|n| *n > 200)
        || q.allegiances.len() > 4
        || q.page > 19
    {
        return Err("Invalid reference system or search page".into());
    }
    // Distance is a special Spansh filter, unlike numeric commodity/count fields.
    let mut filters = json!({"distance":{"min":0,"max":q.radius}});
    let endpoint = match q.kind.as_str() {
        "pristine" => {
            // Spansh treats a zero distance ceiling as unset. Exact system name
            // plus a positive ceiling keeps this an arrival query, not nearby mining.
            filters["distance"] = json!({"min":0,"max":1});
            filters["system_name"] = json!({"value":[q.system.trim()]});
            filters["reserve_level"] = json!({"value":["Pristine"]});
            filters["rings"] = json!([{"type":["Metallic","Metal Rich","Rocky","Icy"]}]);
            "bodies"
        }
        "outfitting" => {
            let (_, name, class, rating, _) = outfitting_module(q)?;
            filters["modules"] = json!([{"name":{"value":[name]},"class":{"value":[class]},"rating":{"value":[rating]}}]);
            "stations"
        }
        "traders" => {
            let categories = match q.category.as_str() {
                "" | "All" => vec!["Raw", "Manufactured", "Encoded"],
                "Raw" => vec!["Raw"],
                "Manufactured" => vec!["Manufactured"],
                "Encoded" => vec!["Encoded"],
                _ => return Err("Unknown trader category".into()),
            };
            filters["material_trader"] = json!({"value":categories});
            "stations"
        }
        "services" => "stations",
        "intelligence" => "systems",
        "hge" => {
            let (states, allegiances) = hge_conditions(q)?;
            filters["minor_faction_presences"] =
                json!([{"state":{"value":states},"allegiance":{"value":allegiances}}]);
            if q.exclude_permit {
                filters["needs_permit"] = json!({"value":false});
            }
            "systems"
        }
        "systems" => {
            if !q.state.is_empty()
                && q.state != "All"
                && ![
                    "None",
                    "Boom",
                    "Bust",
                    "Outbreak",
                    "War",
                    "Civil War",
                    "Civil Unrest",
                    "Election",
                    "Expansion",
                    "Famine",
                    "Investment",
                    "Retreat",
                    "Lockdown",
                    "Civil Liberty",
                    "Infrastructure Failure",
                    "Drought",
                    "Blight",
                    "Public Holiday",
                    "Pirate Attack",
                    "Terrorist Attack",
                    "Natural Disaster",
                ]
                .contains(&q.state.as_str())
            {
                return Err("Unsupported faction state".into());
            }
            if q.allegiances
                .iter()
                .any(|s| !["Federation", "Empire", "Alliance", "Independent"].contains(&s.as_str()))
            {
                return Err("Unsupported faction allegiance".into());
            }
            let mut faction = json!({});
            if !q.state.is_empty() && q.state != "All" {
                faction["state"] = json!({"value":[q.state]});
            }
            if !q.allegiances.is_empty() {
                faction["allegiance"] = json!({"value":q.allegiances});
            }
            if faction.as_object().is_some_and(|m| !m.is_empty()) {
                filters["minor_faction_presences"] = json!([faction]);
            }
            if q.exclude_permit {
                filters["needs_permit"] = json!({"value":false});
            }
            "systems"
        }
        "hotspots" | "markets" => {
            let resource = mining_resource(&q.mineral)?;
            if q.kind == "hotspots" {
                if !resource.hotspot {
                    return Err(AppError::localized(
                        ErrorCode::InvalidInput,
                        Message::SearchNoRingHotspot,
                    ));
                }
                filters["ring_signals"] =
                    json!([{"name":q.mineral,"count":[1,100],"comparison":"<=>"}]);
                "bodies"
            } else {
                filters["marketplace"] = json!([{"commodity":{"value":[q.mineral]},"demand":{"comparison":"<=>","value":[1,1_000_000_000]},"sell_price":{"comparison":"<=>","value":[1,1_000_000_000]}}]);
                "stations"
            }
        }
        "rings" => {
            let resource = mining_resource(&q.mineral)?;
            let types = Some(&resource.rings)
                .filter(|r| !r.is_empty())
                .ok_or("No verified ring-type reference for this resource")?;
            // Ring composition identifies candidates, never a material observation.
            filters["rings"] = json!([{"type":types}]);
            "bodies"
        }
        "raw" => {
            let resource = mining_catalog()
                .raw
                .iter()
                .find(|r| r.name == q.mineral)
                .ok_or_else(|| {
                    AppError::localized(ErrorCode::InvalidInput, Message::SearchChooseRawMaterial)
                })?;
            if !resource.indexed {
                return Err(AppError::localized(
                    ErrorCode::InvalidInput,
                    Message::SearchNoPlanetaryComposition,
                ));
            }
            filters["is_landable"] = json!({"value":true});
            filters["materials"] =
                json!([{"name":q.mineral,"percent":[0.001,100],"comparison":"<=>"}]);
            "bodies"
        }
        "planetary" => {
            filters["is_landable"] = json!({"value":true});
            filters["signals"] =
                json!([{"name":"Planetary Mining Location","count":[1,100],"comparison":"<=>"}]);
            "bodies"
        }
        _ => return Err("Unsupported Spansh query".into()),
    };
    if endpoint == "stations" {
        if q.large_pad {
            filters["has_large_pad"] = json!({"value":true});
        }
        if q.exclude_planetary {
            filters["is_planetary"] = json!({"value":false});
        }
    }
    if matches!(q.kind.as_str(), "intelligence" | "services") {
        intelligence_filters(q, &mut filters)?;
    }
    Ok((
        endpoint,
        json!({"filters":filters,"reference_system":q.system.trim(),"sort":[{"distance":{"direction":"asc"}}],"size":50,"page":q.page}),
    ))
}
// Verified against Spansh's public searchable_fields/field_values metadata.
// ANY service matching is deliberately a bounded post-filter; no undocumented OR payload.
fn service_name(id: &str) -> Option<&'static str> {
    match id {
        "repair" => Some("Repair"),
        "refuel" => Some("Refuel"),
        "rearm" => Some("Restock"),
        "outfitting" => Some("Outfitting"),
        "shipyard" => Some("Shipyard"),
        "commodities" => Some("Market"),
        "materialtrader" | "raw" | "manufactured" | "encoded" => Some("Material Trader"),
        "techbroker" => Some("Technology Broker"),
        "facilitator" => Some("Interstellar Factors Contact"),
        "exploration" => Some("Universal Cartographics"),
        "missions" => Some("Missions"),
        _ => None,
    }
}
fn intelligence_filters(q: &NearbySearch, filters: &mut Value) -> Result<()> {
    if q.services.len() > 12
        || q.services.iter().any(|s| service_name(s).is_none())
        || !["", "all", "any"].contains(&q.service_match.as_str())
        || !["", "Any", "S", "M", "L"].contains(&q.pad.as_str())
    {
        return Err("Unsupported service or landing-pad filter".into());
    }
    if q.name.len() > 200
        || [&q.allegiance, &q.economy, &q.government, &q.security]
            .iter()
            .any(|s| s.len() > 100)
        || q.population_min
            .zip(q.population_max)
            .is_some_and(|(a, b)| a > b)
    {
        return Err("Invalid system filters".into());
    }
    let system = q.kind == "intelligence";
    if !q.name.trim().is_empty() {
        filters[if system { "name" } else { "system_name" }] = json!({"value":q.name.trim()});
    }
    for (field, value) in [
        ("allegiance", &q.allegiance),
        ("primary_economy", &q.economy),
        ("government", &q.government),
    ] {
        if !value.is_empty() && value != "Any" {
            filters[field] = json!({"value":[value]});
        }
    }
    if !q.security.is_empty() && q.security != "Any" {
        if !system {
            return Err(AppError::localized(
                ErrorCode::InvalidInput,
                Message::SearchSecuritySystemsOnly,
            ));
        }
        filters["security"] = json!({"value":[q.security]});
    }
    if q.power.len() > 100 {
        return Err("Invalid system Power filter".into());
    }
    if !q.power.is_empty() && q.power != "Any" {
        filters[if system { "power" } else { "system_power" }] = json!({"value":[q.power]});
    }
    if q.population_min.is_some() || q.population_max.is_some() {
        filters[if system {
            "population"
        } else {
            "system_population"
        }] = json!({"comparison":"<=>","value":[q.population_min.unwrap_or(0),q.population_max.unwrap_or(u64::MAX)]});
    }
    if let Some(value) = q.permit {
        if !system {
            return Err(AppError::localized(
                ErrorCode::InvalidInput,
                Message::SearchPermitSystemsOnly,
            ));
        }
        filters["needs_permit"] = json!({"value":value});
    }
    if !q.state.is_empty() && q.state != "All" {
        if !system {
            return Err(AppError::localized(
                ErrorCode::InvalidInput,
                Message::SearchFactionStateSystemsOnly,
            ));
        }
        filters["minor_faction_presences"] = json!([{"state":{"value":[q.state]}}]);
    }
    let mut station = json!({});
    if q.service_match != "any" {
        let names: Vec<_> = q.services.iter().filter_map(|s| service_name(s)).collect();
        if !names.is_empty() {
            if system {
                station["services"] = json!({"value":names});
            } else {
                filters["services"] = json!(names
                    .iter()
                    .map(|name| json!({"name":{"value":[name]}}))
                    .collect::<Vec<_>>());
            }
        }
        let subtypes: Vec<_> = q
            .services
            .iter()
            .filter(|s| ["raw", "manufactured", "encoded"].contains(&s.as_str()))
            .map(|s| match s.as_str() {
                "raw" => "Raw",
                "manufactured" => "Manufactured",
                _ => "Encoded",
            })
            .collect();
        if !subtypes.is_empty() {
            if system {
                return Err(AppError::localized(
                    ErrorCode::InvalidInput,
                    Message::SearchTraderSubtypeStations,
                ));
            }
            filters["material_trader"] = json!({"value":subtypes});
        }
    }
    if !q.pad.is_empty() && q.pad != "Any" {
        if system && q.pad == "L" {
            station["large_pads"] = json!({"comparison":"<=>","value":[1,10000]});
        } else if q.pad == "L" {
            filters["has_large_pad"] = json!({"value":true});
        }
        // M/S are inclusive compatibility post-filters, so a larger pad remains eligible.
    }
    if system && !station.as_object().unwrap().is_empty() {
        filters["stations"] = json!([station]);
    }
    Ok(())
}
fn mining_catalog() -> &'static crate::reference_data::MiningReference {
    crate::reference_data::mining()
}
fn mining_resource(name: &str) -> Result<&'static crate::reference_data::MiningCommodity> {
    mining_catalog()
        .commodities
        .iter()
        .find(|r| r.name == name)
        .ok_or_else(|| "Choose a supported mining resource".into())
}
fn hge_conditions(q: &NearbySearch) -> Result<(Vec<String>, Vec<String>)> {
    let rules = crate::reference_data::hge_rules();
    let rule = rules
        .iter()
        .find(|r| r.material == q.mineral)
        .ok_or("Choose a supported HGE material")?;
    let mut states = rule.states.clone();
    let allegiances = rule.allegiances.clone();
    if !q.state.is_empty() && q.state != "All" {
        if !states.contains(&q.state) {
            return Err(AppError::localized(
                ErrorCode::InvalidInput,
                Message::SearchHgeState,
            ));
        }
        states = vec![q.state.clone()];
    }
    Ok((states, allegiances))
}
fn hge_match(row: &Value, states: &[String], allegiances: &[String]) -> bool {
    row["minor_faction_presences"]
        .as_array()
        .is_some_and(|factions| {
            factions.iter().any(|f| {
                f["allegiance"]
                    .as_str()
                    .is_some_and(|a| allegiances.iter().any(|x| x == a))
                    && (f["state"]
                        .as_str()
                        .is_some_and(|s| states.iter().any(|x| x == s))
                        || f["active_states"].as_array().is_some_and(|a| {
                            a.iter()
                                .any(|s| s.as_str().is_some_and(|s| states.iter().any(|x| x == s)))
                        }))
            })
        })
}

pub fn normalize_spansh(q: &NearbySearch, data: Value) -> Result<Value> {
    let rows = data["results"]
        .as_array()
        .ok_or("Spansh returned no recognized search results")?;
    if rows.len() > 50
        || data["count"].as_u64().is_none()
        || rows.iter().any(|r| {
            !r["name"].is_string()
                || r["distance"]
                    .as_f64()
                    .is_none_or(|d| !(0.0..=q.radius as f64).contains(&d))
        })
    {
        return Err("Unrecognized Spansh response; no observations inferred".into());
    }
    let outfitting = if q.kind == "outfitting" {
        Some(outfitting_module(q)?)
    } else {
        None
    };
    let hge = if q.kind == "hge" {
        Some(hge_conditions(q)?)
    } else {
        None
    };
    if hge.is_some()
        && rows
            .windows(2)
            .any(|w| w[0]["distance"].as_f64() > w[1]["distance"].as_f64())
    {
        return Err("Unsorted HGE results; nearest candidate cannot be established".into());
    }
    if outfitting.is_some()
        && (rows
            .windows(2)
            .any(|w| w[0]["distance"].as_f64() > w[1]["distance"].as_f64())
            || rows.iter().any(|r| {
                r["system_name"]
                    .as_str()
                    .is_none_or(|s| s.trim().is_empty())
                    || !r["modules"].is_array()
            }))
    {
        return Err(
            "Unrecognized outfitting response; nearest seller cannot be established".into(),
        );
    }
    let fields = [
        "id",
        "id64",
        "name",
        "system_name",
        "system_id64",
        "distance",
        "distance_to_arrival",
        "material_trader",
        "type",
        "large_pads",
        "medium_pads",
        "is_planetary",
        "updated_at",
        "market_updated_at",
        "outfitting_updated_at",
        "needs_permit",
        "population",
        "allegiance",
        "security",
        "primary_economy",
        "state",
        "controlling_minor_faction",
        "controlling_minor_faction_state",
        "minor_faction_presences",
        "rings",
        "signals_updated_at",
        "signals",
        "materials",
        "is_landable",
        "gravity",
        "subtype",
        "volcanism_type",
        "reserve_level",
        "services",
        "stations",
        "government",
        "secondary_economy",
        "technology_broker",
        "small_pads",
        "has_market",
        "has_outfitting",
        "has_shipyard",
        "market_id",
        "x",
        "y",
        "z",
        "system_population",
        "system_primary_economy",
        "system_secondary_economy",
        "system_power",
        "body_name",
        "body_count",
        "bodies",
    ];
    let results: Vec<Value> = rows.iter().filter_map(|r| {
        if matches!(q.kind.as_str(), "services" | "intelligence") {
            let eligible = if q.kind=="services" { station_search_match(q,r) }
            else if q.services.is_empty() && ["","Any"].contains(&q.pad.as_str()) {true}
            else {r["stations"].as_array().is_some_and(|a|a.iter().any(|s|station_search_match(q,s)))};
            if !eligible {return None;}
        }
        if matches!(q.kind.as_str(), "services" | "outfitting") && r["system_name"].as_str().is_none_or(|s| s.trim().is_empty()) { return None; }
        if q.kind=="outfitting" && !["","Any"].contains(&q.pad.as_str()) && !station_search_match(q,r) {return None;}
        if q.kind == "pristine" && (r["system_name"].as_str().is_none_or(|s| !s.eq_ignore_ascii_case(q.system.trim())) || r["distance"].as_f64().is_none_or(|d| d.abs() > 0.000001) || r["reserve_level"] != "Pristine") { return None; }
        if matches!(q.kind.as_str(), "hotspots" | "rings" | "raw" | "planetary") && r["system_name"].as_str().is_none_or(|s| s.trim().is_empty()) { return None; }
        if q.kind == "hotspots" && !r["rings"].as_array().is_some_and(|rings| rings.iter().any(|ring| ring["name"].as_str().is_some_and(|s| !s.trim().is_empty()) && ring["signals"].as_array().is_some_and(|signals| signals.iter().any(|s| s["name"] == q.mineral && s["count"].as_u64().is_some_and(|n| n > 0))))) { return None; }
        if q.kind == "raw" && (r["is_landable"] != true || !r["materials"].as_array().is_some_and(|a| a.iter().any(|m| m["name"] == q.mineral && m["share"].as_f64().is_some_and(|p| p > 0.0 && p <= 100.0)))) { return None; }
        if q.kind == "planetary" && (r["is_landable"] != true || !r["signals"].as_array().is_some_and(|a| a.iter().any(|s| s["name"] == "Planetary Mining Location" && s["count"].as_u64().is_some_and(|n| n > 0)))) { return None; }
        if q.kind == "rings" && !r["rings"].as_array().is_some_and(|a| a.iter().any(|ring| mining_resource(&q.mineral).ok().is_some_and(|m| ring["type"].as_str().is_some_and(|t| m.rings.iter().any(|r| r == t))))) { return None; }
        if let Some((states, allegiances)) = &hge {
            if !hge_match(r, states, allegiances) || (q.exclude_permit && r["needs_permit"].as_bool() != Some(false)) || r["name"].as_str().is_none_or(|s| s.trim().is_empty()) { return None; }
        }
        let mut row = serde_json::Map::new();
        if let Some((symbol, _, class, rating, category)) = &outfitting {
            let exact = r["modules"].as_array()?.iter().find(|m| m["ed_symbol"].as_str().is_some_and(|s| s.eq_ignore_ascii_case(symbol)) && m["class"].as_u64().map(|n| n.to_string()).as_ref() == Some(class) && m["rating"].as_str() == Some(rating) && m["category"].as_str() == Some(category));
            let exact = exact?;
            row.insert("module".into(), json!({"ed_symbol":symbol,"class":exact["class"],"rating":rating,"price":exact["price"]}));
        }
        for field in fields { if let Some(value) = r.get(field) { row.insert(field.into(),value.clone()); } }
        for field in ["power","has_large_pad"] {if let Some(value)=r.get(field){row.insert(field.into(),value.clone());}}
        if q.kind == "markets" {
            row.insert("market".into(), json!(r["market"].as_array().map(|a| a.iter().filter(|m| m["commodity"] == q.mineral).cloned().collect::<Vec<_>>()).unwrap_or_default()));
        }
        Some(Value::Object(row))
    }).collect();
    Ok(
        json!({"results":results,"count":data["count"],"reference":data["reference"],"page":q.page,"page_size":50,"scanned":rows.len()}),
    )
}

fn station_search_match(q: &NearbySearch, row: &Value) -> bool {
    let count = |key: &str| row[key].as_u64().unwrap_or(0) > 0;
    let large = count("large_pads") || row["has_large_pad"] == true;
    let pad = match q.pad.as_str() {
        "L" => large,
        "M" => count("medium_pads") || large,
        "S" => count("small_pads") || count("medium_pads") || large,
        _ => true,
    };
    if !pad || (q.exclude_planetary && row["is_planetary"] != false) {
        return false;
    }
    let matches = |id: &String| {
        if ["raw", "manufactured", "encoded"].contains(&id.as_str()) {
            return row["material_trader"]
                .as_str()
                .is_some_and(|s| s.eq_ignore_ascii_case(id));
        }
        if id == "materialtrader"
            && row["material_trader"]
                .as_str()
                .is_some_and(|s| ["Raw", "Manufactured", "Encoded"].contains(&s))
        {
            return true;
        }
        if id == "techbroker"
            && row["technology_broker"]
                .as_str()
                .is_some_and(|s| ["Human", "Guardian"].contains(&s))
        {
            return true;
        }
        let flag = match id.as_str() {
            "outfitting" => "has_outfitting",
            "shipyard" => "has_shipyard",
            "commodities" => "has_market",
            _ => "",
        };
        if !flag.is_empty() && row[flag] == true {
            return true;
        }
        row["services"].as_array().is_some_and(|a| {
            a.iter()
                .any(|s| s.as_str().or_else(|| s["name"].as_str()) == service_name(id))
        })
    };
    q.services.is_empty()
        || if q.service_match == "any" {
            q.services.iter().any(matches)
        } else {
            q.services.iter().all(matches)
        }
}

pub async fn spansh(q: &NearbySearch, allowed: impl FnMut() -> bool) -> Result<ProviderResult> {
    let (kind, payload) = spansh_payload(q)?;
    let url = format!("https://spansh.co.uk/api/{kind}/search");
    let client = crate::http::client("galaxy lookup", std::time::Duration::from_secs(25))
        .build()
        .map_err(|e| e.to_string())?;
    let mut response = crate::spansh_gate::send_if(|| client.post(&url).json(&payload), allowed)
        .await
        .map_err(|e| match e {
            crate::spansh_gate::GateError::Network(_) => {
                AppError::localized(ErrorCode::Unavailable, Message::SpanshUnreachable)
            }
            crate::spansh_gate::GateError::Paused(delay) => AppError::localized(
                ErrorCode::Throttled,
                Message::SpanshPaused {
                    seconds: u32::try_from(delay.as_secs().max(1)).unwrap_or(u32::MAX),
                },
            ),
            crate::spansh_gate::GateError::Cancelled => {
                AppError::localized(ErrorCode::StateChanged, Message::SearchStateChanged)
            }
        })?
        .error_for_status()
        .map_err(|e| {
            AppError::localized(
                ErrorCode::Unavailable,
                Message::SpanshUnavailable {
                    status: e.status().map_or(0, |s| s.as_u16()),
                },
            )
        })?;
    let bytes = crate::http::read_capped(&mut response, 8_000_000)
        .await
        .map_err(|e| match e {
            crate::http::BodyError::Incomplete => "Incomplete Spansh response",
            crate::http::BodyError::TooLarge => "Spansh response exceeds size limit",
        })?;
    let data: Value = serde_json::from_slice(&bytes).map_err(|_| "Invalid Spansh response")?;
    let data = normalize_spansh(q, data)?;
    Ok(ProviderResult { provider:"Spansh".into(),retrieved_at:Utc::now().to_rfc3339(),expires_at:(Utc::now()+Duration::minutes(if q.kind == "markets" || q.kind == "outfitting" {15} else {60})).to_rfc3339(),classification:crate::state::Classification::CommunityReported,source_id:url,data,warning:Some("Community reports can be incomplete. Observation dates belong to source records; retrieval does not establish current availability.".into()) })
}

#[derive(Clone, Serialize, Deserialize, Debug, ts_rs::TS)]
#[ts(export)]
pub struct ProviderResult {
    pub provider: String,
    pub retrieved_at: String,
    pub expires_at: String,
    pub classification: crate::state::Classification,
    pub source_id: String,
    // WHY: provider payloads are still untyped JSON; typed per provider in refactoring step 4e (finding 1).
    #[ts(type = "Record<string, any>")]
    pub data: Value,
    #[ts(optional = nullable)]
    pub warning: Option<String>,
}
pub fn endpoint(kind: &str) -> Result<&'static str> {
    match kind {
        "system" => Ok("https://www.edsm.net/api-v1/system"),
        "stations" => Ok("https://www.edsm.net/api-system-v1/stations"),
        "bodies" => Ok("https://www.edsm.net/api-system-v1/bodies"),
        "factions" => Ok("https://www.edsm.net/api-system-v1/factions"),
        "nearby" => Ok("https://www.edsm.net/api-v1/sphere-systems"),
        _ => Err("Unsupported EDSM query".into()),
    }
}
pub fn validate(kind: &str, data: &Value) -> Result<()> {
    let valid = match kind {
        "nearby" => data.is_array(),
        "system" => data["name"].is_string(),
        "stations" => data["stations"].is_array(),
        "bodies" => data["bodies"].is_array(),
        "factions" => data["factions"].is_array(),
        _ => false,
    };
    if valid {
        Ok(())
    } else {
        Err("Provider returned unknown, unavailable or unrecognized data".into())
    }
}
pub fn radius(value: Option<u32>) -> Result<u32> {
    let radius = value.unwrap_or(50);
    if !(1..=100).contains(&radius) {
        return Err(AppError::localized(
            ErrorCode::InvalidInput,
            Message::EdsmRadius,
        ));
    }
    Ok(radius)
}
pub async fn edsm(kind: &str, system: &str, search_radius: u32) -> Result<ProviderResult> {
    if system.trim().is_empty() || system.len() > 200 {
        return Err(AppError::localized(
            ErrorCode::InvalidInput,
            Message::EdsmSystemName,
        ));
    }
    let url = endpoint(kind)?;
    let client = crate::http::client("galaxy lookup", std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;
    let mut params = vec![
        ("systemName", system),
        ("showId", "1"),
        ("showCoordinates", "1"),
    ];
    if kind == "system" {
        params.push(("showInformation", "1"));
        params.push(("showPrimaryStar", "1"));
    }
    let radius_text = search_radius.to_string();
    if kind == "nearby" {
        params.push(("radius", &radius_text));
        params.push(("showInformation", "1"));
        params.push(("showPermit", "1"));
    }
    let mut response = client
        .get(url)
        .query(&params)
        .send()
        .await
        .map_err(|_| AppError::localized(ErrorCode::Unavailable, Message::EdsmUnreachable))?
        .error_for_status()
        .map_err(|e| {
            AppError::localized(
                ErrorCode::Unavailable,
                Message::EdsmUnavailable {
                    status: e.status().map_or(0, |s| s.as_u16()),
                },
            )
        })?;
    let bytes = crate::http::read_capped(&mut response, 8_000_000)
        .await
        .map_err(|e| match e {
            crate::http::BodyError::Incomplete => "Incomplete EDSM response",
            crate::http::BodyError::TooLarge => "EDSM response exceeds size limit",
        })?;
    let data: Value =
        serde_json::from_slice(&bytes).map_err(|_| "Invalid EDSM response".to_string())?;
    validate(kind, &data)?;
    let source_id = response_source(kind, system, search_radius)?;
    Ok(ProviderResult {provider:"EDSM".into(),retrieved_at:Utc::now().to_rfc3339(),expires_at:(Utc::now()+Duration::hours(6)).to_rfc3339(),classification:crate::state::Classification::CommunityReported,source_id,data,warning:Some("Community observations may be incomplete or stale; retrieval time is not observation time.".into())})
}
fn response_source(kind: &str, system: &str, radius: u32) -> Result<String> {
    let mut url = reqwest::Url::parse(endpoint(kind)?).map_err(|e| e.to_string())?;
    url.query_pairs_mut().append_pair("systemName", system);
    if kind == "nearby" {
        url.query_pairs_mut()
            .append_pair("radius", &radius.to_string());
    }
    Ok(url.to_string())
}
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn unknown_response_is_not_live_data() {
        assert!(validate("system", &json!({})).is_err());
        assert!(validate("stations", &json!({"stations":[]})).is_ok());
    }
    #[test]
    fn endpoints_are_allowlisted() {
        assert!(endpoint("https://attacker.test").is_err());
    }
    #[test]
    fn radius_is_bounded_and_in_source_identity() {
        assert_eq!(radius(None).unwrap(), 50);
        assert_eq!(radius(Some(100)).unwrap(), 100);
        assert!(radius(Some(101)).is_err());
        assert!(radius(Some(0)).is_err());
        assert!(response_source("nearby", "Sol & Test", 100)
            .unwrap()
            .contains("radius=100"));
    }
    /// Records everything computed from the bundled reference data (exobiology predictions over a journal folder's
    /// bodies, regions, species values, Spansh and market queries, AI catalog searches), for comparing two versions.
    /// Run with FRAMESHIFT_REFERENCE_TRACE=<file> and, optionally, FRAMESHIFT_JOURNAL_DIR=<read-only folder>.
    #[test]
    #[ignore = "manual before/after comparison"]
    fn reference_data_trace() {
        let data = |file: &str| -> Value {
            serde_json::from_str(&std::fs::read_to_string(format!("../data/{file}")).unwrap())
                .unwrap()
        };
        let mut out = serde_json::Map::new();
        // Exobiology predictions.
        let mut predictions = Vec::new();
        if let Ok(dir) = std::env::var("FRAMESHIFT_JOURNAL_DIR") {
            let mut db = crate::db::Database::memory().unwrap();
            crate::journal::scan(&mut db, std::path::Path::new(&dir), true).unwrap();
            for c in db.state.commanders.values() {
                // The engine reads bodies as JSON.
                let bodies: std::collections::BTreeMap<&String, Value> = c
                    .surface_bodies
                    .iter()
                    .map(|(k, b)| (k, json!(&**b)))
                    .collect();
                for (key, body) in &bodies {
                    let system = body["explorer_system_key"].as_str().unwrap_or_default();
                    let context: Vec<&Value> = bodies
                        .values()
                        .filter(|b| b["explorer_system_key"].as_str() == Some(system))
                        .collect();
                    let coords = c
                        .explorer
                        .systems
                        .get(system)
                        .and_then(|s| s.coords.as_ref())
                        .map_or(Value::Null, |c| json!(c));
                    let mut variants = vec![("full".to_owned(), (*body).clone())];
                    for field in [
                        "SurfaceTemperature",
                        "AtmosphereComposition",
                        "Volcanism",
                        "Materials",
                        "SurfacePressure",
                        "SurfaceGravity",
                        "genuses",
                        "PlanetClass",
                        "Atmosphere",
                    ] {
                        let mut b = body.clone();
                        if let Some(o) = b.as_object_mut() {
                            o.remove(field);
                        }
                        variants.push((format!("without {field}"), b));
                    }
                    for (name, b) in variants {
                        predictions.push(json!({"body":key,"variant":name,
                            "withSystem":crate::exobiology_intelligence::environment_with_system(&b, &context, &coords),
                            "alone":crate::exobiology_intelligence::environment_with_system(&b, &[], &Value::Null)}));
                    }
                }
                for organic in c.explorer.organics.values() {
                    let event = json!({"event":"ScanOrganic","Body":organic.body_id,"SystemAddress":organic.system_key.parse::<u64>().ok()});
                    predictions.push(json!({"opportunity":crate::exobiology_intelligence::opportunity(c, &event)}));
                }
            }
        }
        out.insert("predictions".into(), json!(predictions));
        // Regions.
        let mut regions = Vec::new();
        for x in (-50_000..50_000).step_by(997) {
            for z in (-25_000..70_000).step_by(1013) {
                regions.push(json!(crate::exobiology_context::region(&json!([
                    x as f64, 0.0, z as f64
                ]))));
            }
        }
        out.insert("regions".into(), json!(regions));
        // Species values.
        let reference = data("exobiology-reference.json");
        let values: Vec<_> = reference["species"]
            .as_array()
            .unwrap()
            .iter()
            .map(|s| {
                let id = s["id"].as_str().unwrap();
                json!([
                    crate::explorer_notices::organic_base_value(&format!("$Codex_Ent_{id}_Name;")),
                    crate::explorer_notices::organic_base_value(id)
                ])
            })
            .collect();
        out.insert("values".into(), json!(values));
        // Market queries and symbols.
        let mut markets = Vec::new();
        for file in ["commodities.json", "rare-commodities.json"] {
            for c in data(file).as_array().unwrap() {
                for name in [&c["name"], &c["symbol"]] {
                    let name = name.as_str().unwrap();
                    for side in ["buy", "sell"] {
                        let q: crate::markets::MarketSearch = serde_json::from_value(
                            json!({"system":"Sol","commodity":name,"side":side,"radius":100}),
                        )
                        .unwrap();
                        let response = json!({"results":[{"name":"Port","system_name":"Sol","market_id":1,"distance":0,"is_planetary":false,"has_large_pad":true,"market_updated_at":"2026-10-16T10:00:00Z",
                            "market":[{"commodity":c["name"],"buy_price":200,"sell_price":180,"supply":50,"demand":20}]}]});
                        markets.push(json!({"payload":crate::markets::payload(&q).map_err(|e| e.to_string()),
                            "normalize":crate::markets::normalize(&q, response, "Spansh").map(|mut v| { v.as_object_mut().map(|o| o.remove("retrieved")); v }).map_err(|e| e.to_string()),
                            "mineral":crate::mining_intel::mineral(name)}));
                    }
                }
            }
        }
        markets.push(json!(crate::markets::payload(
            &serde_json::from_value(
                json!({"system":"Sol","commodity":"Unobtainium","side":"buy","radius":100})
            )
            .unwrap()
        )
        .map_err(|e| e.to_string())));
        out.insert("markets".into(), json!(markets));
        // Spansh queries.
        let mut spansh = Vec::new();
        let mining = data("mining.json");
        let mut minerals: Vec<String> = mining["commodities"]
            .as_array()
            .unwrap()
            .iter()
            .chain(mining["raw"].as_array().unwrap())
            .map(|r| r["name"].as_str().unwrap().to_owned())
            .collect();
        minerals.extend(
            data("hge-rules.json")
                .as_array()
                .unwrap()
                .iter()
                .map(|r| r["material"].as_str().unwrap().to_owned()),
        );
        minerals.push("Unobtainium".into());
        for kind in ["hotspots", "markets", "rings", "raw", "hge"] {
            for mineral in &minerals {
                for state in ["", "All", "Boom", "Outbreak"] {
                    let mut q = search(kind);
                    q.mineral = mineral.clone();
                    q.state = state.into();
                    let payload = spansh_payload(&q).map_err(|e| e.to_string());
                    let response = json!({"count":1,"results":[{"name":"Body","system_name":"Sol","distance":1,"is_landable":true,
                        "rings":[{"name":"A Ring","type":"Icy","signals":[{"name":mineral,"count":2}]},{"name":"B Ring","type":"Metal Rich"}],
                        "materials":[{"name":mineral,"share":5.0}],
                        "minor_faction_presences":[{"name":"F","state":"Outbreak","allegiance":"Independent","influence":0.5,"active_states":[{"name":"Outbreak"}]}],
                        "controlling_minor_faction":"F","allegiance":"Independent","needs_permit":false}]});
                    let normalized = normalize_spansh(&q, response)
                        .map(|mut v| {
                            v.as_object_mut().map(|o| o.remove("retrieved"));
                            v
                        })
                        .map_err(|e| e.to_string());
                    spansh.push(json!({"kind":kind,"mineral":mineral,"state":state,"payload":payload,"normalized":normalized}));
                }
            }
        }
        for module in data("catalog.json")["modules"].as_array().unwrap() {
            let mut q = search("outfitting");
            q.module_id = module["id"].as_str().unwrap().into();
            spansh.push(json!({"module":module["id"],"payload":spansh_payload(&q).map_err(|e| e.to_string())}));
        }
        out.insert("spansh".into(), json!(spansh));
        // AI catalog tool.
        let mut ai = Vec::new();
        for query in [
            "fsd",
            "frame shift",
            "\"",
            "pulse",
            "anaconda",
            "python",
            "cobra",
            "shield",
            "engineered",
            "a",
            "",
            "zzz",
            "drive\" \"int",
        ] {
            ai.push(crate::ai_tools::execute(
                "search_catalog",
                &json!({"query":query}),
                &[],
                &[],
            ));
        }
        for ship in ["anaconda", "python", "nope"] {
            ai.push(crate::ai_tools::execute(
                "propose_build",
                &json!({"ship":ship,"role":"Combat","name":"Test"}),
                &[],
                &[],
            ));
        }
        out.insert("ai".into(), json!(ai));
        let path = std::env::var("FRAMESHIFT_REFERENCE_TRACE").expect("FRAMESHIFT_REFERENCE_TRACE");
        std::fs::write(path, serde_json::to_string_pretty(&out).unwrap()).unwrap();
    }
    fn search(kind: &str) -> NearbySearch {
        serde_json::from_value(json!({"kind":kind,"system":"Sol","radius":100})).unwrap()
    }
    #[test]
    fn intelligence_filters_keep_system_fields_separate_and_reject_unsupported_conditions() {
        let mut q = search("intelligence");
        q.allegiance = "Federation".into();
        q.economy = "High Tech".into();
        q.security = "High".into();
        q.government = "Democracy".into();
        q.power = "Aisling Duval".into();
        q.population_min = Some(1_000);
        q.permit = Some(false);
        q.services = vec!["repair".into(), "refuel".into()];
        q.pad = "L".into();
        let (endpoint, payload) = spansh_payload(&q).unwrap();
        assert_eq!(endpoint, "systems");
        assert_eq!(
            payload["filters"]["allegiance"]["value"],
            json!(["Federation"])
        );
        assert_eq!(
            payload["filters"]["stations"][0]["large_pads"]["value"][0],
            1
        );
        assert_eq!(payload["filters"]["needs_permit"]["value"], false);
        assert_eq!(
            payload["filters"]["power"]["value"],
            json!(["Aisling Duval"])
        );
        assert!(payload["filters"].get("minor_faction_presences").is_none());
        q.services = vec!["combat-trader".into()];
        assert!(spansh_payload(&q).is_err());
        q.services = vec!["raw".into()];
        assert!(spansh_payload(&q).is_err());
        q.kind = "services".into();
        assert!(spansh_payload(&q).is_err()); // security cannot silently become a station filter
        q.security.clear();
        q.permit = None;
        assert!(spansh_payload(&q).is_ok());
        q.population_max = Some(10);
        assert!(spansh_payload(&q).is_err());
    }
    #[test]
    fn service_search_requires_all_at_one_station_and_preserves_subtype_uncertainty() {
        let mut q = search("services");
        q.services = vec!["raw".into(), "repair".into()];
        q.service_match = "all".into();
        q.pad = "M".into();
        let raw = json!({"name":"Raw Port","system_name":"Sol","distance":0,"large_pads":1,"material_trader":"Raw","services":[{"name":"Repair"}],"updated_at":"2026-10-01T00:00:00Z"});
        let generic = json!({"name":"Unknown Trader","system_name":"Sol","distance":1,"large_pads":1,"services":[{"name":"Material Trader"},{"name":"Repair"}]});
        let other = json!({"name":"Other","system_name":"Other","distance":2,"medium_pads":1,"material_trader":"Encoded","services":[{"name":"Repair"}]});
        let data = json!({"count":3,"results":[raw.clone(),generic.clone(),other]});
        let result = normalize_spansh(&q, data.clone()).unwrap();
        assert_eq!(result["results"].as_array().unwrap().len(), 1);
        assert_eq!(result["results"][0]["material_trader"], "Raw");
        assert_eq!(result["results"][0]["updated_at"], "2026-10-01T00:00:00Z");
        q.service_match = "any".into();
        assert_eq!(
            normalize_spansh(&q, data).unwrap()["results"]
                .as_array()
                .unwrap()
                .len(),
            3
        );
        let (_, payload) = spansh_payload(&q).unwrap();
        assert!(payload["filters"].get("services").is_none());
        let mut systems = search("intelligence");
        systems.services = vec!["repair".into(), "refuel".into()];
        let split = json!({"name":"Split","distance":1,"stations":[{"name":"A","services":[{"name":"Repair"}]},{"name":"B","services":[{"name":"Refuel"}]}]});
        assert_eq!(
            normalize_spansh(&systems, json!({"count":1,"results":[split]})).unwrap()["results"],
            json!([])
        );
    }
    #[test]
    fn hotspot_reports_require_a_real_matching_ring_signal_and_system() {
        let mut q = search("hotspots");
        q.mineral = "Platinum".into();
        let valid = json!({"name":"Sol 1","system_name":"Sol","distance":0,"reserve_level":"Pristine","rings":[{"name":"Sol 1 A Ring","type":"Metallic","signals":[{"name":"Platinum","count":2}]}]});
        let mut composition = valid.clone();
        composition["rings"][0]["signals"] = json!([]);
        let mut wrong = valid.clone();
        wrong["rings"][0]["signals"][0]["name"] = json!("Painite");
        let mut invalid = valid.clone();
        invalid["rings"][0]["signals"][0]["count"] = json!("2");
        let mut missing = valid.clone();
        missing["system_name"] = json!("");
        let normalized = normalize_spansh(
            &q,
            json!({"count":5,"results":[valid,composition,wrong,invalid,missing]}),
        )
        .unwrap();
        assert_eq!(normalized["results"].as_array().unwrap().len(), 1);
        assert_eq!(normalized["results"][0]["reserve_level"], "Pristine");
    }
    #[test]
    fn pristine_arrivals_require_the_exact_system_and_reserves() {
        let q = search("pristine");
        let (endpoint, payload) = spansh_payload(&q).unwrap();
        assert_eq!(endpoint, "bodies");
        assert_eq!(payload["filters"]["system_name"]["value"], json!(["Sol"]));
        assert_eq!(payload["filters"]["distance"]["max"], 1);
        assert_eq!(
            payload["filters"]["reserve_level"]["value"],
            json!(["Pristine"])
        );
        let mapped = json!({"name":"Sol 1","system_name":"Sol","distance":0,"reserve_level":"Pristine","rings":[{"name":"Sol 1 A Ring","signals":[{"name":"Platinum","count":2}]}]});
        let mut neighbor = mapped.clone();
        neighbor["system_name"] = json!("Other");
        let mut distant = mapped.clone();
        distant["distance"] = json!(0.2);
        let mut major = mapped.clone();
        major["reserve_level"] = json!("Major");
        let normalized = normalize_spansh(
            &q,
            json!({"count":4,"results":[mapped.clone(),neighbor,distant,major]}),
        )
        .unwrap();
        assert_eq!(normalized["results"], json!([mapped]));
    }
    #[test]
    fn spansh_queries_are_bounded_and_keep_faction_filters_together() {
        let mut q = search("systems");
        q.state = "Outbreak".into();
        q.allegiances = vec!["Independent".into()];
        let (endpoint, body) = spansh_payload(&q).unwrap();
        assert_eq!(endpoint, "systems");
        assert_eq!(body["filters"]["distance"], json!({"min":0,"max":100}));
        assert_eq!(
            body["filters"]["minor_faction_presences"][0]["state"]["value"][0],
            "Outbreak"
        );
        assert_eq!(
            body["filters"]["minor_faction_presences"][0]["allegiance"]["value"][0],
            "Independent"
        );
        assert!(spansh_payload(&search("https://attacker.test")).is_err());
        q.radius = 101;
        assert!(spansh_payload(&q).is_err());
        q.radius = 100;
        q.page = 20;
        assert!(spansh_payload(&q).is_err());
        assert!(serde_json::from_value::<NearbySearch>(
            json!({"kind":"systems","system":"Sol","radius":100,"url":"x"})
        )
        .is_err());
    }
    #[test]
    fn extended_hge_queries_use_canonical_combined_states_and_validate_nearest_matches() {
        let mut q = search("hge");
        q.radius = 5000;
        q.mineral = "Military Supercapacitors".into();
        q.exclude_permit = true;
        let (_, payload) = spansh_payload(&q).unwrap();
        assert_eq!(
            payload["filters"]["minor_faction_presences"][0]["state"]["value"],
            json!(["War", "Civil War"])
        );
        let wrong = json!({"name":"Wrong","distance":1,"needs_permit":false,"minor_faction_presences":[{"state":"War","allegiance":"Empire"},{"state":"Boom","allegiance":"Independent"}]});
        let right = json!({"name":"Right","distance":200,"needs_permit":false,"minor_faction_presences":[{"state":"Civil War","allegiance":"Independent"}]});
        let result = normalize_spansh(
            &q,
            json!({"count":2,"results":[wrong.clone(),right.clone()]}),
        )
        .unwrap();
        assert_eq!(result["results"][0]["name"], "Right");
        assert!(normalize_spansh(&q, json!({"count":2,"results":[right,wrong]})).is_err());
        q.radius = 5001;
        assert!(spansh_payload(&q).is_err());
        q.radius = 5000;
        q.mineral = "Selenium".into();
        assert!(spansh_payload(&q).is_err());
        q = search("traders");
        q.radius = 101;
        assert!(spansh_payload(&q).is_err());
        for kind in ["hotspots", "markets"] {
            let mut mining = search(kind);
            mining.mineral = "Platinum".into();
            for range in [100, 250, 500, 1000, 5000] {
                mining.radius = range;
                assert!(spansh_payload(&mining).is_ok());
            }
            mining.radius = 5001;
            assert!(spansh_payload(&mining).is_err());
            mining.radius = 300;
            assert!(spansh_payload(&mining).is_err());
        }
    }
    #[test]
    fn mining_queries_keep_ring_candidates_surface_shares_and_mapped_sites_distinct() {
        let mut q = search("markets");
        q.mineral = "Iridium".into();
        q.radius = 1000;
        assert_eq!(spansh_payload(&q).unwrap().0, "stations");
        q.kind = "hotspots".into();
        assert!(spansh_payload(&q).is_err());
        q.mineral = "Tritium".into();
        assert_eq!(spansh_payload(&q).unwrap().0, "bodies");
        q.kind = "rings".into();
        q.mineral = "Gold".into();
        let (_, payload) = spansh_payload(&q).unwrap();
        assert!(payload["filters"]["rings"].is_array());
        assert_eq!(
            payload["filters"]["rings"][0]["type"],
            json!(["Metallic", "Metal Rich"])
        );
        q.kind = "raw".into();
        q.mineral = "Selenium".into();
        let (_, payload) = spansh_payload(&q).unwrap();
        assert_eq!(payload["filters"]["is_landable"]["value"], true);
        let good = json!({"name":"A","system_name":"Sol","distance":1,"is_landable":true,"materials":[{"name":"Selenium","share":2.4}],"updated_at":"2026-10-01"});
        let bad = json!({"name":"B","system_name":"Sol","distance":2,"is_landable":false,"materials":[{"name":"Selenium","share":2.4}]});
        let rows = normalize_spansh(&q, json!({"count":2,"results":[good.clone(),bad]})).unwrap();
        assert_eq!(rows["results"].as_array().unwrap().len(), 1);
        assert_eq!(rows["results"][0]["materials"][0]["share"], 2.4);
        q.mineral = "Lead".into();
        assert!(spansh_payload(&q).is_err());
        q.kind = "planetary".into();
        q.mineral = "".into();
        let site = json!({"name":"C","system_name":"Sol","distance":3,"is_landable":true,"signals":[{"name":"Planetary Mining Location","count":4}],"signals_updated_at":"2026-10-12"});
        let rows = normalize_spansh(&q, json!({"count":2,"results":[good,site]})).unwrap();
        assert_eq!(rows["results"].as_array().unwrap().len(), 1);
        assert_eq!(rows["results"][0]["signals"][0]["count"], 4);
        assert!(rows["results"][0].get("market").is_none());
    }
    #[test]
    fn spansh_normalization_excludes_unrelated_market_rows_and_unknown_schemas() {
        let mut q = search("markets");
        q.mineral = "Platinum".into();
        let raw = json!({"count":1,"results":[{"name":"A","distance":0,"market":[{"commodity":"Platinum","sell_price":100},{"commodity":"Gold","sell_price":200}],"modules":[1,2,3]}]});
        let output = normalize_spansh(&q, raw).unwrap();
        assert_eq!(output["results"][0]["market"].as_array().unwrap().len(), 1);
        assert!(output["results"][0].get("modules").is_none());
        assert!(normalize_spansh(&q, json!({"job":"pending"})).is_err());
        assert!(normalize_spansh(
            &q,
            json!({"count":1,"results":[{"name":"Outside","distance":100.1}]})
        )
        .is_err());
        assert!(normalize_spansh(
            &q,
            json!({"count":1,"results":[{"name":"Invalid","distance":-1}]})
        )
        .is_err());
    }
    fn outfitting_search() -> NearbySearch {
        let mut q = search("outfitting");
        let catalog = crate::reference_data::catalog();
        q.module_id = catalog
            .modules
            .iter()
            .find(|m| m.ed_id == Some(128064122))
            .map(|m| m.id.as_str())
            .unwrap()
            .into();
        q
    }
    #[test]
    fn outfitting_uses_trusted_identity_and_combined_type_size_rating() {
        let mut q = outfitting_search();
        q.large_pad = true;
        let (endpoint, body) = spansh_payload(&q).unwrap();
        assert_eq!(endpoint, "stations");
        assert_eq!(
            body["filters"]["modules"],
            json!([{"name":{"value":["Frame Shift Drive"]},"class":{"value":["5"]},"rating":{"value":["A"]}}])
        );
        assert_eq!(body["filters"]["has_large_pad"]["value"], true);
        q.module_id = "standard:fsd:5O:int_hyperdrive_size5_class5".into();
        assert!(spansh_payload(&q)
            .unwrap_err()
            .message
            .contains("Pre-engineered"));
        q.module_id = "https://attacker.test".into();
        assert!(spansh_payload(&q).is_err());
    }
    #[test]
    fn outfitting_requires_exact_stock_and_preserves_observation_date() {
        let q = outfitting_search();
        let raw = json!({"count":2,"results":[
            {"name":"Wrong variant","system_name":"Sol","distance":0,"modules":[{"ed_symbol":"Int_Hyperdrive_Overcharge_Size5_Class5","class":5,"rating":"A","category":"standard"}]},
            {"name":"Exact","system_name":"Sirius","distance":8.6,"outfitting_updated_at":"2026-10-01T00:00:00Z","modules":[{"ed_symbol":"Int_Hyperdrive_Size5_Class5","class":5,"rating":"A","category":"standard","price":5103950}],"private":"discard"}
        ]});
        let normalized = normalize_spansh(&q, raw).unwrap();
        assert_eq!(normalized["results"].as_array().unwrap().len(), 1);
        assert_eq!(normalized["results"][0]["system_name"], "Sirius");
        assert_eq!(
            normalized["results"][0]["outfitting_updated_at"],
            "2026-10-01T00:00:00Z"
        );
        assert_eq!(normalized["results"][0]["module"]["price"], 5103950);
        assert!(normalized["results"][0].get("modules").is_none());
        assert!(normalized["results"][0].get("private").is_none());
        assert_eq!(normalized["count"], 2);
        assert_eq!(normalized["scanned"], 2);
    }
    #[test]
    fn outfitting_rejects_unknown_or_unsorted_responses_and_reward_collisions() {
        let q = outfitting_search();
        for raw in [
            json!({"count":1,"results":[{"name":"Unknown","distance":0}]}),
            json!({"count":2,"results":[{"name":"A","system_name":"A","distance":10,"modules":[]},{"name":"B","system_name":"B","distance":1,"modules":[]}]}),
        ] {
            assert!(normalize_spansh(&q, raw).is_err());
        }
        for (size, rating, category) in [
            (6, "A", "standard"),
            (5, "B", "standard"),
            (5, "A", "mercgear"),
        ] {
            let raw = json!({"count":1,"results":[{"name":"False match","system_name":"Sol","distance":0,"modules":[{"ed_symbol":"Int_Hyperdrive_Size5_Class5","class":size,"rating":rating,"category":category}]}]});
            assert!(normalize_spansh(&q, raw).unwrap()["results"]
                .as_array()
                .unwrap()
                .is_empty());
        }
    }
}
