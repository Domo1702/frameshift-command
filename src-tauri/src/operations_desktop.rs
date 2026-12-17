use crate::{desktop::Runtime, operations::Preferences};
use serde_json::{json, Value};
use std::sync::atomic::Ordering;
use tauri::Manager;
#[tauri::command]
pub fn operations_control(
    app: tauri::AppHandle,
    commander_id: String,
    demo: bool,
    kind: String,
    action: String,
    settings: Option<Value>,
) -> crate::error::CommandResult<()> {
    if !["mining", "combat"].contains(&kind.as_str())
        || !["settings", "start", "reset", "stop"].contains(&action.as_str())
    {
        return Err("Unknown operations action".into());
    }
    let runtime = app.state::<Runtime>();
    if demo != runtime.simulated.load(Ordering::SeqCst) {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::StateChanged,
            crate::localization::LocalizedMessage::ProfileChangedRetrySelected,
        ));
    }
    let db = runtime.state_db();
    let mut db = db.lock().map_err(|_| "Database lock failed")?;
    let mut next = db.state.clone();
    let c = next
        .commanders
        .get_mut(&commander_id)
        .ok_or("Select an imported Commander")?;
    if action == "settings" {
        let raw = settings.ok_or("Missing cockpit preferences")?;
        if raw.to_string().len() > 16000 {
            return Err("Preferences exceed limit".into());
        }
        let prefs: Preferences =
            serde_json::from_value(raw).map_err(|_| "Invalid cockpit preferences")?;
        if kind == "mining" {
            c.operations.mining_settings = prefs.normalize();
        } else {
            c.operations.combat_settings = prefs.normalize();
        }
    } else {
        crate::operations::control(
            &mut c.operations,
            &kind,
            &action,
            &chrono::Utc::now().to_rfc3339(),
        );
    }
    let key = format!(
        "operations_workspace:{}:{commander_id}:{kind}",
        if demo { "replay" } else { "live" }
    );
    let prefs = if kind == "mining" {
        &c.operations.mining_settings
    } else {
        &c.operations.combat_settings
    };
    let value = json!(prefs);
    db.save_state_and_prefs(next, &[(key, value)])?;
    drop(db);
    crate::desktop::publish(&app);
    Ok(())
}
