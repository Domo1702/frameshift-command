//! Ordered history reduction on a read snapshot, followed by a cooperative shadow-table cutover.
use super::{
    apply_journal_event, index_explorer_in, index_powerplay_event, index_powerplay_event_in,
    keep_companion_snapshots, keep_dashboard_artwork, observation_path, persist_projection_in,
    source_scope, write_explorer_record, Database, GalaxyState, Result, Saved,
};
use crate::journal::JournalStore;
use chrono::Utc;
use rusqlite::{
    params, params_from_iter, types::Value as SqlValue, Connection, OpenFlags, TransactionBehavior,
};
use std::{
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
};

const COPY_ROWS: usize = 96;
const TAIL_ROWS: usize = 32;
const SHADOW: &str = "shadow_";
const REPLAY_BYTES: usize = 512 * 1024;
// WHY: source_order, not source, so history replays in the order the game wrote it (migration 010).
pub(crate) const REPLAY_SQL: &str =
    "SELECT e.source_order,e.position,e.digest,e.source,e.data FROM journal_events AS e
     WHERE (e.source_order,e.position,e.digest)>(?1,?2,?3) AND e.rowid<=?4
       AND (e.file_generation IS NOT NULL OR NOT EXISTS
            (SELECT 1 FROM journal_events AS earlier
             WHERE earlier.digest=e.digest AND (earlier.source_order,earlier.source)<(e.source_order,e.source)
               AND earlier.rowid<=?4))
     ORDER BY e.source_order,e.position,e.digest LIMIT 256";

/// Replay position: (source_order, position, digest).
type ReplayKey = (String, i64, String);

#[derive(Debug)]
struct ReplayRow {
    key: ReplayKey,
    source: String,
    data: String,
}

fn replay_page(
    read: &mut Connection,
    generation: Work,
    watermark: i64,
    after: &ReplayKey,
) -> Result<Option<Vec<ReplayRow>>> {
    let snapshot = read.transaction().map_err(|error| error.to_string())?;
    if inspect(&snapshot)? != generation {
        return Ok(None);
    }
    let mut query = snapshot
        .prepare_cached(REPLAY_SQL)
        .map_err(|error| error.to_string())?;
    let mut rows = query
        .query(params![after.0, after.1, after.2, watermark])
        .map_err(|error| error.to_string())?;
    let mut bytes = 0;
    let mut page = Vec::new();
    while let Some(row) = rows.next().map_err(|error| error.to_string())? {
        let key = (row.get(0), row.get(1), row.get(2));
        let key = (
            key.0.map_err(|error| error.to_string())?,
            key.1.map_err(|error| error.to_string())?,
            key.2.map_err(|error| error.to_string())?,
        );
        let source: String = row.get(3).map_err(|error| error.to_string())?;
        let data: String = row.get(4).map_err(|error| error.to_string())?;
        bytes += data.len();
        page.push(ReplayRow { key, source, data });
        if bytes >= REPLAY_BYTES {
            break;
        }
    }
    Ok(Some(page))
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Work {
    pub(crate) revision: i64,
    pub(crate) published: i64,
    controls: i64,
}

pub(crate) fn work(db: &Database) -> Result<Work> {
    inspect(&db.connection)
}

pub(crate) fn select_warm_scope(db: &mut Database, directory: &Path) -> Result<bool> {
    let example = directory.join("Journal.");
    let expected = source_scope(example.to_str().ok_or("Journal root is not Unicode")?);
    if db
        .state
        .last_source
        .as_deref()
        .is_none_or(|key| source_scope(observation_path(key)) == expected)
    {
        return Ok(false);
    }
    db.connection
        .execute(
            "UPDATE journal_projection_work SET revision=revision+1 WHERE id=1",
            [],
        )
        .map_err(|error| error.to_string())?;
    Ok(true)
}

fn inspect(db: &Connection) -> Result<Work> {
    db.query_row(
        "SELECT revision,published,controls FROM journal_projection_work WHERE id=1",
        [],
        |row| {
            Ok(Work {
                revision: row.get(0)?,
                published: row.get(1)?,
                controls: row.get(2)?,
            })
        },
    )
    .map_err(|error| error.to_string())
}

fn high_water(db: &Connection) -> Result<i64> {
    db.query_row(
        "SELECT coalesce(max(rowid),0) FROM journal_events",
        [],
        |row| row.get(0),
    )
    .map_err(|error| error.to_string())
}

struct Table {
    name: &'static str,
    columns: &'static [&'static str],
    keys: usize,
}

const TABLES: [Table; 5] = [
    Table {
        name: "projection",
        columns: &["id", "data"],
        keys: 1,
    },
    Table {
        name: "projection_parts",
        columns: &["commander", "part", "key", "data"],
        keys: 3,
    },
    Table {
        name: "explorer_records",
        columns: &[
            "commander",
            "kind",
            "id",
            "system",
            "body",
            "timestamp",
            "data",
        ],
        keys: 3,
    },
    Table {
        name: "powerplay_activity",
        columns: &[
            "commander",
            "id",
            "timestamp",
            "session",
            "system",
            "event",
            "power",
            "data",
        ],
        keys: 2,
    },
    Table {
        name: "powerplay_systems",
        columns: &[
            "commander",
            "id",
            "name",
            "observed",
            "power",
            "state",
            "data",
        ],
        keys: 2,
    },
];

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Step {
    More,
    Stale,
    Published,
}

pub(crate) struct Transfer {
    source: Connection,
    generation: Work,
    watermark: i64,
    state: GalaxyState,
    saved: Saved,
    table: usize,
    cleared: bool,
    last_key: Vec<SqlValue>,
    replacements: Vec<String>,
}

/// Pin the ordered history to a generation and rowid ceiling. Release each short WAL read
/// before reducing its page into the private database so writers can checkpoint meanwhile.
pub(crate) fn build(
    path: &Path,
    previous: GalaxyState,
    generation: Work,
    directory: &Path,
    cancelled: &AtomicBool,
) -> Result<Option<Transfer>> {
    let mut read = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(|error| error.to_string())?;
    let snapshot = read.transaction().map_err(|error| error.to_string())?;
    if inspect(&snapshot)? != generation {
        return Ok(None);
    }
    let watermark = high_water(&snapshot)?;
    let mut stage = Database::prepare(Connection::open("").map_err(|error| error.to_string())?)?;
    let tx = stage.transaction().map_err(|error| error.to_string())?;
    let mut seed = GalaxyState::default();
    crate::operations::seed_controls(&previous, &mut seed);
    crate::navigation::seed(&previous, &mut seed);
    let replacements =
        {
            let mut query = snapshot.prepare(
            "SELECT generation,source FROM journal_projection_replacements ORDER BY generation",
        ).map_err(|error| error.to_string())?;
            let mut rows = query.query([]).map_err(|error| error.to_string())?;
            let mut sources = Vec::new();
            while let Some(row) = rows.next().map_err(|error| error.to_string())? {
                let id = row.get::<_, i64>(0).map_err(|error| error.to_string())?;
                let source = row.get::<_, String>(1).map_err(|error| error.to_string())?;
                super::journal_write::invalidate_navigation(&snapshot, &mut seed, id, &source)?;
                sources.push(source);
            }
            sources
        };
    let mut selected = None;
    let requested = directory.join("Journal.");
    let root = source_scope(requested.to_str().ok_or("Journal root is not Unicode")?);
    drop(snapshot);
    let mut next = seed;
    let mut after = (String::new(), -1, String::new());
    let at = Utc::now();
    loop {
        if cancelled.load(Ordering::Acquire) {
            return Ok(None);
        }
        let Some(page) = replay_page(&mut read, generation, watermark, &after)? else {
            return Ok(None);
        };
        if page.is_empty() {
            break;
        }
        for row in page {
            if cancelled.load(Ordering::Acquire) {
                return Ok(None);
            }
            let event: serde_json::Value =
                serde_json::from_str(&row.data).map_err(|error| error.to_string())?;
            let source = &row.source;
            let key = format!("{source}:{}", row.key.1);
            apply_journal_event(&mut next, &event, source, &key, true, at);
            index_powerplay_event(&tx, &next, &event, &key)?;
            if let Some(commander) = next
                .active
                .as_ref()
                .and_then(|id| next.commanders.get_mut(id))
            {
                for (id, observation) in std::mem::take(&mut commander.explorer.new_history) {
                    write_explorer_record(
                        &tx,
                        &commander.id,
                        "history",
                        &id,
                        &serde_json::json!(observation),
                    )?;
                }
            }
            if source_scope(source) == root {
                selected = Some((next.active.clone(), next.mode, next.awaiting_login, key));
            }
            after = row.key;
        }
        std::thread::yield_now();
    }
    if cancelled.load(Ordering::Acquire) {
        return Ok(None);
    }
    if let Some((active, mode, awaiting_login, last_source)) = selected {
        next.active = active;
        next.mode = mode;
        next.awaiting_login = awaiting_login;
        next.last_source = Some(last_source);
    } else {
        next.active = None;
        next.mode = Default::default();
        next.awaiting_login = false;
        next.last_source = None;
    }
    index_explorer_in(&tx, &GalaxyState::default(), &mut next, "")?;
    let saved = persist_projection_in(&tx, None, &next, "")?;
    tx.commit().map_err(|error| error.to_string())?;
    Ok(Some(Transfer {
        source: stage,
        generation,
        watermark,
        state: next,
        saved,
        table: 0,
        cleared: false,
        last_key: Vec::new(),
        replacements,
    }))
}

impl Transfer {
    #[cfg(test)]
    pub(crate) fn copying(&self) -> bool {
        self.table < TABLES.len()
    }

    pub(crate) fn step(
        &mut self,
        store: &mut impl JournalStore,
        protect_live: bool,
    ) -> Result<Step> {
        if store.access(|db| work(db))? != self.generation {
            return Ok(Step::Stale);
        }
        let Some(table) = TABLES.get(self.table) else {
            return store.access(|db| self.caught_up(db, protect_live));
        };
        let keys = table.columns[..table.keys].join(",");
        if !self.cleared {
            let sql = format!("DELETE FROM shadow_{name} WHERE ({keys}) IN (SELECT {keys} FROM shadow_{name} ORDER BY {keys} LIMIT {COPY_ROWS})", name=table.name);
            self.cleared = store.access(|db| {
                db.connection
                    .execute(&sql, [])
                    .map_err(|error| error.to_string())
            })? < COPY_ROWS;
            return Ok(Step::More);
        }

        let columns = table.columns.join(",");
        let marks = |count| vec!["?"; count].join(",");
        let filter = if self.last_key.is_empty() {
            String::new()
        } else {
            format!("WHERE ({keys}) > ({})", marks(table.keys))
        };
        let sql = format!(
            "SELECT {columns} FROM {} {filter} ORDER BY {keys} LIMIT {COPY_ROWS}",
            table.name
        );
        let mut select = self
            .source
            .prepare_cached(&sql)
            .map_err(|error| error.to_string())?;
        let rows = select
            .query_map(params_from_iter(&self.last_key), |row| {
                (0..table.columns.len())
                    .map(|index| row.get::<_, SqlValue>(index))
                    .collect::<rusqlite::Result<Vec<_>>>()
            })
            .map_err(|error| error.to_string())?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|error| error.to_string())?;
        if let Some(last) = rows.last() {
            let sql = format!(
                "INSERT INTO shadow_{}({columns}) VALUES({})",
                table.name,
                marks(table.columns.len())
            );
            store.access(|db| {
                let tx = db
                    .connection
                    .transaction()
                    .map_err(|error| error.to_string())?;
                {
                    let mut insert = tx.prepare_cached(&sql).map_err(|error| error.to_string())?;
                    for row in &rows {
                        insert
                            .execute(params_from_iter(row))
                            .map_err(|error| error.to_string())?;
                    }
                }
                tx.commit().map_err(|error| error.to_string())
            })?;
            self.last_key = last[..table.keys].to_vec();
        }
        if rows.len() < COPY_ROWS {
            self.table += 1;
            self.cleared = false;
            self.last_key.clear();
        }
        Ok(Step::More)
    }

    fn caught_up(&mut self, db: &mut Database, protect_live: bool) -> Result<Step> {
        let tx = db
            .connection
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|error| error.to_string())?;
        if inspect(&tx)? != self.generation {
            return Ok(Step::Stale);
        }
        if high_water(&tx)? > self.watermark {
            let mut query = tx.prepare_cached(
                "SELECT rowid,source,position,data FROM journal_events WHERE rowid>?1 ORDER BY rowid LIMIT ?2",
            ).map_err(|error| error.to_string())?;
            let mut rows = query
                .query(params![self.watermark, TAIL_ROWS])
                .map_err(|error| error.to_string())?;
            let before = self.state.clone();
            let mut next = before.clone();
            let mut watermark = self.watermark;
            let now = Utc::now();
            while let Some(row) = rows.next().map_err(|error| error.to_string())? {
                let id = row.get::<_, i64>(0).map_err(|error| error.to_string())?;
                let source = row.get::<_, String>(1).map_err(|error| error.to_string())?;
                let offset = row.get::<_, u64>(2).map_err(|error| error.to_string())?;
                let raw = row.get::<_, String>(3).map_err(|error| error.to_string())?;
                let event = serde_json::from_str(&raw).map_err(|error| error.to_string())?;
                let key = format!("{source}:{offset}");
                apply_journal_event(&mut next, &event, &source, &key, true, now);
                index_powerplay_event_in(&tx, &next, &event, &key, SHADOW)?;
                watermark = id;
            }
            drop(rows);
            drop(query);
            let saved = persist_projection_in(&tx, Some(&self.saved), &next, SHADOW)?;
            index_explorer_in(&tx, &before, &mut next, SHADOW)?;
            tx.commit().map_err(|error| error.to_string())?;
            self.state = next;
            self.saved = saved;
            self.watermark = watermark;
            return Ok(Step::More);
        }

        let mut state = self.state.clone();
        // The protected session comes from the live projection. Ordered replay fills aggregate
        // data while even a missing observation in the live session remains missing.
        if protect_live {
            retain_current_session(&db.state, &mut state, &self.replacements);
        } else {
            tx.execute("DELETE FROM preferences WHERE key GLOB 'companion:*'", [])
                .map_err(|error| error.to_string())?;
        }
        let saved = persist_projection_in(&tx, Some(&self.saved), &state, SHADOW)?;
        for table in &TABLES {
            let name = table.name;
            tx.execute_batch(&format!(
                "ALTER TABLE {name} RENAME TO displaced_{name};
                 ALTER TABLE shadow_{name} RENAME TO {name};
                 ALTER TABLE displaced_{name} RENAME TO shadow_{name};"
            ))
            .map_err(|error| error.to_string())?;
        }
        tx.execute(
            "UPDATE journal_projection_work SET published=?1 WHERE id=1",
            [self.generation.revision],
        )
        .map_err(|error| error.to_string())?;
        tx.execute("DELETE FROM journal_projection_replacements", [])
            .map_err(|error| error.to_string())?;
        tx.execute("UPDATE journal_index_state SET epoch=epoch+1", [])
            .map_err(|error| error.to_string())?;
        let epoch = super::journal_write::epoch(&tx)?;
        tx.commit().map_err(|error| error.to_string())?;
        db.state = state;
        db.saved = Some(saved);
        db.journal_epoch = epoch;
        Ok(Step::Published)
    }
}

fn retain_current_session(live: &GalaxyState, ordered: &mut GalaxyState, replaced: &[String]) {
    keep_companion_snapshots(live, ordered);
    keep_dashboard_artwork(live, ordered);
    // WHY: a live state with no commander (a session at the main menu, or one saved by v2.0.2, which cleared the
    // commander at every new journal) keeps the last commander from history.
    if live.active.is_some() {
        ordered.active.clone_from(&live.active);
        ordered.mode = live.mode;
        ordered.awaiting_login = live.awaiting_login;
    }
    ordered.last_source.clone_from(&live.last_source);
    let Some(id) = live.active.as_ref() else {
        return;
    };
    if let (Some(current), Some(merged)) = (live.commanders.get(id), ordered.commanders.get_mut(id))
    {
        merged.system.clone_from(&current.system);
        merged.current_ship.clone_from(&current.current_ship);
        if let Some(ship) = &current.current_ship {
            if let Some(details) = current.ships.get(ship) {
                merged.ships.insert(ship.clone(), details.clone());
            } else {
                merged.ships.remove(ship);
            }
        }
        merged
            .companion
            .surface_session
            .clone_from(&current.companion.surface_session);
        merged
            .navigation
            .telemetry
            .clone_from(&current.navigation.telemetry);
        merged
            .navigation
            .notices
            .clone_from(&current.navigation.notices);
        merged.navigation.notices.retain(|notice| {
            notice.id.rsplit_once(':').is_none_or(|(key, _)| {
                !replaced
                    .iter()
                    .any(|source| source == observation_path(key))
            })
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_live_state_without_a_commander_keeps_the_commander_from_history() {
        let mut ordered = GalaxyState::default();
        ordered.apply(
            &serde_json::json!({"event":"LoadGame","FID":"F1","Commander":"One"}),
            "history",
            true,
        );
        // A live state saved by v2.0.2 after a journal with no login: no commander, no flag.
        ordered.apply(&serde_json::json!({"event":"Fileheader"}), "menu", true);
        retain_current_session(&GalaxyState::default(), &mut ordered, &[]);
        assert_eq!(ordered.active.as_deref(), Some("F1:Live"));
        // History knows the last journal has not logged in yet.
        assert!(ordered.awaiting_login);

        let mut live = GalaxyState::default();
        live.apply(
            &serde_json::json!({"event":"LoadGame","FID":"F2","Commander":"Two"}),
            "live",
            true,
        );
        retain_current_session(&live, &mut ordered, &[]);
        assert_eq!(ordered.active.as_deref(), Some("F2:Live"));
        assert!(!ordered.awaiting_login);
    }

    #[test]
    fn replay_pages_release_wal_and_keep_the_original_watermark() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("journal.sqlite");
        let db = Database::open(&path).unwrap();
        db.connection
            .execute_batch(
                "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<300)
             INSERT INTO journal_events(source,position,digest,timestamp,event,data)
             SELECT 'source',i,printf('%04d',i),'2026-01-01','LoadGame','{}' FROM n;",
            )
            .unwrap();
        let mut reader =
            Connection::open_with_flags(&path, OpenFlags::SQLITE_OPEN_READ_ONLY).unwrap();
        let generation = work(&db).unwrap();
        let tail = high_water(&db.connection).unwrap();
        let start = (String::new(), -1, String::new());
        let first = replay_page(&mut reader, generation, tail, &start)
            .unwrap()
            .unwrap();
        assert_eq!(first.len(), 256);
        assert!(reader.is_autocommit());
        db.connection
            .execute(
                "INSERT INTO journal_events(source,position,digest,timestamp,event,data)
             VALUES ('source',301,'0301','2026-01-01','LoadGame','{}')",
                [],
            )
            .unwrap();
        let checkpoint: (i64, i64) = db
            .connection
            .query_row("PRAGMA wal_checkpoint(PASSIVE)", [], |row| {
                Ok((row.get(1)?, row.get(2)?))
            })
            .unwrap();
        assert_eq!(checkpoint.0, checkpoint.1);
        let after = &first.last().unwrap().key;
        let second = replay_page(&mut reader, generation, tail, after)
            .unwrap()
            .unwrap();
        assert_eq!(second.len(), 44);
        assert_eq!(second.last().unwrap().key.1, 300);
        db.connection
            .execute("UPDATE journal_projection_work SET revision=revision+1", [])
            .unwrap();
        assert!(replay_page(&mut reader, generation, tail, after)
            .unwrap()
            .is_none());
    }
}
