//! Independent, rebuildable WAL file. Never hold the journal connection while touching history.
use crate::db::Result;
use chrono::{DateTime, Utc};
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use std::path::Path;

fn open(path: &Path) -> rusqlite::Result<Connection> {
    let mut db = Connection::open(path)?;
    db.busy_timeout(crate::db::BUSY_TIMEOUT)?;
    db.execute_batch("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;")?;
    let version: i64 = db.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    match version {
        0 => {
            let tx = db.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
            if tx.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))? == 0 {
                tx.execute_batch(include_str!("../migrations/market_history_001.sql"))?;
            }
            tx.commit()?;
        }
        1 => (),
        _ => return Err(rusqlite::Error::InvalidQuery),
    }
    Ok(db)
}

fn stamp(value: &Value) -> Option<i64> {
    let raw = value.as_str()?;
    DateTime::parse_from_rfc3339(raw)
        .or_else(|_| DateTime::parse_from_rfc3339(&format!("{raw}Z")))
        .ok()
        .map(|t| t.timestamp_millis())
}

/// Recheck the dock and snapshot at the IPC boundary in case the ship has already moved.
pub(crate) fn matches_snapshot(companion: &crate::companion::Companion, rows: &[Value]) -> bool {
    let (Some(station), Some(market)) = (&companion.station_location, &companion.market) else {
        return false;
    };
    let observed = market
        .timestamp
        .as_deref()
        .or_else(|| market.evidence.as_ref().map(|e| e.observed_at.as_str()));
    station.docked == Some(true)
        && station.market_id.is_some()
        && station.market_id == market.market_id
        && station.star_system == market.star_system
        && station.station_name == market.station_name
        && observed.is_some()
        && rows.iter().all(|r| {
            r["source"] == "Journal"
                && r["marketId"].as_u64() == market.market_id
                && r["station"].as_str() == market.station_name.as_deref()
                && r["system"].as_str() == market.star_system.as_deref()
                && r["observedAt"].as_str() == observed
        })
}

fn valid(row: &Value) -> bool {
    let Some(fields) = row.as_object() else {
        return false;
    };
    if fields.keys().any(|k| {
        !matches!(
            k.as_str(),
            "marketId"
                | "station"
                | "system"
                | "commodity"
                | "commodityId"
                | "symbol"
                | "buy"
                | "sell"
                | "supply"
                | "demand"
                | "pad"
                | "planetary"
                | "stationType"
                | "observedAt"
                | "retrievedAt"
                | "source"
                | "coordinates"
                | "permit"
                | "systemAddress"
                | "environment"
                | "verified"
                | "flags"
        )
    }) {
        return false;
    }
    ["station", "system", "commodity"].iter().all(|k| {
        row[k]
            .as_str()
            .is_some_and(|s| !s.trim().is_empty() && s.len() <= 160)
    }) && matches!(
        row["source"].as_str(),
        Some("Journal" | "EDData" | "Spansh")
    ) && ["buy", "sell", "supply", "demand"].iter().all(|k| {
        row[k].is_null()
            || row[k]
                .as_f64()
                .is_some_and(|n| (0.0..=9_007_199_254_740_991.0).contains(&n))
    }) && row["commodity"]
        .as_str()
        .and_then(crate::markets::commodity)
        .is_some()
        && row.to_string().len() <= 4096
}

fn insert(
    db: &mut Connection,
    owner: &str,
    rows: &[Value],
    since: i64,
    verify: bool,
) -> rusqlite::Result<Vec<Value>> {
    let mut comparisons = Vec::new();
    let now = Utc::now().timestamp_millis() + 60000;
    for batch in rows.chunks(100) {
        let tx = db.transaction()?;
        for row in batch {
            let (Some(time), Some(retrieved)) =
                (stamp(&row["observedAt"]), stamp(&row["retrievedAt"]))
            else {
                continue;
            };
            if !(since..=now).contains(&time) || retrieved > now || !valid(row) {
                continue;
            }
            let source = row["source"].as_str().unwrap_or_default();
            let id = row["marketId"]
                .as_u64()
                .filter(|id| (1..=9_007_199_254_740_991).contains(id));
            if source == "Journal" && id.is_none() {
                continue;
            }
            let place = json!([id, row["station"], row["system"]])
                .to_string()
                .to_lowercase();
            let name = row["commodity"].as_str().unwrap_or_default();
            let added=tx.prepare_cached("INSERT INTO observations(owner,commodity,place,source,observed,retrieved,payload) VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING")?.execute(params![owner,name,place,source,time,retrieved,row.to_string()])?;
            if added == 1 && verify && source == "Journal" {
                let key = tx.last_insert_rowid();
                let mut previous = Vec::new();
                for provider in ["Spansh", "EDData"] {
                    use rusqlite::OptionalExtension;
                    let prior=tx.prepare_cached("SELECT id,payload FROM observations WHERE owner=? AND commodity=? AND place=? AND source=? AND observed>=? AND observed<? AND retrieved<=? ORDER BY observed DESC LIMIT 1")?.query_row(params![owner,name,place,provider,since,time,time],|r|Ok((r.get::<_,i64>(0)?,r.get::<_,String>(1)?))).optional()?;
                    if let Some((id, raw)) = prior {
                        let before: Value = serde_json::from_str(&raw)
                            .map_err(|_| rusqlite::Error::InvalidQuery)?;
                        comparisons.push(json!({"before":before,"after":row}));
                        previous.push(id);
                    }
                }
                if !previous.is_empty() {
                    tx.execute(
                        "UPDATE observations SET previous=? WHERE rowid=?",
                        params![json!(previous).to_string(), key],
                    )?;
                }
            }
        }
        tx.commit()?;
    }
    Ok(comparisons)
}

fn prune(db: &Connection, owner: &str, since: i64) -> rusqlite::Result<()> {
    while db.execute("DELETE FROM observations WHERE rowid IN (SELECT rowid FROM observations WHERE owner=? AND observed<? LIMIT 500)",params![owner,since])?==500{}
    Ok(())
}

fn read(
    db: &Connection,
    owner: &str,
    name: &str,
    since: i64,
    until: i64,
) -> rusqlite::Result<Value> {
    let mut statement=db.prepare("SELECT payload,CASE WHEN previous IS NOT NULL THEN (SELECT json_group_array(json(p.payload)) FROM json_each(o.previous) j JOIN observations p ON p.id=j.value AND p.owner=o.owner AND p.observed>=?3) END FROM observations o WHERE owner=?1 AND commodity=?2 AND observed BETWEEN ?3 AND ?4 ORDER BY observed DESC,rowid DESC LIMIT 10001")?;
    let mut records = statement.query(params![owner, name, since, until])?;
    let mut rows = Vec::new();
    while let Some(record) = records.next()? {
        let mut row: Value = serde_json::from_str(&record.get::<_, String>(0)?)
            .map_err(|_| rusqlite::Error::InvalidQuery)?;
        if let Some(prior) = record.get::<_, Option<String>>(1)? {
            row["previous"] =
                serde_json::from_str(&prior).map_err(|_| rusqlite::Error::InvalidQuery)?;
        }
        rows.push(row);
    }
    let bytes = db.query_row(
        "SELECT coalesce((SELECT bytes FROM usage WHERE owner=?),0)",
        [owner],
        |r| r.get::<_, i64>(0),
    )?;
    Ok(json!({"rows":rows,"bytes":bytes}))
}

pub(crate) fn run(path: &Path, owner: &str, request: &Value) -> Result<Value> {
    let days = request["days"]
        .as_i64()
        .filter(|n| matches!(n, 7 | 30 | 90 | 180))
        .ok_or("Invalid retention")?;
    let since = Utc::now().timestamp_millis() - days * 86400000;
    if request["action"] == "trim" && !path.exists() {
        return Ok(Value::Null);
    }
    let execute = || -> rusqlite::Result<Value> {
        let mut db = open(path)?;
        match request["action"].as_str() {
            Some("record") => {
                let rows = request["rows"]
                    .as_array()
                    .filter(|v| v.len() <= 500)
                    .ok_or(rusqlite::Error::InvalidQuery)?;
                Ok(json!(insert(
                    &mut db,
                    owner,
                    rows,
                    since,
                    request["verify"] == true
                )?))
            }
            Some("clear" | "trim") => {
                prune(
                    &db,
                    owner,
                    if request["action"] == "clear" {
                        i64::MAX
                    } else {
                        since
                    },
                )?;
                Ok(Value::Null)
            }
            Some("read") => read(
                &db,
                owner,
                request["commodity"].as_str().unwrap_or_default(),
                since.max(request["from"].as_i64().unwrap_or(since)),
                request["to"].as_i64().unwrap_or(i64::MAX),
            ),
            _ => Err(rusqlite::Error::InvalidQuery),
        }
    };
    execute().map_err(|e| {
        tracing::warn!(error=%e,"Market history unavailable");
        "Market history unavailable".to_owned()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn sample(index: i64) -> Value {
        let time = (Utc::now() - chrono::Duration::seconds(86400)
            + chrono::Duration::milliseconds(index))
        .to_rfc3339();
        json!({"commodity":"Platinum","station":format!("Hub {}",index%100),"system":"Sol","marketId":1+index%100,"source":"Spansh","observedAt":time,"retrievedAt":time,"sell":285000,"buy":0,"supply":0,"demand":0})
    }
    fn count(db: &Connection) -> i64 {
        db.query_row("SELECT count(*) FROM observations", [], |r| r.get(0))
            .unwrap()
    }
    #[test]
    fn cache_identity_and_docked_evidence_survive_reopen() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("history");
        let mut db = open(&path).unwrap();
        let original = sample(0);
        let mut cached = original.clone();
        for n in 0..11 {
            cached["retrievedAt"] = sample(n)["observedAt"].clone();
            insert(&mut db, "one", &[cached.clone()], 0, true).unwrap();
        }
        assert_eq!(count(&db), 1);
        let mut local = sample(100);
        local["source"] = json!("Journal");
        local["sell"] = json!(272000);
        let mut invalid = local.clone();
        invalid["marketId"] = Value::Null;
        let mut demo = original.clone();
        demo["source"] = json!("Simulated journal");
        insert(&mut db, "one", &[invalid, demo], 0, true).unwrap();
        assert_eq!(count(&db), 1);
        let pairs = insert(&mut db, "one", &[local.clone(), local], 0, true).unwrap();
        assert_eq!(pairs.len(), 1);
        assert_eq!(pairs[0]["before"]["observedAt"], original["observedAt"]);
        drop(db);
        let mut db = open(&path).unwrap();
        let records = read(&db, "one", "Platinum", 0, i64::MAX).unwrap();
        assert_eq!(records["rows"][0]["previous"][0]["demand"], 0);
        insert(&mut db, "two", &[original], 0, true).unwrap();
        prune(&db, "one", i64::MAX).unwrap();
        assert_eq!(count(&db), 1);
        prune(&db, "two", Utc::now().timestamp_millis()).unwrap();
        assert_eq!(count(&db), 0);
    }
    #[test]
    fn migration_refuses_future_schema_and_rolls_back_failure() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("history");
        let db = Connection::open(&path).unwrap();
        db.execute_batch("CREATE TABLE timeline(n); INSERT INTO timeline VALUES(42);")
            .unwrap();
        assert!(open(&path).is_err());
        assert!(db.prepare("SELECT * FROM observations").is_err());
        db.execute_batch("PRAGMA user_version=9").unwrap();
        assert!(open(&path).is_err());
        assert_eq!(
            db.query_row("SELECT n FROM timeline", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            42
        );
    }
    #[test]
    fn interrupted_batch_rolls_back_and_reopens() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("history");
        {
            let mut db = open(&path).unwrap();
            insert(&mut db, "one", &[sample(0)], 0, false).unwrap();
            db.execute_batch("BEGIN IMMEDIATE; DELETE FROM observations")
                .unwrap();
            // Drop with an open transaction, as when a writer stops mid-batch.
        }
        let db = open(&path).unwrap();
        assert_eq!(count(&db), 1);
        assert!(
            read(&db, "one", "Platinum", 0, i64::MAX).unwrap()["bytes"]
                .as_i64()
                .unwrap()
                > 0
        );
    }
    #[test]
    fn rejects_changed_dock_and_unrelated_payloads() {
        let mut row = sample(0);
        row["source"] = json!("Journal");
        let snapshot:crate::companion::Companion=serde_json::from_value(json!({"StationLocation":{"Docked":true,"MarketID":1,"StationName":"Hub 0","StarSystem":"Sol"},"Market":{"MarketID":1,"StationName":"Hub 0","StarSystem":"Sol","timestamp":row["observedAt"]}})).unwrap();
        assert!(matches_snapshot(&snapshot, std::slice::from_ref(&row)));
        row["marketId"] = json!(2);
        assert!(!matches_snapshot(&snapshot, std::slice::from_ref(&row)));
        row["token"] = json!("fixture");
        assert!(!valid(&row));
    }
    #[test]
    fn independent_journal_and_parallel_searches() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("history");
        let db = open(&path).unwrap();
        let mut main = crate::db::Database::open(&dir.path().join("journal")).unwrap();
        let rows = (0..1000).map(sample).collect::<Vec<_>>();
        std::thread::scope(|s| {
            for _ in 0..3 {
                s.spawn(|| {
                    let mut writer = open(&path).unwrap();
                    insert(&mut writer, "one", &rows, 0, true).unwrap();
                });
            }
            for n in 1..=30 {
                main.set_pref("keep", &json!(n)).unwrap();
                main.ingest("fixture",n,"prefix",&[(n,json!({"event":"Cargo","Vessel":"Ship","Count":n,"timestamp":"2026-01-01T00:00:00Z"}))],&[],false).unwrap();
                assert_eq!(main.get_pref("keep").unwrap(), Some(json!(n)));
                read(&db, "one", "Gold", 0, i64::MAX).unwrap();
            }
        });
        assert_eq!(count(&db), 1000);
    }
    #[test]
    #[ignore = "explicit local benchmark"]
    fn history_benchmark() {
        use std::time::Instant;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("history");
        let mut db = open(&path).unwrap();
        let mut n = 0;
        let mut elapsed = std::time::Duration::ZERO;
        for total in [1000, 10000, 100000, 500000] {
            while n < total {
                let rows = (n..n + 500).map(sample).collect::<Vec<_>>();
                let start = Instant::now();
                insert(&mut db, "one", &rows, 0, false).unwrap();
                elapsed += start.elapsed();
                n += 500;
            }
            db.execute_batch("PRAGMA wal_checkpoint(TRUNCATE)").unwrap();
            let query = Instant::now();
            let results = read(&db, "one", "Platinum", 0, i64::MAX).unwrap();
            println!(
                "BENCH {n} insertion {:?} read {:?} rows {} bytes {}",
                elapsed,
                query.elapsed(),
                results["rows"].as_array().unwrap().len(),
                std::fs::metadata(&path).unwrap().len()
            );
        }
    }
}
