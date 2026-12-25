use super::*;
use crate::db::Database;
use chrono::{DateTime, Utc};
use serde_json::{json, Value};
use std::{fs::OpenOptions, io::Write};

#[path = "release_tests.rs"]
mod release_tests;

fn event(at: i64, kind: &str, mut value: Value) -> String {
    value["timestamp"] = json!(DateTime::from_timestamp_millis(at).unwrap().to_rfc3339());
    value["event"] = json!(kind);
    value.to_string()
}

fn append(path: &Path, line: &str) {
    let mut file = OpenOptions::new()
        .append(true)
        .create(true)
        .open(path)
        .unwrap();
    writeln!(file, "{line}").unwrap();
}

fn load(path: &Path, at: i64, fid: &str, ship: u64, system: &str) {
    append(
        path,
        &event(
            at,
            "LoadGame",
            json!({"FID":fid, "Commander":fid, "ShipID":ship, "Ship":"CobraMkIV"}),
        ),
    );
    append(path, &event(at, "Location", json!({"StarSystem":system})));
}

fn material(now: i64) -> String {
    event(
        now,
        "MaterialCollected",
        json!({"Name":"nickel","Category":"Raw","Count":1}),
    )
}

fn rows(db: &Database, sql: &str) -> i64 {
    db.connection.query_row(sql, [], |row| row.get(0)).unwrap()
}

#[test]
fn pausing_keeps_archive_checkpoints_and_live_appends_then_resumes_after_reconnect() {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap();
    let database = directory.join("engine.sqlite");
    let old = directory.join("Journal.2026-01-01T120000.01.log");
    let tail = directory.join("Journal.2026-01-02T120000.01.log");
    let now = Utc::now().timestamp_millis();
    load(&old, now - 60_000, "ARCHIVE", 1, "Archive");
    for serial in 0..800 {
        append(&old, &material(now - 59_000 + serial));
    }
    load(&tail, now, "LIVE", 2, "Live");
    let mut db = Database::open(&database).unwrap();
    let mut scheduler = Scheduler::open(directory.clone(), database.clone()).unwrap();
    let mut control = ArchiveControl::default();
    scheduler.lower_slice(&mut db, &|| false).unwrap();
    scheduler.live_slice(&mut db, 0, &|| false).unwrap();
    scheduler.lower_slice(&mut db, &|| false).unwrap();
    let before = scheduler.archive();
    assert_eq!(before.discovered, 2);
    assert_eq!(before.examined, 0);
    assert!(before.committed_bytes > 0);
    assert!(before.committed_bytes < fs::metadata(&old).unwrap().len());
    assert!(before.bytes_per_second > 0);
    control.apply(JournalSettingsChange::Pause);
    scheduler.apply_control(control).unwrap();
    for _ in 0..4 {
        scheduler.lower_slice(&mut db, &|| false).unwrap();
    }
    assert_eq!(scheduler.archive().phase, ArchivePhase::Paused);
    assert_eq!(scheduler.archive().committed_bytes, before.committed_bytes);
    let checkpoint = |db: &Database| {
        rows(
            db,
            "SELECT position FROM journal_files WHERE path LIKE '%2026-01-01%' AND phase=0",
        )
    };
    assert_eq!(checkpoint(&db) as u64, before.committed_bytes);
    append(&tail, &material(now + 1_000));
    assert_eq!(
        scheduler
            .live_slice(&mut db, 0, &|| false)
            .unwrap()
            .live_added,
        1
    );
    control.apply(JournalSettingsChange::Resume);
    scheduler.apply_control(control).unwrap();
    assert_eq!(scheduler.archive().job, before.job);
    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive().examined, 1);
    assert_eq!(
        scheduler.archive().committed_bytes,
        fs::metadata(&old).unwrap().len()
    );
    assert!(scheduler.archive().last_success.is_some());
    let total = rows(&db, "SELECT count(*) FROM journal_events");
    drop(scheduler);
    drop(db);

    control.settings.auto_resume = false;
    let mut db = Database::open(&database).unwrap();
    let mut scheduler = Scheduler::open(directory, database).unwrap();
    scheduler.start_with(control);
    scheduler.lower_slice(&mut db, &|| false).unwrap();
    scheduler.live_slice(&mut db, 0, &|| false).unwrap();
    assert_eq!(scheduler.archive().phase, ArchivePhase::Paused);
    assert!(scheduler.live_ready());
    control.apply(JournalSettingsChange::Resume);
    scheduler.apply_control(control).unwrap();
    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive().committed_bytes, 0);
    assert_eq!(rows(&db, "SELECT count(*) FROM journal_events"), total);
}

#[test]
fn scope_filters_use_utc_calendar_dates_and_include_earlier_parts_of_the_latest_session() {
    let date = NaiveDate::from_ymd_opt(2024, 2, 29).unwrap();
    let scope = ScopeFilter::new(ArchiveScope::Last30Days, date, None);
    assert_eq!(scope.start_utc().as_deref(), Some("2024-01-31"));
    assert!(scope.includes(Path::new("Journal.2024-01-31T000000.01.log")));
    assert!(!scope.includes(Path::new("Journal.2024-01-30T235959.01.log")));
    assert!(!scope.includes(Path::new("Journal.2024-03-01T000000.01.log")));
    assert!(scope.includes(Path::new("Journal.240229235959.01.log")));
    assert!(!scope.includes(Path::new("Journal.legacy.log")));
    let active = Some(Path::new("Journal.2024-01-30T235959.02.log"));
    let scope = ScopeFilter::new(ArchiveScope::Last30Days, date, active);
    assert!(scope.includes(Path::new("Journal.2024-01-30T235959.01.log")));
    assert!(!scope.includes(Path::new("Journal.2024-01-30T235958.01.log")));
    let scope = ScopeFilter::new(ArchiveScope::Last12Months, date, None);
    assert_eq!(scope.start_utc().as_deref(), Some("2023-02-28"));
    let scope = ScopeFilter::new(
        ArchiveScope::CurrentSession,
        date,
        Some(Path::new("Journal.2024-02-29T000000.04.log")),
    );
    assert!(scope.includes(Path::new("Journal.2024-02-29T000000.01.log")));
    assert!(!scope.includes(Path::new("Journal.2024-02-28T235959.01.log")));
}

#[test]
fn changing_scope_keeps_existing_history_and_applies_to_new_archive_sources() {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap();
    let database = directory.join("engine.sqlite");
    let old = directory.join("Journal.2020-01-01T120000.01.log");
    let earlier_part = directory.join("Journal.2020-03-01T120000.01.log");
    let tail = directory.join("Journal.2020-03-01T120000.02.log");
    let now = Utc::now().timestamp_millis();
    load(&old, now - 100_000, "OLD", 1, "Old");
    load(&earlier_part, now - 50_000, "LIVE", 2, "Previous part");
    load(&tail, now, "LIVE", 2, "Live");
    let mut db = Database::open(&database).unwrap();
    let mut scheduler = Scheduler::open(directory.clone(), database).unwrap();
    finish(&mut scheduler, &mut db);
    let before = scheduler.archive();
    assert_eq!(before.examined, 2);

    let mut control = ArchiveControl::default();
    control.settings.scope = ArchiveScope::CurrentSession;
    load(
        &directory.join("Journal.2020-02-01T120000.01.log"),
        now - 75_000,
        "NEW",
        3,
        "Outside scope",
    );
    scheduler.apply_control(control).unwrap();
    let discovering = scheduler.archive();
    assert_eq!(discovering.phase, ArchivePhase::Discovering);
    assert_eq!(discovering.discovered, 0);
    assert_ne!(discovering.job, before.job);
    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive().discovered, 4);
    assert_eq!(scheduler.archive().examined, 1);
    assert_eq!(scheduler.archive().committed_bytes, 0);
    assert_eq!(rows(&db, "SELECT count(*) FROM journal_events"), 6);
    assert_eq!(system(&db), Some("Live"));
}

/// Three journals; the oldest ends in `unfinished` with no line ending.
fn archive_ending_in(unfinished: &str) -> (tempfile::TempDir, Scheduler, Database, PathBuf) {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap();
    let database = directory.join("engine.sqlite");
    let source = directory.join("Journal.2026-01-01T120000.01.log");
    let other = directory.join("Journal.2026-01-02T120000.01.log");
    let tail = directory.join("Journal.2026-01-03T120000.01.log");
    let now = Utc::now().timestamp_millis();
    load(&source, now - 40_000, "OLD", 1, "Old");
    load(&other, now - 20_000, "OTHER", 2, "Other");
    load(&tail, now, "LIVE", 3, "Live");
    OpenOptions::new()
        .append(true)
        .open(&source)
        .unwrap()
        .write_all(unfinished.as_bytes())
        .unwrap();
    let db = Database::open(&database).unwrap();
    let scheduler = Scheduler::open(directory, database).unwrap();
    (temp, scheduler, db, source)
}

#[test]
fn a_whole_archive_record_without_a_final_line_ending_is_accepted() {
    let now = Utc::now().timestamp_millis();
    let (_temp, mut scheduler, mut db, _) = archive_ending_in(&material(now - 39_000));
    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive().phase, ArchivePhase::Ready);
    assert_eq!(scheduler.archive().failed_files, 0);
    assert_eq!(rows(&db, "SELECT count(*) FROM journal_events"), 7);
}

#[test]
fn an_unfinished_archive_fragment_stays_partial_through_routine_sweeps() {
    let start = r#"{ "timestamp":"2026-01-01T12:00"#;
    let (_temp, mut scheduler, mut db, source) = archive_ending_in(start);
    finish(&mut scheduler, &mut db);
    let partial = scheduler.archive();
    assert_eq!(partial.phase, ArchivePhase::Degraded);
    assert!(partial.projected);
    assert_eq!(partial.failed_files, 1);
    assert_eq!(partial.examined, 2);
    assert_eq!(rows(&db, "SELECT count(*) FROM journal_events"), 6);
    scheduler.recover();
    scheduler.lower_slice(&mut db, &|| false).unwrap();
    assert!(scheduler.busy());
    assert_eq!(scheduler.archive(), partial);
    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive(), partial);

    let end = r#":01Z", "event":"Music", "MusicTrack":"Exploration" }"#;
    append(&source, end);
    let mut control = ArchiveControl::default();
    control.apply(JournalSettingsChange::Retry);
    scheduler.apply_control(control).unwrap();
    assert_eq!(scheduler.archive().phase, ArchivePhase::Retrying);
    assert!(scheduler.archive().error.is_some());
    finish(&mut scheduler, &mut db);
    let retried = scheduler.archive();
    assert_eq!(retried.phase, ArchivePhase::Ready);
    assert!(retried.targeted);
    assert_eq!(retried.discovered, 1);
    assert_eq!(retried.examined, 1);
    assert_eq!(
        retried.committed_bytes,
        (start.len() + end.len() + 1) as u64
    );
    assert_eq!(rows(&db, "SELECT count(*) FROM journal_events"), 7);
    assert!(retried.error.is_none());
}

#[test]
fn temporary_storage_full_preserves_archive_cursor_and_allows_retry() {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap();
    let database = directory.join("engine.sqlite");
    let source = directory.join("Journal.2026-01-01T120000.01.log");
    let tail = directory.join("Journal.2026-01-02T120000.01.log");
    let now = Utc::now().timestamp_millis();
    append(
        &source,
        &event(
            now - 60_000,
            "ReceiveText",
            json!({"Message":"X".repeat(262_144)}),
        ),
    );
    load(&tail, now, "LIVE", 2, "Live");
    let mut db = Database::open(&database).unwrap();
    let mut scheduler = Scheduler::open(directory, database).unwrap();
    scheduler.lower_slice(&mut db, &|| false).unwrap();
    scheduler.live_slice(&mut db, 0, &|| false).unwrap();
    let max = rows(&db, "PRAGMA page_count");
    db.connection
        .pragma_update(None, "max_page_count", max)
        .unwrap();
    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive().phase, ArchivePhase::Degraded);
    assert_eq!(scheduler.archive().committed_bytes, 0);
    assert_eq!(rows(&db, "SELECT count(*) FROM journal_events"), 2);
    assert!(scheduler.live_ready());
    db.connection
        .pragma_update(None, "max_page_count", max + 1024)
        .unwrap();
    let mut control = ArchiveControl::default();
    control.apply(JournalSettingsChange::Retry);
    scheduler.apply_control(control).unwrap();
    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive().phase, ArchivePhase::Ready);
    assert_eq!(rows(&db, "SELECT count(*) FROM journal_events"), 3);
    assert_eq!(
        rows(&db, "SELECT count(*) FROM journal_files WHERE position>0"),
        2
    );
}

#[test]
fn an_external_writer_blocks_archive_without_changing_the_live_busy_timeout() {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap();
    let database = directory.join("engine.sqlite");
    let source = directory.join("Journal.2026-01-01T120000.01.log");
    let tail = directory.join("Journal.2026-01-02T120000.01.log");
    let now = Utc::now().timestamp_millis();
    load(&source, now - 60_000, "ARCHIVE", 1, "Archived");
    load(&tail, now, "LIVE", 2, "Live");
    let mut db = Database::open(&database).unwrap();
    let mut scheduler = Scheduler::open(directory, database.clone()).unwrap();
    scheduler.lower_slice(&mut db, &|| false).unwrap();
    scheduler.live_slice(&mut db, 0, &|| false).unwrap();
    let blocker = rusqlite::Connection::open(&database).unwrap();
    blocker.execute_batch("BEGIN IMMEDIATE").unwrap();
    scheduler.lower_slice(&mut db, &|| false).unwrap();
    assert_eq!(scheduler.archive().failed_files, 1);
    assert_eq!(scheduler.archive().committed_bytes, 0);
    assert!(scheduler.live_ready());
    assert_eq!(
        rows(&db, "PRAGMA busy_timeout"),
        BUSY_TIMEOUT.as_millis() as i64
    );
    let reader = rusqlite::Connection::open_with_flags(
        &database,
        rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
    )
    .unwrap();
    let history =
        crate::db::explorer_history::page(&reader, "LIVE:Live", &Default::default()).unwrap();
    assert!(!history.rows.is_empty());
    blocker.execute_batch("ROLLBACK").unwrap();
    finish(&mut scheduler, &mut db);
    let mut control = ArchiveControl::default();
    control.apply(JournalSettingsChange::Retry);
    scheduler.apply_control(control).unwrap();
    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive().phase, ArchivePhase::Ready);
    assert_eq!(rows(&db, "SELECT count(*) FROM journal_events"), 4);
}

fn system(db: &Database) -> Option<&str> {
    db.state
        .active
        .as_ref()
        .and_then(|id| db.state.commanders.get(id))
        .and_then(|c| c.system_name())
}

fn finish(scheduler: &mut Scheduler, db: &mut Database) {
    let limit = Instant::now() + Duration::from_secs(8);
    // A routine sweep shows the previous settled result until it settles its own.
    while scheduler.busy()
        || scheduler.receipt.is_some()
        || !matches!(
            scheduler.archive().phase,
            ArchivePhase::Ready | ArchivePhase::Degraded
        )
    {
        scheduler.live_slice(db, 0, &|| false).unwrap();
        scheduler.lower_slice(db, &|| false).unwrap();
        assert!(
            Instant::now() < limit,
            "archive did not finish: {:?}",
            scheduler.archive()
        );
        if !scheduler.busy() {
            thread::sleep(Duration::from_millis(1));
        }
    }
}

#[test]
fn startup_cut_overlap_and_archive_publication_preserve_the_live_session() {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap();
    let database = directory.join("engine.sqlite");
    let older = directory.join("Journal.2026-01-01T120000.01.log");
    let latest = directory.join("Journal.2026-02-01T120000.01.log");
    let now = Utc::now().timestamp_millis();
    load(&older, now - 60_000, "F1", 1, "Old system");
    append(&older, &material(now - 60_000));
    load(&older, now - 30_000, "F2", 7, "Other commander");
    let archive_line = event(
        now - 30_000,
        "ReceiveText",
        json!({"Message":"X".repeat(220)}),
    ) + "\n";
    OpenOptions::new()
        .append(true)
        .open(&older)
        .unwrap()
        .write_all(archive_line.repeat(2_000).as_bytes())
        .unwrap();
    load(&latest, now - 2_000, "F1", 2, "Current system");
    let crossing = event(now, "ShieldState", json!({"ShieldsUp":false}));
    OpenOptions::new()
        .append(true)
        .open(&latest)
        .unwrap()
        .write_all(&crossing.as_bytes()[..crossing.len() / 2])
        .unwrap();

    let mut db = Database::open(&database).unwrap();
    let mut scheduler = Scheduler::open(directory.clone(), database).unwrap();
    scheduler.lower_slice(&mut db, &|| false).unwrap();
    let first = scheduler.live_slice(&mut db, 0, &|| false).unwrap();
    assert_eq!((first.added, first.live_added), (2, 0));
    assert!(scheduler.live_ready());
    scheduler.lower_slice(&mut db, &|| false).unwrap();
    assert!(rows(&db, "SELECT count(*) FROM journal_events WHERE origin=3") < 2004);
    let mut file = OpenOptions::new().append(true).open(&latest).unwrap();
    writeln!(file, "{}", &crossing[crossing.len() / 2..]).unwrap();
    drop(file);
    append(&latest, &material(now));
    scheduler.hint(&latest);
    scheduler.hint(&latest);
    let crossed = scheduler.live_slice(&mut db, 0, &|| false).unwrap();
    assert_eq!((crossed.added, crossed.live_added), (1, 0));
    let live = scheduler.live_slice(&mut db, 0, &|| false).unwrap();
    assert_eq!((live.added, live.live_added), (1, 1));
    assert_eq!(
        scheduler.live_slice(&mut db, 0, &|| false).unwrap().added,
        0
    );
    assert_eq!(system(&db), Some("Current system"));
    assert_eq!(db.state.active.as_deref(), Some("F1:Live"));
    assert_eq!(db.state.commanders["F1:Live"].materials["nickel"].count, 1);
    assert!(!db.state.commanders.contains_key("F2:Live"));

    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive().phase, ArchivePhase::Ready);
    let mut oracle = Database::memory().unwrap();
    journal::scan(&mut oracle, &directory, true).unwrap();
    assert_eq!(db.state.events_processed, oracle.state.events_processed);
    assert_eq!(
        db.state.commanders["F1:Live"].materials["nickel"].count,
        oracle.state.commanders["F1:Live"].materials["nickel"].count
    );
    assert_eq!(
        rows(
            &db,
            "SELECT count(*) FROM explorer_records WHERE kind='history'"
        ),
        rows(
            &oracle,
            "SELECT count(*) FROM explorer_records WHERE kind='history'"
        )
    );
    assert_eq!(
        rows(&db, "SELECT count(*) FROM journal_events WHERE origin=1"),
        1
    );
    assert_eq!(db.state.active.as_deref(), Some("F1:Live"));
    assert_eq!(system(&db), Some("Current system"));
    assert_eq!(
        db.state.commanders["F1:Live"].current_ship,
        oracle.state.commanders["F1:Live"].current_ship
    );
    assert_eq!(
        db.state.commanders["F2:Live"].system_name(),
        Some("Other commander")
    );
}

#[test]
fn rotation_polling_and_restart_recover_lost_hints_and_shadow_work() {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap();
    let database = directory.join("engine.sqlite");
    let older = directory.join("Journal.2025-01-01T120000.01.log");
    let current = directory.join("Journal.2026-01-01T120000.01.log");
    let rotated = directory.join("Journal.2026-01-01T120000.02.log");
    let now = Utc::now().timestamp_millis();
    load(&older, now - 90_000, "F1", 1, "Archive");
    load(&current, now - 1_000, "F1", 2, "Before rotation");
    let mut db = Database::open(&database).unwrap();
    let mut worker = Scheduler::open(directory.clone(), database.clone()).unwrap();
    worker.lower_slice(&mut db, &|| false).unwrap();
    worker.live_slice(&mut db, 0, &|| false).unwrap();
    worker.lower_slice(&mut db, &|| false).unwrap();
    assert!(journal_projection::work(&db).unwrap().revision > 0);

    append(&current, &material(now));
    assert_eq!(
        worker.live_slice(&mut db, 0, &|| false).unwrap().live_added,
        1
    );
    load(&rotated, now, "F2", 3, "After rotation");
    append(
        &current,
        &event(now, "Location", json!({"StarSystem":"Old writer closing"})),
    );
    // The archive iterator may discover the new name before the watcher or polling repair.
    worker.backfill.as_mut().unwrap().current = Some((rotated.clone(), Origin::History));
    worker.lower_slice(&mut db, &|| false).unwrap();
    assert_eq!(
        rows(
            &db,
            "SELECT count(*) FROM journal_events WHERE source LIKE '%120000.02.log'"
        ),
        0
    );
    assert_eq!(
        worker.live_slice(&mut db, 0, &|| false).unwrap().live_added,
        0
    );
    assert_eq!(system(&db), Some("After rotation"));
    append(&rotated, &material(now));
    assert_eq!(
        worker.live_slice(&mut db, 0, &|| false).unwrap().live_added,
        1
    );
    worker.recover();
    drop(worker);
    drop(db);

    let mut db = Database::open(&database).unwrap();
    let mut worker = Scheduler::open(directory, database).unwrap();
    finish(&mut worker, &mut db);
    assert_eq!(rows(&db, "SELECT count(*) FROM journal_events"), 9);
    assert_eq!(
        rows(&db, "SELECT count(*) FROM journal_events WHERE origin=1"),
        2
    );
    assert_eq!(system(&db), Some("After rotation"));
    assert_eq!(db.state.active.as_deref(), Some("F2:Live"));
}

#[test]
fn live_lines_after_old_style_journal_names_leave_history_published() {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap();
    let database = directory.join("engine.sqlite");
    // As text, the 2022 name sorts after the 2026 one.
    let old = directory.join("Journal.220522151929.01.log");
    let tail = directory.join("Journal.2026-01-03T120000.01.log");
    let now = Utc::now().timestamp_millis();
    load(&old, now - 60_000, "F1", 1, "Old system");
    load(&tail, now - 2_000, "F1", 2, "Current system");
    let mut db = Database::open(&database).unwrap();
    let mut scheduler = Scheduler::open(directory, database).unwrap();
    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive().phase, ArchivePhase::Ready);
    assert_eq!(system(&db), Some("Current system"));
    let published = journal_projection::work(&db).unwrap();
    assert_eq!(published.revision, published.published);

    append(&tail, &material(now));
    let live = scheduler.live_slice(&mut db, 0, &|| false).unwrap();
    assert_eq!(live.live_added, 1);
    assert_eq!(journal_projection::work(&db).unwrap(), published);
}

#[test]
fn retry_reads_lines_an_older_version_rejected() {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap();
    let database = directory.join("engine.sqlite");
    let old = directory.join("Journal.2026-01-01T120000.01.log");
    let tail = directory.join("Journal.2026-01-03T120000.01.log");
    let now = Utc::now().timestamp_millis();
    load(&old, now - 60_000, "F1", 1, "Old system");
    load(&tail, now - 2_000, "F1", 2, "Current system");
    let mut db = Database::open(&database).unwrap();
    let mut scheduler = Scheduler::open(directory, database).unwrap();
    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive().phase, ArchivePhase::Ready);
    // What an older parser left behind: a rejected line in the current generation of the file.
    db.connection
        .execute(
            "INSERT INTO diagnostics(source,position,message,created,file_generation)
             SELECT source,0,'Malformed complete JSON line','',id FROM journal_files WHERE path=?1",
            [old.to_string_lossy()],
        )
        .unwrap();
    scheduler.recover();
    scheduler.lower_slice(&mut db, &|| false).unwrap();
    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive().phase, ArchivePhase::Degraded);

    let mut control = ArchiveControl::default();
    control.apply(JournalSettingsChange::Retry);
    scheduler.apply_control(control).unwrap();
    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive().phase, ArchivePhase::Ready);
    assert_eq!(scheduler.archive().failed_files, 0);
    assert_eq!(rows(&db, "SELECT count(*) FROM journal_events"), 4);
    assert_eq!(system(&db), Some("Current system"));
    // The warning about the replaced reading is gone with it.
    assert!(db.diagnostics().unwrap().is_empty());
}

#[test]
fn a_session_that_ends_at_the_main_menu_keeps_the_last_commander() {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap();
    let database = directory.join("engine.sqlite");
    let played = directory.join("Journal.2026-01-01T120000.01.log");
    let menu = directory.join("Journal.2026-01-02T120000.01.log");
    let now = Utc::now().timestamp_millis();
    append(
        &played,
        &event(now - 60_000, "Fileheader", json!({"gameversion":"4.0"})),
    );
    load(&played, now - 60_000, "F1", 1, "Last system");
    append(
        &menu,
        &event(now - 2_000, "Fileheader", json!({"gameversion":"4.0"})),
    );
    append(
        &menu,
        &event(now - 1_000, "Music", json!({"MusicTrack":"MainMenu"})),
    );
    let mut db = Database::open(&database).unwrap();
    let mut scheduler = Scheduler::open(directory, database).unwrap();
    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive().phase, ArchivePhase::Ready);
    assert_eq!(db.state.active.as_deref(), Some("F1:Live"));
    assert_eq!(system(&db), Some("Last system"));
    // The main-menu music is not credited to the last commander.
    let played_at = DateTime::from_timestamp_millis(now - 60_000)
        .unwrap()
        .to_rfc3339();
    assert_eq!(
        db.state.commanders["F1:Live"].last_event.as_deref(),
        Some(played_at.as_str())
    );

    append(
        &menu,
        &event(now, "Commander", json!({"FID":"F2", "Name":"F2"})),
    );
    scheduler.live_slice(&mut db, 0, &|| false).unwrap();
    assert_eq!(db.state.active.as_deref(), Some("F2:Live"));
}

#[test]
fn a_failed_archive_file_leaves_live_ready_and_is_retried() {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap();
    let database = directory.join("engine.sqlite");
    let old = directory.join("Journal.1.log");
    let current = directory.join("Journal.2.log");
    let now = Utc::now().timestamp_millis();
    load(&old, now - 30_000, "OLD", 1, "Archive");
    load(&current, now, "F1", 2, "Live");
    let mut db = Database::open(&database).unwrap();
    db.connection.execute_batch("CREATE TRIGGER fail_archive BEFORE INSERT ON journal_events WHEN new.source LIKE '%Journal.1.log' BEGIN SELECT RAISE(ABORT,'archive unavailable'); END;").unwrap();
    let mut scheduler = Scheduler::open(directory, database).unwrap();
    finish(&mut scheduler, &mut db);
    assert!(scheduler.live_ready());
    assert_eq!(scheduler.archive().phase, ArchivePhase::Degraded);
    assert!(scheduler
        .archive()
        .error
        .as_deref()
        .unwrap()
        .contains("archive unavailable"));
    append(&current, &material(now));
    assert_eq!(
        scheduler
            .live_slice(&mut db, 0, &|| false)
            .unwrap()
            .live_added,
        1
    );
    db.connection
        .execute_batch("DROP TRIGGER fail_archive")
        .unwrap();
    scheduler.recover();
    scheduler.lower_slice(&mut db, &|| false).unwrap();
    finish(&mut scheduler, &mut db);
    assert_eq!(scheduler.archive().phase, ArchivePhase::Ready);
    assert_eq!(system(&db), Some("Live"));
    assert_eq!(rows(&db, "SELECT count(*) FROM journal_events"), 5);
}

#[test]
fn warming_a_known_directory_reselects_its_commander_without_new_records() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path().canonicalize().unwrap();
    let first = root.join("first");
    let second = root.join("second");
    fs::create_dir(&first).unwrap();
    fs::create_dir(&second).unwrap();
    let database = root.join("engine.sqlite");
    let now = Utc::now().timestamp_millis();
    load(&first.join("Journal.1.log"), now, "F1", 1, "First profile");
    load(
        &second.join("Journal.1.log"),
        now,
        "F2",
        2,
        "Second profile",
    );
    let mut db = Database::open(&database).unwrap();
    journal::scan(&mut db, &first, true).unwrap();
    journal::scan(&mut db, &second, true).unwrap();
    assert_eq!(system(&db), Some("Second profile"));
    let mut worker = Scheduler::open(first, database).unwrap();
    finish(&mut worker, &mut db);
    assert!(worker.live_ready());
    assert_eq!(system(&db), Some("First profile"));
    assert_eq!(db.state.active.as_deref(), Some("F1:Live"));
    assert_eq!(rows(&db, "SELECT count(*) FROM journal_events"), 4);
}

#[test]
fn interruption_leaves_the_active_projection_and_recovers_partial_shadow_copy() {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap();
    let database = directory.join("engine.sqlite");
    let now = Utc::now().timestamp_millis();
    let old = directory.join("Journal.1.log");
    let current = directory.join("Journal.2.log");
    load(&old, now - 60_000, "F1", 1, "Archive");
    append(&old, &material(now - 60_000));
    load(&current, now, "F1", 2, "Live");
    let mut db = Database::open(&database).unwrap();
    let mut worker = Scheduler::open(directory.clone(), database.clone()).unwrap();
    let deadline = Instant::now() + Duration::from_secs(8);
    while rows(&db, "SELECT count(*) FROM shadow_projection") == 0 {
        worker.live_slice(&mut db, 0, &|| false).unwrap();
        worker.lower_slice(&mut db, &|| false).unwrap();
        assert!(Instant::now() < deadline);
        if !worker.busy() {
            thread::sleep(Duration::from_millis(1));
        }
    }
    assert_eq!(journal_projection::work(&db).unwrap().published, 0);
    assert_eq!(system(&db), Some("Live"));
    drop(worker);
    drop(db);

    let mut db = Database::open(&database).unwrap();
    assert_eq!(system(&db), Some("Live"));
    assert!(!db.state.commanders["F1:Live"]
        .materials
        .contains_key("nickel"));
    let mut worker = Scheduler::open(directory, database).unwrap();
    finish(&mut worker, &mut db);
    assert_eq!(system(&db), Some("Live"));
    assert_eq!(db.state.commanders["F1:Live"].materials["nickel"].count, 1);
    let work = journal_projection::work(&db).unwrap();
    assert_eq!(work.published, work.revision);
}

#[test]
fn live_suffix_arriving_during_shadow_transfer_is_included_in_the_cutover() {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap();
    let database = directory.join("engine.sqlite");
    let old = directory.join("Journal.1.log");
    let current = directory.join("Journal.2.log");
    let now = Utc::now().timestamp_millis();
    load(&old, now - 60_000, "F1", 1, "Archive");
    append(&old, &material(now - 60_000));
    load(&current, now, "F1", 2, "Live");
    let mut db = Database::open(&database).unwrap();
    let mut worker = Scheduler::open(directory, database).unwrap();
    let limit = Instant::now() + Duration::from_secs(8);
    while worker.transfer.is_none() {
        worker.live_slice(&mut db, 0, &|| false).unwrap();
        worker.lower_slice(&mut db, &|| false).unwrap();
        assert!(Instant::now() < limit);
        if !worker.busy() {
            thread::sleep(Duration::from_millis(1));
        }
    }

    append(&current, &material(now));
    append(
        &current,
        &event(
            now,
            "FSDJump",
            json!({"StarSystem":"During transfer","SystemAddress":42}),
        ),
    );
    assert_eq!(
        worker.live_slice(&mut db, 0, &|| false).unwrap().live_added,
        2
    );
    assert_eq!(system(&db), Some("During transfer"));
    finish(&mut worker, &mut db);
    assert_eq!(system(&db), Some("During transfer"));
    assert_eq!(db.state.commanders["F1:Live"].materials["nickel"].count, 2);
    assert_eq!(db.state.events_processed, 7);
    assert_eq!(
        rows(&db, "SELECT count(*) FROM journal_events WHERE origin=1"),
        2
    );
}

#[test]
#[ignore = "local timing probe, outside correctness CI"]
fn measure_live_commit_latency_during_backfill() {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path().canonicalize().unwrap();
    let database = directory.join("engine.sqlite");
    let now = Utc::now().timestamp_millis();
    let body = event(
        now - 60_000,
        "ReceiveText",
        json!({"Message":"X".repeat(340)}),
    ) + "\n";
    for n in 0..144 {
        let path = directory.join(format!("Journal.{n:04}.log"));
        let mut archive = std::io::BufWriter::new(fs::File::create(path).unwrap());
        writeln!(
            archive,
            "{}",
            event(
                now - 60_000,
                "LoadGame",
                json!({
                    "FID":"BENCH", "Commander":"Benchmark", "ShipID":1,
                })
            )
        )
        .unwrap();
        for i in 1..384 {
            if i % 8 == 1 {
                let address = n * 384 + i;
                writeln!(
                    archive,
                    "{}",
                    event(
                        now - 59_000,
                        "FSDJump",
                        json!({
                            "StarSystem":format!("Synthetic {address}"), "SystemAddress":address,
                            "StarPos":[1,2,3], "JumpDist":14.0
                        })
                    )
                )
                .unwrap();
            } else {
                archive.write_all(body.as_bytes()).unwrap();
            }
        }
    }
    let active = directory.join("Journal.9999.log");
    load(&active, now - 60_000, "BENCH", 2, "Current");
    let mut db = Database::open(&database).unwrap();
    let mut worker = Scheduler::open(directory, database).unwrap();
    let deadline = Instant::now() + Duration::from_secs(60);
    while worker.discovery.is_some() {
        worker.lower_slice(&mut db, &|| false).unwrap();
    }
    worker.live_slice(&mut db, 0, &|| false).unwrap();
    let mut serial = 0;
    let mut sample = |worker: &mut Scheduler, db: &mut Database| {
        // Model a complete record arriving just as a lower priority quantum starts.
        serial += 1;
        if serial % 8 == 0 {
            append(
                &active,
                &event(
                    now,
                    "FSDJump",
                    json!({
                        "StarSystem":format!("Live {serial}"), "SystemAddress":100_000+serial
                    }),
                ),
            );
        } else {
            append(&active, &material(now));
        }
        let started = Instant::now();
        worker.lower_slice(db, &|| false).unwrap();
        assert_eq!(worker.live_slice(db, 0, &|| false).unwrap().live_added, 1);
        started.elapsed().as_secs_f64() * 1000.0
    };
    let indexing: Vec<_> = (0..60).map(|_| sample(&mut worker, &mut db)).collect();
    assert_eq!(worker.archive().phase, ArchivePhase::Indexing);
    let advanced = worker.archive().examined;
    while worker.builder.is_none() {
        worker.lower_slice(&mut db, &|| false).unwrap();
        assert!(Instant::now() < deadline);
    }
    let mut replaying = Vec::new();
    while worker.builder.is_some() && replaying.len() < 60 {
        replaying.push(sample(&mut worker, &mut db));
    }
    while worker.transfer.is_none() {
        worker.lower_slice(&mut db, &|| false).unwrap();
        assert!(Instant::now() < deadline);
        thread::sleep(Duration::from_millis(1));
    }
    let mut transferring = Vec::new();
    while worker.transfer.as_ref().is_some_and(Transfer::copying) {
        if transferring.len() < 60 {
            transferring.push(sample(&mut worker, &mut db));
        } else {
            worker.lower_slice(&mut db, &|| false).unwrap();
        }
        assert!(Instant::now() < deadline);
    }
    let mut reconciling = Vec::new();
    while worker.transfer.is_some() && reconciling.len() < 60 {
        reconciling.push(sample(&mut worker, &mut db));
    }
    finish(&mut worker, &mut db);
    assert_eq!(worker.archive().phase, ArchivePhase::Ready);
    assert!(db.state.commanders["BENCH:Live"].known_systems.len() > 5_000);
    let summary = |mut samples: Vec<f64>| {
        samples.sort_by(f64::total_cmp);
        assert!(!samples.is_empty());
        let at = |percent: usize| samples[(samples.len() * percent).div_ceil(100) - 1];
        json!({"samples_ms": samples, "p50_ms": at(50), "p95_ms": at(95), "p99_ms": at(99)})
    };
    println!(
        "{}",
        json!({
            "indexing": summary(indexing), "ordered_replay": summary(replaying), "shadow_transfer": summary(transferring),
            "reconciliation_tail": summary(reconciling),
            "archive_files": 144, "archive_records": 55296, "archive_examined_during_index_sample": advanced,
            "endpoint": "complete append to committed live state, including one already selected lower-priority slice"
        })
    );
}
