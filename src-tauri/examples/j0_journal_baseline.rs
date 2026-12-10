//! J0 core benchmark. All journals and databases are generated in a new temporary directory.

use chrono::{NaiveDate, TimeDelta};
use frameshift_command_core::{db::Database, journal};
use serde_json::{json, Value};
use std::{
    error::Error,
    fs::{self, File, OpenOptions},
    io::{BufWriter, Write},
    path::{Path, PathBuf},
    sync::{Arc, Barrier, Mutex},
    thread,
    time::{Duration, Instant},
};

const SEED: u64 = 20_261_208;
const CORPORA: [(&str, usize, usize); 5] = [
    ("empty", 0, 0),
    ("small", 2, 128),
    ("multi-year", 144, 384),
    ("single", 1, 98_304),
    ("stress", 144, 4_096),
];

fn main() -> Result<(), Box<dyn Error>> {
    let argument = std::env::args().nth(1).ok_or("Specify a scenario")?;
    let incremental = argument.starts_with("j2-");
    let scenario = argument.strip_prefix("j2-").unwrap_or(&argument);
    if scenario == "sqlite-lock" {
        println!("{}", sqlite_lock()?);
        return Ok(());
    }
    let native = scenario.strip_prefix("native-");
    let during = scenario == "during";
    let corpus = match native.unwrap_or(scenario) {
        "during" | "warm" | "appended" => "multi-year",
        "disconnected" => "empty",
        name => name,
    };
    let &(_, file_count, lines_per_file) =
        CORPORA.iter().find(|(name, _, _)| *name == corpus).ok_or(
            "Scenarios: empty, small, multi-year, single, stress, during, sqlite-lock, native-*",
        )?;
    let root = tempfile::Builder::new()
        .prefix("frameshift-j0-")
        .tempdir()?;
    let directory = root.path().join("journals");
    fs::create_dir(&directory)?;
    let paths = make_corpus(&directory, file_count, lines_per_file)?;
    let bytes = paths.iter().try_fold(0, |sum, path| {
        Ok::<_, std::io::Error>(sum + fs::metadata(path)?.len())
    })?;
    let mut result = json!({
        "scenario": scenario, "seed": SEED, "files": file_count, "bytes": bytes,
        "events": file_count * lines_per_file,
    });
    if let Some(native) = native {
        prepare_native(root.path(), &directory, &paths, native)?;
        result["root"] = json!(root.keep());
        println!("{result}");
        return Ok(());
    }
    let db_path = root.path().join("synthetic.sqlite");
    let counters_before = windows_counters();
    let started = Instant::now();
    let mut db = Database::open(&db_path)?;
    result["fresh_open_ms"] = json!(ms(started.elapsed()));
    if during {
        result["during"] = live_during_scan(db, &directory, file_count * lines_per_file)?;
    } else {
        let started = Instant::now();
        let imported = measured_scan(&mut db, &directory, incremental, &mut result, "fresh")?;
        result["fresh_scan_ms"] = json!(ms(started.elapsed()));
        assert_eq!(imported, file_count * lines_per_file);
        drop(db);

        let started = Instant::now();
        let mut db = Database::open(&db_path)?;
        result["warm_open_ms"] = json!(ms(started.elapsed()));
        let started = Instant::now();
        assert_eq!(
            measured_scan(&mut db, &directory, incremental, &mut result, "warm")?,
            0
        );
        result["warm_unchanged_scan_ms"] = json!(ms(started.elapsed()));
        drop(db);

        if let Some(active) = paths.last() {
            let added = append(&directory, Some(active))?;
            let started = Instant::now();
            let mut db = Database::open(&db_path)?;
            result["appended_open_ms"] = json!(ms(started.elapsed()));
            let started = Instant::now();
            assert_eq!(
                measured_scan(&mut db, &directory, incremental, &mut result, "appended")?,
                added
            );
            result["appended_scan_ms"] = json!(ms(started.elapsed()));
            result["appended_events"] = json!(added);
        }
    }
    result["sqlite_bytes_after_close"] = json!(fs::metadata(db_path)?.len());
    if let (Some(before), Some(after)) = (counters_before, windows_counters()) {
        let [cpu_before, read_before, write_before, _] = before;
        let [cpu_after, read_after, write_after, peak] = after;
        result["core_aggregate"] = json!({
            "cpu_ms": (cpu_after - cpu_before) as f64 / 10_000.0,
            "logical_read_bytes": read_after - read_before,
            "logical_write_bytes": write_after - write_before,
            "process_peak_working_set_bytes": peak,
        });
    }
    println!("{result}");
    Ok(())
}

fn measured_scan(
    db: &mut Database,
    directory: &Path,
    incremental: bool,
    result: &mut Value,
    phase: &str,
) -> Result<usize, Box<dyn Error>> {
    if incremental {
        let metrics = journal::scan_with_metrics(db, directory)?;
        let accepted = metrics.accepted;
        result[format!("{phase}_scan_metrics")] = json!(metrics);
        Ok(accepted)
    } else {
        Ok(journal::scan(db, directory, true)?)
    }
}

fn prepare_native(
    root: &Path,
    directory: &Path,
    paths: &[PathBuf],
    scenario: &str,
) -> Result<(), Box<dyn Error>> {
    let data = root.join("data");
    fs::create_dir(&data)?;
    if scenario == "disconnected" {
        return Ok(());
    }
    // A configured but empty database models startup auto-connect before any import.
    let mut db = Database::open(&data.join("frameshift.sqlite"))?;
    let canonical = directory.canonicalize()?;
    db.set_pref("journal_directory", &json!(canonical))?;
    if matches!(scenario, "warm" | "appended") {
        journal::scan(&mut db, &canonical, true)?;
    }
    if scenario == "appended" {
        append(directory, paths.last().map(PathBuf::as_path))?;
    }
    Ok(())
}

fn sqlite_lock() -> Result<Value, Box<dyn Error>> {
    let root = tempfile::tempdir()?;
    let path = root.path().join("lock.sqlite");
    let db = Database::open(&path)?;
    let blocker = rusqlite::Connection::open(path)?;
    blocker.execute_batch("BEGIN IMMEDIATE")?;
    let start = Barrier::new(2);
    let elapsed = thread::scope(|scope| {
        let release_start = &start;
        let release = scope.spawn(move || {
            release_start.wait();
            thread::sleep(Duration::from_millis(125));
            blocker.execute_batch("ROLLBACK")
        });
        start.wait();
        let started = Instant::now();
        let result = db.set_pref("j0_synthetic", &json!(true));
        let elapsed = started.elapsed();
        release.join().map_err(|_| "SQLite blocker failed")??;
        result?;
        Ok::<_, Box<dyn Error>>(elapsed)
    })?;
    assert_eq!(db.get_pref("j0_synthetic")?, Some(json!(true)));
    Ok(json!({"scenario": "sqlite-lock", "configured_hold_ms": 125, "write_ms": ms(elapsed)}))
}

fn make_corpus(directory: &Path, files: usize, lines: usize) -> std::io::Result<Vec<PathBuf>> {
    let mut paths = Vec::with_capacity(files);
    for file in 0..files {
        let year = 2014 + (file / 12) as i32;
        let month = (file % 12 + 1) as u32;
        let start = NaiveDate::from_ymd_opt(year, month, 1)
            .and_then(|date| date.and_hms_opt(0, 0, 0))
            .expect("synthetic corpus uses valid dates");
        let path = directory.join(format!("Journal.{}T000000.01.log", start.date()));
        let mut writer = BufWriter::new(File::create(&path)?);
        for line in 0..lines {
            let sequence = SEED + (file * lines + line) as u64;
            let timestamp = (start + TimeDelta::seconds(line as i64)).and_utc();
            let timestamp = timestamp.to_rfc3339_opts(chrono::SecondsFormat::Secs, true);
            write_line(&mut writer, &timestamp, synthetic_event(line, sequence))?;
        }
        writer.flush()?;
        paths.push(path);
    }
    Ok(paths)
}

fn synthetic_event(line: usize, sequence: u64) -> Value {
    match line {
        0 => {
            json!({"event": "Fileheader", "language": "English/UK", "gameversion": "4.0", "part": 1})
        }
        1 => {
            json!({"event": "LoadGame", "Commander": "Synthetic", "FID": "J0-SYNTHETIC", "Ship": "sidewinder", "ShipID": 1, "Credits": 1000, "GameMode": "Solo"})
        }
        _ => match line % 8 {
            0 => {
                json!({"event": "FSDJump", "StarSystem": format!("Synthetic {sequence}"), "SystemAddress": sequence, "StarPos": [12.0, 0.0, 12.0], "JumpDist": 12.0, "FuelLevel": 5.0})
            }
            1 => {
                json!({"event": "Scan", "BodyName": format!("Synthetic {sequence} A"), "SystemAddress": sequence - 1, "BodyID": 1, "ScanType": "Detailed", "PlanetClass": "Rocky body", "MassEM": 0.2, "Radius": 1800000.0})
            }
            2 => {
                json!({"event": "MaterialCollected", "Category": "Raw", "Name": "iron", "Count": 1})
            }
            3 => {
                json!({"event": "ReceiveText", "From": "Synthetic", "Message": format!("Synthetic record {sequence}")})
            }
            4 => {
                json!({"event": "FSSDiscoveryScan", "SystemAddress": sequence - 4, "Progress": 1.0, "BodyCount": 2, "NonBodyCount": 0})
            }
            5 => json!({"event": "Died", "KillerName": format!("Synthetic {sequence}")}),
            6 => json!({"event": "Repair", "Item": "hull", "Cost": sequence}),
            _ => {
                json!({"event": "ReceiveText", "From": "Synthetic", "Message": format!("Synthetic record {sequence}")})
            }
        },
    }
}

fn write_line(writer: &mut impl Write, timestamp: &str, mut event: Value) -> std::io::Result<()> {
    event["timestamp"] = json!(timestamp);
    serde_json::to_writer(&mut *writer, &event)?;
    writeln!(writer)
}

fn append(directory: &Path, existing: Option<&Path>) -> std::io::Result<usize> {
    let new_path = directory.join("Journal.2026-12-08T120000.01.log");
    let mut file = OpenOptions::new()
        .append(true)
        .create_new(existing.is_none())
        .open(existing.unwrap_or(&new_path))?;
    let mut added = 0;
    if existing.is_none() {
        write_line(&mut file, "2026-12-08T12:00:00Z", synthetic_event(0, 0))?;
        write_line(&mut file, "2026-12-08T12:00:01Z", synthetic_event(1, 0))?;
        added += 2;
    }
    write_line(&mut file, "2026-12-08T12:00:02Z", synthetic_event(3, 0))?;
    Ok(added + 1)
}

fn live_during_scan(db: Database, directory: &Path, expected: usize) -> Result<Value, String> {
    let db = Arc::new(Mutex::new(db));
    let mut archive = db.lock().map_err(|error| error.to_string())?;
    let started = Instant::now();
    let paths = journal::journal_files(directory).map_err(|error| error.message)?;
    let result = thread::scope(|scope| {
        let arrival = scope.spawn(|| {
            thread::sleep(Duration::from_millis(25));
            let added = append(directory, None).map_err(|error| error.to_string())?;
            let appended = Instant::now();
            let before_lock = Instant::now();
            let mut live = db.lock().map_err(|error| error.to_string())?;
            let waited = before_lock.elapsed();
            let path = directory.join("Journal.2026-12-08T120000.01.log");
            assert_eq!(journal::scan_changed(&mut live, directory, &[path])?, added);
            Ok::<_, String>((appended, waited, appended.elapsed()))
        });
        let scan = paths.iter().try_fold(0, |total, path| {
            journal::import_file(&mut archive, path, true).map(|added| total + added)
        });
        let finished = Instant::now();
        drop(archive);
        let (appended, waited, visibility) = arrival.join().map_err(|_| "Probe failed")??;
        assert_eq!(scan?, expected);
        assert!(appended < finished, "Corpus completed before the append");
        Ok::<_, String>(json!({
            "archive_scan_ms": ms(finished - started), "append_at_ms": ms(appended - started),
            "shared_mutex_wait_ms": ms(waited), "append_to_core_visible_ms": ms(visibility),
        }))
    });
    result
}

fn ms(duration: Duration) -> f64 {
    duration.as_secs_f64() * 1_000.0
}

#[cfg(all(windows, feature = "desktop"))]
fn windows_counters() -> Option<[u64; 4]> {
    use windows::Win32::{
        Foundation::FILETIME,
        System::{
            ProcessStatus::{K32GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS},
            Threading::{GetCurrentProcess, GetProcessIoCounters, GetProcessTimes, IO_COUNTERS},
        },
    };
    let mut created = FILETIME::default();
    let mut exited = FILETIME::default();
    let mut kernel = FILETIME::default();
    let mut user = FILETIME::default();
    let mut io = IO_COUNTERS::default();
    let mut memory = PROCESS_MEMORY_COUNTERS {
        cb: size_of::<PROCESS_MEMORY_COUNTERS>() as u32,
        ..Default::default()
    };
    // SAFETY: the pseudo-handle is for this process and each output points to a correctly sized local value.
    unsafe {
        let process = GetCurrentProcess();
        GetProcessTimes(process, &mut created, &mut exited, &mut kernel, &mut user).ok()?;
        GetProcessIoCounters(process, &mut io).ok()?;
        let size = memory.cb;
        K32GetProcessMemoryInfo(process, &mut memory, size)
            .ok()
            .ok()?;
    }
    let ticks =
        |value: FILETIME| (u64::from(value.dwHighDateTime) << 32) | u64::from(value.dwLowDateTime);
    Some([
        ticks(kernel) + ticks(user),
        io.ReadTransferCount,
        io.WriteTransferCount,
        memory.PeakWorkingSetSize as u64,
    ])
}

#[cfg(not(all(windows, feature = "desktop")))]
fn windows_counters() -> Option<[u64; 4]> {
    None
}
