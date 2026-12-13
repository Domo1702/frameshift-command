use super::{append, event, rows, system, *};
use std::io::BufWriter;

const SEED: i64 = 20_261_208;
const START: i64 = 1_577_836_800_000; // 2020-01-01T00:00:00Z
const WEEK: i64 = 7 * 24 * 60 * 60 * 1000;

struct Fixture {
    paths: Vec<PathBuf>,
    late: Vec<u8>,
    accepted: usize,
    start: String,
    end: String,
}

fn generate(directory: &Path, sessions: usize, mixed_lines: usize, single_lines: usize) -> Fixture {
    let mut paths = Vec::new();
    let mut late = Vec::new();
    let mut accepted = 0;
    for session in 0..sessions {
        let at = START + session as i64 * WEEK;
        let stamp = DateTime::from_timestamp_millis(at).unwrap();
        let fid = format!("QA-{}", session % 3);
        for part in 1..=2 {
            let path = directory.join(format!(
                "Journal.{}.{part:02}.log",
                stamp.format("%Y-%m-%dT%H%M%S")
            ));
            let count = if session == 2 && part == 1 {
                single_lines
            } else if part == 1 {
                5
            } else {
                mixed_lines + session % 11
            };
            let mut data = Vec::new();
            let newline = if session % 2 == 0 { "\r\n" } else { "\n" };
            for index in 0..count {
                let id = SEED + session as i64 * 262_144 + part as i64 * 65_536 + index as i64;
                let (kind, fields) = match index {
                    0 => (
                        "Fileheader",
                        json!({"part":part,"gameversion":"4.0","language":"English/UK"}),
                    ),
                    1 => (
                        "LoadGame",
                        json!({"FID":fid,"Commander":fid,"ShipID":session+1,"Ship":"CobraMkIV"}),
                    ),
                    2 if part == 2 => (
                        "Location",
                        json!({"StarSystem":format!("Fixture {id}"),"SystemAddress":id,"StarPos":[1,2,3]}),
                    ),
                    i if i % 16 == 2 => (
                        "FSDJump",
                        json!({"StarSystem":format!("Fixture {id}"),"SystemAddress":id,"StarPos":[1,2,3],"JumpDist":14}),
                    ),
                    i if i % 16 == 3 => (
                        "MaterialCollected",
                        json!({"Name":"nickel","Category":"Raw","Count":1}),
                    ),
                    i if i % 16 == 4 => ("UnknownJ6Event", json!({"Sequence":id})),
                    _ => ("ReceiveText", json!({"Message":"X".repeat(680)})),
                };
                data.write_all(
                    event(at + 10_000 * (part as i64 - 1) + index as i64, kind, fields).as_bytes(),
                )
                .unwrap();
                data.write_all(newline.as_bytes()).unwrap();
            }
            if session == 1 && part == 1 {
                data.extend_from_slice(b"{malformed}\r\n");
            }
            if session == 3 && part == 1 {
                late = data;
            } else {
                let mut out = BufWriter::new(fs::File::create(&path).unwrap());
                out.write_all(&data).unwrap();
                out.flush().unwrap();
            }
            accepted += count;
            paths.push(path);
        }
    }
    Fixture {
        paths,
        late,
        accepted,
        start: DateTime::from_timestamp_millis(START).unwrap().to_rfc3339(),
        end: DateTime::from_timestamp_millis(START + (sessions as i64 - 1) * WEEK)
            .unwrap()
            .to_rfc3339(),
    }
}

fn raw_digest(db: &Database) -> String {
    use sha2::{Digest, Sha256};
    let mut digest = Sha256::new();
    let mut query = db.connection.prepare(
        "SELECT source,position,digest,event FROM journal_events ORDER BY source,position,digest"
    ).unwrap();
    let mut records = query.query([]).unwrap();
    while let Some(row) = records.next().unwrap() {
        for column in [0, 2, 3] {
            digest.update(row.get_ref(column).unwrap().as_str().unwrap().as_bytes());
            digest.update([0]);
        }
        digest.update(row.get::<_, u64>(1).unwrap().to_le_bytes());
    }
    format!("{:x}", digest.finalize())
}

fn step(scheduler: &mut Scheduler, db: &mut Database) -> usize {
    let live = scheduler.live_slice(db, 0, &|| false).unwrap().live_added;
    scheduler.lower_slice(db, &|| false).unwrap();
    live
}

fn exercise(sessions: usize, mixed_lines: usize, single_lines: usize) {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap().join("journals");
    fs::create_dir(&directory).unwrap();
    let path = temp.path().join("engine.sqlite");
    let wal = path.with_file_name("engine.sqlite-wal");
    let manifest = generate(&directory, sessions, mixed_lines, single_lines);
    let active = manifest.paths.last().unwrap();
    let cut = event(
        START + (sessions as i64 - 1) * WEEK + 30_000,
        "ShieldState",
        json!({"ShieldsUp":true}),
    );
    let (left, right) = cut.split_at(cut.len() / 2);
    OpenOptions::new()
        .append(true)
        .open(active)
        .unwrap()
        .write_all(left.as_bytes())
        .unwrap();
    let begin = Instant::now();
    let mut db = Database::open(&path).unwrap();
    let cold_open_ms = begin.elapsed().as_secs_f64() * 1_000.0;
    let marker_time = START + sessions as i64 * WEEK;
    let clock = DateTime::from_timestamp_millis(marker_time).unwrap();
    db = db.with_read_time(clock);
    let mut scheduler = Scheduler::open(directory.clone(), path.clone()).unwrap();
    let mut control = ArchiveControl::default();
    let mut live_admitted = 0;
    let mut peak_wal = 0;
    let mut live_ready_ms = None;
    let deadline = Instant::now() + Duration::from_secs(240);
    while scheduler.archive().committed_bytes == 0 || !scheduler.live_ready() {
        live_admitted += step(&mut scheduler, &mut db);
        if scheduler.live_ready() && live_ready_ms.is_none() {
            live_ready_ms = Some(begin.elapsed().as_secs_f64() * 1_000.0);
        }
        peak_wal = peak_wal.max(fs::metadata(&wal).map_or(0, |f| f.len()));
        assert!(Instant::now() < deadline);
    }
    assert_eq!(live_admitted, 0);
    let checkpoint = scheduler.archive().committed_bytes;
    control.apply(JournalSettingsChange::Pause);
    scheduler.apply_control(control).unwrap();
    append(active, right);
    append(
        active,
        &event(
            marker_time,
            "FSDJump",
            json!({"StarSystem":"J6 live marker","SystemAddress":SEED,"StarPos":[10,20,30]}),
        ),
    );
    let append_start = Instant::now();
    let mut live_ms = None;
    for _ in 0..5 {
        scheduler.hint(active);
        let observed = step(&mut scheduler, &mut db);
        live_admitted += observed;
        if observed != 0 {
            live_ms = Some(append_start.elapsed().as_secs_f64() * 1_000.0);
        }
    }
    assert_eq!(scheduler.archive().committed_bytes, checkpoint);
    assert_eq!(live_admitted, 1);
    assert_eq!(system(&db), Some("J6 live marker"));
    let shutdown = Instant::now();
    drop(scheduler);
    drop(db);
    let scheduler_close_ms = shutdown.elapsed().as_secs_f64() * 1_000.0;

    fs::write(&manifest.paths[6], &manifest.late).unwrap();
    let sources: Vec<_> = manifest
        .paths
        .iter()
        .map(|file| {
            let bytes = fs::read(file).unwrap();
            (bytes.len(), crate::db::digest(&bytes))
        })
        .collect();
    let mut db = Database::open(&path).unwrap().with_read_time(clock);
    let mut scheduler = Scheduler::open(directory.clone(), path.clone()).unwrap();
    scheduler.start_with(control);
    while !scheduler.live_ready() {
        live_admitted += step(&mut scheduler, &mut db);
        assert!(Instant::now() < deadline);
    }
    assert_eq!(scheduler.archive().phase, ArchivePhase::Paused);
    assert_eq!(scheduler.archive().committed_bytes, 0);
    control.apply(JournalSettingsChange::Resume);
    scheduler.apply_control(control).unwrap();
    scheduler.recover();
    while !matches!(
        scheduler.archive().phase,
        ArchivePhase::Ready | ArchivePhase::Degraded | ArchivePhase::Failed
    ) {
        live_admitted += step(&mut scheduler, &mut db);
        peak_wal = peak_wal.max(fs::metadata(&wal).map_or(0, |f| f.len()));
        assert!(Instant::now() < deadline, "{:?}", scheduler.archive());
        std::thread::sleep(Duration::from_millis(1));
    }
    let elapsed_ms = begin.elapsed().as_secs_f64() * 1_000.0;
    assert_eq!(scheduler.archive().phase, ArchivePhase::Degraded);
    assert_eq!(scheduler.archive().failed_files, 1);
    assert_eq!(
        rows(
            &db,
            "SELECT COUNT(*) FROM diagnostics WHERE file_generation IS NOT NULL"
        ),
        1
    );
    assert_eq!(live_admitted, 1);
    assert_eq!(db.state.events_processed, (manifest.accepted + 2) as u64);

    let oracle_started = Instant::now();
    let mut reference = Database::open(&temp.path().join("reference.sqlite"))
        .unwrap()
        .with_read_time(clock);
    assert_eq!(
        journal::scan(&mut reference, &directory, true).unwrap(),
        manifest.accepted + 2
    );
    assert_eq!(raw_digest(&db), raw_digest(&reference));
    assert_eq!(db.state.events_processed, reference.state.events_processed);
    assert_eq!(db.state.active, reference.state.active);
    assert_eq!(db.state.commanders.len(), 3);
    for (id, commander) in &db.state.commanders {
        let clean = &reference.state.commanders[id];
        assert_eq!(commander.current_ship, clean.current_ship);
        assert_eq!(commander.system_name(), clean.system_name());
        let materials = |commander: &crate::state::Commander| {
            commander
                .materials
                .iter()
                .map(|(key, value)| (key.clone(), value.count))
                .collect::<Vec<_>>()
        };
        assert_eq!(materials(commander), materials(clean));
        assert_eq!(
            commander.known_systems.keys().collect::<Vec<_>>(),
            clean.known_systems.keys().collect::<Vec<_>>()
        );
        let from = |db: &Database| {
            db.explorer_history(id)
                .unwrap()
                .into_iter()
                .map(|row| row.id)
                .collect::<Vec<_>>()
        };
        assert_eq!(from(&db), from(&reference));
    }
    let oracle_ms = oracle_started.elapsed().as_secs_f64() * 1_000.0;
    for (path, (len, digest)) in manifest.paths.iter().zip(sources.iter()) {
        let bytes = fs::read(path).unwrap();
        assert_eq!(bytes.len(), *len);
        assert_eq!(crate::db::digest(&bytes), *digest);
    }
    let bytes: usize = sources.iter().map(|(len, _)| len).sum();
    println!(
        "{}",
        json!({
            "seed":SEED,"start":manifest.start,"last_session":manifest.end,"files":manifest.paths.len(),
            "records":manifest.accepted+2,"malformed":1,"bytes":bytes,
            "parity":true,"live_admitted":live_admitted,"history_admitted":0,
            "cold_open_ms":cold_open_ms,"live_ready_ms":live_ready_ms,"live_commit_ms":live_ms,
            "scheduler_drop_and_db_close_ms":scheduler_close_ms,"elapsed_ms":elapsed_ms,"oracle_ms":oracle_ms,
            "database_bytes":fs::metadata(&path).unwrap().len(),"peak_wal_bytes":peak_wal,
        })
    );
}

#[test]
fn mixed_journals_match_clean_import_after_restart() {
    exercise(40, 24, 768);
}

#[test]
#[ignore = "opt-in mixed release stress corpus"]
fn large_mixed_journals_match_clean_import_after_restart() {
    exercise(144, 512, 16_384);
}

#[test]
#[ignore = "J0 matched corpus on a disposable directory"]
fn measure_j0_fixture() {
    let root =
        PathBuf::from(std::env::var_os("FRAMESHIFT_J6_J0_FIXTURE").expect("J0 fixture root"));
    let root = root.canonicalize().unwrap();
    assert_eq!(
        root.parent(),
        Some(std::env::temp_dir().canonicalize().unwrap().as_path())
    );
    assert!(root
        .file_name()
        .unwrap()
        .to_string_lossy()
        .starts_with("frameshift-j0-"));
    let directory = root.join("journals");
    let files = journal::journal_files(&directory).unwrap();
    let expected = files
        .iter()
        .map(|file| {
            fs::read(file)
                .unwrap()
                .iter()
                .filter(|&&byte| byte == b'\n')
                .count()
        })
        .sum::<usize>();
    let bytes = files
        .iter()
        .map(|file| fs::metadata(file).unwrap().len())
        .sum::<u64>();
    let path = root.join("j6.sqlite");
    assert!(!path.exists());
    let wal = path.with_file_name("j6.sqlite-wal");
    let counters_before = counters();
    let cold = Instant::now();
    let mut db = Database::open(&path).unwrap();
    let open_ms = cold.elapsed().as_secs_f64() * 1000.0;
    let imported = Instant::now();
    let mut scheduler = Scheduler::open(directory.clone(), path.clone()).unwrap();
    let mut live_ready_ms = None;
    let mut peak_wal = 0;
    let mut reads = [0; 3];
    let deadline = Instant::now() + Duration::from_secs(240);
    // Archive coverage excludes the active tail, which can still be catching up.
    while !scheduler.live_ready() || scheduler.archive().phase != ArchivePhase::Ready {
        let live = scheduler.live_slice(&mut db, 0, &|| false).unwrap();
        reads[0] += live.body_bytes;
        reads[1] += live.fingerprint_bytes;
        reads[2] += live.parsed_lines;
        if scheduler.live_ready() && live_ready_ms.is_none() {
            live_ready_ms = Some(cold.elapsed().as_secs_f64() * 1000.0);
        }
        scheduler.lower_slice(&mut db, &|| false).unwrap();
        if let Some(batch) = scheduler.last_archive_batch.take() {
            reads[0] += batch.body_bytes;
            reads[1] += batch.fingerprint_bytes;
            reads[2] += batch.parsed_lines;
        }
        peak_wal = peak_wal.max(fs::metadata(&wal).map_or(0, |f| f.len()));
        assert!(Instant::now() < deadline, "{:?}", scheduler.archive());
        if scheduler.live_ready() && !scheduler.busy() {
            thread::sleep(Duration::from_millis(1));
        }
    }
    let fresh_import_ms = imported.elapsed().as_secs_f64() * 1000.0;
    assert_eq!(
        rows(&db, "SELECT COUNT(*) FROM journal_events"),
        expected as i64
    );
    assert_eq!(db.state.events_processed, expected as u64);
    let close = Instant::now();
    drop(scheduler);
    drop(db);
    let close_ms = close.elapsed().as_secs_f64() * 1000.0;
    let warm = Instant::now();
    let mut db = Database::open(&path).unwrap();
    let warm_open_ms = warm.elapsed().as_secs_f64() * 1000.0;
    let verify = Instant::now();
    let mut scheduler = Scheduler::open(directory, path.clone()).unwrap();
    let mut warm_reads = [0; 3];
    while !scheduler.live_ready() || scheduler.archive().phase != ArchivePhase::Ready {
        let tail = scheduler.live_slice(&mut db, 0, &|| false).unwrap();
        warm_reads[0] += tail.body_bytes;
        warm_reads[1] += tail.fingerprint_bytes;
        warm_reads[2] += tail.parsed_lines;
        scheduler.lower_slice(&mut db, &|| false).unwrap();
        if let Some(batch) = scheduler.last_archive_batch.take() {
            warm_reads[0] += batch.body_bytes;
            warm_reads[1] += batch.fingerprint_bytes;
            warm_reads[2] += batch.parsed_lines;
        }
        assert!(verify.elapsed() < Duration::from_secs(30));
    }
    let warm_verify_ms = verify.elapsed().as_secs_f64() * 1000.0;
    assert_eq!(warm_reads[2], 0);
    assert_eq!(scheduler.archive().committed_bytes, 0);
    assert_eq!(
        rows(&db, "SELECT COUNT(*) FROM journal_events"),
        expected as i64
    );
    drop(scheduler);
    drop(db);
    let appended_ms = files.last().map(|tail| {
        append(
            tail,
            &event(
                1_796_731_202_000,
                "ReceiveText",
                json!({"From":"Synthetic","Message":"Synthetic record 0"}),
            ),
        );
        let started = Instant::now();
        let mut db = Database::open(&path).unwrap();
        let mut scheduler = Scheduler::open(root.join("journals"), path.clone()).unwrap();
        while !scheduler.live_ready() || scheduler.archive().phase != ArchivePhase::Ready {
            step(&mut scheduler, &mut db);
            assert!(started.elapsed() < Duration::from_secs(30));
        }
        assert_eq!(
            rows(&db, "SELECT COUNT(*) FROM journal_events"),
            expected as i64 + 1
        );
        started.elapsed().as_secs_f64() * 1000.0
    });
    let aggregate = counters_before.zip(counters()).map(|(before, after)| {
        json!({
            "cpu_ms": (after[0]-before[0]) as f64/10_000.0,
            "logical_read_bytes": after[1]-before[1],
            "logical_write_bytes": after[2]-before[2],
            "process_peak_working_set_bytes": after[3]
        })
    });
    println!(
        "{}",
        json!({
            "seed":SEED,"files":files.len(),"bytes":bytes,"records":expected,
            "cold_open_ms":open_ms,"live_ready_ms":live_ready_ms,"fresh_import_ms":fresh_import_ms,
            "warm_open_ms":warm_open_ms,"warm_verify_ms":warm_verify_ms,"scheduler_drop_and_db_close_ms":close_ms,
            "database_bytes":fs::metadata(&path).unwrap().len(),"peak_wal_bytes":peak_wal,
            "appended_open_and_verify_ms":appended_ms,"core_aggregate":aggregate,
            "fresh_reads":{"body_bytes":reads[0],"fingerprint_bytes":reads[1],"parsed_lines":reads[2]},
            "warm_reads":{"body_bytes":warm_reads[0],"fingerprint_bytes":warm_reads[1],"parsed_lines":warm_reads[2]},
        })
    );
}

#[cfg(all(windows, feature = "desktop"))]
fn counters() -> Option<[u64; 4]> {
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
    // SAFETY: the pseudo-handle refers to this process and each output is a sized local value.
    unsafe {
        let process = GetCurrentProcess();
        GetProcessTimes(process, &mut created, &mut exited, &mut kernel, &mut user).ok()?;
        GetProcessIoCounters(process, &mut io).ok()?;
        K32GetProcessMemoryInfo(
            process,
            &mut memory,
            size_of::<PROCESS_MEMORY_COUNTERS>() as u32,
        )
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
fn counters() -> Option<[u64; 4]> {
    None
}

#[cfg(windows)]
#[test]
fn exclusive_history_file_access_is_reported_and_retry_keeps_live_state() {
    use super::load;
    use std::os::windows::fs::OpenOptionsExt;
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap();
    let database = directory.join("engine.sqlite");
    let old = directory.join("Journal.2020-01-01T120000.01.log");
    let live = directory.join("Journal.2020-02-01T120000.01.log");
    load(&old, START, "OLDER", 1, "Older");
    load(&live, START + WEEK, "LIVE", 2, "Live");
    let lock = OpenOptions::new()
        .read(true)
        .share_mode(0)
        .open(&old)
        .unwrap();
    let mut db = Database::open(&database).unwrap();
    let mut scheduler = Scheduler::open(directory, database).unwrap();
    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive().phase, ArchivePhase::Degraded);
    assert_eq!(scheduler.archive().failed_files, 1);
    assert!(scheduler.live_ready());
    assert_eq!(system(&db), Some("Live"));
    drop(lock);
    let mut control = ArchiveControl::default();
    control.apply(JournalSettingsChange::Retry);
    scheduler.apply_control(control).unwrap();
    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive().phase, ArchivePhase::Ready);
    assert_eq!(rows(&db, "SELECT COUNT(*) FROM journal_events"), 4);
    assert_eq!(system(&db), Some("Live"));
}
