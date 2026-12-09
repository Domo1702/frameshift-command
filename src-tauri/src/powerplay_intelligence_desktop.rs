use crate::{
    db::{digest, Database},
    desktop::Runtime,
    error::{AppError, CommandResult as Result, ErrorCode},
    localization::LocalizedMessage as Message,
    powerplay_provider::{self, ReportNote, Search},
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
        return Err(AppError::localized(
            ErrorCode::InvalidInput,
            Message::ElitehubKeyInvalid,
        ));
    }
    let entry = credential()?;
    if key.trim().is_empty() {
        match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(_) => Err(AppError::localized(
                ErrorCode::Unavailable,
                Message::ElitehubKeyRemove,
            )),
        }
    } else {
        entry
            .set_password(key.trim())
            .map_err(|_| AppError::localized(ErrorCode::Unavailable, Message::ElitehubKeyStore))
    }
}
fn access(runtime: &Runtime, db: &Database, scope: &str, location: &str) -> Result<()> {
    if runtime.simulated.load(std::sync::atomic::Ordering::SeqCst) || !scope.starts_with("live:") {
        return Err(AppError::localized(
            ErrorCode::ReplayActive,
            Message::ElitehubReplay,
        ));
    }
    let prefs = db.get_pref("powerplay_intelligence")?.unwrap_or(json!({}));
    if prefs["enabled"] != true || prefs["community"] != true {
        return Err(AppError::localized(
            ErrorCode::ConsentRequired,
            Message::ElitehubConsent,
        ));
    }
    let id = scope
        .strip_prefix("live:")
        .ok_or("Invalid Commander scope")?;
    if db.state.active.as_deref() != Some(id) {
        return Err(AppError::localized(
            ErrorCode::StateChanged,
            Message::ElitehubCommanderChanged,
        ));
    }
    let c = db.state.commanders.get(id).ok_or_else(|| {
        AppError::localized(ErrorCode::NotFound, Message::CommanderSelectRecorded)
    })?;
    if c.system_name() != Some(location) {
        return Err(AppError::localized(
            ErrorCode::StateChanged,
            Message::ElitehubSystemChanged,
        ));
    }
    if c.mode == crate::state::GameMode::Legacy {
        return Err(AppError::localized(
            ErrorCode::Refused,
            Message::ElitehubLegacy,
        ));
    }
    Ok(())
}
fn cached(mut value: Value, note: ReportNote) -> Value {
    value["classification"] = json!("CACHED");
    // WHY: reports cached by earlier versions carry an English `warning`; the note takes its place.
    if let Some(report) = value.as_object_mut() {
        report.remove("warning");
    }
    value["note"] = json!(note);
    if let Some(rows) = value["rows"].as_array_mut() {
        for row in rows {
            row["evidence"]["classification"] = json!("CACHED");
        }
    }
    value["reference"]["evidence"]["classification"] = json!("CACHED");
    value
}
/// The error for a refresh that pacing holds back until `retry_at` (Unix seconds) with no cached report to show.
fn refresh_paused(retry_at: i64, now: chrono::DateTime<Utc>) -> AppError {
    let until = chrono::DateTime::from_timestamp(retry_at, 0).unwrap_or(now);
    AppError::localized(
        ErrorCode::Throttled,
        Message::ElitehubPaused {
            until: until.to_rfc3339(),
        },
    )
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
        return old
            .map(|c| cached(c, ReportNote::Cached))
            .ok_or(AppError::localized(
                ErrorCode::Unavailable,
                Message::ElitehubNoCache,
            ));
    }
    {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        let retry = db
            .get_pref("powerplay_elitehub_retry_after")?
            .and_then(|n| n.as_i64())
            .unwrap_or(0);
        if retry > now.timestamp() {
            return old
                .map(|v| cached(v, ReportNote::RefreshPaused))
                .ok_or_else(|| refresh_paused(retry, now));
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
            return Err(AppError::localized(
                ErrorCode::Refused,
                Message::ElitehubSearchInProgress,
            ));
        }
        Lease(key.clone())
    };
    let key_secret = match credential()?.get_password() {
        Ok(s) => Some(s),
        Err(keyring::Error::NoEntry) => None,
        Err(_) => {
            return Err(AppError::localized(
                ErrorCode::Unavailable,
                Message::ElitehubKeyRead,
            ))
        }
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
        return Err(AppError::localized(
            ErrorCode::StateChanged,
            Message::ElitehubCacheCleared,
        ));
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
            let error = e.into_error(ErrorCode::Internal);
            match old {
                Some(v) => Ok(cached(v, ReportNote::RefreshFailed { error })),
                None => Err(error),
            }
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
    .map_err(AppError::from)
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
            learned_names: Mutex::new(Default::default()),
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
            ReportNote::Cached,
        );
        assert_eq!(value["classification"], "CACHED");
        assert_eq!(value["rows"][0]["evidence"]["classification"], "CACHED");
        assert_eq!(value["rows"][0]["evidence"]["observed_at"], "older");
        assert_eq!(value["retrieved_at"], "old");
        assert_eq!(value["note"], json!({"code":"cached"}));
    }
    #[test]
    fn a_report_cached_by_an_earlier_version_loses_its_english_warning() {
        let stored = json!({"rows":[],"reference":{"evidence":{}},"warning":"25 reports per page, ordered by provider distance."});
        let value = cached(stored, ReportNote::RefreshPaused);
        assert!(value.get("warning").is_none());
        assert_eq!(value["note"], json!({"code":"refreshPaused"}));
        let failed = cached(
            json!({"rows":[],"reference":{"evidence":{}}}),
            ReportNote::RefreshFailed {
                error: AppError::localized(ErrorCode::Unavailable, Message::ElitehubOffline),
            },
        );
        assert_eq!(failed["note"]["code"], "refreshFailed");
        assert_eq!(
            failed["note"]["error"]["presentation"]["messageKey"],
            "errors:elitehub.offline"
        );
    }
    #[test]
    fn a_paused_refresh_without_cache_says_when_to_ask_again() {
        let now = Utc::now();
        let error = refresh_paused(1_800_000_000, now);
        assert_eq!(error.code, ErrorCode::Throttled);
        assert_eq!(
            error.presentation,
            Some(Message::ElitehubPaused {
                until: "2027-01-15T08:00:00+00:00".into()
            })
        );
        assert_eq!(
            error.message,
            "EliteHub refresh paused until 2027-01-15T08:00:00+00:00"
        );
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
