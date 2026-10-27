use crate::state::Commander;
use crate::exobiology_context;
use serde_json::{json, Value};
use std::{collections::{HashMap, HashSet}, sync::OnceLock};

fn norm(s: &str) -> String { s.to_ascii_lowercase().chars().filter(char::is_ascii_alphanumeric).collect() }
fn signals(body:&Value) -> Option<u64> {
    let rows:Vec<_>=body["signals"].as_array()?.iter().filter(|r|norm(r["Type"].as_str().unwrap_or("")).contains("biological")).collect();
    if rows.is_empty() {return None;}
    rows.into_iter().try_fold(0u64,|total,r|total.checked_add(r["Count"].as_u64()?))
}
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
    environment_with_context(body,&[])
}
pub fn environment_with_context(body:&Value, context:&[&Value]) -> Vec<Value> {
    environment_with_system(body, context, &Value::Null)
}
fn governing_stars<'a>(body:&'a Value, context:&[&'a Value]) -> Vec<&'a Value> {
    let mut stars=vec![]; let mut visited=HashSet::new(); let mut queue=vec![(body,0)]; let mut declared=false;
    while let Some((row,depth))=queue.pop() {
        if depth>32 {continue;}
        for parent in row["Parents"].as_array().into_iter().flatten() {
            for (kind,id) in parent.as_object().into_iter().flatten() {
                if kind=="Star" {declared=true;}
                if !["Star","Planet","Null"].contains(&kind.as_str()) {continue;}
                let Some(id)=id.as_u64() else {continue;};
                if !visited.insert(id) {continue;}
                if let Some(record)=context.iter().find(|r|r["BodyID"].as_u64()==Some(id)) {
                    if kind=="Star" && record["StarType"].is_string() {stars.push(*record);}
                    else {queue.push((*record,depth+1));}
                }
            }
        }
    }
    if stars.is_empty() && !declared {context.iter().copied().filter(|r|r["StarType"].is_string()).collect()} else {stars}
}
pub fn environment_with_system(body:&Value, context:&[&Value], coords:&Value) -> Vec<Value> {
    if body["Landable"] != true || !norm(body["Atmosphere"].as_str().unwrap_or("")).starts_with("thin") || !body["PlanetClass"].is_string() { return vec![]; }
    let (table,facts)=reference();
    let stars=governing_stars(body,context);
    let mut seen=HashSet::new();
    table["rules"].as_array().unwrap().iter().filter_map(|rule| {
        let id=rule["species"].as_str()?; let s=facts.get(id)?;
        if seen.contains(id) {return None;}
        let atmosphere=norm(body["AtmosphereType"].as_str().unwrap_or(""));
        if atmosphere.is_empty() || !rule["atmospheres"].as_array()?.iter().any(|a| a=="*" || norm(a.as_str().unwrap_or(""))==atmosphere) { return None; }
        if rule["bodies"].as_array().is_some_and(|list| !list.iter().any(|b| norm(b.as_str().unwrap_or(""))==norm(body["PlanetClass"].as_str().unwrap_or("")))) { return None; }
        if rule["volcanismAny"].as_array().is_some_and(|list|!list.iter().any(|v|norm(body["Volcanism"].as_str().unwrap_or("")).contains(&norm(v.as_str().unwrap_or(""))))) { return None; }
        if let Some(types)=rule["starTypes"].as_array() {
            if !stars.iter().any(|star|types.contains(&star["StarType"]) &&
                rule["starLuminosities"].as_array().is_none_or(|list|list.iter().any(|l|norm(l.as_str().unwrap_or(""))==norm(star["Luminosity"].as_str().unwrap_or(""))))) {return None;}
        }
        for (condition,field,scale,greater) in [("gravityLt","SurfaceGravity",9.80665,false),
            ("temperatureGt","SurfaceTemperature",1.0,true),("temperatureLt","SurfaceTemperature",1.0,false),
            ("arrivalGt","DistanceFromArrivalLS",1.0,true)] {
            if condition.starts_with("temperature") && exobiology_context::rule(id)["temperatureAdvisory"]==true {continue;}
            if let Some(limit)=rule[condition].as_f64() {
                let observed=body[field].as_f64()? / scale;
                if !observed.is_finite() || if greater {observed<=limit} else {observed>=limit} { return None; }
            }
        }
        let mut missing=exobiology_context::evaluate(id,body,&stars,coords)?;
        if exobiology_context::rule(id)["temperatureAdvisory"]==true {
            let t=body["SurfaceTemperature"].as_f64();
            if t.is_none() || rule["temperatureGt"].as_f64().is_some_and(|v|t.is_none_or(|t|t<=v)) || rule["temperatureLt"].as_f64().is_some_and(|v|t.is_none_or(|t|t>=v)) {
                if !missing.is_empty() {return None;}
                missing.push("Outside published temperature band; tentative OD-style possibility".into());
            }
        }
        if signals(body)==Some(0) {return None;}
        let genera=body["genuses"].as_array();
        let supported=genera.is_some_and(|g|g.iter().any(|r|norm(r["Genus"].as_str().unwrap_or("")).contains(&norm(s["genus"].as_str().unwrap_or("")))));
        if genera.is_some_and(|g|!g.is_empty()) && !supported { return None; }
        seen.insert(id.to_string());
        Some(json!({"species_id":id,"species":s["name"],"genus":s["genus"],"value":s["value"],
            "supported":supported && missing.is_empty(),"tentative":!missing.is_empty(),"missing_context":missing,
            "model":format!("{}+{}",table["version"].as_str().unwrap(),exobiology_context::version()),"source":table["source"]}))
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
    let context:Vec<_>=c.surface_bodies.values().filter(|b|b["explorer_system_key"].as_str()==Some(system.as_str())).collect();
    let observed_species:HashSet<_>=records.iter().filter_map(|r|r["Species"].as_str()).collect();
    let signals=signals(body);
    let coords=c.explorer.systems.get(&system).map(|s|&s["coords"]).unwrap_or(&Value::Null);
    for candidate in environment_with_system(body,&context,coords) {
        if signals.is_some_and(|count|observed_species.len()>=count as usize) {continue;}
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
    fn shared_documented_cases_match_the_frontend_species_ids() {
        let cases:Value=serde_json::from_str(include_str!("../../fixtures/exobiology-prediction-cases.json")).unwrap();
        for case in cases.as_array().unwrap() {
            let context:Vec<_>=case["context"].as_array().into_iter().flatten().collect();
            let rows=environment_with_system(&case["body"],&context,&case["coords"]);
            let mut actual:Vec<_>=rows.iter().map(|r|r["species_id"].as_str().unwrap()).collect();
            actual.sort();
            let expected:Vec<_>=case["expected"].as_array().unwrap().iter().map(|r|r.as_str().unwrap()).collect();
            assert_eq!(actual,expected,"{}",case["name"]);
        }
    }
    #[test]
    fn documented_conditions_are_conservative_and_genus_does_not_identify_species() {
        let mut body=json!({"Landable":true,"PlanetClass":"High metal content body","Atmosphere":"Thin carbon dioxide atmosphere",
            "AtmosphereType":"CarbonDioxide","SurfaceTemperature":180,"SurfaceGravity":2,
            "genuses":[{"Genus":"$Codex_Ent_Stratum_Genus_Name;"}]});
        let rows=environment(&body); assert_eq!(rows.len(),1); assert_eq!(rows[0]["species_id"],"stratum_07");
        assert_eq!(rows[0]["tentative"],true); assert_ne!(rows[0]["confirmed"],true);
        let star=json!({"BodyID":0,"StarType":"F"});
        assert_eq!(environment_with_context(&body,&[&star])[0]["supported"],true);
        body["SurfaceTemperature"]=json!(165); assert!(environment(&body).is_empty());
        body["SurfaceTemperature"]=Value::Null; assert!(environment(&body).is_empty());
        body["SurfaceTemperature"]=json!(180);body["genuses"]=json!([{"Genus":"$Codex_Ent_Osseus_Genus_Name;"}]);
        assert!(environment(&body).is_empty());
    }
}
