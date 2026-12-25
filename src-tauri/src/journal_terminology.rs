//! Presentation evidence from accepted journal rows. No file reads and no projection mutation.
use crate::{db::Database, localization::journal_term_locale};
use chrono::DateTime;
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug, Deserialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct JournalTermObservation {
    pub source_id: String,
    pub observed_at: String,
}

#[derive(Debug, Serialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct JournalGameTerm {
    source_id: String,
    category: &'static str,
    id: String,
    locale: &'static str,
    label: String,
}

pub const BATCH_LIMIT: usize = 64;

type Headers = BTreeMap<i64, Option<&'static str>>;

fn header_locale(timestamp: &str, data: &str) -> Option<&'static str> {
    DateTime::parse_from_rfc3339(timestamp).ok()?;
    let header = serde_json::from_str::<Value>(data).ok()?;
    if header["gameversion"]
        .as_str()
        .is_some_and(|version| version.starts_with("3."))
    {
        return None;
    }
    journal_term_locale(header["language"].as_str()?)
}

/// The client language of every file header, by source and position; `source` limits the read to one file. A
/// position holding two headers names no language.
fn headers(db: &Database, source: Option<&str>) -> rusqlite::Result<BTreeMap<String, Headers>> {
    // WHY: two statements, so each uses its index: the primary key for one file, the event index for all files.
    let mut statement = match source {
        Some(_) => db.connection.prepare_cached(
            "SELECT source,position,timestamp,data FROM journal_events WHERE source=?1
             AND event IN ('Fileheader','FileHeader','fileheader')",
        )?,
        None => db.connection.prepare_cached(
            "SELECT source,position,timestamp,data FROM journal_events
             WHERE event IN ('Fileheader','FileHeader','fileheader')",
        )?,
    };
    let mut rows = match source {
        Some(source) => statement.query([source])?,
        None => statement.query([])?,
    };
    let mut result: BTreeMap<String, Headers> = BTreeMap::new();
    while let Some(row) = rows.next()? {
        let locale = header_locale(row.get_ref(2)?.as_str()?, row.get_ref(3)?.as_str()?);
        result
            .entry(row.get(0)?)
            .or_default()
            .entry(row.get(1)?)
            .and_modify(|previous| *previous = None)
            .or_insert(locale);
    }
    Ok(result)
}

/// The client language of the file at `position`: the one its nearest earlier header names.
fn locale_at(headers: Option<&Headers>, position: i64) -> Option<&'static str> {
    headers?
        .range(..position)
        .next_back()
        .and_then(|(_, locale)| *locale)
}

fn fields(event: &str) -> &'static [(&'static str, &'static str)] {
    match event {
        "ScanOrganic" => &[
            ("genus", "Genus"),
            ("species", "Species"),
            ("variant", "Variant"),
        ],
        "Location" | "FSDJump" | "CarrierJump" | "Docked" => &[
            ("government", "SystemGovernment"),
            ("economy", "SystemEconomy"),
            ("economy", "SystemSecondEconomy"),
            ("security", "SystemSecurity"),
            ("allegiance", "SystemAllegiance"),
            ("government", "StationGovernment"),
            ("economy", "StationEconomy"),
            ("allegiance", "StationAllegiance"),
            ("stationType", "StationType"),
        ],
        "Loadout" | "ShipTargeted" | "LoadGame" => &[("ship", "Ship")],
        "MaterialCollected" => &[("material", "Name")],
        _ => &[],
    }
}

fn valid_text(value: &Value) -> Option<&str> {
    value.as_str().map(str::trim).filter(|text| {
        !text.is_empty()
            && text.chars().count() <= 200
            && !text.chars().any(|ch| {
                ch.is_control() || matches!(ch, '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}')
            })
    })
}

/// The identifier in `field` and the name the game wrote beside it in `<field>_Localised`. A label the game left
/// as its own `$...;` token is not a name.
fn localized_name<'a>(value: &'a Value, field: &str) -> Option<(&'a str, &'a str)> {
    let id = valid_text(&value[field])?;
    let label = valid_text(&value[format!("{field}_Localised")])?;
    if label.starts_with('$') && label.ends_with(';') {
        return None;
    }
    Some((id, label))
}

fn term(
    source_id: &str,
    category: &'static str,
    field: &str,
    value: &Value,
    locale: &'static str,
) -> Option<JournalGameTerm> {
    let (id, label) = localized_name(value, field)?;
    Some(JournalGameTerm {
        source_id: source_id.into(),
        category,
        id: id.into(),
        locale,
        label: label.into(),
    })
}

pub fn read(
    db: &Database,
    requested: &[JournalTermObservation],
) -> rusqlite::Result<Vec<JournalGameTerm>> {
    let mut headers_by_source = BTreeMap::new();
    let mut terms = Vec::new();
    let mut statement = db.connection.prepare_cached(
        "SELECT event,data FROM journal_events WHERE source=?1 AND position=?2 AND timestamp=?3
         AND event IN ('ScanOrganic','Location','FSDJump','CarrierJump','Docked','Loadout','ShipTargeted','LoadGame','MaterialCollected')
         AND (SELECT COUNT(*) FROM journal_events WHERE source=?1 AND position=?2)=1",
    )?;
    for request in requested.iter().take(BATCH_LIMIT) {
        let Some((source, position)) = request.source_id.rsplit_once(':') else {
            continue;
        };
        let Ok(position) = position.parse::<i64>() else {
            continue;
        };
        if source.is_empty()
            || source.len() > 4096
            || position < 0
            || DateTime::parse_from_rfc3339(&request.observed_at).is_err()
        {
            continue;
        }
        let Some((event, data)) = statement
            .query_row(params![source, position, request.observed_at], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })
            .optional()?
        else {
            continue;
        };
        let source_headers = match headers_by_source.entry(source) {
            std::collections::btree_map::Entry::Occupied(entry) => entry.into_mut(),
            std::collections::btree_map::Entry::Vacant(entry) => {
                entry.insert(headers(db, Some(source))?.remove(source))
            }
        };
        let Some(locale) = locale_at(source_headers.as_ref(), position) else {
            continue;
        };
        let Ok(value) = serde_json::from_str::<Value>(&data) else {
            continue;
        };
        terms.extend(fields(&event).iter().filter_map(|(category, field)| {
            term(&request.source_id, category, field, &value, locale)
        }));
    }
    Ok(terms)
}

/// A name the game wrote in a journal, in the client language of the file it came from.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LearnedGameName {
    category: &'static str,
    /// The game's symbol in lower case, without the `$` and `_name;` around it.
    id: String,
    label: String,
}

/// At most this many names are answered: far more than the game has modules and materials.
pub const LEARNED_LIMIT: usize = 4000;

/// The events that name modules or materials beside their `_Localised` twins, by the fields that do.
/// `StoredModules` and `MassModuleStore` name theirs in `Items`, each row's `Name`.
fn learned_fields(event: &str) -> &'static [(&'static str, &'static str)] {
    match event {
        "ModuleBuy" => &[("module", "BuyItem"), ("module", "SellItem")],
        "ModuleSell" | "ModuleSellRemote" => &[("module", "SellItem")],
        "ModuleStore" => &[("module", "StoredItem"), ("module", "ReplacementItem")],
        "ModuleRetrieve" => &[("module", "RetrievedItem"), ("module", "SwapOutItem")],
        "ModuleSwap" => &[("module", "FromItem"), ("module", "ToItem")],
        "FetchRemoteModule" => &[("module", "StoredItem")],
        "MaterialCollected" | "MaterialDiscarded" => &[("material", "Name")],
        _ => &[],
    }
}

/// The events of `learned_fields`, as an SQL list, so the query and the cache's mark read the same rows.
macro_rules! learned_events {
    () => {
        "'ModuleBuy','ModuleSell','ModuleSellRemote','ModuleStore','ModuleRetrieve','ModuleSwap',\
         'FetchRemoteModule','StoredModules','MassModuleStore','MaterialCollected','MaterialDiscarded'"
    };
}

/// `$int_hyperdrive_size5_class5_name;` and `Int_Hyperdrive_Size5_Class5` both become `int_hyperdrive_size5_class5`.
fn learned_symbol(raw: &str) -> String {
    let lower = raw.trim().to_ascii_lowercase();
    let bare = lower.strip_prefix('$').unwrap_or(&lower);
    let bare = bare.strip_suffix(';').unwrap_or(bare);
    bare.strip_suffix("_name").unwrap_or(bare).to_string()
}

/// Every module and material name the game wrote in journals whose header names `locale`, the newest name of each.
/// One query reads the file headers, one the events.
fn learned(db: &Database, locale: &str) -> rusqlite::Result<Vec<LearnedGameName>> {
    let headers = headers(db, None)?;
    let mut statement = db.connection.prepare_cached(concat!(
        "SELECT source,position,event,data FROM journal_events WHERE event IN (",
        learned_events!(),
        ") ORDER BY timestamp DESC, source_order, position DESC"
    ))?;
    let mut rows = statement.query([])?;
    let mut seen = BTreeSet::new();
    let mut names = Vec::new();
    while let Some(row) = rows.next()? {
        let source: String = row.get(0)?;
        let position: i64 = row.get(1)?;
        if locale_at(headers.get(&source), position) != Some(locale) {
            continue;
        }
        let event: String = row.get(2)?;
        let Ok(value) = serde_json::from_str::<Value>(row.get_ref(3)?.as_str()?) else {
            continue;
        };
        let items = match event.as_str() {
            "StoredModules" | "MassModuleStore" => value["Items"].as_array().map(Vec::as_slice),
            _ => None,
        };
        let named = learned_fields(&event)
            .iter()
            .map(|(category, field)| (*category, &value, *field))
            .chain(
                items
                    .unwrap_or_default()
                    .iter()
                    .map(|item| ("module", item, "Name")),
            );
        for (category, row, field) in named {
            let Some((id, label)) = localized_name(row, field) else {
                continue;
            };
            let id = learned_symbol(id);
            if seen.insert((category, id.clone())) {
                names.push(LearnedGameName {
                    category,
                    id,
                    label: label.into(),
                });
            }
        }
        if names.len() >= LEARNED_LIMIT {
            names.truncate(LEARNED_LIMIT);
            break;
        }
    }
    Ok(names)
}

/// The answers of `learned`, one per locale, each kept until ingestion stores a row it reads. Locales come from
/// `journal_term_locale`, so it holds at most one answer per supported journal language.
#[derive(Debug, Default)]
pub struct LearnedNames(BTreeMap<&'static str, (LearnedMark, Vec<LearnedGameName>)>);

/// Which rows an answer was read from: the database (live or replay) and the newest file header or naming event.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct LearnedMark {
    replay: bool,
    newest_row: i64,
}

impl LearnedNames {
    /// `learned(db, locale)`, read from the journal again only when `db` is the other database (`replay`) or has
    /// stored a file header or naming event since the last answer for `locale`.
    pub fn read(
        &mut self,
        db: &Database,
        replay: bool,
        locale: &'static str,
    ) -> rusqlite::Result<Vec<LearnedGameName>> {
        let mark = LearnedMark {
            replay,
            newest_row: newest_learned_row(db)?,
        };
        if let Some((cached, names)) = self.0.get(locale) {
            if *cached == mark {
                return Ok(names.clone());
            }
        }
        let names = learned(db, locale)?;
        self.0.insert(locale, (mark, names.clone()));
        Ok(names)
    }
}

/// The row id of the newest stored file header or naming event. Journal rows are only ever added, so it changes
/// exactly when ingestion stores a row `learned` reads. The event index answers it without reading the rows.
fn newest_learned_row(db: &Database) -> rusqlite::Result<i64> {
    db.connection
        .prepare_cached(concat!(
            "SELECT COALESCE(MAX(rowid),0) FROM journal_events WHERE event IN (",
            "'Fileheader','FileHeader','fileheader',",
            learned_events!(),
            ")"
        ))?
        .query_row([], |row| row.get(0))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn observation_uses_preceding_same_source_header_and_whitelisted_fields() {
        let mut db = Database::memory().unwrap();
        let first = "2026-03-01T10:00:00Z";
        let second = "2026-03-01T10:01:00Z";
        let scan = |timestamp: &str| {
            json!({"event":"ScanOrganic","timestamp":timestamp,
            "Species":"$Codex_Ent_Bacterial_01_Name;", "Species_Localised":"Bactérie d’essai",
            "BodyName":"Private location", "BodyName_Localised":"Private name"})
        };
        let valid = json!({"event":"Fileheader","timestamp":first,"language":"French/FR"});
        let bad = json!({"event":"Fileheader","timestamp":second,"language":"Unknown"});
        db.ingest(
            "C:/Journal.test.log",
            300,
            "a",
            &[
                (0, valid),
                (50, scan(first)),
                (100, bad),
                (150, scan(second)),
            ],
            &[],
            false,
        )
        .unwrap();
        let other_scan = json!({"event":"ScanOrganic", "timestamp":second, "Species":"test", "Species_Localised":"Later"});
        db.ingest(
            "Journal.other.log",
            300,
            "b",
            &[(20, other_scan)],
            &[],
            false,
        )
        .unwrap();
        let candidates = [
            ("C:/Journal.test.log:50", first),
            ("C:/Journal.test.log:50", second),
            ("C:/Journal.test.log:150", second),
            ("Journal.other.log:20", second),
        ];
        let requested = candidates.map(|(source_id, observed_at)| JournalTermObservation {
            source_id: source_id.into(),
            observed_at: observed_at.into(),
        });
        let result = read(&db, &requested).unwrap();
        assert_eq!(result.len(), 1);
        assert_eq!(result[0].category, "species");
        assert_eq!(result[0].locale, "fr-FR");
        assert_eq!(result[0].label, "Bactérie d’essai");
    }

    #[test]
    fn missing_legacy_and_other_portuguese_regions_are_not_evidence() {
        let time = "2026-01-01T00:00:00Z";
        assert_eq!(
            header_locale(time, r#"{"language":"Portuguese/BR"}"#),
            Some("pt-BR")
        );
        assert_eq!(header_locale(time, r#"{"language":"Portuguese/PT"}"#), None);
        assert_eq!(header_locale(time, r#"{"language":"Portuguese"}"#), None);
        assert_eq!(
            header_locale(time, r#"{"language":"French/FR","gameversion":"3.8"}"#),
            None
        );
        assert_eq!(header_locale("bad", r#"{"language":"French/FR"}"#), None);
    }

    #[test]
    fn learns_the_newest_module_and_material_names_of_one_client_language() {
        let mut db = Database::memory().unwrap();
        let german =
            json!({"event":"Fileheader","timestamp":"2026-03-01T10:00:00Z","language":"German/DE"});
        let english = json!({"event":"Fileheader","timestamp":"2026-03-02T10:00:00Z","language":"English/UK"});
        db.ingest(
            "Journal.de.log",
            300,
            "a",
            &[
                (0, german),
                (10, json!({"event":"ModuleBuy","timestamp":"2026-03-01T10:01:00Z",
                    "BuyItem":"$int_hyperdrive_size5_class5_name;","BuyItem_Localised":"Alter Name",
                    "SellItem":"$int_cargorack_size6_class1_name;","SellItem_Localised":"$Int_CargoRack_Size1_Class1_Name;"})),
                (20, json!({"event":"StoredModules","timestamp":"2026-03-01T10:02:00Z","Items":[
                    {"Name":"$int_hyperdrive_size5_class5_name;","Name_Localised":"Frameshift-Antrieb"},
                    {"Name":"$int_detailedsurfacescanner_tiny_name;","Name_Localised":"Oberflächenscanner"}]})),
                (30, json!({"event":"MaterialCollected","timestamp":"2026-03-01T10:03:00Z",
                    "Name":"pharmaceuticalisolators","Name_Localised":"Pharmazeutische Isolatoren"})),
            ],
            &[],
            false,
        )
        .unwrap();
        db.ingest(
            "Journal.en.log",
            300,
            "b",
            &[
                (0, english),
                (10, json!({"event":"ModuleSell","timestamp":"2026-03-02T10:01:00Z",
                    "SellItem":"$int_hyperdrive_size5_class5_name;","SellItem_Localised":"Frame Shift Drive"})),
            ],
            &[],
            false,
        )
        .unwrap();
        let name = |category: &'static str, id: &str, label: &str| LearnedGameName {
            category,
            id: id.into(),
            label: label.into(),
        };
        assert_eq!(
            learned(&db, "de-DE").unwrap(),
            [
                name(
                    "material",
                    "pharmaceuticalisolators",
                    "Pharmazeutische Isolatoren"
                ),
                name(
                    "module",
                    "int_hyperdrive_size5_class5",
                    "Frameshift-Antrieb"
                ),
                name(
                    "module",
                    "int_detailedsurfacescanner_tiny",
                    "Oberflächenscanner"
                ),
            ]
        );
        assert_eq!(
            learned(&db, "en-GB").unwrap(),
            [name(
                "module",
                "int_hyperdrive_size5_class5",
                "Frame Shift Drive"
            )]
        );
        assert!(learned(&db, "fr-FR").unwrap().is_empty());
    }

    #[test]
    fn learned_names_are_read_again_only_after_a_header_or_naming_event_is_stored() {
        fn ingest(db: &mut Database, position: u64, event: Value) {
            db.ingest(
                "Journal.de.log",
                position + 1,
                "a",
                &[(position, event)],
                &[],
                false,
            )
            .unwrap();
        }
        fn rename(db: &Database, from: &str, to: &str) {
            db.connection
                .execute(
                    "UPDATE journal_events SET data=replace(data,?1,?2)",
                    [from, to],
                )
                .unwrap();
        }
        let mut db = Database::memory().unwrap();
        ingest(
            &mut db,
            0,
            json!({"event":"Fileheader","timestamp":"2026-03-01T10:00:00Z","language":"German/DE"}),
        );
        ingest(
            &mut db,
            10,
            json!({"event":"ModuleBuy","timestamp":"2026-03-01T10:01:00Z",
                "BuyItem":"$int_hyperdrive_size5_class5_name;","BuyItem_Localised":"Frameshift-Antrieb"}),
        );
        let mut cache = LearnedNames::default();
        let mut labels = |db: &Database, replay: bool| -> Vec<String> {
            cache
                .read(db, replay, "de-DE")
                .unwrap()
                .into_iter()
                .map(|name| name.label)
                .collect()
        };
        assert_eq!(labels(&db, false), ["Frameshift-Antrieb"]);
        // A row changed in place is no ingest, and an event that names nothing changes no answer: the kept one stands.
        rename(&db, "Frameshift-Antrieb", "Renamed");
        ingest(
            &mut db,
            20,
            json!({"event":"Music","timestamp":"2026-03-01T10:02:00Z","MusicTrack":"Exploration"}),
        );
        assert_eq!(labels(&db, false), ["Frameshift-Antrieb"]);
        ingest(
            &mut db,
            30,
            json!({"event":"MaterialCollected","timestamp":"2026-03-01T10:03:00Z",
                "Name":"pharmaceuticalisolators","Name_Localised":"Pharmazeutische Isolatoren"}),
        );
        assert_eq!(
            labels(&db, false),
            ["Pharmazeutische Isolatoren", "Renamed"]
        );
        // The replay database is another database, whatever its rows.
        rename(&db, "Renamed", "Replayed");
        assert_eq!(
            labels(&db, true),
            ["Pharmazeutische Isolatoren", "Replayed"]
        );
    }
}
