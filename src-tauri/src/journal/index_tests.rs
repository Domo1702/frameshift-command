use super::*;
use rusqlite::params;
use serde_json::json;
use std::fs::{FileTimes, OpenOptions};
use std::io::Write;
use std::time::{Duration, SystemTime};

const PICKUP: &str = r#"{"timestamp":"2026-01-01T10:00:02Z","event":"MaterialCollected","Name":"iron","Category":"Raw","Count":3}"#;

fn commander(fid: &str) -> String {
    format!(
        "{}\n",
        json!({"timestamp":"2026-01-01T10:00:00Z","event":"LoadGame","Commander":"Synthetic","FID":fid})
    )
}

fn append(path: &Path, text: &[u8]) {
    OpenOptions::new()
        .append(true)
        .open(path)
        .unwrap()
        .write_all(text)
        .unwrap();
}

fn iron(db: &Database, fid: &str) -> i64 {
    db.state.commanders[&format!("{fid}:Live")].materials["iron"].count as i64
}

fn count(db: &Database, query: &str) -> i64 {
    db.connection
        .query_row(query, [], |row| row.get(0))
        .unwrap()
}

#[test]
fn warm_reads_evidence_only_and_append_reads_only_the_new_bytes() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("Journal.1.log");
    fs::write(&path, commander("F1") + &format!("{PICKUP}\n").repeat(20)).unwrap();
    let database = temp.path().join("data.sqlite");
    let mut db = Database::open(&database).unwrap();
    assert_eq!(
        scan_with_metrics(&mut db, temp.path()).unwrap().accepted,
        21
    );
    drop(db);

    let mut db = Database::open(&database).unwrap();
    let warm = scan_with_metrics(&mut db, temp.path()).unwrap();
    assert_eq!(
        (warm.accepted, warm.body_bytes, warm.parsed_lines),
        (0, 0, 0)
    );
    assert!((1..=1280).contains(&warm.fingerprint_bytes));
    let growth = format!("{PICKUP}\n");
    append(&path, growth.as_bytes());
    let tail = scan_with_metrics(&mut db, temp.path()).unwrap();
    assert_eq!(
        (tail.accepted, tail.body_bytes, tail.parsed_lines),
        (1, growth.len() as u64, 1)
    );
    assert_eq!(iron(&db, "F1"), 63);
}

#[test]
fn aliases_renames_and_missing_paths_keep_one_generation() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("Journal.1.log");
    let alias = temp.path().join("Journal.2.log");
    let renamed = temp.path().join("Journal.3.log");
    fs::write(&path, commander("F1") + &format!("{PICKUP}\n")).unwrap();
    let mut db = Database::memory().unwrap();
    assert_eq!(scan(&mut db, temp.path(), true).unwrap(), 2);
    fs::hard_link(&path, &alias).unwrap();
    assert_eq!(scan(&mut db, temp.path(), true).unwrap(), 0);
    fs::remove_file(&alias).unwrap();
    fs::rename(&path, &renamed).unwrap();
    assert_eq!(scan(&mut db, temp.path(), true).unwrap(), 0);
    assert_eq!(count(&db, "SELECT count(*) FROM journal_files"), 1);
    let temporarily_missing = temp.path().join("saved.log");
    fs::rename(&renamed, &temporarily_missing).unwrap();
    assert_eq!(scan(&mut db, temp.path(), true).unwrap(), 0);
    assert_eq!(
        count(&db, "SELECT count(*) FROM journal_files WHERE missing=1"),
        1
    );
    assert_eq!(iron(&db, "F1"), 3);
    fs::rename(&temporarily_missing, &renamed).unwrap();
    append(&renamed, format!("{PICKUP}\n").as_bytes());
    assert_eq!(scan(&mut db, temp.path(), true).unwrap(), 1);
    assert_eq!(
        count(&db, "SELECT count(*) FROM journal_files WHERE missing=0"),
        1
    );
    assert_eq!(iron(&db, "F1"), 6);
}

#[test]
fn unknown_file_identity_defers_a_possible_rename() {
    let temp = tempfile::tempdir().unwrap();
    let original = temp.path().join("Journal.1.log");
    let alias = temp.path().join("Journal.2.log");
    fs::write(&original, commander("F1")).unwrap();
    let mut db = Database::memory().unwrap();
    assert_eq!(scan(&mut db, temp.path(), true).unwrap(), 1);
    db.connection
        .execute("UPDATE journal_files SET identity=''", [])
        .unwrap();
    fs::rename(&original, &alias).unwrap();
    assert!(scan(&mut db, temp.path(), true)
        .unwrap_err()
        .contains("no verifiable file identity"));
    assert_eq!(count(&db, "SELECT count(*) FROM journal_events"), 1);
    fs::rename(alias, &original).unwrap();
    assert_eq!(
        scan_with_metrics(&mut db, temp.path())
            .unwrap()
            .parsed_lines,
        0
    );
}

#[test]
fn independent_files_keep_identical_records_and_commander_isolation() {
    let temp = tempfile::tempdir().unwrap();
    let a = temp.path().join("Journal.1.log");
    let b = temp.path().join("Journal.2.log");
    fs::write(&a, commander("F1") + &format!("{PICKUP}\n").repeat(2)).unwrap();
    fs::write(&b, commander("F2") + &format!("{PICKUP}\n")).unwrap();
    let mut db = Database::memory().unwrap();
    assert_eq!(scan(&mut db, temp.path(), true).unwrap(), 5);
    assert_eq!(iron(&db, "F1"), 6);
    assert_eq!(iron(&db, "F2"), 3);
    assert_eq!(
        count(
            &db,
            "SELECT count(DISTINCT file_generation) FROM journal_events"
        ),
        2
    );
    assert_eq!(
        count(&db, "SELECT count(DISTINCT commander) FROM journal_files"),
        2
    );
}

#[test]
fn a_new_directory_does_not_inherit_the_previous_commander() {
    let temp = tempfile::tempdir().unwrap();
    let a = temp.path().join("archive-a");
    let b = temp.path().join("archive-b");
    fs::create_dir(&a).unwrap();
    fs::create_dir(&b).unwrap();
    let original = a.join("Journal.1.log");
    fs::write(&original, commander("F1") + &format!("{PICKUP}\n")).unwrap();
    fs::write(b.join("Journal.1.log"), format!("{PICKUP}\n")).unwrap();
    let mut db = Database::memory().unwrap();
    scan(&mut db, &a, true).unwrap();
    scan(&mut db, &b, true).unwrap();
    assert_eq!(iron(&db, "F1"), 3);
    assert!(db.state.active.is_none());
    append(&original, format!("{PICKUP}\n").as_bytes());
    scan(&mut db, &a, true).unwrap();
    assert_eq!(iron(&db, "F1"), 6);
    assert_eq!(db.state.active.as_deref(), Some("F1:Live"));
}

#[test]
fn replacing_or_editing_a_file_reconciles_old_records_and_derived_state() {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path();
    let path = directory.join("Journal.1.log");
    let original = commander("F1") + &format!("{PICKUP}\n").repeat(96);
    fs::write(&path, &original).unwrap();
    let mut db = Database::memory().unwrap();
    scan(&mut db, directory, true).unwrap();
    let old_stamp = File::open(&path)
        .unwrap()
        .metadata()
        .unwrap()
        .modified()
        .unwrap();

    // Replace the directory entry with a different NTFS/inode identity, even with its timestamp restored.
    let renamed = directory.join("old.txt");
    fs::rename(&path, &renamed).unwrap();
    let updated = original.replacen("\"Count\":3", "\"Count\":4", 1);
    fs::write(&path, &updated).unwrap();
    OpenOptions::new()
        .write(true)
        .open(&path)
        .unwrap()
        .set_times(FileTimes::new().set_modified(old_stamp))
        .unwrap();
    assert_eq!(scan(&mut db, directory, false).unwrap(), 1);
    assert_eq!(iron(&db, "F1"), 289);
    assert_eq!(
        count(&db, "SELECT count(*) FROM journal_files WHERE phase=2"),
        1
    );
    assert_eq!(
        count(&db, "SELECT count(*) FROM journal_retired_events"),
        97
    );

    // Modify a byte away from the head, tail, quarter and middle samples.
    let at = updated.match_indices("\"Count\":3").nth(9).unwrap().0 + 8;
    let mut interior = updated.into_bytes();
    interior[at] = b'5';
    fs::write(&path, interior).unwrap();
    OpenOptions::new()
        .write(true)
        .open(&path)
        .unwrap()
        .set_times(FileTimes::new().set_modified(SystemTime::now() + Duration::from_secs(2)))
        .unwrap();
    assert_eq!(scan(&mut db, directory, false).unwrap(), 1);
    assert_eq!(iron(&db, "F1"), 291);
    assert_eq!(
        count(
            &db,
            "SELECT count(*) FROM journal_events WHERE reconciled=1"
        ),
        97
    );

    // Deliberate parser-contract change reprocesses only this generation and retains logical records.
    db.connection
        .execute(
            "UPDATE journal_files SET parser_revision=0 WHERE phase=0",
            [],
        )
        .unwrap();
    let rebuilt = scan_with_metrics(&mut db, directory).unwrap();
    assert_eq!((rebuilt.accepted, rebuilt.parsed_lines), (0, 97));
    assert_eq!(
        scan_with_metrics(&mut db, directory).unwrap().parsed_lines,
        0
    );
    assert_eq!(iron(&db, "F1"), 291);
}

#[test]
fn rejects_invalid_encoding_and_keeps_a_partial_crlf_record_after_restart() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("Journal.1.log");
    let database = temp.path().join("data.sqlite");
    fs::write(&path, commander("F1").replace('\n', "\r\n")).unwrap();
    append(&path, b"\xff\r\n");
    append(&path, PICKUP.as_bytes());
    let mut db = Database::open(&database).unwrap();
    assert_eq!(scan(&mut db, temp.path(), true).unwrap(), 1);
    let checkpoint = db.checkpoint(path.to_str().unwrap()).unwrap().0;
    assert_eq!(
        checkpoint,
        fs::metadata(&path).unwrap().len() - PICKUP.len() as u64
    );
    assert_eq!(db.diagnostics().unwrap().len(), 1);
    drop(db);
    let mut db = Database::open(&database).unwrap();
    assert_eq!(
        scan_with_metrics(&mut db, temp.path()).unwrap().body_bytes,
        0
    );
    append(&path, b"\r\n");
    assert_eq!(scan(&mut db, temp.path(), true).unwrap(), 1);
    assert_eq!(iron(&db, "F1"), 3);
    assert_eq!(db.diagnostics().unwrap().len(), 1);
}

#[test]
fn rollback_and_lost_acknowledgement_match_a_clean_import() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("Journal.1.log");
    let database = temp.path().join("data.sqlite");
    fs::write(&path, commander("F1")).unwrap();
    let mut db = Database::open(&database).unwrap();
    scan(&mut db, temp.path(), true).unwrap();
    let initial = db.checkpoint(path.to_str().unwrap()).unwrap();
    let tail = format!("{PICKUP}\n{PICKUP}\n");
    append(&path, tail.as_bytes());
    db.connection
        .execute_batch(
            "CREATE TRIGGER reject_journal_commit BEFORE UPDATE ON journal_index_state
         BEGIN SELECT RAISE(ABORT,'before commit'); END;",
        )
        .unwrap();
    assert!(scan(&mut db, temp.path(), true)
        .unwrap_err()
        .contains("before commit"));
    assert_eq!(db.checkpoint(path.to_str().unwrap()).unwrap(), initial);
    assert_eq!(count(&db, "SELECT count(*) FROM journal_events"), 1);
    db.connection
        .execute_batch("DROP TRIGGER reject_journal_commit")
        .unwrap();

    struct LostAck<'a>(&'a mut Database, bool);
    impl JournalStore for LostAck<'_> {
        fn access<T>(&mut self, work: impl FnOnce(&mut Database) -> Result<T>) -> Result<T> {
            let result = work(self.0)?;
            if !self.1 && count(self.0, "SELECT count(*) FROM journal_events") == 3 {
                self.1 = true;
                return Err("after commit".into());
            }
            Ok(result)
        }
    }
    assert_eq!(
        scan_cancellable(&mut LostAck(&mut db, false), temp.path(), true, &|| false).unwrap_err(),
        "after commit"
    );
    drop(db);
    let mut oracle = Database::memory().unwrap();
    assert_eq!(scan(&mut oracle, temp.path(), true).unwrap(), 3);
    for _ in 0..3 {
        let mut db = Database::open(&database).unwrap();
        assert_eq!(scan(&mut db, temp.path(), true).unwrap(), 0);
        assert_eq!(iron(&db, "F1"), iron(&oracle, "F1"));
        assert_eq!(count(&db, "SELECT count(*) FROM journal_events"), 3);
        assert_eq!(
            db.checkpoint(path.to_str().unwrap()).unwrap(),
            oracle.checkpoint(path.to_str().unwrap()).unwrap()
        );
    }
}

#[test]
fn staged_replacement_resumes_after_failed_promotion() {
    use crate::navigation::{Completion, CompletionMethod, Route, RouteStatus, Waypoint};

    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("Journal.1.log");
    let database = temp.path().join("data.sqlite");
    let header = commander("F1");
    let pickup_at = header.len();
    fs::write(&path, header + &format!("{PICKUP}\n") +
        "{\"event\":\"Cargo\",\"timestamp\":\"2026-01-01T10:00:03Z\",\"Vessel\":\"Ship\",\"Inventory\":[{\"Name\":\"gold\",\"Count\":6}]}\n"
    ).unwrap();
    let mut db = Database::open(&database).unwrap();
    scan(&mut db, temp.path(), true).unwrap();
    let previous = db.checkpoint(path.to_str().unwrap()).unwrap();
    let mut previous_state = db.state.clone();
    let navigation = &mut previous_state
        .commanders
        .get_mut("F1:Live")
        .unwrap()
        .navigation;
    navigation.routes.push(Route {
        id: "keep".into(),
        next: 2,
        status: RouteStatus::Completed,
        waypoints: vec![Waypoint::default(), Waypoint::default()],
        completed: vec![Completion {
            index: 1,
            method: CompletionMethod::Confirmed,
            source: format!("{}:{pickup_at}", path.display()),
            ..Completion::default()
        }],
        ..Route::default()
    });
    db.save_state(previous_state).unwrap();
    assert!(db.state.commanders["F1:Live"].cargo.is_some());

    fs::rename(&path, temp.path().join("kept.log")).unwrap();
    let large_pickup = format!(
        "{},\"SyntheticPadding\":\"{}\"}}\n",
        PICKUP.trim_end_matches('}'),
        "x".repeat(640)
    );
    fs::write(&path, commander("F2") + &large_pickup.repeat(2200)).unwrap();
    db.connection
        .execute_batch(
            "CREATE TRIGGER stop_promotion BEFORE UPDATE OF phase ON journal_files
         WHEN old.phase=1 AND new.phase=0 BEGIN SELECT RAISE(ABORT,'promotion interrupted'); END;",
        )
        .unwrap();
    assert!(scan(&mut db, temp.path(), true)
        .unwrap_err()
        .contains("promotion interrupted"));
    let staged = count(&db, "SELECT position FROM journal_files WHERE phase=1");
    assert!(staged > 0);
    assert_eq!(iron(&db, "F1"), 3);
    assert_eq!(db.checkpoint(path.to_str().unwrap()).unwrap(), previous);
    assert!(!db.state.commanders.contains_key("F2:Live"));
    db.connection
        .execute_batch("DROP TRIGGER stop_promotion")
        .unwrap();
    drop(db);

    let mut db = Database::open(&database).unwrap();
    let scan = scan_with_metrics(&mut db, temp.path()).unwrap();
    assert_eq!(
        scan.body_bytes,
        fs::metadata(&path).unwrap().len() - staged as u64
    );
    // Keep the commander's manual settings shell but remove observations sourced from the old generation.
    assert!(db.state.commanders["F1:Live"].materials.is_empty());
    assert!(db.state.commanders["F1:Live"].last_event.is_none());
    assert!(db.state.commanders["F1:Live"].cargo.is_none());
    let route = &db.state.commanders["F1:Live"].navigation.routes[0];
    assert_eq!(route.id, "keep");
    assert_eq!((route.next, route.status), (1, RouteStatus::Paused));
    assert!(route.completed.is_empty());
    assert_eq!(iron(&db, "F2"), 300);
    assert_eq!(db.state.events_processed, 2201);
    assert_eq!(count(&db, "SELECT count(*) FROM journal_events"), 2201);
    assert_eq!(count(&db, "SELECT count(*) FROM journal_staged_events"), 0);
    let mut oracle = Database::memory().unwrap();
    scan_with_metrics(&mut oracle, temp.path()).unwrap();
    assert_eq!(iron(&db, "F2"), iron(&oracle, "F2"));
    assert_eq!(
        db.checkpoint(path.to_str().unwrap()).unwrap(),
        oracle.checkpoint(path.to_str().unwrap()).unwrap()
    );
}

#[test]
fn stale_readers_fail_the_checkpoint_compare_and_swap() {
    let temp = tempfile::tempdir().unwrap();
    let directory = temp.path();
    let path = directory.join("Journal.1.log");
    let database = directory.join("data.sqlite");
    fs::write(&path, commander("F1")).unwrap();
    let mut first = Database::open(&database).unwrap();
    let mut second = Database::open(&database).unwrap();
    let scope = directory.canonicalize().unwrap();
    let normalized = scope.join("Journal.1.log");
    let mut file = File::open(&path).unwrap();
    let source = Source {
        scope: &scope.to_string_lossy(),
        path: &normalized.to_string_lossy(),
        original: &path.to_string_lossy(),
        identity: &journal_index::file_identity(&file, &file.metadata().unwrap()),
    };
    let cursor = journal_index::reserve(&mut first.connection, &source, None)
        .unwrap()
        .unwrap();
    let stamp = Stamp::read(&file).unwrap();
    let evidence = journal_index::fingerprint(&mut file, stamp.size).unwrap();
    let lines = [(0, serde_json::from_str(&commander("F1")).unwrap())];
    let batch = FileBatch {
        cursor: &cursor,
        end: stamp.size,
        evidence: &evidence,
        stamp: &stamp,
        settled: true,
        lines: &lines,
        errors: &[],
    };
    assert_eq!(
        first
            .commit_file_batch(&batch, true, &|| false)
            .unwrap()
            .unwrap()
            .added,
        1
    );
    assert!(second
        .commit_file_batch(&batch, false, &|| false)
        .unwrap()
        .is_none());
    append(&path, format!("{PICKUP}\n").as_bytes());
    assert_eq!(scan(&mut second, directory, false).unwrap(), 1);
    assert_eq!(iron(&second, "F1"), 3);
    assert_eq!(count(&second, "SELECT count(*) FROM journal_events"), 2);
    assert_eq!(
        first
            .connection
            .query_row(
                "SELECT position FROM journal_files WHERE id=?1",
                params![cursor.id],
                |row| row.get::<_, u64>(0)
            )
            .unwrap(),
        fs::metadata(path).unwrap().len()
    );
}
