use crate::db::Result;
use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Clone, Serialize, Deserialize, Debug)]
#[serde(deny_unknown_fields)]
pub struct NearbySearch {
    pub kind: String,
    pub system: String,
    pub radius: u32,
    #[serde(default)] pub category: String,
    #[serde(default)] pub state: String,
    #[serde(default)] pub allegiances: Vec<String>,
    #[serde(default)] pub mineral: String,
    #[serde(default)] pub large_pad: bool,
    #[serde(default)] pub exclude_planetary: bool,
    #[serde(default)] pub exclude_permit: bool,
    #[serde(default)] pub page: u32,
    #[serde(default, skip_serializing_if = "String::is_empty")] pub module_id: String,
}
// Only bundled regular modules can form outfitting queries. FDevIDs supplies
// Spansh's display name; the returned ed_symbol proves the exact variant.
fn outfitting_module(q: &NearbySearch) -> Result<(String, String, String, String, String)> {
    static CATALOG: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    let catalog = CATALOG.get_or_init(|| serde_json::from_str(include_str!("../../data/catalog.json")).expect("Bundled catalog"));
    let module = catalog["modules"].as_array().and_then(|a| a.iter().find(|m| m["id"].as_str() == Some(&q.module_id))).ok_or("Unknown catalog module")?;
    if module.get("preEngineered").is_some() { return Err("Pre-engineered rewards are not verified station outfitting stock".into()); }
    let id = module["edID"].as_u64().ok_or("No verified outfitting identity for this module")?.to_string();
    for line in include_str!("../../data/outfitting.csv").lines().skip(1) {
        if !line.starts_with(&format!("{id},")) { continue; }
        let mut fields = Vec::new(); let mut field = String::new(); let mut quoted = false;
        let mut chars = line.chars().peekable();
        while let Some(c) = chars.next() {
            match c {
                '"' if quoted && chars.peek() == Some(&'"') => { field.push('"'); chars.next(); }
                '"' => quoted = !quoted,
                ',' if !quoted => fields.push(std::mem::take(&mut field)),
                _ => field.push(c),
            }
        }
        fields.push(field);
        if fields.len() >= 9 && fields[1].eq_ignore_ascii_case(module["symbol"].as_str().unwrap_or("")) && fields[2] != "mercgear" {
            return Ok((fields[1].clone(), fields[3].clone(), fields[7].clone(), fields[8].clone(), fields[2].clone()));
        }
    }
    Err("No verified outfitting identity for this module".into())
}
pub fn spansh_payload(q: &NearbySearch) -> Result<(&'static str, Value)> {
    if matches!(q.kind.as_str(), "hge" | "hotspots" | "markets" | "rings" | "raw" | "planetary") {
        if ![100,250,500,1000,5000].contains(&q.radius) { return Err("Choose a radius of 100, 250, 500, 1,000 or 5,000 LY".into()); }
    } else { radius(Some(q.radius))?; }
    if q.system.trim().is_empty() || [q.system.len(), q.category.len(), q.state.len(), q.mineral.len(), q.module_id.len()].iter().any(|n| *n > 200) || q.allegiances.len() > 4 || q.page > 19 {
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
                "Raw" => vec!["Raw"], "Manufactured" => vec!["Manufactured"], "Encoded" => vec!["Encoded"],
                _ => return Err("Unknown trader category".into()),
            };
            filters["material_trader"] = json!({"value":categories});
            "stations"
        }
        "hge" => {
            let (states, allegiances) = hge_conditions(q)?;
            filters["minor_faction_presences"] = json!([{"state":{"value":states},"allegiance":{"value":allegiances}}]);
            if q.exclude_permit { filters["needs_permit"] = json!({"value":false}); }
            "systems"
        }
        "systems" => {
            if !q.state.is_empty() && q.state != "All" {
                if !["None","Boom","Bust","Outbreak","War","Civil War","Civil Unrest","Election","Expansion","Famine","Investment","Retreat","Lockdown","Civil Liberty","Infrastructure Failure","Drought","Blight","Public Holiday","Pirate Attack","Terrorist Attack","Natural Disaster"].contains(&q.state.as_str()) {
                    return Err("Unsupported faction state".into());
                }
            }
            if q.allegiances.iter().any(|s| !["Federation","Empire","Alliance","Independent"].contains(&s.as_str())) {
                return Err("Unsupported faction allegiance".into());
            }
            let mut faction = json!({});
            if !q.state.is_empty() && q.state != "All" { faction["state"] = json!({"value":[q.state]}); }
            if !q.allegiances.is_empty() { faction["allegiance"] = json!({"value":q.allegiances}); }
            if faction.as_object().is_some_and(|m| !m.is_empty()) { filters["minor_faction_presences"] = json!([faction]); }
            if q.exclude_permit { filters["needs_permit"] = json!({"value":false}); }
            "systems"
        }
        "hotspots" | "markets" => {
            let resource = mining_resource(&q.mineral)?;
            if q.kind == "hotspots" {
                if resource["hotspot"] != true { return Err("No indexed ring hotspot for this commodity; use ring candidates".into()); }
                filters["ring_signals"] = json!([{"name":q.mineral,"count":[1,100],"comparison":"<=>"}]);
                "bodies"
            } else {
                filters["marketplace"] = json!([{"commodity":{"value":[q.mineral]},"demand":{"comparison":"<=>","value":[1,1_000_000_000]},"sell_price":{"comparison":"<=>","value":[1,1_000_000_000]}}]);
                "stations"
            }
        }
        "rings" => {
            let resource = mining_resource(&q.mineral)?;
            let types = resource["rings"].as_array().filter(|r| !r.is_empty()).ok_or("No verified ring-type reference for this resource")?;
            // Ring composition identifies candidates, never a material observation.
            filters["rings"] = json!([{"type":types}]);
            "bodies"
        }
        "raw" => {
            let resource = mining_catalog()["raw"].as_array().unwrap().iter().find(|r| r["name"] == q.mineral).ok_or("Choose a catalog raw material")?;
            if resource["indexed"] != true { return Err("This material has no indexed planetary composition search".into()); }
            filters["is_landable"] = json!({"value":true});
            filters["materials"] = json!([{"name":q.mineral,"percent":[0.001,100],"comparison":"<=>"}]);
            "bodies"
        }
        "planetary" => {
            filters["is_landable"] = json!({"value":true});
            filters["signals"] = json!([{"name":"Planetary Mining Location","count":[1,100],"comparison":"<=>"}]);
            "bodies"
        }
        _ => return Err("Unsupported Spansh query".into()),
    };
    if endpoint == "stations" {
        if q.large_pad { filters["has_large_pad"] = json!({"value":true}); }
        if q.exclude_planetary { filters["is_planetary"] = json!({"value":false}); }
    }
    Ok((endpoint, json!({"filters":filters,"reference_system":q.system.trim(),"sort":[{"distance":{"direction":"asc"}}],"size":50,"page":q.page})))
}
fn mining_catalog() -> &'static Value {
    static CATALOG: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    CATALOG.get_or_init(|| serde_json::from_str(include_str!("../../data/mining.json")).expect("Bundled mining catalog"))
}
fn mining_resource(name: &str) -> Result<&'static Value> {
    mining_catalog()["commodities"].as_array().unwrap().iter().find(|r| r["name"] == name)
        .ok_or_else(|| "Choose a supported mining resource".into())
}
fn hge_conditions(q: &NearbySearch) -> Result<(Vec<String>, Vec<String>)> {
    static RULES: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    let rules = RULES.get_or_init(|| serde_json::from_str(include_str!("../../data/hge-rules.json")).expect("Bundled HGE rules"));
    let rule = rules.as_array().and_then(|a| a.iter().find(|r| r["material"].as_str() == Some(q.mineral.as_str())))
        .ok_or("Choose a supported HGE material")?;
    let mut states = rule["states"].as_array().unwrap().iter().filter_map(|s| s.as_str().map(str::to_owned)).collect::<Vec<_>>();
    let allegiances = rule["allegiances"].as_array().unwrap().iter().filter_map(|s| s.as_str().map(str::to_owned)).collect::<Vec<_>>();
    if !q.state.is_empty() && q.state != "All" {
        if !states.contains(&q.state) { return Err("State does not match this HGE rule".into()); }
        states = vec![q.state.clone()];
    }
    Ok((states, allegiances))
}
fn hge_match(row: &Value, states: &[String], allegiances: &[String]) -> bool {
    row["minor_faction_presences"].as_array().is_some_and(|factions| factions.iter().any(|f|
        f["allegiance"].as_str().is_some_and(|a| allegiances.iter().any(|x| x == a)) &&
        (f["state"].as_str().is_some_and(|s| states.iter().any(|x| x == s)) ||
         f["active_states"].as_array().is_some_and(|a| a.iter().any(|s| s.as_str().is_some_and(|s| states.iter().any(|x| x == s)))))
    ))
}

pub fn normalize_spansh(q: &NearbySearch, data: Value) -> Result<Value> {
    let rows = data["results"].as_array().ok_or("Spansh returned no recognized search results")?;
    if rows.len() > 50 || data["count"].as_u64().is_none() || rows.iter().any(|r| !r["name"].is_string() || r["distance"].as_f64().is_none_or(|d| !(0.0..=q.radius as f64).contains(&d))) {
        return Err("Unrecognized Spansh response; no observations inferred".into());
    }
    let outfitting = if q.kind == "outfitting" { Some(outfitting_module(q)?) } else { None };
    let hge = if q.kind == "hge" { Some(hge_conditions(q)?) } else { None };
    if hge.is_some() && rows.windows(2).any(|w| w[0]["distance"].as_f64() > w[1]["distance"].as_f64()) {
        return Err("Unsorted HGE results; nearest candidate cannot be established".into());
    }
    if outfitting.is_some() && (rows.windows(2).any(|w| w[0]["distance"].as_f64() > w[1]["distance"].as_f64()) || rows.iter().any(|r| r["system_name"].as_str().is_none_or(|s| s.trim().is_empty()) || !r["modules"].is_array())) {
        return Err("Unrecognized outfitting response; nearest seller cannot be established".into());
    }
    let fields = ["id","id64","name","system_name","system_id64","distance","distance_to_arrival","material_trader","type","large_pads","medium_pads","is_planetary","updated_at","market_updated_at","outfitting_updated_at","needs_permit","population","allegiance","security","primary_economy","state","controlling_minor_faction","controlling_minor_faction_state","minor_faction_presences","rings","signals_updated_at","signals","materials","is_landable","gravity","subtype","volcanism_type","reserve_level"];
    let results: Vec<Value> = rows.iter().filter_map(|r| {
        if q.kind == "pristine" && (r["system_name"].as_str().is_none_or(|s| !s.eq_ignore_ascii_case(q.system.trim())) || r["distance"].as_f64().is_none_or(|d| d.abs() > 0.000001) || r["reserve_level"] != "Pristine") { return None; }
        if matches!(q.kind.as_str(), "hotspots" | "rings" | "raw" | "planetary") && r["system_name"].as_str().is_none_or(|s| s.trim().is_empty()) { return None; }
        if q.kind == "hotspots" && !r["rings"].as_array().is_some_and(|rings| rings.iter().any(|ring| ring["name"].as_str().is_some_and(|s| !s.trim().is_empty()) && ring["signals"].as_array().is_some_and(|signals| signals.iter().any(|s| s["name"] == q.mineral && s["count"].as_u64().is_some_and(|n| n > 0))))) { return None; }
        if q.kind == "raw" && (r["is_landable"] != true || !r["materials"].as_array().is_some_and(|a| a.iter().any(|m| m["name"] == q.mineral && m["share"].as_f64().is_some_and(|p| p > 0.0 && p <= 100.0)))) { return None; }
        if q.kind == "planetary" && (r["is_landable"] != true || !r["signals"].as_array().is_some_and(|a| a.iter().any(|s| s["name"] == "Planetary Mining Location" && s["count"].as_u64().is_some_and(|n| n > 0)))) { return None; }
        if q.kind == "rings" && !r["rings"].as_array().is_some_and(|a| a.iter().any(|ring| mining_resource(&q.mineral).ok().is_some_and(|m| m["rings"].as_array().unwrap().contains(&ring["type"])))) { return None; }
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
        if q.kind == "markets" {
            row.insert("market".into(), json!(r["market"].as_array().map(|a| a.iter().filter(|m| m["commodity"] == q.mineral).cloned().collect::<Vec<_>>()).unwrap_or_default()));
        }
        Some(Value::Object(row))
    }).collect();
    Ok(json!({"results":results,"count":data["count"],"reference":data["reference"],"page":q.page,"page_size":50,"scanned":rows.len()}))
}

pub async fn spansh(q: &NearbySearch) -> Result<ProviderResult> {
    let (kind, payload) = spansh_payload(q)?;
    let url = format!("https://spansh.co.uk/api/{kind}/search");
    let client = reqwest::Client::builder().timeout(std::time::Duration::from_secs(25))
        .user_agent("FrameShiftCommand/0.1 (read-only desktop companion)").build().map_err(|e|e.to_string())?;
    let mut response = client.post(&url).json(&payload).send().await
        .map_err(|_|"Spansh could not be reached; local journal records remain available")?
        .error_for_status().map_err(|e|format!("Spansh unavailable: {}", e.status().map(|s|s.to_string()).unwrap_or_default()))?;
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_|"Incomplete Spansh response")? {
        if bytes.len() + chunk.len() > 8_000_000 { return Err("Spansh response exceeds size limit".into()); }
        bytes.extend_from_slice(&chunk);
    }
    let data: Value = serde_json::from_slice(&bytes).map_err(|_|"Invalid Spansh response")?;
    let data = normalize_spansh(q, data)?;
    Ok(ProviderResult { provider:"Spansh".into(),retrieved_at:Utc::now().to_rfc3339(),expires_at:(Utc::now()+Duration::minutes(if q.kind == "markets" || q.kind == "outfitting" {15} else {60})).to_rfc3339(),classification:"COMMUNITY_REPORTED".into(),source_id:url,data,warning:Some("Community reports can be incomplete. Observation dates belong to source records; retrieval does not establish current availability.".into()) })
}

#[derive(Clone, Serialize, Deserialize, Debug)]
pub struct ProviderResult {
    pub provider: String,
    pub retrieved_at: String,
    pub expires_at: String,
    pub classification: String,
    pub source_id: String,
    pub data: Value,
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
    if !(1..=100).contains(&radius) { return Err("Choose a radius from 1 to 100 LY".into()); }
    Ok(radius)
}
pub async fn edsm(kind: &str, system: &str, search_radius: u32) -> Result<ProviderResult> {
    if system.trim().is_empty() || system.len() > 200 {
        return Err("Enter a valid system name".into());
    }
    let url = endpoint(kind)?;
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .user_agent("FrameShiftCommand/0.1 (read-only desktop companion)")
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
    let response = client
        .get(url)
        .query(&params)
        .send()
        .await
        .map_err(|_| {
            "EDSM could not be reached. Local journal data remains available.".to_string()
        })?
        .error_for_status()
        .map_err(|e| {
            format!(
                "EDSM unavailable: {}",
                e.status().map(|s| s.to_string()).unwrap_or_default()
            )
        })?;
    let data = response
        .json::<Value>()
        .await
        .map_err(|_| "Invalid EDSM response".to_string())?;
    validate(kind, &data)?;
    let source_id = response_source(kind, system, search_radius)?;
    Ok(ProviderResult {provider:"EDSM".into(),retrieved_at:Utc::now().to_rfc3339(),expires_at:(Utc::now()+Duration::hours(6)).to_rfc3339(),classification:"COMMUNITY_REPORTED".into(),source_id,data,warning:Some("Community observations may be incomplete or stale; retrieval time is not observation time.".into())})
}
fn response_source(kind: &str, system: &str, radius: u32) -> Result<String> {
    let mut url = reqwest::Url::parse(endpoint(kind)?).map_err(|e|e.to_string())?;
    url.query_pairs_mut().append_pair("systemName", system);
    if kind == "nearby" { url.query_pairs_mut().append_pair("radius", &radius.to_string()); }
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
        assert!(response_source("nearby", "Sol & Test", 100).unwrap().contains("radius=100"));
    }
    fn search(kind: &str) -> NearbySearch {
        serde_json::from_value(json!({"kind":kind,"system":"Sol","radius":100})).unwrap()
    }
    #[test]
    fn hotspot_reports_require_a_real_matching_ring_signal_and_system() {
        let mut q = search("hotspots"); q.mineral = "Platinum".into();
        let valid = json!({"name":"Sol 1","system_name":"Sol","distance":0,"reserve_level":"Pristine","rings":[{"name":"Sol 1 A Ring","type":"Metallic","signals":[{"name":"Platinum","count":2}]}]});
        let mut composition = valid.clone(); composition["rings"][0]["signals"] = json!([]);
        let mut wrong = valid.clone(); wrong["rings"][0]["signals"][0]["name"] = json!("Painite");
        let mut invalid = valid.clone(); invalid["rings"][0]["signals"][0]["count"] = json!("2");
        let mut missing = valid.clone(); missing["system_name"] = json!("");
        let normalized = normalize_spansh(&q,json!({"count":5,"results":[valid,composition,wrong,invalid,missing]})).unwrap();
        assert_eq!(normalized["results"].as_array().unwrap().len(),1);
        assert_eq!(normalized["results"][0]["reserve_level"],"Pristine");
    }
    #[test]
    fn pristine_arrivals_require_the_exact_system_and_reserves() {
        let q = search("pristine");
        let (endpoint, payload) = spansh_payload(&q).unwrap();
        assert_eq!(endpoint, "bodies");
        assert_eq!(payload["filters"]["system_name"]["value"], json!(["Sol"]));
        assert_eq!(payload["filters"]["distance"]["max"], 1);
        assert_eq!(payload["filters"]["reserve_level"]["value"], json!(["Pristine"]));
        let mapped = json!({"name":"Sol 1","system_name":"Sol","distance":0,"reserve_level":"Pristine","rings":[{"name":"Sol 1 A Ring","signals":[{"name":"Platinum","count":2}]}]});
        let mut neighbor = mapped.clone(); neighbor["system_name"] = json!("Other");
        let mut distant = mapped.clone(); distant["distance"] = json!(0.2);
        let mut major = mapped.clone(); major["reserve_level"] = json!("Major");
        let normalized = normalize_spansh(&q, json!({"count":4,"results":[mapped.clone(),neighbor,distant,major]})).unwrap();
        assert_eq!(normalized["results"], json!([mapped]));
    }
    #[test]
    fn spansh_queries_are_bounded_and_keep_faction_filters_together() {
        let mut q = search("systems"); q.state = "Outbreak".into(); q.allegiances = vec!["Independent".into()];
        let (endpoint, body) = spansh_payload(&q).unwrap();
        assert_eq!(endpoint,"systems");
        assert_eq!(body["filters"]["distance"], json!({"min":0,"max":100}));
        assert_eq!(body["filters"]["minor_faction_presences"][0]["state"]["value"][0],"Outbreak");
        assert_eq!(body["filters"]["minor_faction_presences"][0]["allegiance"]["value"][0],"Independent");
        assert!(spansh_payload(&search("https://attacker.test")).is_err());
        q.radius = 101; assert!(spansh_payload(&q).is_err());
        q.radius = 100; q.page = 20; assert!(spansh_payload(&q).is_err());
        assert!(serde_json::from_value::<NearbySearch>(json!({"kind":"systems","system":"Sol","radius":100,"url":"x"})).is_err());
    }
    #[test]
    fn extended_hge_queries_use_canonical_combined_states_and_validate_nearest_matches() {
        let mut q = search("hge"); q.radius = 5000; q.mineral = "Military Supercapacitors".into(); q.exclude_permit = true;
        let (_, payload) = spansh_payload(&q).unwrap();
        assert_eq!(payload["filters"]["minor_faction_presences"][0]["state"]["value"], json!(["War","Civil War"]));
        let wrong = json!({"name":"Wrong","distance":1,"needs_permit":false,"minor_faction_presences":[{"state":"War","allegiance":"Empire"},{"state":"Boom","allegiance":"Independent"}]});
        let right = json!({"name":"Right","distance":200,"needs_permit":false,"minor_faction_presences":[{"state":"Civil War","allegiance":"Independent"}]});
        let result = normalize_spansh(&q,json!({"count":2,"results":[wrong.clone(),right.clone()]})).unwrap();
        assert_eq!(result["results"][0]["name"], "Right");
        assert!(normalize_spansh(&q,json!({"count":2,"results":[right,wrong]})).is_err());
        q.radius = 5001; assert!(spansh_payload(&q).is_err());
        q.radius = 5000; q.mineral = "Selenium".into(); assert!(spansh_payload(&q).is_err());
        q = search("traders"); q.radius = 101; assert!(spansh_payload(&q).is_err());
        for kind in ["hotspots", "markets"] {
            let mut mining = search(kind); mining.mineral = "Platinum".into();
            for range in [100,250,500,1000,5000] { mining.radius = range; assert!(spansh_payload(&mining).is_ok()); }
            mining.radius = 5001; assert!(spansh_payload(&mining).is_err());
            mining.radius = 300; assert!(spansh_payload(&mining).is_err());
        }
    }
    #[test]
    fn mining_queries_keep_ring_candidates_surface_shares_and_mapped_sites_distinct() {
        let mut q = search("markets"); q.mineral = "Iridium".into(); q.radius = 1000;
        assert_eq!(spansh_payload(&q).unwrap().0, "stations");
        q.kind = "hotspots".into(); assert!(spansh_payload(&q).is_err());
        q.mineral = "Tritium".into(); assert_eq!(spansh_payload(&q).unwrap().0, "bodies");
        q.kind = "rings".into(); q.mineral = "Gold".into();
        let (_, payload) = spansh_payload(&q).unwrap();
        assert!(payload["filters"]["rings"].is_array());
        assert_eq!(payload["filters"]["rings"][0]["type"], json!(["Metallic","Metal Rich"]));
        q.kind = "raw".into(); q.mineral = "Selenium".into();
        let (_, payload) = spansh_payload(&q).unwrap();
        assert_eq!(payload["filters"]["is_landable"]["value"], true);
        let good = json!({"name":"A","system_name":"Sol","distance":1,"is_landable":true,"materials":[{"name":"Selenium","share":2.4}],"updated_at":"2026-10-01"});
        let bad = json!({"name":"B","system_name":"Sol","distance":2,"is_landable":false,"materials":[{"name":"Selenium","share":2.4}]});
        let rows = normalize_spansh(&q,json!({"count":2,"results":[good.clone(),bad]})).unwrap();
        assert_eq!(rows["results"].as_array().unwrap().len(), 1);
        assert_eq!(rows["results"][0]["materials"][0]["share"], 2.4);
        q.mineral = "Lead".into(); assert!(spansh_payload(&q).is_err());
        q.kind = "planetary".into(); q.mineral = "".into();
        let site = json!({"name":"C","system_name":"Sol","distance":3,"is_landable":true,"signals":[{"name":"Planetary Mining Location","count":4}],"signals_updated_at":"2026-10-12"});
        let rows = normalize_spansh(&q,json!({"count":2,"results":[good,site]})).unwrap();
        assert_eq!(rows["results"].as_array().unwrap().len(), 1);
        assert_eq!(rows["results"][0]["signals"][0]["count"], 4);
        assert!(rows["results"][0].get("market").is_none());
    }
    #[test]
    fn spansh_normalization_excludes_unrelated_market_rows_and_unknown_schemas() {
        let mut q = search("markets"); q.mineral = "Platinum".into();
        let raw = json!({"count":1,"results":[{"name":"A","distance":0,"market":[{"commodity":"Platinum","sell_price":100},{"commodity":"Gold","sell_price":200}],"modules":[1,2,3]}]});
        let output = normalize_spansh(&q,raw).unwrap();
        assert_eq!(output["results"][0]["market"].as_array().unwrap().len(),1);
        assert!(output["results"][0].get("modules").is_none());
        assert!(normalize_spansh(&q,json!({"job":"pending"})).is_err());
        assert!(normalize_spansh(&q,json!({"count":1,"results":[{"name":"Outside","distance":100.1}]})).is_err());
        assert!(normalize_spansh(&q,json!({"count":1,"results":[{"name":"Invalid","distance":-1}]})).is_err());
    }
    fn outfitting_search() -> NearbySearch {
        let mut q = search("outfitting");
        let catalog: Value = serde_json::from_str(include_str!("../../data/catalog.json")).unwrap();
        q.module_id = catalog["modules"].as_array().unwrap().iter().find(|m| m["edID"] == 128064122).unwrap()["id"].as_str().unwrap().into();
        q
    }
    #[test]
    fn outfitting_uses_trusted_identity_and_combined_type_size_rating() {
        let mut q = outfitting_search(); q.large_pad = true;
        let (endpoint, body) = spansh_payload(&q).unwrap();
        assert_eq!(endpoint, "stations");
        assert_eq!(body["filters"]["modules"], json!([{"name":{"value":["Frame Shift Drive"]},"class":{"value":["5"]},"rating":{"value":["A"]}}]));
        assert_eq!(body["filters"]["has_large_pad"]["value"], true);
        q.module_id = "standard:fsd:5O:int_hyperdrive_size5_class5".into();
        assert!(spansh_payload(&q).unwrap_err().contains("Pre-engineered"));
        q.module_id = "https://attacker.test".into(); assert!(spansh_payload(&q).is_err());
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
        assert_eq!(normalized["results"][0]["outfitting_updated_at"], "2026-10-01T00:00:00Z");
        assert_eq!(normalized["results"][0]["module"]["price"], 5103950);
        assert!(normalized["results"][0].get("modules").is_none());
        assert!(normalized["results"][0].get("private").is_none());
        assert_eq!(normalized["count"], 2); assert_eq!(normalized["scanned"], 2);
    }
    #[test]
    fn outfitting_rejects_unknown_or_unsorted_responses_and_reward_collisions() {
        let q = outfitting_search();
        for raw in [json!({"count":1,"results":[{"name":"Unknown","distance":0}]}), json!({"count":2,"results":[{"name":"A","system_name":"A","distance":10,"modules":[]},{"name":"B","system_name":"B","distance":1,"modules":[]}]})] {
            assert!(normalize_spansh(&q, raw).is_err());
        }
        for (size, rating, category) in [(6,"A","standard"),(5,"B","standard"),(5,"A","mercgear")] {
            let raw = json!({"count":1,"results":[{"name":"False match","system_name":"Sol","distance":0,"modules":[{"ed_symbol":"Int_Hyperdrive_Size5_Class5","class":size,"rating":rating,"category":category}]}]});
            assert!(normalize_spansh(&q, raw).unwrap()["results"].as_array().unwrap().is_empty());
        }
    }
}
