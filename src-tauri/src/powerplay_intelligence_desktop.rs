use crate::{
    db::{digest, Database, Result},
    desktop::Runtime,
    powerplay_provider::{self, Search},
};
use chrono::Utc;
use rusqlite::{params, OptionalExtension};
use serde_json::{json, Value};
use std::sync::{Mutex, OnceLock};
use tauri::State;

fn credential() -> Result<keyring::Entry> {
    crate::credentials::entry("EliteHubVault")
}
#[tauri::command]
pub fn powerplay_key_configured() -> bool {
    credential()
        .ok()
        .and_then(|e| e.get_password().ok())
        .is_some()
}
#[tauri::command]
pub fn set_powerplay_key(key: String) -> crate::error::CommandResult<()> {
    if key.len() > 512 || key.chars().any(char::is_control) {
        return Err("Invalid EliteHub key".into());
    }
    let entry = credential()?;
    if key.trim().is_empty() {
        match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(_) => Err("Could not remove EliteHub key".into()),
        }
    } else {
        entry
            .set_password(key.trim())
            .map_err(|_| "Could not store EliteHub key".into())
    }
}
fn access(runtime: &Runtime, db: &Database, scope: &str, location: &str) -> Result<()> {
    if runtime.simulated.load(std::sync::atomic::Ordering::SeqCst) || !scope.starts_with("live:") {
        return Err("EliteHub community queries are disabled in replay".into());
    }
    let prefs = db.get_pref("powerplay_intelligence")?.unwrap_or(json!({}));
    if prefs["enabled"] != true || prefs["community"] != true {
        return Err("Enable Powerplay Intelligence and community data in Settings first".into());
    }
    let id = scope
        .strip_prefix("live:")
        .ok_or("Invalid Commander scope")?;
    if db.state.active.as_deref() != Some(id) {
        return Err("Commander changed; request discarded".into());
    }
    let c = db
        .state
        .commanders
        .get(id)
        .ok_or("Select a recorded Commander")?;
    if c.system["StarSystem"].as_str() != Some(location) {
        return Err("Current system changed; request discarded".into());
    }
    if c.mode == crate::state::GameMode::Legacy {
        return Err("EliteHub supplies the live galaxy, not Legacy Powerplay".into());
    }
    Ok(())
}
fn cached(mut value: Value, warning: &str) -> Value {
    value["classification"] = json!("CACHED");
    value["warning"] = json!(warning);
    if let Some(rows) = value["rows"].as_array_mut() {
        for row in rows {
            row["evidence"]["classification"] = json!("CACHED");
        }
    }
    value["reference"]["evidence"]["classification"] = json!("CACHED");
    value
}
static INFLIGHT: OnceLock<Mutex<std::collections::HashSet<String>>> = OnceLock::new();
struct Lease(String);
impl Drop for Lease {
    fn drop(&mut self) {
        if let Ok(mut set) = INFLIGHT.get_or_init(Default::default).lock() {
            set.remove(&self.0);
        }
    }
}
#[tauri::command]
pub async fn query_powerplay_intelligence(
    runtime: State<'_, Runtime>,
    scope: String,
    location: String,
    search: Search,
    refresh: bool,
    cache_only: bool,
) -> crate::error::CommandResult<Value> {
    search.validate()?;
    let key = format!(
        "EliteHub:powerplay:{}",
        digest(
            serde_json::to_string(&search)
                .map_err(|e| e.to_string())?
                .as_bytes()
        )
    );
    let (old, epoch) = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        access(&runtime, &db, &scope, &location)?;
        let raw: Option<String> = db
            .connection
            .query_row("SELECT data FROM external_cache WHERE key=?", [&key], |r| {
                r.get(0)
            })
            .optional()
            .map_err(|e| e.to_string())?;
        (
            raw.and_then(|s| serde_json::from_str::<Value>(&s).ok()),
            db.get_pref("powerplay_cache_epoch")?
                .and_then(|v| v.as_u64())
                .unwrap_or(0),
        )
    };
    let now = Utc::now();
    if cache_only
        || (!refresh
            && old.as_ref().is_some_and(|c| {
                c["expires_at"]
                    .as_str()
                    .is_some_and(|s| s > now.to_rfc3339().as_str())
            }))
    {
        return old.map(|c|cached(c,"Previously retrieved EliteHub reports; inspect source/retrieval times. Offline or automatic refresh disabled may show older data.")).ok_or("No cached EliteHub reports for this search".into());
    }
    {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        let retry = db
            .get_pref("powerplay_elitehub_retry_after")?
            .and_then(|n| n.as_i64())
            .unwrap_or(0);
        if retry > now.timestamp() {
            return old
                .map(|v| {
                    cached(
                        v,
                        "Refresh paused for provider rate limit/backoff; showing cached reports",
                    )
                })
                .ok_or_else(|| {
                    crate::error::AppError::from(format!(
                        "EliteHub refresh paused until {}",
                        chrono::DateTime::from_timestamp(retry, 0)
                            .unwrap_or(now)
                            .to_rfc3339()
                    ))
                });
        }
        // Every operation makes at most two bounded requests. Manual refresh cannot bypass pacing.
        db.set_pref(
            "powerplay_elitehub_retry_after",
            &json!(now.timestamp() + 5),
        )?;
    }
    let _lease = {
        let mut set = INFLIGHT
            .get_or_init(Default::default)
            .lock()
            .map_err(|_| "Request lock failed")?;
        if !set.insert(key.clone()) {
            return Err("Identical EliteHub search already in progress".into());
        }
        Lease(key.clone())
    };
    let key_secret = match credential()?.get_password() {
        Ok(s) => Some(s),
        Err(keyring::Error::NoEntry) => None,
        Err(_) => return Err("Could not read EliteHub credential".into()),
    };
    let result = powerplay_provider::fetch(&search, key_secret.as_deref()).await;
    let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
    access(&runtime, &db, &scope, &location)?;
    if db
        .get_pref("powerplay_cache_epoch")?
        .and_then(|v| v.as_u64())
        .unwrap_or(0)
        != epoch
    {
        return Err("Powerplay cache was cleared; request discarded".into());
    }
    match result {
        Ok(result) => {
            db.set_pref("powerplay_elitehub_failures", &json!(0))?;
            db.connection.execute("INSERT INTO external_cache(key,provider,retrieved,expires,data) VALUES(?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET retrieved=excluded.retrieved,expires=excluded.expires,data=excluded.data",params![key,"EliteHub Vault",result["retrieved_at"].as_str(),result["expires_at"].as_str(),result.to_string()]).map_err(|e|e.to_string())?;
            db.connection.execute("DELETE FROM external_cache WHERE key LIKE 'EliteHub:powerplay:%' AND key NOT IN (SELECT key FROM external_cache WHERE key LIKE 'EliteHub:powerplay:%' ORDER BY retrieved DESC LIMIT 200)",[]).map_err(|e|e.to_string())?;
            Ok(result)
        }
        Err(e) => {
            let failures = db
                .get_pref("powerplay_elitehub_failures")?
                .and_then(|v| v.as_u64())
                .unwrap_or(0)
                .saturating_add(1)
                .min(5);
            db.set_pref("powerplay_elitehub_failures", &json!(failures))?;
            let delay = e
                .retry_after
                .unwrap_or(0)
                .max(15 * (1_i64 << failures))
                .min(604800);
            db.set_pref(
                "powerplay_elitehub_retry_after",
                &json!(Utc::now().timestamp() + delay),
            )?;
            old.map(|v| cached(v, &format!("{}; cached reports retained", e.message)))
                .ok_or(crate::error::AppError::from(e.message))
        }
    }
}
#[tauri::command]
pub fn clear_powerplay_cache(runtime: State<Runtime>) -> crate::error::CommandResult<usize> {
    let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
    let epoch = db
        .get_pref("powerplay_cache_epoch")?
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    db.set_pref("powerplay_cache_epoch", &json!(epoch.saturating_add(1)))?;
    (db.connection
        .execute(
            "DELETE FROM external_cache WHERE key LIKE 'EliteHub:powerplay:%'",
            [],
        )
        .map_err(|e| e.to_string()))
    .map_err(crate::error::AppError::from)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{atomic::AtomicBool, Arc};
    #[test]
    fn access_requires_consent_live_active_profile_and_current_location() {
        let mut db = Database::memory().unwrap();
        db.state.apply(
            &json!({"event":"LoadGame","FID":"QA","Commander":"Synthetic"}),
            "qa",
            true,
        );
        db.state.apply(
            &json!({"event":"Location","StarSystem":"Cubeo"}),
            "qa",
            true,
        );
        let r = Runtime {
            disk: Arc::new(Mutex::new(Database::memory().unwrap())),
            replay: Arc::new(Mutex::new(Database::memory().unwrap())),
            simulated: AtomicBool::new(false),
            stop: Mutex::new(None),
            status: Mutex::new(Default::default()),
            database_path: Default::default(),
            publication: Mutex::new(Default::default()),
        };
        assert!(access(&r, &db, "live:QA:Live", "Cubeo").is_err());
        db.set_pref(
            "powerplay_intelligence",
            &json!({"enabled":true,"community":true}),
        )
        .unwrap();
        assert!(access(&r, &db, "live:QA:Live", "Cubeo").is_ok());
        assert!(access(&r, &db, "live:other", "Cubeo").is_err());
        assert!(access(&r, &db, "live:QA:Live", "Sol").is_err());
        r.simulated.store(true, std::sync::atomic::Ordering::SeqCst);
        assert!(access(&r, &db, "live:QA:Live", "Cubeo").is_err());
    }
    #[test]
    fn cached_reports_preserve_source_times_and_never_become_live() {
        let value = cached(
            json!({"retrieved_at":"old","rows":[{"evidence":{"observed_at":"older","retrieved_at":"old","classification":"COMMUNITY_REPORTED"}}],"reference":{"evidence":{}}}),
            "Offline",
        );
        assert_eq!(value["classification"], "CACHED");
        assert_eq!(value["rows"][0]["evidence"]["classification"], "CACHED");
        assert_eq!(value["rows"][0]["evidence"]["observed_at"], "older");
        assert_eq!(value["retrieved_at"], "old");
    }
    #[test]
    #[ignore = "Explicit real anonymous provider check, not part of mocked regressions"]
    fn live_elitehub_adapter() {
        let report = tauri::async_runtime::block_on(powerplay_provider::fetch(
            &Search {
                reference: "Cubeo".into(),
                radius: 100,
                ..Default::default()
            },
            None,
        ))
        .map_err(|e| e.message)
        .unwrap();
        assert_eq!(report["provider"], "EliteHub Vault");
        assert_eq!(report["powers"].as_array().unwrap().len(), 12);
        assert!(!report["rows"].as_array().unwrap().is_empty());
        std::fs::write(
            "../.tools/powerplay-intelligence/rust-live-adapter.json",
            serde_json::to_string_pretty(&report).unwrap(),
        )
        .unwrap();
        println!(
            "Anonymous EliteHub adapter: {} genuine systems, {} powers",
            report["rows"].as_array().unwrap().len(),
            report["powers"].as_array().unwrap().len()
        );
    }
}
