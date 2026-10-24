use crate::state::Commander;
use serde_json::{json, Value};
use std::{collections::HashMap, sync::OnceLock};

fn norm(s: &str) -> String { s.to_ascii_lowercase().chars().filter(char::is_ascii_alphanumeric).collect() }
fn reference() -> &'static (Value, HashMap<String,Value>) {
    static DATA: OnceLock<(Value,HashMap<String,Value>)> = OnceLock::new();
    DATA.get_or_init(|| {
        let rules=serde_json::from_str(include_str!("../../data/exobiology-rules.json")).unwrap();
        let facts:Value=serde_json::from_str(include_str!("../../data/exobiology-reference.json")).unwrap();
        let species=facts["species"].as_array().unwrap().iter().map(|s|(s["id"].as_str().unwrap().to_string(),s.clone())).collect();
        (rules,species)
    })
}
pub fn environment(body:&Value) -> Vec<Value> {
    if body["Landable"] != true || !norm(body["Atmosphere"].as_str().unwrap_or("")).starts_with("thin") || !body["PlanetClass"].is_string() { return vec![]; }
    let (table,facts)=reference();
    table["rules"].as_array().unwrap().iter().filter_map(|rule| {
        let id=rule["species"].as_str()?; let s=facts.get(id)?;
        let atmosphere=norm(body["AtmosphereType"].as_str().unwrap_or(""));
        if !rule["atmospheres"].as_array()?.iter().any(|a| norm(a.as_str().unwrap_or(""))==atmosphere) { return None; }
        if rule["bodies"].as_array().is_some_and(|list| !list.iter().any(|b| norm(b.as_str().unwrap_or(""))==norm(body["PlanetClass"].as_str().unwrap_or("")))) { return None; }
        for (condition,field,scale,greater) in [("gravityLt","SurfaceGravity",9.80665,false),
            ("temperatureGt","SurfaceTemperature",1.0,true),("temperatureLt","SurfaceTemperature",1.0,false),
            ("arrivalGt","DistanceFromArrivalLS",1.0,true)] {
            if let Some(limit)=rule[condition].as_f64() {
                let observed=body[field].as_f64()? / scale;
                if !observed.is_finite() || if greater {observed<=limit} else {observed>=limit} { return None; }
            }
        }
        if body["signals"].as_array().is_some_and(|list|list.iter().any(|r|
            norm(r["Type"].as_str().unwrap_or("")).contains("biological") && r["Count"]==0)) { return None; }
        let genera=body["genuses"].as_array();
        let supported=genera.is_some_and(|g|g.iter().any(|r|norm(r["Genus"].as_str().unwrap_or("")).contains(&norm(s["genus"].as_str().unwrap_or("")))));
        if genera.is_some_and(|g|!g.is_empty()) && !supported { return None; }
        Some(json!({"species_id":id,"species":s["name"],"genus":s["genus"],"value":s["value"],
            "supported":supported,"model":table["version"],"source":table["source"]}))
    }).collect()
}
pub fn opportunity(c:&Commander,event:&Value) -> Option<Value> {
    if !["Scan","SAAScanComplete","SAASignalsFound","FSSBodySignals","ScanOrganic"].contains(&event["event"].as_str()?) { return None; }
    let id=event.get("BodyID").or_else(||event.get("Body"))?.as_u64()?;
    let system=event.get("SystemAddress").and_then(Value::as_u64).map(|v|v.to_string()).unwrap_or(c.explorer.current_system.clone());
    let body=c.surface_bodies.values().find(|b|b["BodyID"].as_u64()==Some(id) &&
        b["explorer_system_key"].as_str()==Some(system.as_str()))?;
    let records:Vec<_>=c.explorer.organics.values().filter(|r|r["body_id"].as_u64()==Some(id) && r["system_key"]==system).collect();
    let mut candidates:Vec<Value>=records.iter().filter(|r|r["complete"]!=true).filter_map(|r| {
        let raw=r["Species"].as_str()?;
        let species_id=raw.trim_start_matches('$').to_ascii_lowercase().replace("codex_ent_","").replace("_name;","");
        let (_,facts)=reference(); let s=facts.get(&species_id)?;
        Some(json!({"species_id":species_id,"species":s["name"],"value":s["value"],"confirmed":true}))
    }).collect();
    for candidate in environment(body) {
        if records.iter().any(|r|norm(r["Genus"].as_str().unwrap_or("")).contains(&norm(candidate["genus"].as_str().unwrap_or("")))) { continue; }
        candidates.push(candidate);
    }
    candidates.sort_by(|a,b| b["confirmed"].as_bool().unwrap_or(false).cmp(&a["confirmed"].as_bool().unwrap_or(false))
        .then(b["supported"].as_bool().unwrap_or(false).cmp(&a["supported"].as_bool().unwrap_or(false)))
        .then(b["value"].as_u64().cmp(&a["value"].as_u64())));
    let mut candidate=candidates.into_iter().next()?;
    let confirmed=candidate["confirmed"]==true;
    candidate["body"]=body["body"].clone();
    candidate["signature"]=json!(format!("{system}:{id}:{}:{}",candidate["species_id"].as_str()?,if confirmed {"confirmed"} else {"predicted"}));
    candidate["confirmed"]=json!(confirmed);
    Some(candidate)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn documented_conditions_are_conservative_and_genus_does_not_identify_species() {
        let mut body=json!({"Landable":true,"PlanetClass":"High metal content body","Atmosphere":"Thin carbon dioxide atmosphere",
            "AtmosphereType":"CarbonDioxide","SurfaceTemperature":180,"SurfaceGravity":2,
            "genuses":[{"Genus":"$Codex_Ent_Stratum_Genus_Name;"}]});
        let rows=environment(&body); assert_eq!(rows.len(),1); assert_eq!(rows[0]["species_id"],"stratum_07");
        assert_eq!(rows[0]["supported"],true); assert_ne!(rows[0]["confirmed"],true);
        body["SurfaceTemperature"]=json!(165); assert!(environment(&body).is_empty());
        body["SurfaceTemperature"]=Value::Null; assert!(environment(&body).is_empty());
        body["SurfaceTemperature"]=json!(180);body["genuses"]=json!([{"Genus":"$Codex_Ent_Osseus_Genus_Name;"}]);
        assert!(environment(&body).is_empty());
    }
}
