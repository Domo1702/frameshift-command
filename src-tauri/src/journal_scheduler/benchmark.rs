//! Matched J5 probe. Runs the desktop scheduler against a disposable synthetic journal store.
use super::{settings::ArchiveProfile, *};
use crate::{db::Database, snapshot_stream::SnapshotStream};
use chrono::{DateTime, TimeDelta};
use serde_json::{json, Value};
use std::io::{BufWriter, Write};

fn ms(elapsed: Duration) -> f64 {
    elapsed.as_secs_f64() * 1_000.0
}

fn latency(mut values: Vec<f64>) -> Value {
    values.sort_by(f64::total_cmp);
    if values.is_empty() {
        return Value::Null;
    }
    let at = |percent: usize| values[(values.len() * percent).div_ceil(100) - 1];
    json!({"samples": values.len(), "p50_ms": at(50), "p95_ms": at(95), "p99_ms": at(99), "max_ms": at(100)})
}

fn plan(db: &Database, sql: &str, params: impl rusqlite::Params) -> Vec<String> {
    db.connection
        .prepare(&format!("EXPLAIN QUERY PLAN {sql}"))
        .unwrap()
        .query_map(params, |row| row.get::<_, String>(3))
        .unwrap()
        .map(|row| row.unwrap())
        .collect()
}

fn size(path: &Path) -> u64 {
    fs::metadata(path).map_or(0, |metadata| metadata.len())
}

fn synthetic(directory: &Path, files: usize, records: usize) -> u64 {
    let start = DateTime::parse_from_rfc3339("2023-01-02T10:00:00Z").unwrap();
    let mut bytes = 0;
    for file in 0..files {
        let day = start + TimeDelta::days(7 * file as i64);
        let path = directory.join(format!("Journal.{}.01.log", day.format("%Y-%m-%dT%H%M%S")));
        let mut writer = BufWriter::new(fs::File::create(&path).unwrap());
        let load = json!({"event":"LoadGame","timestamp":day,"FID":"J5","Commander":"Synthetic","ShipID":1});
        let filler = json!({"event":"ReceiveText","timestamp":day,"Message":"X".repeat(340)});
        let filler = filler.to_string();
        writeln!(writer, "{load}").unwrap();
        for index in 1..records {
            if index % 8 == 1 {
                let address = 1 + file * records + index;
                let jump = json!({"event":"FSDJump","timestamp":day,"StarSystem":format!("Synthetic {address}"),
                    "SystemAddress":address,"StarPos":[1,2,3],"JumpDist":14.0});
                writeln!(writer, "{jump}").unwrap();
            } else {
                writeln!(writer, "{filler}").unwrap();
            }
        }
        writer.flush().unwrap();
        bytes += size(&path);
    }
    bytes
}

#[test]
#[cfg(feature = "desktop")]
#[ignore = "matched synthetic scheduler with recorder disabled and enabled"]
fn measure_recorder_scheduler() {
    crate::flight_recorder::Recorder::synthetic_comparison(measure_scheduler_and_history);
}

#[test]
#[ignore = "matched local J5 profile"]
fn measure_scheduler_and_history() {
    let case = std::env::var("FRAMESHIFT_J5_CASE").unwrap_or_else(|_| "multi-year".into());
    let limit = if case == "single" {
        (1, 98_304)
    } else {
        (144, 384)
    };
    let profile = match case.as_str() {
        "eco" | "constrained" => ArchiveProfile::Eco,
        "performance" => ArchiveProfile::Performance,
        "single" | "multi-year" => ArchiveProfile::Balanced,
        _ => panic!("Unknown J5 case {case}"),
    };
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap().join("journals");
    fs::create_dir(&directory).unwrap();
    let database = temp.path().join("journal.sqlite");
    let wal = database.with_file_name("journal.sqlite-wal");
    let source_bytes = synthetic(&directory, limit.0, limit.1);
    let live = directory.join("Journal.2026-12-09T120000.01.log");
    let active = json!({"event":"LoadGame","timestamp":"2026-12-09T12:00:00Z",
        "FID":"J5","Commander":"Synthetic","ShipID":1});
    fs::write(&live, format!("{active}\n")).unwrap();

    let fresh = Instant::now();
    let mut db = Database::open(&database).unwrap();
    let open_ms = ms(fresh.elapsed());
    if case == "constrained" {
        db.connection
            .execute_batch("PRAGMA cache_size=-512")
            .unwrap();
    }
    let mut settings = ArchiveControl::default();
    settings.settings.profile = profile;
    let mut worker = Scheduler::open(directory.clone(), database.clone()).unwrap();
    worker.start_with(settings);
    let mut phase_wall = [Duration::ZERO; 4];
    let mut phase_work = [Duration::ZERO; 4];
    let mut transactions = Vec::new();
    let mut waits = Vec::new();
    let mut bytes = [0; 3];
    let mut live_latency = Vec::new();
    let mut readiness = None;
    let mut wall_start = Instant::now();
    let mut live_number = 0;
    let mut peak_wal = 0;
    let mut paused_ms = 0.0;
    let deadline = Instant::now() + Duration::from_secs(170);
    while worker.archive().phase != ArchivePhase::Ready {
        assert!(Instant::now() < deadline, "{:?}", worker.archive());
        worker.live_slice(&mut db, 0, &|| false).unwrap();
        let phase = match (&worker.builder, &worker.transfer) {
            (_, Some(transfer)) if !transfer.copying() => 3,
            (_, Some(_)) => 2,
            (Some(_), _) => 1,
            _ => 0,
        };
        if worker.live_ready() && readiness.is_none() {
            readiness = Some(ms(fresh.elapsed()));
        }
        let simulate = worker.live_ready() && live_number < 24 && phase == 1 + live_number / 8;
        if simulate {
            let mut out = fs::OpenOptions::new().append(true).open(&live).unwrap();
            let system = 200_000 + live_number;
            writeln!(out,"{}", json!({"event":"FSDJump","timestamp":Utc::now(),"StarSystem":format!("Live {system}"),"SystemAddress":system,"StarPos":[1,2,3]})).unwrap();
            live_number += 1;
        }
        let quantum = Instant::now();
        worker.lower_slice(&mut db, &|| false).unwrap();
        phase_work[phase] += quantum.elapsed();
        if let Some(batch) = worker.last_archive_batch.take() {
            if !batch.transaction.is_zero() {
                transactions.push(ms(batch.transaction));
                waits.push(ms(batch.writer_wait));
            }
            bytes[0] += batch.body_bytes;
            bytes[1] += batch.fingerprint_bytes;
            bytes[2] += batch.committed_bytes;
        }
        if simulate {
            assert_eq!(
                worker.live_slice(&mut db, 0, &|| false).unwrap().live_added,
                1
            );
            live_latency.push(ms(quantum.elapsed()));
        }
        if case == "constrained" && transactions.len() >= 4 && paused_ms == 0.0 {
            settings.apply(JournalSettingsChange::Pause);
            worker.apply_control(settings).unwrap();
            let before = worker.archive().committed_bytes;
            let paused_at = Instant::now();
            for _ in 0..10 {
                worker.lower_slice(&mut db, &|| false).unwrap();
                thread::sleep(Duration::from_millis(5));
            }
            assert_eq!(worker.archive().committed_bytes, before);
            settings.apply(JournalSettingsChange::Resume);
            worker.apply_control(settings).unwrap();
            paused_ms = ms(paused_at.elapsed());
        }
        peak_wal = peak_wal.max(size(&wal));
        if worker.busy() {
            thread::sleep(worker.polling_delay());
        } else {
            thread::sleep(Duration::from_millis(1));
        }
        phase_wall[phase] += wall_start.elapsed();
        wall_start = Instant::now();
    }
    let imported_ms = ms(fresh.elapsed());
    let records: usize = db
        .connection
        .query_row("SELECT COUNT(*) FROM journal_events", [], |row| row.get(0))
        .unwrap();
    assert_eq!(records, limit.0 * limit.1 + 1 + live_number);
    assert_eq!(db.state.events_processed, records as u64);
    let archive_commit_ms: f64 = transactions.iter().sum();
    let commander = "J5:Live";
    let history_plan = plan(&db, crate::db::explorer_history::HISTORY_SQL, [commander]);
    let replay_plan = plan(
        &db,
        journal_projection::REPLAY_SQL,
        rusqlite::params!["", -1, "", i64::MAX],
    );
    let mut history_ms = Vec::new();
    let mut ipc_bytes = 0;
    for _ in 0..5 {
        let read = Instant::now();
        let reader = rusqlite::Connection::open_with_flags(
            &database,
            rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
        )
        .unwrap();
        let history =
            crate::db::explorer_history::page(&reader, commander, &Default::default()).unwrap();
        assert_eq!(history.rows.len(), 30);
        ipc_bytes = serde_json::to_vec(&history).unwrap().len();
        history_ms.push(ms(read.elapsed()));
    }
    let mut stream = SnapshotStream::default();
    let snapshot_start = Instant::now();
    let snapshot = stream
        .publish(&db.state, false, json!({"status":"Watching"}))
        .unwrap();
    let snapshot_bytes = serde_json::to_vec(&snapshot).unwrap().len();
    let snapshot_ms = ms(snapshot_start.elapsed());
    let checkpoint: (i64, i64, i64) = db
        .connection
        .query_row("PRAGMA wal_checkpoint(PASSIVE)", [], |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?))
        })
        .unwrap();
    let db_bytes = size(&database);
    let mode: String = db
        .connection
        .query_row("PRAGMA journal_mode", [], |row| row.get(0))
        .unwrap();
    let synchronous: u32 = db
        .connection
        .query_row("PRAGMA synchronous", [], |row| row.get(0))
        .unwrap();
    drop(worker);
    drop(db);
    let start = Instant::now();
    let mut db = Database::open(&database).unwrap();
    let warm_open_ms = ms(start.elapsed());
    let mut worker = Scheduler::open(directory, database).unwrap();
    let warm_check = Instant::now();
    while worker.archive().phase != ArchivePhase::Ready {
        worker.live_slice(&mut db, 0, &|| false).unwrap();
        worker.lower_slice(&mut db, &|| false).unwrap();
        assert!(warm_check.elapsed() < Duration::from_secs(10));
    }
    let warm_verify_ms = ms(warm_check.elapsed());
    assert_eq!(worker.archive().committed_bytes, 0);
    let mut appended = Vec::new();
    for index in 0..20 {
        let mut out = fs::OpenOptions::new().append(true).open(&live).unwrap();
        writeln!(
            out,
            "{}",
            json!({"event":"FSDJump","timestamp":Utc::now(),
            "StarSystem":format!("Append {index}"),"SystemAddress":300_000+index,"StarPos":[1,2,3]})
        )
        .unwrap();
        let now = Instant::now();
        assert_eq!(
            worker.live_slice(&mut db, 0, &|| false).unwrap().live_added,
            1
        );
        appended.push(ms(now.elapsed()));
    }
    println!(
        "{}",
        json!({
            "case":case,"archive_files":limit.0,"archive_records":limit.0*limit.1,"source_bytes":source_bytes,
            "open_ms":open_ms,"live_ready_ms":readiness,"full_import_ms":imported_ms,
            "warm_open_ms":warm_open_ms,"warm_verify_ms":warm_verify_ms,"paused_ms":paused_ms,
            "phase_wall_ms":phase_wall.map(ms),"phase_inline_ms":phase_work.map(ms),
            "live_during_import":latency(live_latency),"live_after_import":latency(appended),
            "archive_commit":latency(transactions),"archive_commit_total_ms":archive_commit_ms,"archive_writer_wait":latency(waits),
            "history":latency(history_ms),"history_ipc_bytes":ipc_bytes,"snapshot_ms":snapshot_ms,"snapshot_bytes":snapshot_bytes,
            "body_bytes":bytes[0],"fingerprint_bytes":bytes[1],"committed_bytes":bytes[2],
            "database_bytes":db_bytes,"peak_wal_bytes":peak_wal,"wal_checkpoint":checkpoint,
            "sqlite_mode":mode,"sqlite_synchronous":synchronous,"history_plan":history_plan,"replay_plan":replay_plan
        })
    );
}
