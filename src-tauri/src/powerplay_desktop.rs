use crate::{db::Result, desktop::Runtime};
use rusqlite::named_params;
use serde::Deserialize;
use serde_json::{json, Value};
use tauri::State;

#[derive(Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct HistoryFilters {
    system: String,
    event: String,
    power: String,
    session: String,
    from: String,
    to: String,
    page: u32,
}
#[tauri::command]
pub fn powerplay_history(
    runtime: State<Runtime>,
    commander: String,
    filters: HistoryFilters,
) -> Result<Value> {
    if commander.len() > 150
        || filters.page > 100000
        || [
            &filters.system,
            &filters.event,
            &filters.power,
            &filters.session,
            &filters.from,
            &filters.to,
        ]
        .iter()
        .any(|s| s.len() > 200)
    {
        return Err("Invalid Powerplay history filters".into());
    }
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    let c = db
        .state
        .commanders
        .get(&commander)
        .ok_or("Select a recorded Commander")?;
    if runtime.simulated.load(std::sync::atomic::Ordering::SeqCst) {
        let rows: Vec<_> = c
            .powerplay
            .recent
            .iter()
            .rev()
            .filter(|r| {
                (filters.system.is_empty()
                    || r.system
                        .as_deref()
                        .unwrap_or("")
                        .to_lowercase()
                        .contains(&filters.system.to_lowercase()))
                    && (filters.event.is_empty() || r.event == filters.event)
                    && (filters.power.is_empty() || r.power.as_deref() == Some(&filters.power))
                    && (filters.session.is_empty() || r.session == filters.session)
                    && (filters.from.is_empty() || r.timestamp >= filters.from)
                    && (filters.to.is_empty() || r.timestamp <= filters.to)
            })
            .collect();
        return Ok(
            json!({"count":rows.len(),"rows":rows.iter().skip(filters.page as usize*50).take(50).collect::<Vec<_>>(),"page":filters.page}),
        );
    }
    let where_sql="commander=:commander AND (:system='' OR instr(lower(system),lower(:system))>0) AND (:event='' OR event=:event) AND (:power='' OR power=:power) AND (:session='' OR session=:session) AND (:from='' OR timestamp>=:from) AND (:to='' OR timestamp<=:to)";
    let count:u64=db.connection.query_row(&format!("SELECT COUNT(*) FROM powerplay_activity WHERE {where_sql}"),named_params!{":commander":commander,":system":filters.system,":event":filters.event,":power":filters.power,":session":filters.session,":from":filters.from,":to":filters.to},|r|r.get(0)).map_err(|e|e.to_string())?;
    let mut stmt=db.connection.prepare(&format!("SELECT data FROM powerplay_activity WHERE {where_sql} ORDER BY timestamp DESC,id DESC LIMIT 50 OFFSET :offset")).map_err(|e|e.to_string())?;
    let rows=stmt.query_map(named_params!{":commander":commander,":system":filters.system,":event":filters.event,":power":filters.power,":session":filters.session,":from":filters.from,":to":filters.to,":offset":filters.page*50},|r|r.get::<_,String>(0)).map_err(|e|e.to_string())?;
    let rows: std::result::Result<Vec<Value>, String> = rows
        .map(|r| serde_json::from_str(&r.map_err(|e| e.to_string())?).map_err(|e| e.to_string()))
        .collect();
    Ok(json!({"count":count,"rows":rows?,"page":filters.page}))
}
#[tauri::command]
pub fn set_powerplay_workspace(runtime: State<Runtime>, scope: String, value: Value) -> Result<()> {
    let (mode, id) = scope.split_once(':').ok_or("Invalid Powerplay profile")?;
    if scope.len() > 200
        || !["live", "replay"].contains(&mode)
        || value.to_string().len() > 1_000_000
    {
        return Err("Invalid Powerplay workspace".into());
    }
    if (mode == "replay") != runtime.simulated.load(std::sync::atomic::Ordering::SeqCst) {
        return Err("Profile mode changed; save again".into());
    }
    {
        let db = runtime.state_db();
        let db = db.lock().map_err(|_| "Database lock failed")?;
        if id != "unassigned" && !db.state.commanders.contains_key(id) {
            return Err("Unknown Commander".into());
        }
    }
    if value["targets"].as_array().is_some_and(|rows| {
        rows.len() > 200
            || rows.iter().any(|r| {
                r["note"].as_str().is_some_and(|s| s.chars().count() > 500)
                    || r["record"]["name"].as_str().is_none()
            })
    }) {
        return Err("Target notes or target limit exceeded".into());
    }
    runtime
        .disk
        .lock()
        .map_err(|_| "Preferences lock failed")?
        .set_pref(&format!("powerplay_workspace:{scope}"), &value)
}
