//! One transaction is the authority for a complete byte range and its effects.
use super::{
    apply_journal_event, digest, index_explorer, index_powerplay_event, keep_companion_snapshots,
    load_explorer_history, load_projection, observation_path, persist_projection, replay,
    source_scope, Database, Events, GalaxyState, Result,
};
use crate::{journal::Origin, journal_index::FileBatch};
use chrono::Utc;
use rusqlite::{params, Connection, TransactionBehavior};

pub(super) fn epoch(db: &Connection) -> Result<i64> {
    db.query_row("SELECT epoch FROM journal_index_state", [], |row| {
        row.get(0)
    })
    .map_err(|error| error.to_string())
}

#[derive(Debug, Default)]
pub(crate) struct Commit {
    pub(crate) added: usize,
    pub(crate) reconciled: bool,
    pub(crate) live_added: usize,
}

impl Database {
    /// Archive and watcher use the same compare-and-swap. A stale reader can never advance or rewind a cursor.
    #[cfg(test)]
    pub(crate) fn commit_file_batch(
        &mut self,
        batch: &FileBatch<'_>,
        historical: bool,
        cancelled: &impl Fn() -> bool,
    ) -> Result<Option<Commit>> {
        self.commit_journal_batch(batch, Origin::Compatibility(historical), 0, cancelled)
    }

    pub(crate) fn commit_journal_batch(
        &mut self,
        batch: &FileBatch<'_>,
        origin: Origin,
        correction_ms: i64,
        cancelled: &impl Fn() -> bool,
    ) -> Result<Option<Commit>> {
        if cancelled() {
            return Ok(None);
        }
        let tx = self
            .connection
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|error| error.to_string())?;
        if !advance(&tx, batch)? {
            #[cfg(feature = "desktop")]
            {
                use crate::flight_recorder::trace::{self, Fact, Job};
                trace::record(Fact::Job(Job::CursorConflict));
            }
            return Ok(None);
        }
        let cursor = batch.cursor;
        if cursor.staged {
            write_staged(&tx, batch, cancelled)?;
        }
        quarantine(&tx, batch)?;
        if cursor.staged && !batch.settled {
            if cancelled() {
                return Ok(None);
            }
            tx.commit().map_err(|error| error.to_string())?;
            return Ok(Some(Commit::default()));
        }

        let read_at = self.read_time.unwrap_or_else(Utc::now);
        if origin.deferred() {
            let (mut commit, dirty) = if cursor.staged {
                promote(&tx, batch, origin)?
            } else {
                let Some(commit) = insert_records(
                    &tx,
                    batch,
                    origin,
                    false,
                    read_at.timestamp_millis(),
                    cancelled,
                    |_, _, _| Ok(()),
                )?
                else {
                    return Ok(None);
                };
                let dirty = commit.added != 0 && origin != Origin::RebuildTail;
                (commit, dirty)
            };
            if dirty {
                mark_history_changed(&tx)?;
                if cursor.staged {
                    tx.execute("INSERT INTO journal_projection_replacements(generation,source) VALUES(?1,?2)",
                        params![cursor.id, cursor.source]).map_err(|error| error.to_string())?;
                }
            }
            write_checkpoint(&tx, batch)?;
            if cancelled() {
                return Ok(None);
            }
            tx.commit().map_err(|error| error.to_string())?;
            commit.reconciled = dirty && cursor.staged;
            return Ok(Some(commit));
        }

        let before_epoch = epoch(&tx)?;
        let loaded = if before_epoch != self.journal_epoch {
            let mut state = match load_projection(&tx)? {
                Some((value, _)) => {
                    serde_json::from_value(value).map_err(|error| error.to_string())?
                }
                None => GalaxyState::default(),
            };
            load_explorer_history(&tx, &mut state)?;
            Some(state)
        } else {
            None
        };
        let previous = loaded.as_ref().unwrap_or(&self.state);
        let mut next = previous.clone();
        let (commit, rebuild) = if cursor.staged {
            promote(&tx, batch, origin)?
        } else {
            let directory = std::path::Path::new(&cursor.source)
                .parent()
                .unwrap_or(std::path::Path::new(""));
            let (low, high) = crate::journal::source_range(directory);
            // WHY: compare source_order, not source. Old journal names sort after new ones as text,
            // which made every live line look like a change to earlier history (migration 010).
            // The order is bound as a value: as a subquery SQLite scans the folder's rows instead.
            let order: String = tx
                .query_row(
                    "SELECT source_order FROM journal_files WHERE id=?1",
                    [cursor.id],
                    |row| row.get(0),
                )
                .map_err(|error| error.to_string())?;
            let ordered_before_existing: bool = tx
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM journal_events WHERE source_order>?1 AND source_order<?2)",
                    params![order.max(low), high],
                    |row| row.get(0),
                )
                .map_err(|error| error.to_string())?;
            let switched = previous.last_source.as_deref().is_some_and(|key| {
                source_scope(observation_path(key)) != source_scope(&cursor.source)
            });
            let compatibility = matches!(origin, Origin::Compatibility(_));
            let late = compatibility && (switched || ordered_before_existing);
            let actual_origin = if switched && origin == Origin::Live {
                Origin::CurrentSession
            } else {
                origin
            };
            let Some(mut commit) = insert_records(
                &tx,
                batch,
                actual_origin,
                late,
                read_at.timestamp_millis().saturating_sub(correction_ms),
                cancelled,
                |position, event, historical| {
                    if !late {
                        let key = format!("{}:{position}", cursor.source);
                        apply_journal_event(
                            &mut next,
                            event,
                            &cursor.source,
                            &key,
                            historical,
                            read_at,
                        );
                        index_powerplay_event(&tx, &next, event, &key)?;
                    }
                    Ok(())
                },
            )?
            else {
                return Ok(None);
            };
            if !compatibility && commit.added > 0 && (ordered_before_existing || switched) {
                mark_history_changed(&tx)?;
            }
            commit.reconciled = late && commit.added > 0;
            let rebuild = commit.reconciled;
            (commit, rebuild)
        };

        if rebuild {
            next = rebuild_projection(&tx, previous, batch, cancelled)?;
        }
        write_checkpoint(&tx, batch)?;
        let writes_projection = rebuild || commit.added > 0 || loaded.is_some();
        let saved = if writes_projection {
            let before = if loaded.is_some() {
                None
            } else {
                self.saved.as_ref()
            };
            let saved = persist_projection(&tx, before, &next)?;
            if rebuild {
                index_explorer(&tx, &GalaxyState::default(), &mut next)?;
            } else {
                index_explorer(&tx, previous, &mut next)?;
            }
            tx.execute("UPDATE journal_index_state SET epoch=epoch+1", [])
                .map_err(|error| error.to_string())?;
            Some(saved)
        } else {
            None
        };
        if cancelled() {
            return Ok(None);
        }
        tx.commit().map_err(|error| error.to_string())?;
        if let Some(saved) = saved {
            self.saved = Some(saved);
            self.state = next;
            self.journal_epoch = before_epoch + 1;
        }
        Ok(Some(commit))
    }
}

fn write_checkpoint(tx: &Connection, batch: &FileBatch<'_>) -> Result<()> {
    tx.execute(
        "INSERT INTO checkpoints(source,position,prefix) VALUES(?1,?2,?3)
         ON CONFLICT(source) DO UPDATE SET position=excluded.position,prefix=excluded.prefix",
        params![batch.cursor.source, batch.end, batch.evidence.prefix],
    )
    .map(|_| ())
    .map_err(|error| error.to_string())
}

fn mark_history_changed(tx: &Connection) -> Result<()> {
    tx.execute(
        "UPDATE journal_projection_work SET revision=revision+1 WHERE id=1",
        [],
    )
    .map(|_| ())
    .map_err(|error| error.to_string())
}

fn insert_records(
    tx: &Connection,
    batch: &FileBatch<'_>,
    origin: Origin,
    late: bool,
    game_now: i64,
    cancelled: &impl Fn() -> bool,
    mut reduce: impl FnMut(u64, &serde_json::Value, bool) -> Result<()>,
) -> Result<Option<Commit>> {
    let mut insert = tx.prepare_cached(
        "INSERT INTO journal_events(source,position,digest,timestamp,event,data,file_generation,reconciled,origin)
         VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)",
    ).map_err(|error| error.to_string())?;
    let mut commit = Commit::default();
    for (position, event) in batch.lines {
        if cancelled() {
            return Ok(None);
        }
        let stamp = event["timestamp"].as_str();
        let fresh = stamp
            .and_then(crate::journal_fields::timestamp_ms)
            .is_some_and(|at| {
                (game_now.saturating_sub(120_000)..=game_now.saturating_add(10_000)).contains(&at)
            });
        let admitted = if origin == Origin::Live && !fresh {
            Origin::CurrentSession
        } else {
            origin
        };
        let silent = admitted.historical() || late;
        let raw = event.to_string();
        insert
            .execute(params![
                batch.cursor.source,
                position,
                digest(raw.as_bytes()),
                stamp,
                event["event"].as_str(),
                raw,
                batch.cursor.id,
                late || (admitted.code() != 0 && silent),
                admitted.code()
            ])
            .map_err(|error| error.to_string())?;
        #[cfg(feature = "desktop")]
        if origin == Origin::Live && crate::flight_recorder::trace::enabled() {
            use crate::flight_recorder::{
                trace::{self, Fact},
                Context,
            };
            let admitted_link = trace::event(
                Fact::Admission {
                    origin: admitted.code(),
                    fresh,
                    silent,
                    position: *position,
                },
                Context {
                    source_utc_ms: stamp.and_then(crate::journal_fields::timestamp_ms),
                    ..Default::default()
                },
            );
            trace::during(admitted_link, || reduce(*position, event, silent))?;
        } else {
            reduce(*position, event, silent)?;
        }
        #[cfg(not(feature = "desktop"))]
        reduce(*position, event, silent)?;
        commit.added += 1;
        commit.live_added += usize::from(admitted == Origin::Live);
    }
    Ok(Some(commit))
}

fn advance(tx: &Connection, batch: &FileBatch<'_>) -> Result<bool> {
    let cursor = batch.cursor;
    if batch.end < cursor.position
        || batch.end > batch.stamp.size
        || batch
            .lines
            .iter()
            .any(|(position, _)| !(cursor.position..batch.end).contains(position))
        || batch
            .errors
            .iter()
            .any(|(position, _)| !(cursor.position..batch.end).contains(position))
    {
        return Err("Invalid journal batch byte range".into());
    }
    let commander = batch
        .lines
        .iter()
        .rev()
        .find_map(|(_, event)| event["FID"].as_str());
    let session = batch.lines.iter().rev().find_map(|(_, event)| {
        matches!(
            event["event"].as_str(),
            Some("Fileheader" | "FileHeader" | "fileheader")
        )
        .then(|| event["timestamp"].as_str())
        .flatten()
    });
    tx.execute(
        "UPDATE journal_files SET position=?1,fingerprint=?2,size=?3,modified=?4,settled=?5,missing=0,last_error=NULL,
         revision=revision+1,commander=COALESCE(?6,commander),session=COALESCE(?7,session)
         WHERE id=?8 AND revision=?9 AND position=?10 AND phase=?11",
        params![batch.end, batch.evidence.hash, batch.stamp.size, batch.stamp.modified,
            batch.settled, commander, session, cursor.id, cursor.revision, cursor.position, i64::from(cursor.staged)],
    ).map(|changed| changed == 1).map_err(|error| error.to_string())
}

fn write_staged(
    tx: &Connection,
    batch: &FileBatch<'_>,
    cancelled: &impl Fn() -> bool,
) -> Result<()> {
    let mut statement = tx.prepare_cached(
        "INSERT INTO journal_staged_events(generation,position,digest,timestamp,event,data) VALUES(?1,?2,?3,?4,?5,?6)",
    ).map_err(|error| error.to_string())?;
    for (position, event) in batch.lines {
        if cancelled() {
            return Err("Journal reconciliation cancelled".into());
        }
        let raw = event.to_string();
        statement
            .execute(params![
                batch.cursor.id,
                position,
                digest(raw.as_bytes()),
                event["timestamp"].as_str(),
                event["event"].as_str(),
                raw,
            ])
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

fn quarantine(tx: &Connection, batch: &FileBatch<'_>) -> Result<()> {
    if batch.errors.is_empty() {
        return Ok(());
    }
    let now = Utc::now().to_rfc3339();
    for (position, message) in batch.errors {
        tx.execute(
            "INSERT INTO diagnostics(source,position,message,created,file_generation) VALUES(?1,?2,?3,?4,?5)",
            params![batch.cursor.source, position, message, now, batch.cursor.id],
        ).map_err(|error| error.to_string())?;
    }
    tx.execute(
        "DELETE FROM diagnostics WHERE file_generation=?1 AND position<
          (SELECT position FROM diagnostics WHERE file_generation=?1 ORDER BY position DESC LIMIT 1 OFFSET 999)",
        [batch.cursor.id],
    ).map_err(|error| error.to_string())?;
    Ok(())
}

fn promote(tx: &Connection, batch: &FileBatch<'_>, origin: Origin) -> Result<(Commit, bool)> {
    let cursor = batch.cursor;
    let matches: bool = tx
        .query_row(
            "SELECT NOT EXISTS(
           SELECT position,digest FROM journal_events WHERE source=?1
           EXCEPT SELECT position,digest FROM journal_staged_events WHERE generation=?2
         ) AND NOT EXISTS(
           SELECT position,digest FROM journal_staged_events WHERE generation=?2
           EXCEPT SELECT position,digest FROM journal_events WHERE source=?1
         )",
            params![cursor.source, cursor.id],
            |row| row.get(0),
        )
        .map_err(|error| error.to_string())?;
    let legacy_hidden = matches && tx.query_row(
        "SELECT EXISTS(SELECT 1 FROM journal_events AS old
          WHERE old.source=?1 AND old.file_generation IS NULL AND EXISTS(
            SELECT 1 FROM journal_events AS earlier
            WHERE (earlier.source_order,earlier.source)<(old.source_order,old.source) AND earlier.digest=old.digest
          ))",
        [&cursor.source], |row| row.get::<_, bool>(0),
    ).map_err(|error| error.to_string())?;
    let mut added = 0;
    if matches {
        tx.execute(
            "UPDATE journal_events SET file_generation=?2 WHERE source=?1",
            params![cursor.source, cursor.id],
        )
        .map_err(|error| error.to_string())?;
    } else {
        let last: i64 = tx
            .query_row(
                "SELECT coalesce(max(rowid),0) FROM journal_events",
                [],
                |row| row.get(0),
            )
            .map_err(|error| error.to_string())?;
        tx.execute(
            "INSERT INTO journal_retired_events(replacement,generation,source,position,digest,timestamp,event,data)
             SELECT ?2,file_generation,source,position,digest,timestamp,event,data FROM journal_events WHERE source=?1",
            params![cursor.source, cursor.id],
        ).map_err(|error| error.to_string())?;
        tx.execute(
            "DELETE FROM journal_events WHERE source=?1",
            [&cursor.source],
        )
        .map_err(|error| error.to_string())?;
        added = tx.query_row(
            "SELECT COUNT(*) FROM (
               SELECT position,digest FROM journal_staged_events WHERE generation=?2
               EXCEPT SELECT position,digest FROM journal_retired_events WHERE replacement=?2 AND source=?1
             )",
            params![cursor.source, cursor.id], |row| row.get(0),
        ).map_err(|error| error.to_string())?;
        tx.execute(
            "INSERT INTO journal_events(rowid,source,position,digest,timestamp,event,data,file_generation,reconciled,origin)
             SELECT ?3+row_number() OVER (ORDER BY position),?1,position,digest,timestamp,event,data,?2,1,?4
             FROM journal_staged_events WHERE generation=?2 ORDER BY position",
            params![cursor.source, cursor.id, last, origin.code()],
        ).map_err(|error| error.to_string())?;
    }
    // WHY: warnings about the replaced reading would otherwise stay listed for a file that now reads cleanly.
    tx.execute(
        "DELETE FROM diagnostics WHERE file_generation IN
           (SELECT id FROM journal_files WHERE source=?1 AND phase=0)",
        [&cursor.source],
    )
    .map_err(|error| error.to_string())?;
    tx.execute(
        "UPDATE journal_files SET phase=2,revision=revision+1 WHERE source=?1 AND phase=0",
        [&cursor.source],
    )
    .map_err(|error| error.to_string())?;
    tx.execute("UPDATE journal_files SET phase=0 WHERE id=?1", [cursor.id])
        .map_err(|error| error.to_string())?;
    tx.execute(
        "DELETE FROM journal_staged_events WHERE generation=?1",
        [cursor.id],
    )
    .map_err(|error| error.to_string())?;
    tx.execute(
        "DELETE FROM journal_legacy_sources WHERE source=?1",
        [&cursor.source],
    )
    .map_err(|error| error.to_string())?;
    let rebuild = !matches || legacy_hidden;
    Ok((
        Commit {
            added,
            reconciled: rebuild,
            live_added: 0,
        },
        rebuild,
    ))
}

fn rebuild_projection(
    tx: &Connection,
    previous: &GalaxyState,
    batch: &FileBatch<'_>,
    cancelled: &impl Fn() -> bool,
) -> Result<GalaxyState> {
    tx.execute_batch("DELETE FROM powerplay_activity; DELETE FROM powerplay_systems; DELETE FROM explorer_records;")
        .map_err(|error| error.to_string())?;
    let mut seed = GalaxyState::default();
    crate::operations::seed_controls(previous, &mut seed);
    crate::navigation::seed(previous, &mut seed);
    if batch.cursor.staged {
        invalidate_navigation(tx, &mut seed, batch.cursor.id, &batch.cursor.source)?;
        // Companion files carry independent evidence. Revalidate them against the rebuilt session.
        tx.execute("DELETE FROM preferences WHERE key GLOB 'companion:*'", [])
            .map_err(|error| error.to_string())?;
    }
    let mut selected = None;
    let mut next = replay(tx, Events::All, seed, |state, event, key| {
        if cancelled() {
            return Err("Journal reconciliation cancelled".into());
        }
        if source_scope(observation_path(key)) == source_scope(&batch.cursor.source) {
            selected = Some((state.active.clone(), state.mode, key.to_owned()));
        }
        index_powerplay_event(tx, state, event, key)
    })?;
    if let Some((active, mode, last_source)) = selected {
        next.active = active;
        next.mode = mode;
        next.last_source = Some(last_source);
    }
    if !batch.cursor.staged {
        keep_companion_snapshots(previous, &mut next);
    }
    super::keep_dashboard_artwork(previous, &mut next);
    Ok(next)
}

pub(super) fn invalidate_navigation(
    tx: &Connection,
    state: &mut GalaxyState,
    generation: i64,
    source: &str,
) -> Result<()> {
    let mut invalid = tx.prepare_cached(
            "SELECT EXISTS(SELECT 1 FROM journal_retired_events WHERE replacement=?1 AND position=?2)",
    ).map_err(|error| error.to_string())?;
    for commander in state.commanders.values_mut() {
        let nav = &mut commander.navigation;
        nav.telemetry = Default::default();
        nav.history.retain(|entry| entry.detail.source.is_none());
        nav.notices.retain(|notice| {
            notice
                .id
                .rsplit_once(':')
                .is_none_or(|(key, _)| observation_path(key) != source)
        });
        nav.seen.clear();
        nav.clocks.clear();
        for route in &mut nav.routes {
            let mut first = None;
            let mut retained = Vec::with_capacity(route.completed.len());
            for completion in std::mem::take(&mut route.completed) {
                let position = completion
                    .source
                    .rsplit_once(':')
                    .and_then(|(path, offset)| {
                        if path == source {
                            offset.parse::<u64>().ok()
                        } else {
                            None
                        }
                    });
                let displaced = match position {
                    Some(position)
                        if completion.method == crate::navigation::CompletionMethod::Confirmed =>
                    {
                        invalid
                            .query_row(params![generation, position], |row| row.get::<_, bool>(0))
                            .map_err(|error| error.to_string())?
                    }
                    _ => false,
                };
                if displaced {
                    first = Some(
                        first.map_or(completion.index, |index: usize| index.min(completion.index)),
                    );
                } else {
                    retained.push(completion);
                }
            }
            route.completed = retained;
            if let Some(index) = first {
                route.next = route.next.min(index);
                route.status = crate::navigation::RouteStatus::Paused;
                route.reviewed = false;
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::journal;

    fn legacy_db(path: &std::path::Path) -> Connection {
        let db = Connection::open(path).unwrap();
        for (version, sql) in super::super::MIGRATIONS.iter().take(6) {
            db.execute_batch(sql).unwrap();
            db.execute("INSERT OR IGNORE INTO schema_version VALUES(?1)", [version])
                .unwrap();
        }
        db.execute(
            "INSERT INTO preferences(key,data) VALUES('keep','true')",
            [],
        )
        .unwrap();
        db.execute(
            "INSERT INTO saved_builds(id,commander,data,updated) VALUES('synthetic','local','{}','2026-01-01')",
            [],
        ).unwrap();
        db
    }

    fn seed_legacy_source(db: &Connection, file: &std::path::Path, raw: &str) {
        let data = serde_json::from_str::<serde_json::Value>(raw)
            .unwrap()
            .to_string();
        db.execute(
            "INSERT INTO journal_events(source,position,digest,timestamp,event,data)
             VALUES(?1,0,?2,'2026-01-01T10:00:00Z','LoadGame',?3)",
            params![file.to_string_lossy(), digest(data.as_bytes()), data],
        )
        .unwrap();
        db.execute(
            "INSERT INTO checkpoints VALUES(?1,?2,'legacy')",
            params![file.to_string_lossy(), raw.len()],
        )
        .unwrap();
    }

    #[test]
    fn migration_preserves_legacy_bytes_and_resolves_unmatched_paths_explicitly() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("archive.sqlite");
        let journal_path = directory.path().join("Journal.1.log");
        let renamed = directory.path().join("Journal.2.log");
        let line = "{\"timestamp\":\"2026-01-01T10:00:00Z\",\"event\":\"LoadGame\",\"Commander\":\"Synthetic\",\"FID\":\"F1\"}\n";
        let old = legacy_db(&path);
        seed_legacy_source(&old, &journal_path, line);
        std::fs::write(&renamed, line).unwrap();
        drop(old);

        let mut db = Database::open(&path).unwrap();
        let preserved = Connection::open_with_flags(
            format!("{}.pre-j2.sqlite3", path.display()),
            rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
        )
        .unwrap();
        assert_eq!(
            preserved
                .query_row("SELECT max(version) FROM schema_version", [], |row| row
                    .get::<_, i64>(0))
                .unwrap(),
            6
        );
        assert_eq!(db.get_pref("keep").unwrap(), Some(serde_json::json!(true)));
        assert_eq!(
            db.connection
                .query_row("SELECT count(*) FROM saved_builds", [], |row| row
                    .get::<_, i64>(0))
                .unwrap(),
            1
        );
        assert!(journal::scan(&mut db, directory.path(), true)
            .unwrap_err()
            .contains("Older journal files could not be matched"));
        assert_eq!(
            db.connection
                .query_row("SELECT count(*) FROM journal_events", [], |row| row
                    .get::<_, i64>(0))
                .unwrap(),
            1
        );
        std::fs::rename(renamed, &journal_path).unwrap();
        assert_eq!(journal::scan(&mut db, directory.path(), true).unwrap(), 0);
        assert_eq!(
            db.connection
                .query_row(
                    "SELECT count(*) FROM journal_events WHERE file_generation IS NOT NULL",
                    [],
                    |row| row.get::<_, i64>(0)
                )
                .unwrap(),
            1
        );
        assert_eq!(
            journal::scan_with_metrics(&mut db, directory.path())
                .unwrap()
                .parsed_lines,
            0
        );
    }

    #[test]
    fn failed_migration_rolls_back_schema_and_retains_the_backup() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("archive.sqlite");
        let old = legacy_db(&path);
        old.execute_batch("CREATE TABLE journal_staged_events (sentinel TEXT);")
            .unwrap();
        drop(old);
        let error = match Database::open(&path) {
            Ok(_) => panic!("a schema conflict must fail migration"),
            Err(error) => error,
        };
        assert!(error.contains("Database migration 7 failed"));
        let original = Connection::open(&path).unwrap();
        assert_eq!(
            original
                .query_row("SELECT max(version) FROM schema_version", [], |row| row
                    .get::<_, i64>(0))
                .unwrap(),
            6
        );
        assert_eq!(
            original
                .query_row(
                    "SELECT count(*) FROM sqlite_schema WHERE name='journal_files'",
                    [],
                    |row| row.get::<_, i64>(0)
                )
                .unwrap(),
            0
        );
        assert!(std::path::PathBuf::from(format!("{}.pre-j2.sqlite3", path.display())).is_file());
        original
            .execute_batch("DROP TABLE journal_staged_events;")
            .unwrap();
        drop(original);
        let db = Database::open(&path).unwrap();
        assert_eq!(db.get_pref("keep").unwrap(), Some(serde_json::json!(true)));
    }

    #[test]
    fn migration_from_v7_preserves_a_compatible_backup_and_saved_data() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("archive.sqlite");
        let old = legacy_db(&path);
        old.execute_batch(super::super::MIGRATIONS[6].1).unwrap();
        old.execute("INSERT INTO schema_version VALUES(7)", [])
            .unwrap();
        drop(old);
        let db = Database::open(&path).unwrap();
        let backup = Connection::open_with_flags(
            format!("{}.pre-j3.sqlite3", path.display()),
            rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
        )
        .unwrap();
        let version = |connection: &Connection| {
            connection
                .query_row("SELECT max(version) FROM schema_version", [], |row| {
                    row.get::<_, i64>(0)
                })
                .unwrap()
        };
        assert_eq!(version(&backup), 7);
        assert_eq!(version(&db.connection), 10);
        assert_eq!(db.get_pref("keep").unwrap(), Some(serde_json::json!(true)));
        assert_eq!(
            db.connection
                .query_row("SELECT count(*) FROM saved_builds", [], |row| row
                    .get::<_, i64>(0))
                .unwrap(),
            1
        );
    }

    #[test]
    fn migration_from_v8_reindexes_swapped_slots_and_keeps_a_rollback_copy() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("archive.sqlite");
        let old = legacy_db(&path);
        for (version, sql) in &super::super::MIGRATIONS[6..8] {
            old.execute_batch(sql).unwrap();
            old.execute("INSERT INTO schema_version VALUES(?1)", [version])
                .unwrap();
        }
        old.execute_batch(
            "INSERT INTO shadow_explorer_records(commander,kind,id,timestamp,data)
             VALUES ('EXAMPLE:Live','history','01','2026-01-01','{\"id\":\"01\"}');
             ALTER TABLE explorer_records RENAME TO displaced_explorer_records;
             ALTER TABLE shadow_explorer_records RENAME TO explorer_records;
             ALTER TABLE displaced_explorer_records RENAME TO shadow_explorer_records;",
        )
        .unwrap();
        drop(old);
        let db = Database::open(&path).unwrap();
        let backup = Connection::open_with_flags(
            format!("{}.pre-j5.sqlite3", path.display()),
            rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
        )
        .unwrap();
        let version = |connection: &Connection| {
            connection
                .query_row("SELECT max(version) FROM schema_version", [], |row| {
                    row.get::<_, i64>(0)
                })
                .unwrap()
        };
        assert_eq!(version(&backup), 8);
        assert_eq!(version(&db.connection), 10);
        for connection in [&backup, &db.connection] {
            let observation =
                crate::db::explorer_history::observations(connection, "EXAMPLE:Live").unwrap();
            assert_eq!(observation.len(), 1);
            assert_eq!(observation[0].id, "01");
        }
        for table in ["explorer_records", "shadow_explorer_records"] {
            let sql = format!(
                "EXPLAIN QUERY PLAN SELECT data FROM {table}
                 WHERE commander='EXAMPLE:Live' AND kind='history' ORDER BY timestamp DESC,id"
            );
            let mut query = db.connection.prepare(&sql).unwrap();
            let plans = query
                .query_map([], |row| row.get::<_, String>(3))
                .unwrap()
                .collect::<rusqlite::Result<Vec<_>>>()
                .unwrap();
            assert!(
                plans.iter().any(|plan| plan.contains("history_order")),
                "{plans:?}"
            );
            assert!(plans.iter().all(|plan| !plan.contains("TEMP B-TREE")));
        }
    }

    #[test]
    fn v9_migration_failure_leaves_v8_readable_and_a_restorable_backup() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("v8.sqlite");
        let old = legacy_db(&path);
        for (version, sql) in &super::super::MIGRATIONS[6..8] {
            old.execute_batch(sql).unwrap();
            old.execute("INSERT INTO schema_version VALUES(?1)", [version])
                .unwrap();
        }
        Database::write_pref(
            &old,
            "journal_archive_v1",
            &serde_json::json!({
                "profile": "Eco", "scope": "Last30Days", "auto_resume": false, "paused": true
            }),
        )
        .unwrap();
        old.execute_batch("CREATE INDEX explorer_history_order ON explorer_records(system)")
            .unwrap();
        drop(old);

        assert!(Database::open(&path)
            .err()
            .unwrap()
            .contains("Database migration 9 failed"));
        let original = Connection::open(&path).unwrap();
        let version = |db: &Connection| {
            db.query_row("SELECT max(version) FROM schema_version", [], |row| {
                row.get::<_, i64>(0)
            })
            .unwrap()
        };
        assert_eq!(version(&original), 8);
        let old_indexes: i64 = original.query_row(
            "SELECT count(*) FROM sqlite_schema WHERE name IN ('explorer_history','shadow_explorer_history')",
            [], |row| row.get(0),
        ).unwrap();
        assert_eq!(old_indexes, 2);
        let backup = folder.path().join("v8.sqlite.pre-j5.sqlite3");
        let restored = folder.path().join("restored.sqlite");
        std::fs::copy(&backup, &restored).unwrap();
        let copy = Connection::open(&restored).unwrap();
        assert_eq!(version(&copy), 8);
        assert_eq!(
            Database::read_pref(&original, "journal_archive_v1").unwrap(),
            Database::read_pref(&copy, "journal_archive_v1").unwrap()
        );
        copy.execute_batch("DROP INDEX explorer_history_order")
            .unwrap();
        drop(copy);
        let recovered = Database::open(&restored).unwrap();
        assert_eq!(version(&recovered.connection), 10);
        assert_eq!(
            recovered.get_pref("keep").unwrap(),
            Some(serde_json::json!(true))
        );
        assert_eq!(
            recovered.get_pref("journal_archive_v1").unwrap().unwrap()["profile"],
            "Eco"
        );
        assert_eq!(version(&original), 8);
    }

    #[test]
    fn corrupt_or_newer_database_is_rejected_without_overwriting_it() {
        let folder = tempfile::tempdir().unwrap();
        let broken = folder.path().join("broken.sqlite");
        let contents = b"synthetic file with an invalid SQLite header";
        std::fs::write(&broken, contents).unwrap();
        assert!(Database::open(&broken)
            .err()
            .unwrap()
            .contains("Database health check failed"));
        assert_eq!(std::fs::read(&broken).unwrap(), contents);
        let newer = folder.path().join("newer.sqlite");
        let db = Database::open(&newer).unwrap();
        db.set_pref("newer-sentinel", &serde_json::json!(true))
            .unwrap();
        db.connection
            .execute("INSERT INTO schema_version VALUES(99)", [])
            .unwrap();
        drop(db);
        let before = std::fs::read(&newer).unwrap();
        assert!(Database::open(&newer)
            .err()
            .unwrap()
            .contains("created by a newer FrameShift version"));
        assert_eq!(std::fs::read(&newer).unwrap(), before);
    }
}
