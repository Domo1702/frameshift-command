//! The cache and request pacing shared by every outside-service lookup (`external_cache` and throttle stamps).
//! Each lookup still decides its own consent, key and fetch; the steps they all repeat live here, once.

use crate::{
    db::{Database, Result},
    providers::ProviderResult,
};
use chrono::{DateTime, Utc};
use rusqlite::{params, OptionalExtension};
use serde_json::json;
use std::time::Duration;

/// The stored result for `key`, fresh or expired. An entry that no longer parses counts as absent.
pub fn read(db: &Database, key: &str) -> Result<Option<ProviderResult>> {
    let raw: Option<String> = db
        .connection
        .query_row("SELECT data FROM external_cache WHERE key=?", [key], |r| {
            r.get(0)
        })
        .optional()
        .map_err(|e| e.to_string())?;
    // WHY: an unreadable entry is replaced by the next successful lookup; treating it as a miss is enough.
    Ok(raw.and_then(|s| serde_json::from_str(&s).ok()))
}

/// Stores `result` under `key`, replacing any older entry.
pub fn store(db: &Database, key: &str, result: &ProviderResult) -> Result<()> {
    let data = serde_json::to_string(result).map_err(|e| e.to_string())?;
    db.connection
        .execute(
            "INSERT INTO external_cache(key,provider,retrieved,expires,data) VALUES(?,?,?,?,?) \
             ON CONFLICT(key) DO UPDATE SET provider=excluded.provider,retrieved=excluded.retrieved,\
             expires=excluded.expires,data=excluded.data",
            params![key, result.provider, result.retrieved_at, result.expires_at, data],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// Leave room for one more page without evicting other services.
pub(crate) fn trim_markets(db: &Database) -> Result<()> {
    db.connection
        .execute(
            "DELETE FROM external_cache WHERE key IN (
        SELECT key FROM external_cache WHERE key GLOB 'Markets:*'
        ORDER BY retrieved DESC, key LIMIT -1 OFFSET 255)",
            [],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// Whether a stored result has not expired yet.
pub fn is_fresh(result: &ProviderResult, now: DateTime<Utc>) -> bool {
    result.expires_at > now.to_rfc3339()
}

/// A stored result as returned to the screen: marked cached, with an optional explanation.
pub fn as_cached(mut result: ProviderResult, warning: Option<String>) -> ProviderResult {
    result.classification = crate::state::Classification::Cached;
    if warning.is_some() {
        result.warning = warning;
    }
    result
}

/// Paces requests: returns `false` if one was started under `key` less than `interval` ago, otherwise records this
/// one and returns `true`. Stamps are Unix milliseconds in `preferences`.
pub fn try_start(db: &Database, key: &str, interval: Duration, now: DateTime<Utc>) -> Result<bool> {
    let now = now.timestamp_millis();
    let previous = db.get_pref(key)?.and_then(|v| v.as_i64()).unwrap_or(0);
    if now - previous < interval.as_millis() as i64 {
        return Ok(false);
    }
    db.set_pref(key, &json!(now))?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn result(expires: DateTime<Utc>) -> ProviderResult {
        ProviderResult {
            provider: "EDSM".into(),
            retrieved_at: Utc::now().to_rfc3339(),
            expires_at: expires.to_rfc3339(),
            classification: crate::state::Classification::CommunityReported,
            source_id: "test".into(),
            data: json!({"ok": true}),
            warning: Some("original".into()),
        }
    }

    #[test]
    fn market_cleanup_preserves_other_services() {
        let db = Database::memory().unwrap();
        let page = result(Utc::now());
        for i in 0..300 {
            store(&db, &format!("Markets:v4:{i}"), &page).unwrap();
        }
        store(&db, "Other", &page).unwrap();
        trim_markets(&db).unwrap();
        assert!(read(&db, "Other").unwrap().is_some());
        let count: i64 = db
            .connection
            .query_row(
                "SELECT COUNT(*) FROM external_cache WHERE key GLOB 'Markets:*'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(count, 255);
    }
    #[test]
    fn stores_reads_and_marks_cached_results() {
        let db = Database::memory().unwrap();
        let now = Utc::now();
        assert!(read(&db, "k").unwrap().is_none());
        store(&db, "k", &result(now + chrono::Duration::minutes(5))).unwrap();
        let mut newer = result(now - chrono::Duration::minutes(1));
        newer.provider = "Spansh".into();
        store(&db, "k", &newer).unwrap();
        let stored = read(&db, "k").unwrap().unwrap();
        assert_eq!(stored.provider, "Spansh");
        assert!(!is_fresh(&stored, now));
        let shown = as_cached(stored.clone(), None);
        assert_eq!(shown.classification, crate::state::Classification::Cached);
        assert_eq!(shown.warning.as_deref(), Some("original"));
        let shown = as_cached(stored, Some("stale".into()));
        assert_eq!(shown.warning.as_deref(), Some("stale"));
        db.connection
            .execute(
                "UPDATE external_cache SET data='not json' WHERE key='k'",
                [],
            )
            .unwrap();
        assert!(read(&db, "k").unwrap().is_none());
    }

    #[test]
    fn requests_are_paced_per_key() {
        let db = Database::memory().unwrap();
        let start = Utc::now();
        let gap = Duration::from_secs(2);
        assert!(try_start(&db, "a", gap, start).unwrap());
        assert!(!try_start(&db, "a", gap, start + chrono::Duration::milliseconds(1999)).unwrap());
        assert!(try_start(&db, "b", gap, start).unwrap());
        assert!(try_start(&db, "a", gap, start + chrono::Duration::seconds(2)).unwrap());
    }
}
