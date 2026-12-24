use crate::journal_fields::text;
use crate::shared::Shared;
use crate::state::GalaxyState;
use chrono::{DateTime, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::path::Path;

pub type Result<T> = std::result::Result<T, String>;
pub(crate) const BUSY_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(5);
pub fn digest(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}
/// The large maps of a commander, stored one row per entry (see migration 6), with where they sit in its JSON.
const MAP_PARTS: [&str; 5] = [
    "surface_bodies",
    "known_systems",
    "explorer.systems",
    "explorer.organics",
    "explorer.sales",
];
/// Compare typed values. A single new system can clone the map without changing thousands of its entries.
fn persist_map<T: PartialEq + serde::Serialize>(
    statements: (&mut rusqlite::Statement<'_>, &mut rusqlite::Statement<'_>),
    id: &str,
    part: &str,
    before: Option<&Shared<BTreeMap<String, T>>>,
    map: &Shared<BTreeMap<String, T>>,
) -> Result<()> {
    if before.is_some_and(|old| Shared::same(old, map)) {
        return Ok(());
    }
    let (upsert, delete) = statements;
    for (key, value) in map.iter() {
        if before.and_then(|old| old.get(key)) != Some(value) {
            let data = serde_json::to_string(value).map_err(|error| error.to_string())?;
            upsert
                .execute(params![id, part, key, data])
                .map_err(|error| error.to_string())?;
        }
    }
    for key in before.into_iter().flat_map(|old| old.keys()) {
        if !map.contains_key(key) {
            delete
                .execute(params![id, part, key])
                .map_err(|error| error.to_string())?;
        }
    }
    Ok(())
}
/// A commander's fields other than the large maps, as JSON.
fn light_fields(c: &crate::state::Commander) -> Result<serde_json::Map<String, Value>> {
    let mut light = c.clone();
    light.surface_bodies = Default::default();
    light.known_systems = Default::default();
    light.explorer.systems = Default::default();
    light.explorer.organics = Default::default();
    light.explorer.sales = Default::default();
    let mut value = serde_json::to_value(&light).map_err(|e| e.to_string())?;
    for part in MAP_PARTS {
        if let Some((parent, key)) = part.split_once('.') {
            value[parent].as_object_mut().map(|o| o.remove(key));
        } else {
            value.as_object_mut().map(|o| o.remove(part));
        }
    }
    Ok(value.as_object().cloned().unwrap_or_default())
}
/// What a save compares against: the state as last written in parts, and its commanders' small fields as written.
#[derive(Clone)]
struct Saved {
    state: GalaxyState,
    light: BTreeMap<String, serde_json::Map<String, Value>>,
}
/// Saves the projection in parts, writing only what changed since `previous` (`None` writes everything), and returns
/// what the next save compares against. Large maps still the same allocation as in `previous` are not compared; in a
/// changed surface-body map, bodies still the same allocation are not compared either.
fn persist_projection(
    tx: &Connection,
    previous: Option<&Saved>,
    state: &GalaxyState,
) -> Result<Saved> {
    persist_projection_in(tx, previous, state, "")
}

fn persist_projection_in(
    tx: &Connection,
    previous: Option<&Saved>,
    state: &GalaxyState,
    prefix: &str,
) -> Result<Saved> {
    let mut meta = serde_json::json!({"format":2,"active":state.active,"mode":state.mode,
        "events_processed":state.events_processed,"last_source":state.last_source});
    // WHY: a restart at the main menu must still hold back events from the last commander.
    if state.awaiting_login {
        meta["awaiting_login"] = serde_json::json!(true);
    }
    tx.execute(&format!("INSERT INTO {prefix}projection(id,data) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data"),[meta.to_string()]).map_err(|e|e.to_string())?;
    let upsert = format!("INSERT INTO {prefix}projection_parts(commander,part,key,data) VALUES(?,?,?,?) ON CONFLICT(commander,part,key) DO UPDATE SET data=excluded.data");
    let delete =
        format!("DELETE FROM {prefix}projection_parts WHERE commander=? AND part=? AND key=?");
    if previous.is_none() {
        tx.execute(&format!("DELETE FROM {prefix}projection_parts"), [])
            .map_err(|e| e.to_string())?;
    }
    let mut upsert = tx
        .prepare_cached(&upsert)
        .map_err(|error| error.to_string())?;
    let mut delete = tx
        .prepare_cached(&delete)
        .map_err(|error| error.to_string())?;
    let mut light = BTreeMap::new();
    for (id, c) in &state.commanders {
        let before = previous.and_then(|p| p.state.commanders.get(id));
        let fields = light_fields(c)?;
        let old_fields = previous.and_then(|p| p.light.get(id));
        for (field, value) in &fields {
            if old_fields.and_then(|old| old.get(field)) != Some(value) {
                upsert
                    .execute(params![id, field, "", value.to_string()])
                    .map_err(|error| error.to_string())?;
            }
        }
        light.insert(id.clone(), fields);
        persist_map(
            (&mut upsert, &mut delete),
            id,
            "surface_bodies",
            before.map(|c| &c.surface_bodies),
            &c.surface_bodies,
        )?;
        persist_map(
            (&mut upsert, &mut delete),
            id,
            "known_systems",
            before.map(|c| &c.known_systems),
            &c.known_systems,
        )?;
        persist_map(
            (&mut upsert, &mut delete),
            id,
            "explorer.systems",
            before.map(|c| &c.explorer.systems),
            &c.explorer.systems,
        )?;
        persist_map(
            (&mut upsert, &mut delete),
            id,
            "explorer.organics",
            before.map(|c| &c.explorer.organics),
            &c.explorer.organics,
        )?;
        persist_map(
            (&mut upsert, &mut delete),
            id,
            "explorer.sales",
            before.map(|c| &c.explorer.sales),
            &c.explorer.sales,
        )?;
    }
    for id in previous.into_iter().flat_map(|p| p.state.commanders.keys()) {
        if !state.commanders.contains_key(id) {
            tx.execute(
                &format!("DELETE FROM {prefix}projection_parts WHERE commander=?"),
                [id],
            )
            .map_err(|e| e.to_string())?;
        }
    }
    Ok(Saved {
        state: state.clone(),
        light,
    })
}
/// The projection as one JSON value: the `projection` row, with commanders assembled from `projection_parts` when it
/// is in the parts format; `None` when nothing was saved yet. The flag says whether it was in parts.
fn load_projection(connection: &Connection) -> Result<Option<(Value, bool)>> {
    let raw: Option<String> = connection
        .query_row("SELECT data FROM projection WHERE id=1", [], |r| r.get(0))
        .optional()
        .map_err(|e| e.to_string())?;
    let Some(raw) = raw else { return Ok(None) };
    let mut value: Value =
        serde_json::from_str(&raw).map_err(|e| format!("State projection is unreadable: {e}"))?;
    if value["format"] != 2 {
        return Ok(Some((value, false)));
    }
    let mut commanders = serde_json::Map::new();
    let mut statement = connection
        .prepare("SELECT commander,part,key,data FROM projection_parts ORDER BY commander,part,key")
        .map_err(|e| e.to_string())?;
    let rows = statement
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
            ))
        })
        .map_err(|e| e.to_string())?;
    for row in rows {
        let (commander, part, key, data) = row.map_err(|e| e.to_string())?;
        let c = commanders.entry(commander).or_insert_with(|| {
            // Empty maps have no rows; every map is present in the JSON all the same.
            serde_json::json!({"surface_bodies":{},"known_systems":{},"explorer":{"systems":{},"organics":{},"sales":{}}})
        });
        let data: Value = serde_json::from_str(&data)
            .map_err(|e| format!("State projection is unreadable: {e}"))?;
        if key.is_empty() {
            match (c.get_mut(&part), data) {
                // The explorer field without its maps: merge, keeping the map entries already read.
                (Some(Value::Object(existing)), Value::Object(fields)) => existing.extend(fields),
                (_, data) => c[&part] = data,
            }
        } else {
            let node = part.split('.').fold(&mut *c, |node, step| &mut node[step]);
            node[&key] = data;
        }
    }
    value.as_object_mut().map(|o| o.remove("format"));
    value["commanders"] = Value::Object(commanders);
    Ok(Some((value, true)))
}
/// Writes one explorer record (a system, organic, history observation or sale) to `explorer_records`.
fn write_explorer_record(
    tx: &Connection,
    commander: &str,
    kind: &str,
    key: &str,
    record: &Value,
) -> Result<()> {
    write_explorer_record_in(tx, commander, kind, key, record, "")
}

fn write_explorer_record_in(
    tx: &Connection,
    commander: &str,
    kind: &str,
    key: &str,
    record: &Value,
    prefix: &str,
) -> Result<()> {
    tx.prepare_cached(&format!("INSERT INTO {prefix}explorer_records(commander,kind,id,system,body,timestamp,data) VALUES(?,?,?,?,?,?,?) ON CONFLICT(commander,kind,id) DO UPDATE SET system=excluded.system,body=excluded.body,timestamp=excluded.timestamp,data=excluded.data"))
        .and_then(|mut statement| statement.execute(params![commander,kind,key,record["system"].as_str().or(record["name"].as_str()).unwrap_or(""),text(record,"body"),record["timestamp"].as_str().or(record["last_recorded"].as_str()).or(record["visited_at"].as_str()).unwrap_or(""),record.to_string()])).map_err(|e|e.to_string())?;
    Ok(())
}
/// Writes the explorer records that changed, and the history observations recorded since the last save (which live
/// only in `explorer_records`, not in the projection).
fn index_explorer(tx: &Connection, previous: &GalaxyState, next: &mut GalaxyState) -> Result<()> {
    index_explorer_in(tx, previous, next, "")
}

fn index_explorer_in(
    tx: &Connection,
    previous: &GalaxyState,
    next: &mut GalaxyState,
    prefix: &str,
) -> Result<()> {
    for (id, c) in &mut next.commanders {
        for (key, record) in std::mem::take(&mut c.explorer.new_history) {
            write_explorer_record_in(tx, id, "history", &key, &serde_json::json!(record), prefix)?;
        }
        let old = previous.commanders.get(id).map(|c| &c.explorer);
        if old.is_some_and(|o| o.revision == c.explorer.revision) {
            continue;
        }
        let e = &c.explorer;
        write_changed(
            tx,
            id,
            "system",
            &e.systems,
            old.map(|o| &*o.systems),
            prefix,
        )?;
        write_changed(
            tx,
            id,
            "organic",
            &e.organics,
            old.map(|o| &*o.organics),
            prefix,
        )?;
        write_changed(tx, id, "sale", &e.sales, old.map(|o| &*o.sales), prefix)?;
    }
    Ok(())
}
/// Writes the records of one explorer map that differ from `before`.
fn write_changed<T: serde::Serialize + PartialEq>(
    tx: &Connection,
    commander: &str,
    kind: &str,
    records: &BTreeMap<String, T>,
    before: Option<&BTreeMap<String, T>>,
    prefix: &str,
) -> Result<()> {
    for (key, record) in records {
        if before.and_then(|b| b.get(key)) != Some(record) {
            write_explorer_record_in(tx, commander, kind, key, &serde_json::json!(record), prefix)?;
        }
    }
    Ok(())
}
/// Moves history from saves that still carried it in the projection into `explorer_records`, and rebuilds each
/// commander's set of applied events from the table.
fn load_explorer_history(connection: &Connection, state: &mut GalaxyState) -> Result<()> {
    for (id, c) in &mut state.commanders {
        for (key, record) in std::mem::take(&mut c.explorer.legacy_history) {
            if record["event"] == "Died" {
                let at = text(&record, "timestamp");
                if at > c.explorer.last_death {
                    c.explorer.last_death = at;
                }
            }
            write_explorer_record(connection, id, "history", &key, &record)?;
        }
        let mut statement = connection
            .prepare("SELECT id FROM explorer_records WHERE commander=? AND kind='history'")
            .map_err(|e| e.to_string())?;
        let keys = statement
            .query_map([id], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())?;
        for key in keys {
            c.explorer
                .seen
                .insert(crate::explorer::seen_key(&key.map_err(|e| e.to_string())?));
        }
    }
    Ok(())
}
fn index_powerplay_event(
    tx: &Connection,
    state: &GalaxyState,
    event: &Value,
    source: &str,
) -> Result<()> {
    index_powerplay_event_in(tx, state, event, source, "")
}

fn index_powerplay_event_in(
    tx: &Connection,
    state: &GalaxyState,
    event: &Value,
    source: &str,
    prefix: &str,
) -> Result<()> {
    let Some(c) = state
        .active
        .as_ref()
        .and_then(|id| state.commanders.get(id))
    else {
        return Ok(());
    };
    if let Some(row) = c.powerplay.recent.last().filter(|r| r.id == source) {
        let data = serde_json::to_string(row).map_err(|error| error.to_string())?;
        tx.prepare_cached(&format!("INSERT OR REPLACE INTO {prefix}powerplay_activity(commander,id,timestamp,session,system,event,power,data) VALUES(?,?,?,?,?,?,?,?)"))
            .and_then(|mut statement| statement.execute(params![c.id,row.id,row.timestamp,row.session,row.system.as_deref().unwrap_or(""),row.event,row.power.as_deref().unwrap_or(""),data]))
            .map_err(|error| error.to_string())?;
    }
    if ["Location", "FSDJump", "CarrierJump"].contains(&event["event"].as_str().unwrap_or("")) {
        // The same key Powerplay stored the system under.
        let id = crate::system_address::system_key(
            crate::system_address::SystemAddress::of(event),
            &text(event, "StarSystem"),
        );
        if let Some(row) = c.powerplay.systems.get(&id) {
            let data = serde_json::to_string(row).map_err(|error| error.to_string())?;
            tx.prepare_cached(&format!("INSERT OR REPLACE INTO {prefix}powerplay_systems(commander,id,name,observed,power,state,data) VALUES(?,?,?,?,?,?,?)"))
                .and_then(|mut statement| statement.execute(params![c.id,row.id,row.name,row.observed_at,row.power.as_deref().unwrap_or(""),row.state.as_deref().unwrap_or(""),data]))
                .map_err(|error| error.to_string())?;
        }
    }
    Ok(())
}
/// The bundled demo journal (`fixtures/demo.jsonl`), imported into an in-memory database the way real journals are.
/// The desktop app replays it for simulated mode; the browser preview loads the state it produces (generated by
/// `export_demo_state`). With `read_time`, every record carries that retrieval time, so the result is the same each run.
pub fn demo(read_time: Option<DateTime<Utc>>) -> Result<Database> {
    let events: Vec<(u64, Value)> = include_str!("../../fixtures/demo.jsonl")
        .lines()
        .enumerate()
        .map(|(i, line)| {
            Ok((
                i as u64,
                serde_json::from_str(line).map_err(|e| e.to_string())?,
            ))
        })
        .collect::<Result<_>>()?;
    let mut db = Database::memory()?;
    if let Some(read_time) = read_time {
        db = db.with_read_time(read_time);
    }
    db.ingest(
        "Simulated replay fixture",
        events.len() as u64,
        "",
        &events,
        &[],
        true,
    )?;
    Ok(db)
}
pub(crate) mod explorer_history;
pub(crate) mod journal_projection;
/// Schema migrations, in order. Each runs once and is never edited after it ships; a change is a new file.
mod journal_write;

const MIGRATIONS: &[(i64, &str)] = &[
    (1, include_str!("../migrations/001_initial.sql")),
    (2, include_str!("../migrations/002_explorer.sql")),
    (3, include_str!("../migrations/003_powerplay.sql")),
    (4, include_str!("../migrations/004_event_digest_index.sql")),
    (
        5,
        include_str!("../migrations/005_drop_commander_profiles.sql"),
    ),
    (6, include_str!("../migrations/006_projection_parts.sql")),
    (7, include_str!("../migrations/007_journal_manifest.sql")),
    (8, include_str!("../migrations/008_journal_scheduling.sql")),
    (
        9,
        include_str!("../migrations/009_explorer_history_order.sql"),
    ),
    (
        10,
        include_str!("../migrations/010_journal_source_order.sql"),
    ),
];

/// Brings the schema up to date: applies every migration newer than the highest recorded `schema_version`.
fn migrate(connection: &Connection) -> Result<()> {
    // `foreign_keys` is a per-connection setting, so it is set on every open, not only by migration 1.
    connection
        .execute_batch(
            "PRAGMA foreign_keys=ON;
             CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY);",
        )
        .map_err(|e| e.to_string())?;
    let current: i64 = connection
        .query_row(
            "SELECT COALESCE(MAX(version),0) FROM schema_version",
            [],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if current > MIGRATIONS.last().expect("schema has migrations").0 {
        return Err(
            "Database was created by a newer FrameShift version. Restore a compatible backup."
                .into(),
        );
    }
    if (1..7).contains(&current) {
        backup_before_journal_upgrade(connection, 1..7, "pre-j2")?;
    } else if current == 7 {
        backup_before_journal_upgrade(connection, 1..8, "pre-j3")?;
    }
    for (version, sql) in MIGRATIONS.iter().filter(|(v, _)| *v > current) {
        if *version == 9 && current > 0 {
            backup_before_journal_upgrade(connection, 8..9, "pre-j5")?;
        }
        let record = "INSERT OR IGNORE INTO schema_version(version) VALUES(?1)";
        if *version == 1 {
            // WHY: migration 1 switches the file to WAL, which SQLite refuses inside a transaction. It only creates
            // tables with IF NOT EXISTS, so a failure part-way is safely repeated on the next start.
            connection.execute_batch(sql).map_err(|e| e.to_string())?;
            connection
                .execute(record, [version])
                .map_err(|e| e.to_string())?;
            continue;
        }
        let tx = rusqlite::Transaction::new_unchecked(
            connection,
            rusqlite::TransactionBehavior::Immediate,
        )
        .map_err(|e| e.to_string())?;
        let applied = tx
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM schema_version WHERE version=?1)",
                [version],
                |row| row.get::<_, bool>(0),
            )
            .map_err(|e| e.to_string())?;
        if applied {
            continue;
        }
        tx.execute_batch(sql)
            .map_err(|e| format!("Database migration {version} failed: {e}"))?;
        tx.execute(record, [version]).map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn backup_before_journal_upgrade(
    connection: &Connection,
    versions: std::ops::Range<i64>,
    suffix: &str,
) -> Result<()> {
    let Some(path) = connection.path().filter(|path| !path.is_empty()) else {
        return Ok(());
    };
    let backup = std::path::PathBuf::from(format!("{path}.{suffix}.sqlite3"));
    let verify = || -> Result<()> {
        let copy = Connection::open_with_flags(&backup, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(|error| error.to_string())?;
        let version: i64 = copy
            .query_row(
                "SELECT COALESCE(MAX(version),0) FROM schema_version",
                [],
                |row| row.get(0),
            )
            .map_err(|error| error.to_string())?;
        let health: String = copy
            .query_row("PRAGMA quick_check", [], |row| row.get(0))
            .map_err(|error| error.to_string())?;
        if !versions.contains(&version) || health != "ok" {
            return Err("The pre-upgrade backup is incompatible or unreadable".into());
        }
        Ok(())
    };
    if !backup.exists() {
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_err(|error| error.to_string())?
            .as_nanos();
        let scratch = format!("{path}.{suffix}.{}.{nonce}.tmp", std::process::id());
        std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&scratch)
            .map_err(|error| format!("Could not create {suffix} backup: {error}"))?;
        let publish = (|| {
            connection
                .backup("main", &scratch, rusqlite::backup::NO_PROGRESS)
                .map_err(|error| error.to_string())?;
            // Publish without overwriting an earlier recovery copy, even with concurrent opens.
            match std::fs::hard_link(&scratch, &backup) {
                Ok(()) => Ok(()),
                Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => Ok(()),
                Err(error) => Err(error.to_string()),
            }
        })();
        if let Err(error) = std::fs::remove_file(&scratch) {
            tracing::warn!(%error, "Could not remove the journal upgrade backup staging file");
        }
        publish.map_err(|error| format!("Could not create {suffix} backup: {error}"))?;
    }
    verify().map_err(|error| {
        format!(
            "Could not verify {suffix} backup. Preserve it and restore a compatible copy: {error}"
        )
    })
}

/// Which stored journal events a replay reads.
enum Events<'a> {
    All,
    Named(&'a [&'a str]),
    /// The named events plus every event whose name starts with the prefix (`Carrier`, `Powerplay`).
    NamedOrPrefixed(&'a [&'a str], &'a str),
}

/// Replays stored journal events, in journal order, onto `state` as history and returns the result. `each` runs after
/// every event, for work that must happen alongside the replay (for example indexing Powerplay rows).
fn replay(
    connection: &Connection,
    events: Events,
    mut state: GalaxyState,
    mut each: impl FnMut(&mut GalaxyState, &Value, &str) -> Result<()>,
) -> Result<GalaxyState> {
    let marks = |n: usize| vec!["?"; n].join(",");
    let (filter, args): (String, Vec<String>) = match events {
        Events::All => ("1".into(), vec![]),
        Events::Named(names) => (
            format!("event IN ({})", marks(names.len())),
            names.iter().map(|n| n.to_string()).collect(),
        ),
        Events::NamedOrPrefixed(names, prefix) => (
            format!("(event IN ({}) OR event LIKE ?)", marks(names.len())),
            names
                .iter()
                .map(|n| n.to_string())
                .chain([format!("{prefix}%")])
                .collect(),
        ),
    };
    let mut stmt = connection
        .prepare(&format!(
            // Legacy rows retain the old interpretation until their source has been adopted from the raw journal.
            "SELECT source,position,data FROM journal_events AS e WHERE {filter} AND (e.file_generation IS NOT NULL OR NOT EXISTS \
             (SELECT 1 FROM journal_events AS earlier WHERE earlier.digest=e.digest \
              AND (earlier.source_order,earlier.source)<(e.source_order,e.source))) \
             ORDER BY source_order,position,digest"
        ))
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(rusqlite::params_from_iter(args.iter()), |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, u64>(1)?,
                r.get::<_, String>(2)?,
            ))
        })
        .map_err(|e| e.to_string())?;
    let read_at = Utc::now();
    for row in rows {
        let (source, position, raw) = row.map_err(|e| e.to_string())?;
        let event: Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
        let key = format!("{source}:{position}");
        apply_journal_event(&mut state, &event, &source, &key, true, read_at);
        each(&mut state, &event, &key)?;
    }
    Ok(state)
}
/// Whether `source`, which already has rows, sorts before `latest` in journal file order (migration 010).
fn ordered_before(tx: &Connection, source: &str, latest: Option<&str>) -> Result<bool> {
    let Some(latest) = latest else {
        return Ok(false);
    };
    let order: String = tx
        .query_row(
            "SELECT source_order FROM journal_events WHERE source=?1 LIMIT 1",
            [source],
            |row| row.get(0),
        )
        .map_err(|error| error.to_string())?;
    Ok(order.as_str() < latest)
}

fn source_scope(source: &str) -> &str {
    let parent = Path::new(source)
        .parent()
        .and_then(Path::to_str)
        .unwrap_or_default();
    #[cfg(windows)]
    let parent = parent.strip_prefix(r"\\?\").unwrap_or(parent);
    parent
}

fn observation_path(key: &str) -> &str {
    key.rsplit_once(':')
        .filter(|(_, suffix)| suffix.parse::<u64>().is_ok())
        .map_or(key, |(path, _)| path)
}

fn apply_journal_event(
    state: &mut GalaxyState,
    event: &Value,
    source: &str,
    key: &str,
    historical: bool,
    at: DateTime<Utc>,
) {
    if let Some(previous) = state.last_source.as_deref() {
        if source_scope(source) != source_scope(observation_path(previous)) {
            // A continuation in a new root cannot inherit the last commander from the old root.
            state.active = None;
            state.mode = Default::default();
        }
    }
    state.apply_at(event, key, historical, at);
    // Historical rebuilds are summarized at the batch boundary to avoid flooding live capture.
    #[cfg(feature = "desktop")]
    if !historical && crate::flight_recorder::trace::enabled() {
        use crate::flight_recorder::{
            trace::{self, Fact, JournalKind},
            Context,
        };
        let kind = match event["event"].as_str() {
            Some("LoadGame") => JournalKind::Session,
            Some("Shutdown") => JournalKind::Shutdown,
            Some("StartJump") => JournalKind::JumpStart,
            Some("FSDJump" | "CarrierJump") => JournalKind::JumpEnd,
            _ => JournalKind::Other,
        };
        trace::event(
            Fact::Applied {
                historical,
                event: kind,
            },
            Context {
                source_utc_ms: event["timestamp"]
                    .as_str()
                    .and_then(crate::journal_fields::timestamp_ms),
                ..Default::default()
            },
        );
    }
}

/// No per-event work during a replay.
fn nothing(_: &mut GalaxyState, _: &Value, _: &str) -> Result<()> {
    Ok(())
}

/// Removes outside-service data nobody will use again, so the cache and throttle rows cannot grow without limit.
/// Expired cache rows are kept for 30 days because providers fall back to them when a fresh lookup fails.
fn prune_caches(connection: &Connection, now: DateTime<Utc>) -> Result<()> {
    let cutoff = (now - chrono::Duration::days(30)).to_rfc3339();
    connection
        .execute("DELETE FROM external_cache WHERE expires < ?1", [cutoff])
        .map_err(|e| e.to_string())?;
    // Per-search throttles cover a few seconds; none is still active when the app starts.
    connection
        .execute(
            "DELETE FROM preferences WHERE key LIKE 'provider_last_request:%'",
            [],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}
/// Whether a preference key is written only by the backend: data-upgrade markers, provider back-off state,
/// companion-file hashes, and keys that have their own validated command. `set_preference` refuses these.
pub fn is_backend_preference(key: &str) -> bool {
    const SUFFIXES: &[&str] = &[
        "_projection_version",
        "_retry_after",
        "_last_request",
        "_failures",
        "_epoch",
    ];
    key.starts_with("companion:")
        || matches!(
            key,
            "journal_directory"
                | "journal_archive_v1"
                | "selected_commander"
                | "tactical_hud_activity_history_v1"
                | crate::localization::PREF
        )
        || SUFFIXES.iter().any(|suffix| key.ends_with(suffix))
}
/// Carries companion-file snapshots across a history rebuild.
// WHY: the rebuild replays `journal_events`, which never hold companion-file contents, and reconciliation skips
// files whose hash is unchanged, so without this a market, ship locker or plotted route stays blank until the game
// rewrites the file. Late history only adds events older than the newest stored, so the previous snapshot is still
// the current one.
fn keep_companion_snapshots(previous: &GalaxyState, next: &mut GalaxyState) {
    for (id, commander) in &mut next.commanders {
        let Some(old) = previous.commanders.get(id) else {
            continue;
        };
        commander.companion.keep_file_snapshots(&old.companion);
        commander.cargo = old.cargo.clone();
        commander.backpack = old.backpack.clone();
        // The plotted route comes from NavRoute.json and lives in `explorer.route` only.
        commander.explorer.route = old.explorer.route.clone();
        commander.explorer.route_updated = old.explorer.route_updated.clone();
    }
}

fn keep_dashboard_artwork(previous: &GalaxyState, next: &mut GalaxyState) {
    // History may add old jumps without changing the displayed location. Keep its saved selection.
    for (id, commander) in &mut next.commanders {
        if let (Some(previous), Some(art)) = (
            previous
                .commanders
                .get(id)
                .and_then(|c| c.companion.dashboard_artwork.as_ref()),
            commander.companion.dashboard_artwork.as_mut(),
        ) {
            if previous.system_key.is_some()
                && previous.system_key == art.system_key
                && previous.system_index.is_some()
            {
                art.system_index = previous.system_index;
            }
            if previous.station_key.is_some()
                && previous.station_key == art.station_key
                && previous.station_index.is_some()
            {
                art.station_index = previous.station_index;
            }
        }
    }
}
pub struct Database {
    pub connection: Connection,
    pub state: GalaxyState,
    /// When set, imports use this as their read time instead of the clock, so the same journal always gives the same
    /// state (the browser preview's demo state is generated this way).
    read_time: Option<DateTime<Utc>>,
    /// The state as last written in parts, which a save compares against to write only what changed; `None` when the
    /// projection on disk is not in parts yet. Kept apart from `state`, so a change made to `state` in place is still
    /// saved. Cheap to hold: the large maps are shared with `state`.
    saved: Option<Saved>,
    journal_epoch: i64,
}
impl Database {
    #[cfg(test)]
    pub(crate) fn open_for_powerplay_test(connection: Connection) -> Result<Self> {
        Self::from_connection(connection)
    }
    /// The same database, importing with `read_time` as the read time of every batch.
    pub fn with_read_time(mut self, read_time: DateTime<Utc>) -> Self {
        self.read_time = Some(read_time);
        self
    }
    pub fn open(path: &Path) -> Result<Self> {
        Self::from_connection(Connection::open(path).map_err(|e| e.to_string())?)
    }

    #[cfg(feature = "desktop")]
    pub(crate) fn prepare_file(path: &Path) -> Result<Connection> {
        Self::prepare(Connection::open(path).map_err(|e| e.to_string())?)
    }
    pub fn memory() -> Result<Self> {
        Self::from_connection(Connection::open_in_memory().map_err(|e| e.to_string())?)
    }
    fn from_connection(connection: Connection) -> Result<Self> {
        Self::load_prepared(Self::prepare(connection)?)
    }

    fn prepare(connection: Connection) -> Result<Connection> {
        connection
            .busy_timeout(BUSY_TIMEOUT)
            .map_err(|e| e.to_string())?;
        let health: String=connection.query_row("PRAGMA quick_check",[],|r|r.get(0)).map_err(|e|format!("Database health check failed. Preserve database and reimport from journals: {e}"))?;
        if health != "ok" {
            return Err(format!("Database is unhealthy ({health}); original file preserved. Restore a backup or move it aside and reimport."));
        }
        migrate(&connection)?;
        Ok(connection)
    }

    pub(crate) fn load_prepared(connection: Connection) -> Result<Self> {
        let journal_epoch = journal_write::epoch(&connection)?;
        prune_caches(&connection, Utc::now())?;
        let (mut state, in_parts) = match load_projection(&connection)? {
            Some((value, parts)) => (
                serde_json::from_value(value)
                    .map_err(|e| format!("State projection is unreadable: {e}"))?,
                parts,
            ),
            None => (GalaxyState::default(), false),
        };
        load_explorer_history(&connection, &mut state)?;
        let mut db = Self {
            connection,
            state,
            read_time: None,
            saved: None,
            journal_epoch,
        };
        if in_parts {
            let light = db
                .state
                .commanders
                .iter()
                .map(|(id, c)| Ok((id.clone(), light_fields(c)?)))
                .collect::<Result<_>>()?;
            db.saved = Some(Saved {
                state: db.state.clone(),
                light,
            });
        }
        db.upgrade_signal_projection()?;
        db.upgrade_surface_projection()?;
        db.upgrade_credit_projection()?;
        db.upgrade_engineering_projection()?;
        db.upgrade_console_projection()?;
        db.upgrade_ship_readings_projection()?;
        db.upgrade_powerplay_projection()?;
        db.upgrade_explorer_projection()?;
        db.upgrade_carrier_projection()?;
        db.upgrade_operations_projection()?;
        db.upgrade_navigation_projection()?;
        db.upgrade_material_projection()?;
        if db
            .state
            .commanders
            .values()
            .any(crate::hud_exobiology::needs_hydration)
        {
            let mut next = db.state.clone();
            for commander in next.commanders.values_mut() {
                let deaths = db.recorded_deaths(&commander.id)?;
                crate::hud_exobiology::hydrate(commander, &deaths);
            }
            db.save_state(next)?;
        }
        Ok(db)
    }
    fn upgrade_material_projection(&mut self) -> Result<()> {
        if self.get_pref("material_projection_version")? == Some(serde_json::json!(1)) {
            return Ok(());
        }
        // Rebuild retained material events without reapplying credits, ships or
        // notifications to saved state. Repair consumption after over-cap
        // pickups too, rather than just hiding excessive totals in the UI.
        let history = replay(
            &self.connection,
            Events::Named(&[
                "Fileheader",
                "Commander",
                "LoadGame",
                "Materials",
                "MaterialCollected",
                "MaterialDiscarded",
                "MaterialTrade",
                "EngineerCraft",
                "Synthesis",
                "TechnologyBroker",
                "MissionCompleted",
            ]),
            GalaxyState::default(),
            nothing,
        )?;
        let mut next = self.state.clone();
        for (id, rebuilt) in history.commanders {
            if !rebuilt.companion.materials_snapshot.is_some() {
                continue;
            }
            if let Some(current) = next.commanders.get_mut(&id) {
                current.materials = rebuilt.materials;
                current.companion.materials_snapshot = Some(
                    rebuilt
                        .companion
                        .materials_snapshot
                        .as_ref()
                        .unwrap()
                        .clone(),
                );
            }
        }
        self.save_state_and_prefs(
            next,
            &[("material_projection_version".into(), serde_json::json!(1))],
        )
    }
    fn upgrade_navigation_projection(&mut self) -> Result<()> {
        if self.get_pref("navigation_projection_version")? == Some(serde_json::json!(1)) {
            return Ok(());
        }
        let mut next = self.state.clone();
        // Reuse already persisted, dated journal records. Do not rebuild other projections
        // or import historical route controls/announcements into the live channel.
        for c in next.commanders.values_mut() {
            let ship = c
                .current_ship
                .as_ref()
                .and_then(|id| c.ships.get(id))
                .map(|ship| serde_json::json!(ship));
            let carrier = crate::carrier::owned(&c.carrier)
                .and_then(|c| c.stats.as_ref())
                .map(|stats| serde_json::json!(stats));
            for (label, record) in [
                ("Cached ship Loadout", ship),
                ("Cached CarrierStats", carrier),
            ] {
                if let Some(record) = record {
                    crate::navigation::apply(c, &record, label, true);
                }
            }
        }
        self.save_state_and_prefs(
            next,
            &[("navigation_projection_version".into(), serde_json::json!(1))],
        )
    }
    fn upgrade_operations_projection(&mut self) -> Result<()> {
        let version = self.get_pref("operations_projection_version")?;
        if version == Some(serde_json::json!(3)) {
            return Ok(());
        }
        let mut seed = GalaxyState::default();
        crate::operations::seed_controls(&self.state, &mut seed);
        let history = replay(&self.connection, Events::All, seed, nothing)?;
        let mut next = self.state.clone();
        for (id, c) in history.commanders {
            if let Some(current) = next.commanders.get_mut(&id) {
                if version == Some(serde_json::json!(2)) {
                    current.operations.combat_intel = c.operations.combat_intel;
                } else {
                    current.operations = c.operations;
                }
            }
        }
        self.save_state_and_prefs(
            next,
            &[("operations_projection_version".into(), serde_json::json!(3))],
        )
    }
    fn upgrade_carrier_projection(&mut self) -> Result<()> {
        if self.get_pref("carrier_projection_version")? == Some(serde_json::json!(1)) {
            return Ok(());
        }
        let history = replay(
            &self.connection,
            Events::NamedOrPrefixed(
                &["Fileheader", "Commander", "LoadGame", "Location", "Docked"],
                "Carrier",
            ),
            GalaxyState::default(),
            nothing,
        )?;
        let mut next = self.state.clone();
        for (id, observed) in history.commanders {
            if let Some(c) = next.commanders.get_mut(&id) {
                c.carrier = observed.carrier;
            }
        }
        self.save_state_and_prefs(
            next,
            &[("carrier_projection_version".into(), serde_json::json!(1))],
        )
    }
    fn upgrade_powerplay_projection(&mut self) -> Result<()> {
        // Version 2: activity details are codes (`powerplay::ActivityDetail`), no longer English text.
        if self.get_pref("powerplay_projection_version")? == Some(serde_json::json!(2)) {
            return Ok(());
        }
        let tx = self.connection.transaction().map_err(|e| e.to_string())?;
        tx.execute_batch("DELETE FROM powerplay_activity; DELETE FROM powerplay_systems;")
            .map_err(|e| e.to_string())?;
        let history = replay(
            &tx,
            Events::NamedOrPrefixed(
                &[
                    "Fileheader",
                    "Commander",
                    "LoadGame",
                    "Location",
                    "FSDJump",
                    "CarrierJump",
                ],
                "Powerplay",
            ),
            GalaxyState::default(),
            |state, event, key| index_powerplay_event(&tx, state, event, key),
        )?;
        let mut next = self.state.clone();
        for (id, c) in history.commanders {
            if let Some(current) = next.commanders.get_mut(&id) {
                current.powerplay = c.powerplay;
                if let Some(v) = c.companion.powerplay.as_ref() {
                    current.companion.powerplay = Some(v.clone());
                }
            }
        }
        let saved = persist_projection(&tx, self.saved.as_ref(), &next)?;
        tx.execute("INSERT OR REPLACE INTO preferences(key,data) VALUES('powerplay_projection_version','2')",[]).map_err(|e|e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
        self.saved = Some(saved);
        self.state = next;
        Ok(())
    }
    fn upgrade_explorer_projection(&mut self) -> Result<()> {
        if self.get_pref("explorer_projection_version")?
            == Some(serde_json::json!(crate::explorer::VERSION))
        {
            return Ok(());
        }
        let history = replay(
            &self.connection,
            Events::All,
            GalaxyState::default(),
            nothing,
        )?;
        let mut next = self.state.clone();
        for (id, observed) in history.commanders {
            if let Some(c) = next.commanders.get_mut(&id) {
                let persisted_route = c.companion.nav_route.as_ref().cloned();
                c.explorer = observed.explorer;
                // Existing persisted companion snapshots may be newer than retained
                // journal route markers. Reconcile only a genuinely newer snapshot.
                if let Some(route) = persisted_route.filter(|r| {
                    r["Route"].is_array() && text(r, "timestamp") > c.explorer.route_updated
                }) {
                    crate::explorer::apply(
                        c,
                        &route,
                        &crate::state::Evidence::journal(
                            "Persisted NavRoute",
                            &text(&route, "timestamp"),
                            true,
                            &chrono::Utc::now().to_rfc3339(),
                        ),
                    );
                }
                for (key, row) in observed.surface_bodies.iter() {
                    match c.surface_bodies.get_mut(key) {
                        Some(target) => target.fill_missing(row),
                        None => {
                            c.surface_bodies.insert(key.clone(), row.clone());
                        }
                    }
                }
            }
        }
        self.save_state_and_prefs(
            next,
            &[(
                "explorer_projection_version".into(),
                serde_json::json!(crate::explorer::VERSION),
            )],
        )
    }
    // Repair only loadout freshness metadata. Do not reapply material/credit
    // deltas or replace profiles, current ship pointers, status, layouts or offsets.
    fn upgrade_ship_readings_projection(&mut self) -> Result<()> {
        if self.get_pref("ship_readings_projection_version")? == Some(serde_json::json!(1)) {
            return Ok(());
        }
        let history = replay(
            &self.connection,
            Events::Named(&[
                "Fileheader",
                "Commander",
                "LoadGame",
                "Loadout",
                "ShipyardSwap",
                "ShipyardNew",
                "ShipyardSell",
                "StoredShips",
                "ModuleBuy",
                "ModuleSell",
                "ModuleStore",
                "ModuleRetrieve",
                "MassModuleStore",
                "ModuleSwap",
                "EngineerCraft",
            ]),
            GalaxyState::default(),
            nothing,
        )?;
        let mut next = self.state.clone();
        for (id, observed) in history.commanders {
            if let Some(c) = next.commanders.get_mut(&id) {
                for (ship_id, fresh) in observed.ships {
                    if let Some(ship) = c.ships.get_mut(&ship_id) {
                        if ship.modules == fresh.modules
                            && ship.timestamp == fresh.timestamp
                            && ship.loadout_status == fresh.loadout_status
                            && fresh.loadout_stale_stats.is_some()
                        {
                            ship.loadout_stale_stats = fresh.loadout_stale_stats.clone();
                        }
                    }
                }
            }
        }
        self.save_state_and_prefs(
            next,
            &[(
                "ship_readings_projection_version".into(),
                serde_json::json!(1),
            )],
        )
    }
    // Recover only location/artwork metadata from retained history. Never apply
    // inventory deltas, credit transactions, goals, plans or journal checkpoints.
    fn upgrade_console_projection(&mut self) -> Result<()> {
        if self.get_pref("console_projection_version")? == Some(serde_json::json!(2)) {
            return Ok(());
        }
        let history = replay(
            &self.connection,
            Events::Named(&[
                "Fileheader",
                "Commander",
                "LoadGame",
                "Location",
                "FSDJump",
                "CarrierJump",
                "Docked",
                "Undocked",
                "Disembark",
                "Embark",
                "ApproachSettlement",
                "Loadout",
                "ShipyardSwap",
                "ShipyardNew",
                "Powerplay",
                "PowerplayJoin",
                "PowerplayLeave",
                "PowerplayDefect",
                "SquadronStartup",
                "SquadronCreated",
                "JoinedSquadron",
                "LeftSquadron",
                "KickedFromSquadron",
                "DisbandedSquadron",
                "FSSDiscoveryScan",
            ]),
            GalaxyState::default(),
            nothing,
        )?;
        let mut next = self.state.clone();
        for (id, observed) in history.commanders {
            if let Some(c) = next.commanders.get_mut(&id) {
                let (to, from) = (&mut c.companion, &observed.companion);
                if from.powerplay.is_some() {
                    to.powerplay.clone_from(&from.powerplay);
                }
                if from.squadron.is_some() {
                    to.squadron.clone_from(&from.squadron);
                }
                if from.system_survey.is_some() {
                    to.system_survey.clone_from(&from.system_survey);
                }
                if c.system_name() == observed.system_name()
                    && c.system_address() == observed.system_address()
                {
                    let (to, from) = (&mut c.companion, &observed.companion);
                    to.station_location.clone_from(&from.station_location);
                    to.last_docked_location
                        .clone_from(&from.last_docked_location);
                    to.nearby_settlement.clone_from(&from.nearby_settlement);
                    // Existing persisted selections win for the same current identity.
                    let same_artwork = matches!(
                        (&to.dashboard_artwork, &from.dashboard_artwork),
                        (Some(old), Some(new)) if old.system_key == new.system_key
                    );
                    if !same_artwork {
                        to.dashboard_artwork.clone_from(&from.dashboard_artwork);
                    }
                    if let (Some(system), Some(observed)) =
                        (c.system.as_mut(), observed.system.as_ref())
                    {
                        system.station = observed.station.clone();
                        system.docked = observed.docked;
                    } else if let Some(system) = c.system.as_mut() {
                        system.station = Default::default();
                        system.docked = None;
                    }
                }
                for (ship_id, identity) in observed.ships {
                    if let Some(ship) = c.ships.get_mut(&ship_id) {
                        if ship.ship.is_none() && identity.ship.is_some() {
                            ship.ship = identity.ship.clone();
                        }
                    }
                }
            }
        }
        self.save_state_and_prefs(
            next,
            &[("console_projection_version".into(), serde_json::json!(2))],
        )
    }
    // Backfill only engineering evidence. Do not replay material consumption or touch
    // builds, manual goals, preferences, journal checkpoints or other projections.
    fn upgrade_engineering_projection(&mut self) -> Result<()> {
        if self.get_pref("engineering_projection_version")? == Some(serde_json::json!(2)) {
            return Ok(());
        }
        let history = replay(
            &self.connection,
            Events::Named(&[
                "Fileheader",
                "Commander",
                "LoadGame",
                "Loadout",
                "ShipyardSwap",
                "ShipyardNew",
                "EngineerProgress",
                "EngineerContribution",
                "EngineerCraft",
                "Statistics",
            ]),
            GalaxyState::default(),
            nothing,
        )?;
        let mut next = self.state.clone();
        for (id, observed) in history.commanders {
            if let Some(c) = next.commanders.get_mut(&id) {
                if observed.companion.statistics.is_some() {
                    c.companion.statistics = observed.companion.statistics;
                }
                for (key, value) in observed.companion.keyed {
                    if key.starts_with("EngineerContribution:") || key.starts_with("EngineerCraft:")
                    {
                        c.companion.keyed.insert(key, value);
                    }
                }
                for (key, value) in observed.engineers {
                    c.engineers.insert(key, value);
                }
            }
        }
        self.save_state_and_prefs(
            next,
            &[(
                "engineering_projection_version".into(),
                serde_json::json!(2),
            )],
        )
    }
    // Recalculate only credit balances from retained events once. Inventory,
    // journal offsets and manually saved preferences remain untouched.
    fn upgrade_credit_projection(&mut self) -> Result<()> {
        if self.get_pref("credit_projection_version")? == Some(serde_json::json!(1)) {
            return Ok(());
        }
        let ledger = replay(
            &self.connection,
            Events::All,
            GalaxyState::default(),
            nothing,
        )?;
        let mut next = self.state.clone();
        for (id, c) in &mut next.commanders {
            if let Some(rebuilt) = ledger.commanders.get(id) {
                c.credits = rebuilt.credits;
            }
        }
        self.save_state_and_prefs(
            next,
            &[("credit_projection_version".into(), serde_json::json!(1))],
        )
    }
    fn upgrade_surface_projection(&mut self) -> Result<()> {
        if self.get_pref("surface_projection_version")? == Some(serde_json::json!(2)) {
            return Ok(());
        }
        let surface = replay(
            &self.connection,
            Events::Named(&[
                "Fileheader",
                "Commander",
                "LoadGame",
                "Location",
                "FSDJump",
                "CarrierJump",
                "Scan",
                "SAASignalsFound",
            ]),
            GalaxyState::default(),
            nothing,
        )?;
        let mut next = self.state.clone();
        for (id, observations) in surface.commanders {
            if let Some(c) = next.commanders.get_mut(&id) {
                c.surface_bodies = observations.surface_bodies;
            }
        }
        self.save_state_and_prefs(
            next,
            &[("surface_projection_version".into(), serde_json::json!(2))],
        )
    }
    // Older versions retained only HGEs in the projection. Recover the wider signal
    // list from retained raw events once, without replaying inventory or preferences.
    fn upgrade_signal_projection(&mut self) -> Result<()> {
        if self.get_pref("signal_projection_version")? == Some(serde_json::json!(3)) {
            return Ok(());
        }
        let signals = replay(
            &self.connection,
            Events::Named(&[
                "Fileheader",
                "Commander",
                "LoadGame",
                "Location",
                "FSDJump",
                "CarrierJump",
                "NavBeaconScan",
                "FSSSignalDiscovered",
                "SupercruiseEntry",
                "SupercruiseExit",
            ]),
            GalaxyState::default(),
            nothing,
        )?;
        let mut next = self.state.clone();
        for (id, observations) in signals.commanders {
            if let Some(c) = next.commanders.get_mut(&id) {
                c.signals = observations.signals;
                c.pending_signals = observations.pending_signals;
                c.signal_scan = observations.signal_scan;
                c.signal_flight = observations.signal_flight;
            }
        }
        self.save_state_and_prefs(
            next,
            &[("signal_projection_version".into(), serde_json::json!(3))],
        )
    }
    pub fn checkpoint(&self, source: &str) -> Result<(u64, String)> {
        self.connection
            .query_row(
                "SELECT position,prefix FROM checkpoints WHERE source=?",
                [source],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
            .map(|x| x.unwrap_or_default())
            .map_err(|e| e.to_string())
    }
    pub fn ingest(
        &mut self,
        source: &str,
        end: u64,
        prefix: &str,
        lines: &[(u64, Value)],
        errors: &[(u64, String)],
        historical: bool,
    ) -> Result<usize> {
        self.ingest_cancellable(source, end, prefix, lines, errors, historical, &|| false)
    }

    #[allow(clippy::too_many_arguments)] // The existing journal batch and its cancellation boundary.
    pub(crate) fn ingest_cancellable(
        &mut self,
        source: &str,
        end: u64,
        prefix: &str,
        lines: &[(u64, Value)],
        errors: &[(u64, String)],
        historical: bool,
        cancelled: &impl Fn() -> bool,
    ) -> Result<usize> {
        if cancelled() {
            return Ok(0);
        }
        let tx = self.connection.transaction().map_err(|e| e.to_string())?;
        let latest: Option<String> = tx
            .query_row("SELECT MAX(source_order) FROM journal_events", [], |r| {
                r.get(0)
            })
            .map_err(|e| e.to_string())?;
        let mut next = self.state.clone();
        let mut added = 0;
        // One read time for the whole batch, so every record it produces carries the same retrieval time.
        let read_at = self.read_time.unwrap_or_else(Utc::now);
        let mut copied = 0;
        for (position, event) in lines {
            if cancelled() {
                return Ok(0);
            }
            let raw = event.to_string();
            let event_digest = digest(raw.as_bytes());
            // A copied journal counts once: an event already stored from another file is skipped. Identical lines
            // within one file are separate events (two pickups in the same second) and are kept.
            let elsewhere: bool = tx
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM journal_events WHERE digest=?1 AND source<>?2)",
                    params![event_digest, source],
                    |r| r.get(0),
                )
                .map_err(|e| e.to_string())?;
            if elsewhere {
                copied += 1;
                continue;
            }
            let n=tx.execute("INSERT OR IGNORE INTO journal_events(source,position,digest,timestamp,event,data) VALUES(?,?,?,?,?,?)",params![source,*position,event_digest,event["timestamp"].as_str().unwrap_or(""),event["event"].as_str().unwrap_or("Unknown"),raw]).map_err(|e|e.to_string())?;
            if n > 0 {
                let key = format!("{source}:{position}");
                apply_journal_event(&mut next, event, source, &key, historical, read_at);
                index_powerplay_event(&tx, &next, event, &key)?;
                added += 1;
            }
        }
        if copied > 0 {
            tracing::info!(
                source,
                copied,
                "Skipped events already imported from another journal file"
            );
        }
        // A previously missed historical file must be replayed in source order.
        if added > 0 && ordered_before(&tx, source, latest.as_deref())? {
            tx.execute_batch("DELETE FROM powerplay_activity; DELETE FROM powerplay_systems;")
                .map_err(|e| e.to_string())?;
            let mut seed = GalaxyState::default();
            crate::operations::seed_controls(&self.state, &mut seed);
            crate::navigation::seed(&self.state, &mut seed);
            next = replay(&tx, Events::All, seed, |state, event, key| {
                if cancelled() {
                    return Err("Journal scan cancelled".into());
                }
                index_powerplay_event(&tx, state, event, key)
            })?;
            keep_companion_snapshots(&self.state, &mut next);
            keep_dashboard_artwork(&self.state, &mut next);
        }
        for (position, message) in errors {
            if cancelled() {
                return Ok(0);
            }
            tx.execute(
                "INSERT INTO diagnostics(source,position,message,created) VALUES(?,?,?,?)",
                params![source, *position, message, Utc::now().to_rfc3339()],
            )
            .map_err(|e| e.to_string())?;
        }
        tx.execute("INSERT INTO checkpoints(source,position,prefix) VALUES(?,?,?) ON CONFLICT(source) DO UPDATE SET position=excluded.position,prefix=excluded.prefix",params![source,end,prefix]).map_err(|e|e.to_string())?;
        let saved = persist_projection(&tx, self.saved.as_ref(), &next)?;
        index_explorer(&tx, &self.state, &mut next)?;
        if cancelled() {
            return Ok(0);
        }
        tx.execute("UPDATE journal_index_state SET epoch=epoch+1", [])
            .map_err(|e| e.to_string())?;
        let epoch = journal_write::epoch(&tx)?;
        tx.commit().map_err(|e| e.to_string())?;
        self.journal_epoch = epoch;
        self.saved = Some(saved);
        self.state = next;
        Ok(added)
    }
    /// The commander's explorer history (every jump, scan, sale and other exploration observation), newest first.
    /// Kept in `explorer_records` only, and read when the History view opens.
    pub fn explorer_history(
        &self,
        commander: &str,
    ) -> Result<Vec<crate::explorer_records::Observation>> {
        explorer_history::observations(&self.connection, commander)
    }
    /// When the commander died, from the explorer history in `explorer_records`.
    fn recorded_deaths(&self, commander: &str) -> Result<Vec<String>> {
        let mut statement = self
            .connection
            .prepare(
                "SELECT timestamp, data FROM explorer_records WHERE commander=? AND kind='history'",
            )
            .map_err(|e| e.to_string())?;
        let rows = statement
            .query_map([commander], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
            })
            .map_err(|e| e.to_string())?;
        let mut deaths = Vec::new();
        for row in rows {
            let (timestamp, data) = row.map_err(|e| e.to_string())?;
            if serde_json::from_str::<Value>(&data).is_ok_and(|v| v["event"] == "Died") {
                deaths.push(timestamp);
            }
        }
        Ok(deaths)
    }
    pub fn save_state(&mut self, state: GalaxyState) -> Result<()> {
        self.save_state_and_prefs(state, &[])
    }
    pub fn save_state_and_prefs(
        &mut self,
        mut state: GalaxyState,
        preferences: &[(String, Value)],
    ) -> Result<()> {
        let tx = self.connection.transaction().map_err(|e| e.to_string())?;
        let saved = persist_projection(&tx, self.saved.as_ref(), &state)?;
        for (key, value) in preferences {
            tx.execute("INSERT INTO preferences(key,data) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data",params![key,value.to_string()]).map_err(|e|e.to_string())?;
        }
        index_explorer(&tx, &self.state, &mut state)?;
        if preferences.is_empty()
            || preferences
                .iter()
                .any(|(key, _)| !key.starts_with("companion:"))
        {
            tx.execute(
                "UPDATE journal_projection_work SET controls=controls+1 WHERE id=1",
                [],
            )
            .map_err(|error| error.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())?;
        self.saved = Some(saved);
        self.state = state;
        Ok(())
    }
    pub fn get_pref(&self, key: &str) -> Result<Option<Value>> {
        Self::read_pref(&self.connection, key)
    }

    pub(crate) fn read_pref(connection: &Connection, key: &str) -> Result<Option<Value>> {
        let raw: Option<String> = connection
            .query_row("SELECT data FROM preferences WHERE key=?", [key], |r| {
                r.get(0)
            })
            .optional()
            .map_err(|e| e.to_string())?;
        raw.map(|s| serde_json::from_str(&s).map_err(|e| e.to_string()))
            .transpose()
    }
    pub fn save_build(&self, build: &Value, owner: &str) -> Result<()> {
        let id = build["id"]
            .as_str()
            .filter(|s| !s.is_empty())
            .ok_or("Build must have an ID")?;
        if build.to_string().len() > 500_000 {
            return Err("Build exceeds size limit".into());
        }
        if owner != "local" && !self.state.commanders.contains_key(owner) {
            return Err("Unknown build owner".into());
        }
        let existing: Option<String> = self
            .connection
            .query_row("SELECT commander FROM saved_builds WHERE id=?", [id], |r| {
                r.get(0)
            })
            .optional()
            .map_err(|e| e.to_string())?;
        if existing
            .as_deref()
            .is_some_and(|previous| previous != owner)
        {
            return Err("Build belongs to a different owner; duplicate it before saving".into());
        }
        self.connection.execute("INSERT INTO saved_builds(id,commander,data,updated) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated=excluded.updated",params![id,owner,build.to_string(),Utc::now().to_rfc3339()]).map_err(|e|e.to_string())?;
        Ok(())
    }
    pub fn delete_build(&self, id: &str, owner: &str) -> Result<()> {
        if owner != "local" && !self.state.commanders.contains_key(owner) {
            return Err("Unknown build owner".into());
        }
        let count = self
            .connection
            .execute(
                "DELETE FROM saved_builds WHERE id=? AND (commander=? OR commander='local')",
                params![id, owner],
            )
            .map_err(|e| e.to_string())?;
        if count == 0 {
            return Err("Build not found for this Commander".into());
        }
        Ok(())
    }
    pub fn set_pref(&self, key: &str, value: &Value) -> Result<()> {
        Self::write_pref(&self.connection, key, value)
    }

    pub(crate) fn write_pref(connection: &Connection, key: &str, value: &Value) -> Result<()> {
        connection.execute("INSERT INTO preferences(key,data) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data",params![key,value.to_string()]).map_err(|e|e.to_string())?;
        Ok(())
    }
    pub fn diagnostics(&self) -> Result<Vec<ParseWarning>> {
        let mut stmt = self
            .connection
            .prepare(
                "SELECT source,position,message,created FROM diagnostics ORDER BY id DESC LIMIT 100",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(ParseWarning {
                    source: r.get(0)?,
                    position: r.get(1)?,
                    message: r.get(2)?,
                    created: r.get(3)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<std::result::Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())
    }
    pub fn backup(&self, path: &Path) -> Result<()> {
        if path.exists() {
            return Err(
                "Choose a new backup filename; existing files are never overwritten.".into(),
            );
        }
        self.connection
            .backup("main", path, rusqlite::backup::NO_PROGRESS)
            .map_err(|e| e.to_string())
    }
}

/// A journal line that could not be read, as the diagnostics list shows it.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize, ts_rs::TS)]
#[ts(export)]
// Fields in alphabetical order, as this record was written before it had a type.
pub struct ParseWarning {
    pub created: String,
    pub message: String,
    /// The line, when known.
    #[ts(type = "number | null")]
    pub position: Option<u64>,
    /// The journal file.
    pub source: String,
}

/// What Settings shows under Database & Diagnostics.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Diagnostics {
    #[ts(type = "string")]
    pub database_path: std::path::PathBuf,
    #[ts(type = "number")]
    pub events_processed: u64,
    /// The most recent 100, newest first.
    pub errors: Vec<ParseWarning>,
    /// "Simulated" or "Local journals".
    pub mode: String,
}
#[cfg(test)]
mod tests {
    /// Writes the state the demo journal produces for the browser preview, next to the ts-rs types, so the preview
    /// shows exactly what the desktop app's simulated mode shows. CI fails when the committed file is stale.
    #[test]
    fn export_demo_state() {
        let last = include_str!("../../fixtures/demo.jsonl")
            .lines()
            .filter_map(|line| serde_json::from_str::<Value>(line).ok())
            .filter_map(|event| event["timestamp"].as_str().map(str::to_owned))
            .max()
            .unwrap();
        let read_time = DateTime::parse_from_rfc3339(&last)
            .unwrap()
            .with_timezone(&Utc);
        let db = super::demo(Some(read_time)).unwrap();
        assert!(db.state.active.is_some());
        let dir = std::path::Path::new(env!("TS_RS_EXPORT_DIR"));
        std::fs::create_dir_all(dir).unwrap();
        std::fs::write(
            dir.join("demo-state.json"),
            serde_json::to_string_pretty(&db.state).unwrap() + "\n",
        )
        .unwrap();
        // The explorer history lives in the database, not the state; the preview serves it on request.
        let history = db
            .explorer_history(db.state.active.as_ref().unwrap())
            .unwrap();
        std::fs::write(
            dir.join("demo-explorer-history.json"),
            serde_json::to_string_pretty(&history).unwrap() + "\n",
        )
        .unwrap();
    }
    #[test]
    fn a_copied_journal_counts_once_but_repeats_within_a_file_count() {
        let pickup = json!({"event":"MaterialCollected","Category":"Raw","Name":"iron","Count":3,"timestamp":"2026-10-16T08:00:01Z"});
        let rows = vec![
            (
                0,
                json!({"event":"LoadGame","FID":"F1","Commander":"QA","timestamp":"2026-10-16T08:00:00Z"}),
            ),
            (1, pickup.clone()),
            (2, pickup),
        ];
        let iron = |db: &Database| Some(db.state.commanders["F1:Live"].materials["iron"].count);
        let mut db = Database::memory().unwrap();
        assert_eq!(
            db.ingest("Journal.A.log", 3, "a", &rows, &[], true)
                .unwrap(),
            3
        );
        assert_eq!(
            iron(&db),
            Some(6),
            "two identical pickups in one file are two pickups"
        );
        assert_eq!(
            db.ingest("Journal.B-copy.log", 3, "b", &rows, &[], true)
                .unwrap(),
            0
        );
        assert_eq!(iron(&db), Some(6), "the copy adds nothing");
        assert_eq!(
            db.checkpoint("Journal.B-copy.log").unwrap(),
            (3, "b".into())
        );
        // A database that stored a copy before this rule: a rebuild still counts it once.
        let mut old = Database::memory().unwrap();
        old.ingest("Journal.A.log", 3, "a", &rows, &[], true)
            .unwrap();
        for (position, event) in &rows {
            let raw = event.to_string();
            old.connection
                .execute(
                    "INSERT INTO journal_events(source,position,digest,timestamp,event,data) VALUES('Journal.B-copy.log',?,?,?,?,?)",
                    params![*position, digest(raw.as_bytes()), text(event, "timestamp"), text(event, "event"), raw],
                )
                .unwrap();
        }
        let rebuilt = super::replay(
            &old.connection,
            super::Events::All,
            GalaxyState::default(),
            super::nothing,
        )
        .unwrap();
        assert_eq!(
            Some(rebuilt.commanders["F1:Live"].materials["iron"].count),
            Some(6)
        );
    }
    #[test]
    fn the_simulated_replay_fixture_imports_like_a_journal() {
        let events: Vec<(u64, Value)> = include_str!("../../fixtures/demo.jsonl")
            .lines()
            .enumerate()
            .map(|(i, line)| (i as u64, serde_json::from_str(line).unwrap()))
            .collect();
        let mut db = Database::memory().unwrap();
        let added = db
            .ingest(
                "Simulated replay fixture",
                events.len() as u64,
                "",
                &events,
                &[],
                true,
            )
            .unwrap();
        assert_eq!(added, events.len());
        assert!(db.state.commanders.contains_key("DEMO:Live"));
    }
    #[test]
    fn journal_order_migration_replays_existing_history_once() {
        let revision = |c: &Connection| -> i64 {
            c.query_row(
                "SELECT revision FROM journal_projection_work WHERE id=1",
                [],
                |r| r.get(0),
            )
            .unwrap()
        };
        assert_eq!(revision(&Database::memory().unwrap().connection), 0);
        let old = Connection::open_in_memory().unwrap();
        for (version, sql) in &super::MIGRATIONS[..9] {
            old.execute_batch(sql).unwrap();
            old.execute("INSERT OR IGNORE INTO schema_version VALUES(?1)", [version])
                .unwrap();
        }
        old.execute(
            "INSERT INTO journal_events(source,position,digest,timestamp,event,data)
             VALUES('/j/Journal.220522151929.01.log',0,'d','','LoadGame','{}')",
            [],
        )
        .unwrap();
        super::migrate(&old).unwrap();
        assert_eq!(revision(&old), 1);
        let order: String = old
            .query_row("SELECT source_order FROM journal_events", [], |r| r.get(0))
            .unwrap();
        assert_eq!(order, "/j/Journal.2022-05-22T151929.01.log");
    }

    #[test]
    fn migrations_run_once_in_order_and_catch_up_older_databases() {
        let versions = |c: &Connection| {
            c.prepare("SELECT version FROM schema_version ORDER BY version")
                .unwrap()
                .query_map([], |r| r.get::<_, i64>(0))
                .unwrap()
                .collect::<std::result::Result<Vec<_>, _>>()
                .unwrap()
        };
        let fresh = Database::memory().unwrap();
        assert_eq!(versions(&fresh.connection), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        super::migrate(&fresh.connection).unwrap();
        assert_eq!(versions(&fresh.connection), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        // A database from before the runner: versions 1 and 2 recorded, Powerplay tables already present.
        let old = Connection::open_in_memory().unwrap();
        old.execute_batch(super::MIGRATIONS[0].1).unwrap();
        old.execute_batch(super::MIGRATIONS[2].1).unwrap();
        old.execute_batch(super::MIGRATIONS[1].1).unwrap();
        assert_eq!(versions(&old), [1, 2]);
        super::migrate(&old).unwrap();
        assert_eq!(versions(&old), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        let foreign_keys: i64 = old
            .query_row("PRAGMA foreign_keys", [], |r| r.get(0))
            .unwrap();
        assert_eq!(foreign_keys, 1);
        let profiles: i64 = old
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE name='commander_profiles'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(profiles, 0);
    }
    #[test]
    fn replay_reads_the_selected_events_in_journal_order() {
        let mut db = Database::memory().unwrap();
        let rows = [
            json!({"event":"LoadGame","FID":"F1","Commander":"QA","timestamp":"2026-10-16T08:00:00Z"}),
            json!({"event":"CarrierStats","CarrierID":1,"timestamp":"2026-10-16T08:00:01Z"}),
            json!({"event":"Docked","StationName":"Hub","timestamp":"2026-10-16T08:00:02Z"}),
        ];
        let rows = rows
            .into_iter()
            .enumerate()
            .map(|(i, e)| (i as u64, e))
            .collect::<Vec<_>>();
        db.ingest("Journal.1.log", 3, "p", &rows, &[], true)
            .unwrap();
        let seen = |events| {
            let mut names = Vec::new();
            super::replay(
                &db.connection,
                events,
                GalaxyState::default(),
                |_, e, key| {
                    names.push(format!("{}@{key}", text(e, "event")));
                    Ok(())
                },
            )
            .unwrap();
            names
        };
        assert_eq!(
            seen(super::Events::All),
            [
                "LoadGame@Journal.1.log:0",
                "CarrierStats@Journal.1.log:1",
                "Docked@Journal.1.log:2"
            ]
        );
        assert_eq!(
            seen(super::Events::Named(&["Docked"])),
            ["Docked@Journal.1.log:2"]
        );
        assert_eq!(
            seen(super::Events::NamedOrPrefixed(&["LoadGame"], "Carrier")),
            ["LoadGame@Journal.1.log:0", "CarrierStats@Journal.1.log:1"]
        );
    }
    #[test]
    fn startup_prunes_long_expired_cache_rows_and_search_throttles() {
        let db = Database::memory().unwrap();
        let now = Utc::now();
        for (key, expires) in [
            ("old", now - chrono::Duration::days(31)),
            ("stale-but-recent", now - chrono::Duration::days(2)),
            ("fresh", now + chrono::Duration::hours(1)),
        ] {
            db.connection
                .execute(
                    "INSERT INTO external_cache(key,provider,retrieved,expires,data) VALUES(?1,'Test',?2,?3,'{}')",
                    rusqlite::params![key, now.to_rfc3339(), expires.to_rfc3339()],
                )
                .unwrap();
        }
        db.set_pref("provider_last_request:stations:Sol", &json!(1))
            .unwrap();
        db.set_pref("route_edsm_last_request", &json!(1)).unwrap();
        super::prune_caches(&db.connection, now).unwrap();
        let keys = db
            .connection
            .prepare("SELECT key FROM external_cache ORDER BY key")
            .unwrap()
            .query_map([], |r| r.get::<_, String>(0))
            .unwrap()
            .collect::<std::result::Result<Vec<_>, _>>()
            .unwrap();
        assert_eq!(keys, ["fresh", "stale-but-recent"]);
        assert_eq!(
            db.get_pref("provider_last_request:stations:Sol").unwrap(),
            None
        );
        assert_eq!(
            db.get_pref("route_edsm_last_request").unwrap(),
            Some(json!(1))
        );
    }
    #[test]
    fn backend_preferences_are_recognised_and_ui_keys_are_not() {
        for key in [
            "carrier_projection_version",
            "powerplay_elitehub_retry_after",
            "route_edsm_last_request",
            "powerplay_elitehub_failures",
            "powerplay_cache_epoch",
            "companion:F1:Live:Market.json",
            "journal_directory",
            "selected_commander",
        ] {
            assert!(super::is_backend_preference(key), "{key}");
        }
        for key in [
            "surface_settings",
            "eddata_opt_in",
            "tactical_hud_v1",
            "powerplay_workspace:live:F1",
            "carrier_overlay_v1",
        ] {
            assert!(!super::is_backend_preference(key), "{key}");
        }
    }
    #[test]
    fn carrier_upgrade_preserves_other_data_and_persists_separate_profiles() {
        use serde_json::json;
        let mut db = super::Database::memory().unwrap();
        let rows = [
            json!({"event":"LoadGame","FID":"F1","Commander":"QA","Credits":777}),
            json!({"event":"CarrierStats","CarrierID":42,"Name":"QA Carrier","Callsign":"ABC-123"}),
            json!({"event":"CarrierJumpRequest","CarrierID":42,"SystemName":"Sirius","DepartureTime":"2026-10-30T14:00:00Z"}),
            json!({"event":"CarrierJumpCancelled","CarrierID":42}),
            json!({"event":"LoadGame","FID":"F2","Commander":"Other","Credits":888}),
            json!({"event":"CarrierStats","CarrierID":99,"Name":"Other Carrier"}),
        ];
        let rows = rows
            .into_iter()
            .enumerate()
            .map(|(i, mut e)| {
                e["timestamp"] = json!(format!("2026-10-30T12:{i:02}:00Z"));
                (i as u64, e)
            })
            .collect::<Vec<_>>();
        db.ingest("Journal.Carrier.log", 1000, "offset", &rows, &[], true)
            .unwrap();
        let mut old = db.state.clone();
        for c in old.commanders.values_mut() {
            c.carrier = Default::default();
        }
        db.save_state_and_prefs(
            old.clone(),
            &[
                ("carrier_projection_version".into(), json!(0)),
                ("keep-layout".into(), json!(["saved"])),
            ],
        )
        .unwrap();
        let db = super::Database::from_connection(db.connection).unwrap();
        assert_eq!(
            db.state.commanders["F1:Live"].carrier.owned_id.as_deref(),
            Some("42")
        );
        assert_eq!(
            db.state.commanders["F2:Live"].carrier.owned_id.as_deref(),
            Some("99")
        );
        assert_eq!(
            crate::carrier::owned(&db.state.commanders["F1:Live"].carrier)
                .unwrap()
                .jump
                .as_ref()
                .unwrap()
                .status,
            "cancelled"
        );
        let mut expected = db.state.clone();
        for c in expected.commanders.values_mut() {
            c.carrier = Default::default();
        }
        assert_eq!(
            serde_json::to_value(expected).unwrap(),
            serde_json::to_value(old).unwrap()
        );
        assert_eq!(db.get_pref("keep-layout").unwrap(), Some(json!(["saved"])));
        assert_eq!(
            db.checkpoint("Journal.Carrier.log").unwrap(),
            (1000, "offset".into())
        );
        let restored = super::Database::from_connection(db.connection).unwrap();
        assert_eq!(restored.state.commanders["F2:Live"].credits, Some(888));
    }
    use super::*;
    use serde_json::json;
    #[test]
    fn a_save_writes_only_what_changed_and_in_place_changes_are_kept() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("parts.sqlite");
        let mut db = Database::open(&path).unwrap();
        let mut next = db.state.clone();
        next.apply(&json!({"event":"LoadGame","FID":"F1","Commander":"QA","timestamp":"2026-11-01T10:00:00Z"}), "t", true);
        next.apply(&json!({"event":"Location","StarSystem":"Sol","SystemAddress":1,"StarPos":[0.0,0.0,0.0],"timestamp":"2026-11-01T10:00:01Z"}), "t", true);
        for body in 0..50 {
            next.apply(&json!({"event":"Scan","SystemAddress":1,"BodyID":body,"BodyName":format!("Sol {body}"),"Landable":true,"timestamp":"2026-11-01T10:00:02Z"}), "t", true);
        }
        db.save_state(next).unwrap();
        db.connection
            .execute_batch(
                "CREATE TABLE writes(n INTEGER); INSERT INTO writes VALUES(0);
                 CREATE TRIGGER count_insert AFTER INSERT ON projection_parts BEGIN UPDATE writes SET n=n+1; END;
                 CREATE TRIGGER count_update AFTER UPDATE ON projection_parts BEGIN UPDATE writes SET n=n+1; END;",
            )
            .unwrap();
        let writes = |db: &Database| -> i64 {
            let n = db
                .connection
                .query_row("SELECT n FROM writes", [], |r| r.get(0))
                .unwrap();
            db.connection.execute("UPDATE writes SET n=0", []).unwrap();
            n
        };
        // One small field: one row.
        let mut next = db.state.clone();
        next.commanders.get_mut("F1:Live").unwrap().credits = Some(1000);
        db.save_state(next).unwrap();
        assert_eq!(writes(&db), 1);
        // One body changes: its row, and the small fields the scan touched, not the other 49 bodies.
        let mut next = db.state.clone();
        next.apply(&json!({"event":"Scan","SystemAddress":1,"BodyID":7,"BodyName":"Sol 7","Landable":false,"timestamp":"2026-11-01T10:00:03Z"}), "t", true);
        db.save_state(next).unwrap();
        let n = writes(&db);
        assert!((1..10).contains(&n), "{n} rows written");
        // A change made to the state in place is still saved.
        db.state.commanders.get_mut("F1:Live").unwrap().credits = Some(2000);
        let state = db.state.clone();
        db.save_state(state).unwrap();
        let expected = serde_json::to_value(&db.state).unwrap();
        drop(db);
        let db = Database::open(&path).unwrap();
        assert_eq!(serde_json::to_value(&db.state).unwrap(), expected);
        assert_eq!(db.state.commanders["F1:Live"].credits, Some(2000));
    }
    #[test]
    fn a_restart_at_the_main_menu_still_waits_for_the_login() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("state.sqlite");
        let mut db = Database::open(&path).unwrap();
        let mut state = db.state.clone();
        state.apply(
            &json!({"event":"LoadGame","FID":"F1","Commander":"One"}),
            "fixture",
            true,
        );
        state.apply(&json!({"event":"Fileheader"}), "menu", true);
        assert!(state.awaiting_login);
        db.save_state(state).unwrap();
        drop(db);
        let reopened = Database::open(&path).unwrap();
        assert!(reopened.state.awaiting_login);
        assert_eq!(reopened.state.active.as_deref(), Some("F1:Live"));
    }

    #[test]
    fn projection_round_trips_and_a_failed_save_rolls_back() {
        let mut db = Database::memory().unwrap();
        db.state.apply(
            &json!({"event":"LoadGame","FID":"F1","Commander":"Commander \"Ω\""}),
            "fixture",
            true,
        );
        db.state.apply(
            &json!({"event":"LoadGame","FID":"F2","Commander":"Second"}),
            "fixture",
            true,
        );
        let before = db.state.clone();
        db.save_state(before.clone()).unwrap();
        let (raw, parts) = super::load_projection(&db.connection).unwrap().unwrap();
        assert!(parts);
        assert_eq!(raw, serde_json::to_value(&before).unwrap());
        db.connection.execute_batch("CREATE TRIGGER reject_projection BEFORE UPDATE ON projection BEGIN SELECT RAISE(ABORT,'test failure'); END;").unwrap();
        let event = json!({"event":"FSSDiscoveryScan","timestamp":"2026-10-28T10:00:00Z","SystemAddress":1,"BodyCount":4});
        assert!(db
            .ingest("new.log", 100, "prefix", &[(0, event)], &[], false)
            .is_err());
        assert_eq!(
            serde_json::to_value(&db.state).unwrap(),
            serde_json::to_value(&before).unwrap()
        );
        assert_eq!(db.checkpoint("new.log").unwrap(), (0, String::new()));
        let (restored, _) = super::load_projection(&db.connection).unwrap().unwrap();
        assert_eq!(restored, raw);
        let count: i64 = db
            .connection
            .query_row(
                "SELECT COUNT(*) FROM journal_events WHERE source='new.log'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(count, 0);
    }
    /// Imports a journal folder (read-only) and checks the History view reads every stored observation. Run with
    /// FRAMESHIFT_JOURNAL_DIR=<folder>.
    #[test]
    #[ignore = "manual check against real journals"]
    fn explorer_history_reads_every_stored_observation() {
        let dir = std::env::var("FRAMESHIFT_JOURNAL_DIR").expect("FRAMESHIFT_JOURNAL_DIR");
        let mut db = Database::memory().unwrap();
        crate::journal::scan(&mut db, std::path::Path::new(&dir), true).unwrap();
        for id in db.state.commanders.keys() {
            let stored: usize = db
                .connection
                .query_row(
                    "SELECT COUNT(*) FROM explorer_records WHERE commander=? AND kind='history'",
                    [id],
                    |r| r.get(0),
                )
                .unwrap();
            let read = db.explorer_history(id).unwrap().len();
            println!("{id}: {read} of {stored} observations read");
            assert_eq!(read, stored);
        }
    }
    // The benchmark also times publishing to the screens, which is desktop only.
    #[cfg(feature = "desktop")]
    #[test]
    #[ignore = "local read-only saved-state benchmark; set FRAMESHIFT_BENCH_STATE"]
    fn explorer_scan_latency_profile() {
        use std::time::Instant;
        let input = std::env::var("FRAMESHIFT_BENCH_STATE").expect("benchmark state path");
        let state: GalaxyState = serde_json::from_slice(&std::fs::read(input).unwrap()).unwrap();
        let started = Instant::now();
        let copy = state.clone();
        let clone_ms = started.elapsed().as_millis();
        let started = Instant::now();
        let snapshot = serde_json::to_value(&state).unwrap();
        let snapshot_ms = started.elapsed().as_millis();
        let started = Instant::now();
        let next_snapshot = serde_json::to_value(&copy).unwrap();
        assert!(crate::snapshot_stream::difference(&snapshot, &next_snapshot).is_none());
        let transport_ms = started.elapsed().as_millis();
        let mut db = Database::memory().unwrap();
        db.save_state(copy).unwrap();
        let id = db.state.active.clone().unwrap();
        let c = &db.state.commanders[&id];
        let address = c.system_address().unwrap().0;
        let name = c.system_name().unwrap().to_string();
        let mut scans = vec![];
        let mut publishes = vec![];
        let mut stream = crate::snapshot_stream::SnapshotStream::default();
        let connection = json!({"status":"Watching"});
        stream.publish(&db.state.clone(), false, connection.clone());
        for n in 0..3 {
            let event = json!({"event":"FSSBodySignals","timestamp":Utc::now().to_rfc3339(),"SystemAddress":address,"BodyID":999,"BodyName":format!("{name} Benchmark"),"Signals":[{"Type":"Biological","Count":n+1}]});
            let started = Instant::now();
            db.ingest("zz-benchmark", n + 1, "bench", &[(n, event)], &[], false)
                .unwrap();
            scans.push(started.elapsed().as_millis());
            // What the app does next: publish to the main window (clone of the shared state, then compare).
            let started = Instant::now();
            assert!(stream
                .publish(&db.state.clone(), false, connection.clone())
                .is_some());
            publishes.push(started.elapsed().as_millis());
        }
        let empty = tempfile::tempdir().unwrap();
        crate::journal::reconcile_companions(&mut db, empty.path()).unwrap();
        let started = Instant::now();
        assert!(!crate::journal::reconcile_companions(&mut db, empty.path()).unwrap());
        let companions_ms = started.elapsed().as_millis();
        println!("BENCH {{\"clone_ms\":{clone_ms},\"full_snapshot_ms\":{snapshot_ms},\"full_compare_ms\":{transport_ms},\"ingest_ms\":{scans:?},\"publish_ms\":{publishes:?},\"unchanged_companions_ms\":{companions_ms}}}");
    }
    #[test]
    fn saved_build_mutations_enforce_owner_and_never_change_recorded_ship_state() {
        let mut db = Database::memory().unwrap();
        db.state.apply(
            &json!({"event":"LoadGame","FID":"F1","Commander":"QA"}),
            "test",
            true,
        );
        db.state.apply(
            &json!({"event":"LoadGame","FID":"F2","Commander":"Second"}),
            "test",
            true,
        );
        let before = serde_json::to_value(&db.state).unwrap();
        let b = json!({"id":"build-1","name":"QA draft","schema":1});
        db.save_build(&b, "F1:Live").unwrap();
        assert!(db.save_build(&b, "F2:Live").is_err());
        assert!(db.delete_build("build-1", "F2:Live").is_err());
        db.save_build(&json!({"id":"local-1"}), "local").unwrap();
        assert!(db.save_build(&json!({"id":"local-1"}), "F1:Live").is_err());
        db.delete_build("local-1", "F1:Live").unwrap();
        db.delete_build("build-1", "F1:Live").unwrap();
        assert!(db.delete_build("build-1", "F1:Live").is_err());
        assert_eq!(serde_json::to_value(&db.state).unwrap(), before);
    }

    #[test]
    fn ship_readings_upgrade_repairs_cached_heat_sink_craft_without_replaying_inventory() {
        let mut db = Database::memory().unwrap();
        let events = [
            json!({"event":"LoadGame","FID":"F1","Commander":"QA","ShipID":10,"Ship":"lakonminer","Credits":500}),
            json!({"event":"Materials","Raw":[{"Name":"iron","Count":20}]}),
            json!({"event":"Loadout","timestamp":"2026-10-16T14:25:08Z","ShipID":10,"Ship":"lakonminer","CargoCapacity":235,"Modules":[{"Slot":"TinyHardpoint2","Item":"hpt_heatsinklauncher_turret_tiny"}]}),
            json!({"event":"EngineerCraft","Slot":"TinyHardpoint2","Module":"hpt_heatsinklauncher_turret_tiny","Ingredients":[{"Name":"iron","Count":1}]}),
            json!({"event":"Status","Cargo":10}),
        ];
        db.ingest(
            "Journal.QA.log",
            1000,
            "keep-offset",
            &events
                .into_iter()
                .enumerate()
                .map(|(i, e)| (i as u64, e))
                .collect::<Vec<_>>(),
            &[],
            true,
        )
        .unwrap();
        let mut old = db.state.clone();
        old.commanders
            .get_mut("F1:Live")
            .unwrap()
            .ships
            .get_mut("10")
            .unwrap()
            .loadout_stale_stats = None;
        db.save_state_and_prefs(
            old.clone(),
            &[
                ("ship_readings_projection_version".into(), json!(0)),
                ("keep-layout".into(), json!({"widgets":["ship"]})),
            ],
        )
        .unwrap();
        let db = Database::from_connection(db.connection).unwrap();
        let mut expected = old;
        expected
            .commanders
            .get_mut("F1:Live")
            .unwrap()
            .ships
            .get_mut("10")
            .unwrap()
            .loadout_stale_stats = Some(vec!["range".into()]);
        assert_eq!(
            serde_json::to_value(&db.state).unwrap(),
            serde_json::to_value(expected).unwrap()
        );
        assert_eq!(
            db.checkpoint("Journal.QA.log").unwrap(),
            (1000, "keep-offset".into())
        );
        assert_eq!(
            db.get_pref("keep-layout").unwrap(),
            Some(json!({"widgets":["ship"]}))
        );
        let before = serde_json::to_value(&db.state).unwrap();
        let db = Database::from_connection(db.connection).unwrap();
        assert_eq!(serde_json::to_value(&db.state).unwrap(), before);
    }
    #[test]
    fn material_upgrade_repairs_overflow_then_consumption_without_changing_other_state() {
        let mut db = Database::memory().unwrap();
        let events = [
            json!({"event":"LoadGame","FID":"F1","Commander":"QA","Credits":500}),
            json!({"event":"Materials","Raw":[{"Name":"cadmium","Count":199}],"Manufactured":[{"Name":"pharmaceuticalisolators","Count":99}],"Encoded":[{"Name":"dataminedwake","Count":99}]}),
            json!({"event":"MaterialCollected","Name":"cadmium","Category":"Raw","Count":3}),
            json!({"event":"MaterialCollected","Name":"pharmaceuticalisolators","Category":"Manufactured","Count":3}),
            json!({"event":"MaterialCollected","Name":"dataminedwake","Category":"Encoded","Count":3}),
            json!({"event":"EngineerCraft","Ingredients":[{"Name":"cadmium","Count":4},{"Name":"pharmaceuticalisolators","Count":4},{"Name":"dataminedwake","Count":4}]}),
        ];
        db.ingest(
            "Journal.Materials.log",
            1000,
            "keep-offset",
            &events
                .into_iter()
                .enumerate()
                .map(|(i, e)| (i as u64, e))
                .collect::<Vec<_>>(),
            &[],
            true,
        )
        .unwrap();
        let expected = db.state.clone();
        let mut old = expected.clone();
        for name in ["cadmium", "pharmaceuticalisolators", "dataminedwake"] {
            let row = old
                .commanders
                .get_mut("F1:Live")
                .unwrap()
                .materials
                .get_mut(name)
                .unwrap();
            row.count += 2;
        }
        db.save_state_and_prefs(
            old,
            &[
                ("material_projection_version".into(), json!(0)),
                ("keep-layout".into(), json!({"cards":["saved"]})),
            ],
        )
        .unwrap();
        let db = Database::from_connection(db.connection).unwrap();
        // Evidence retrieval times are fresh; only those timestamps may differ.
        for name in ["cadmium", "pharmaceuticalisolators", "dataminedwake"] {
            assert_eq!(
                db.state.commanders["F1:Live"].materials[name].count,
                expected.commanders["F1:Live"].materials[name].count
            );
        }
        let mut restored = db.state.clone();
        restored.commanders.get_mut("F1:Live").unwrap().materials =
            expected.commanders["F1:Live"].materials.clone();
        assert_eq!(
            serde_json::to_value(restored).unwrap(),
            serde_json::to_value(&expected).unwrap()
        );
        assert_eq!(
            db.checkpoint("Journal.Materials.log").unwrap(),
            (1000, "keep-offset".into())
        );
        assert_eq!(
            db.get_pref("keep-layout").unwrap(),
            Some(json!({"cards":["saved"]}))
        );
        let before = serde_json::to_value(&db.state).unwrap();
        let db = Database::from_connection(db.connection).unwrap();
        assert_eq!(serde_json::to_value(&db.state).unwrap(), before);
    }

    #[test]
    fn late_history_does_not_rotate_the_existing_console_art_for_the_same_location() {
        let mut db = Database::memory().unwrap();
        let latest = [
            json!({"event":"LoadGame","FID":"F1","Commander":"QA"}),
            json!({"event":"Location","StarSystem":"Sol","SystemAddress":1,"Docked":true,"StationName":"Galileo","MarketID":42}),
        ];
        db.ingest(
            "Journal.02.log",
            200,
            "latest",
            &latest
                .into_iter()
                .enumerate()
                .map(|(i, e)| (i as u64, e))
                .collect::<Vec<_>>(),
            &[],
            true,
        )
        .unwrap();
        let art = db.state.commanders["F1:Live"]
            .companion
            .dashboard_artwork
            .as_ref()
            .unwrap()
            .clone();
        let older = [
            json!({"event":"LoadGame","FID":"F1","Commander":"QA"}),
            json!({"event":"Location","StarSystem":"Lave","SystemAddress":2}),
            json!({"event":"Docked","StationName":"Lave Port","MarketID":1}),
            json!({"event":"FSDJump","StarSystem":"Sirius","SystemAddress":3}),
            json!({"event":"Docked","StationName":"Sirius Port","MarketID":2}),
        ];
        db.ingest(
            "Journal.01.log",
            200,
            "older",
            &older
                .into_iter()
                .enumerate()
                .map(|(i, e)| (i as u64, e))
                .collect::<Vec<_>>(),
            &[],
            true,
        )
        .unwrap();
        assert_eq!(
            *db.state.commanders["F1:Live"]
                .companion
                .dashboard_artwork
                .as_ref()
                .unwrap(),
            art
        );
        db.ingest(
            "Journal.02.log",
            400,
            "latest2",
            &[(
                300,
                json!({"event":"FSDJump","StarSystem":"Achenar","SystemAddress":4}),
            )],
            &[],
            false,
        )
        .unwrap();
        assert_eq!(
            db.state.commanders["F1:Live"]
                .companion
                .dashboard_artwork
                .as_ref()
                .unwrap()
                .system_index,
            Some(1)
        );
    }
    #[test]
    fn console_upgrade_recovers_station_without_reapplying_balances_stock_or_goals() {
        let mut db = Database::memory().unwrap();
        let events = [
            json!({"event":"LoadGame","FID":"F1","Commander":"QA","Credits":500}),
            json!({"event":"Location","StarSystem":"Sol","SystemAddress":1}),
            json!({"event":"Materials","Raw":[{"Name":"iron","Count":20}]}),
            json!({"event":"ModuleBuy","BuyPrice":50}),
            json!({"event":"Docked","StationName":"Galileo","StationType":"Coriolis","StationServices":["refuel","repair"],"StationGovernment":"Democracy","MarketID":42,"timestamp":"2026-10-15T08:00:00Z"}),
        ];
        db.ingest(
            "Journal.Console.log",
            1000,
            "keep-offset",
            &events
                .into_iter()
                .enumerate()
                .map(|(i, e)| (i as u64, e))
                .collect::<Vec<_>>(),
            &[],
            true,
        )
        .unwrap();
        let stock = db.state.commanders["F1:Live"].materials.clone();
        let mut old = db.state.clone();
        let c = old.commanders.get_mut("F1:Live").unwrap();
        c.companion.station_location.take();
        c.companion.dashboard_artwork.take();
        c.system.as_mut().unwrap().other.remove("StationGovernment");
        c.credits = Some(777);
        db.save_state_and_prefs(
            old,
            &[
                ("console_projection_version".into(), json!(0)),
                (
                    "engineering_goals:local:F1:Live".into(),
                    json!({"goal":"keep"}),
                ),
            ],
        )
        .unwrap();
        let db = Database::from_connection(db.connection).unwrap();
        let c = &db.state.commanders["F1:Live"];
        assert_eq!(c.credits, Some(777));
        assert_eq!(c.materials, stock);
        assert_eq!(
            c.companion.station_location.as_ref().unwrap().market_id,
            Some(42)
        );
        assert_eq!(
            c.companion
                .station_location
                .as_ref()
                .unwrap()
                .station_government
                .as_deref(),
            Some("Democracy")
        );
        assert_eq!(
            c.companion
                .station_location
                .as_ref()
                .and_then(|s| s.evidence.as_ref())
                .map(|e| e.classification),
            Some(crate::state::Classification::Cached)
        );
        assert_eq!(
            c.companion.dashboard_artwork.as_ref().unwrap().system_index,
            Some(0)
        );
        assert_eq!(
            db.checkpoint("Journal.Console.log").unwrap(),
            (1000, "keep-offset".into())
        );
        assert_eq!(
            db.get_pref("engineering_goals:local:F1:Live").unwrap(),
            Some(json!({"goal":"keep"}))
        );
        let before = serde_json::to_value(&db.state).unwrap();
        let db = Database::from_connection(db.connection).unwrap();
        assert_eq!(serde_json::to_value(&db.state).unwrap(), before);
    }
    #[test]
    fn engineering_upgrade_preserves_inventory_goals_profiles_and_offsets() {
        let mut db = Database::memory().unwrap();
        let events = [
            json!({"event":"LoadGame","FID":"F1","Commander":"QA","Credits":500}),
            json!({"event":"Materials","Raw":[{"Name":"iron","Count":10}]}),
            json!({"event":"EngineerProgress","EngineerID":1,"Engineer":"Felicity Farseer","Progress":"Unlocked","Rank":3}),
            json!({"event":"EngineerProgress","EngineerID":1,"Engineer":"Felicity Farseer","Rank":4}),
            json!({"event":"EngineerContribution","EngineerID":1,"Engineer":"Felicity Farseer","Type":"Commodity","Commodity":"metaalloy","TotalQuantity":1}),
            json!({"event":"Statistics","Mining":{"Quantity_Mined":250}}),
        ];
        db.ingest(
            "Journal.QA.log",
            1000,
            "unchanged",
            &events
                .into_iter()
                .enumerate()
                .map(|(i, e)| (i as u64, e))
                .collect::<Vec<_>>(),
            &[],
            true,
        )
        .unwrap();
        let before_inventory = db.state.commanders["F1:Live"].materials.clone();
        let mut old = db.state.clone();
        old.commanders.get_mut("F1:Live").unwrap().companion = Default::default();
        old.commanders
            .get_mut("F1:Live")
            .unwrap()
            .engineers
            .get_mut("1")
            .unwrap()
            .progress = None;
        db.save_state_and_prefs(
            old,
            &[
                ("engineering_projection_version".into(), json!(0)),
                (
                    "engineering_goals:local:F1:Live".into(),
                    json!({"manual":"keep"}),
                ),
                ("engineer_plan:local:F1:Live".into(), json!({"pin":"keep"})),
            ],
        )
        .unwrap();
        let db = Database::from_connection(db.connection).unwrap();
        let c = &db.state.commanders["F1:Live"];
        assert_eq!(c.materials, before_inventory);
        assert_eq!(c.credits, Some(500));
        assert_eq!(
            c.engineers["1"].progress,
            Some(crate::state::EngineerAccess::Unlocked)
        );
        assert_eq!(
            c.companion
                .statistics
                .as_ref()
                .unwrap()
                .mining
                .as_ref()
                .unwrap()["Quantity_Mined"],
            250
        );
        assert_eq!(
            db.checkpoint("Journal.QA.log").unwrap(),
            (1000, "unchanged".into())
        );
        assert_eq!(
            db.get_pref("engineering_goals:local:F1:Live").unwrap(),
            Some(json!({"manual":"keep"}))
        );
        assert_eq!(
            db.get_pref("engineer_plan:local:F1:Live").unwrap(),
            Some(json!({"pin":"keep"}))
        );
        let snapshot = serde_json::to_value(&db.state).unwrap();
        let db = Database::from_connection(db.connection).unwrap();
        assert_eq!(serde_json::to_value(&db.state).unwrap(), snapshot);
    }
    #[test]
    fn upgrade_surface_scans_preserves_inventory_and_merges_separate_observations() {
        let mut db = Database::memory().unwrap();
        let events = vec![
            json!({"event":"Fileheader","gameversion":"4.0"}),
            json!({"event":"LoadGame","FID":"F1","Commander":"Test","Credits":500}),
            json!({"event":"Location","StarSystem":"Sol","SystemAddress":1}),
            json!({"event":"Materials","Raw":[{"Name":"selenium","Count":24}]}),
            json!({"event":"SAASignalsFound","timestamp":"2026-10-12T12:00:00Z","SystemAddress":1,"BodyName":"Sol 1","Signals":[{"Type":"$SAA_SignalType_PlanetaryMining;","Type_Localised":"Planetary Mining Location","Count":4}]}),
            json!({"event":"Scan","timestamp":"2026-10-12T12:01:00Z","SystemAddress":1,"BodyName":"Sol 1","Landable":true,"ReserveLevel":"PristineResources","Rings":[{"Name":"Sol 1 A Ring","RingClass":"eRingClass_MetalRich"}],"Materials":[{"Name":"selenium","Percent":2.4}]}),
            json!({"event":"Scan","timestamp":"2026-10-12T12:02:00Z","SystemAddress":1,"BodyName":"Sol 1","Landable":true}),
        ];
        db.ingest(
            "Journal.01.log",
            1000,
            "prefix",
            &events
                .into_iter()
                .enumerate()
                .map(|(i, e)| (i as u64, e))
                .collect::<Vec<_>>(),
            &[],
            true,
        )
        .unwrap();
        assert!(db.state.commanders["F1:Live"].hotspots.is_empty());
        let original_materials = db.state.commanders["F1:Live"].materials.clone();
        let mut old = serde_json::to_value(&db.state).unwrap();
        old["commanders"]["F1:Live"]
            .as_object_mut()
            .unwrap()
            .remove("surface_bodies");
        db.connection
            .execute("UPDATE projection SET data=? WHERE id=1", [old.to_string()])
            .unwrap();
        db.set_pref("surface_projection_version", &json!(1))
            .unwrap();
        let db = Database::from_connection(db.connection).unwrap();
        let c = &db.state.commanders["F1:Live"];
        let sol_1 = serde_json::json!(&*c.surface_bodies["1:Sol 1"]);
        assert_eq!(c.materials, original_materials);
        assert_eq!(c.credits, Some(500));
        assert_eq!(sol_1["ReserveLevel"], "PristineResources");
        assert_eq!(sol_1["Rings"][0]["Name"], "Sol 1 A Ring");
        assert_eq!(
            sol_1["ring_evidence"]["observed_at"],
            "2026-10-12T12:01:00Z"
        );
        assert_eq!(
            db.get_pref("surface_projection_version").unwrap(),
            Some(json!(2))
        );
        assert_eq!(sol_1["Materials"][0]["Percent"], 2.4);
        assert_eq!(sol_1["signals"][0]["Count"], 4);
        assert_eq!(
            sol_1["composition_evidence"]["observed_at"],
            "2026-10-12T12:01:00Z"
        );
        assert_eq!(
            sol_1["signal_evidence"]["observed_at"],
            "2026-10-12T12:00:00Z"
        );
        assert_eq!(
            db.checkpoint("Journal.01.log").unwrap(),
            (1000, "prefix".into())
        );
        let before = serde_json::to_value(&db.state).unwrap();
        let db = Database::from_connection(db.connection).unwrap();
        assert_eq!(serde_json::to_value(&db.state).unwrap(), before);
    }
    #[test]
    fn upgrade_recovers_non_hge_signals_without_reapplying_inventory_or_checkpoints() {
        let mut db = Database::memory().unwrap();
        let events = vec![
            json!({"event":"Fileheader","timestamp":"2026-10-12T12:00:00Z","gameversion":"4.0"}),
            json!({"event":"LoadGame","timestamp":"2026-10-12T12:00:00Z","FID":"F1","Commander":"Test","Credits":500}),
            json!({"event":"FSSSignalDiscovered","timestamp":"2026-10-12T12:00:02Z","SystemAddress":1,"SignalName":"Encoded Emissions","USSType":"$USS_Type_ValuableSalvage;","TimeRemaining":600}),
            json!({"event":"FSSSignalDiscovered","timestamp":"2026-10-12T12:00:02Z","SystemAddress":1,"SignalName":"Galileo","IsStation":true}),
            json!({"event":"Location","timestamp":"2026-10-12T12:00:02Z","StarSystem":"Sol","SystemAddress":1}),
            json!({"event":"NavBeaconScan","timestamp":"2026-10-12T12:00:03Z","NumBodies":10}),
        ];
        db.ingest(
            "Journal.01.log",
            1000,
            "prefix",
            &events
                .into_iter()
                .enumerate()
                .map(|(i, e)| (i as u64, e))
                .collect::<Vec<_>>(),
            &[],
            true,
        )
        .unwrap();
        db.state.commanders.get_mut("F1:Live").unwrap().credits = Some(1234);
        let mut old = serde_json::to_value(&db.state).unwrap();
        old["commanders"]["F1:Live"]["signals"] = json!({});
        old["commanders"]["F1:Live"]
            .as_object_mut()
            .unwrap()
            .remove("signal_scan");
        old["commanders"]["F1:Live"]
            .as_object_mut()
            .unwrap()
            .remove("pending_signals");
        db.connection
            .execute("UPDATE projection SET data=? WHERE id=1", [old.to_string()])
            .unwrap();
        db.set_pref("signal_projection_version", &json!(1)).unwrap();
        db.set_pref("keep", &json!("my preference")).unwrap();
        let db = Database::from_connection(db.connection).unwrap();
        assert_eq!(db.state.commanders["F1:Live"].signals.len(), 2);
        assert_eq!(db.state.commanders["F1:Live"].credits, Some(1234));
        assert_eq!(
            db.state.commanders["F1:Live"]
                .signal_scan
                .as_ref()
                .and_then(|s| s.num_bodies),
            Some(10)
        );
        assert_eq!(
            db.checkpoint("Journal.01.log").unwrap(),
            (1000, "prefix".into())
        );
        assert_eq!(db.get_pref("keep").unwrap(), Some(json!("my preference")));
        let before = serde_json::to_value(&db.state).unwrap();
        let db = Database::from_connection(db.connection).unwrap();
        assert_eq!(serde_json::to_value(&db.state).unwrap(), before);
    }
    #[test]
    fn credit_upgrade_rebuilds_only_balances_and_is_idempotent() {
        let mut db = Database::memory().unwrap();
        let events = [
            json!({"event":"LoadGame","FID":"F1","Commander":"Test","Credits":500}),
            json!({"event":"Materials","Raw":[{"Name":"iron","Count":10}]}),
            json!({"event":"ModuleBuy","BuyPrice":100,"SellPrice":40}),
        ];
        db.ingest(
            "Journal.01.log",
            1000,
            "prefix",
            &events
                .into_iter()
                .enumerate()
                .map(|(i, e)| (i as u64, e))
                .collect::<Vec<_>>(),
            &[],
            true,
        )
        .unwrap();
        let mut old = db.state.clone();
        old.commanders.get_mut("F1:Live").unwrap().credits = Some(500);
        db.save_state_and_prefs(
            old,
            &[
                ("credit_projection_version".into(), json!(0)),
                ("keep".into(), json!("saved")),
            ],
        )
        .unwrap();
        let db = Database::from_connection(db.connection).unwrap();
        assert_eq!(db.state.commanders["F1:Live"].credits, Some(440));
        assert_eq!(db.state.commanders["F1:Live"].materials["iron"].count, 10);
        assert_eq!(
            db.checkpoint("Journal.01.log").unwrap(),
            (1000, "prefix".into())
        );
        assert_eq!(db.get_pref("keep").unwrap(), Some(json!("saved")));
        let before = serde_json::to_value(&db.state).unwrap();
        let db = Database::from_connection(db.connection).unwrap();
        assert_eq!(serde_json::to_value(&db.state).unwrap(), before);
    }
}
