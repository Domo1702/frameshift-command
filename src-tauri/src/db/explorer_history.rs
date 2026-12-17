use super::Result;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

const PAGE_SIZE: u32 = 30;
pub(crate) const HISTORY_SQL: &str =
    "SELECT data FROM explorer_records WHERE commander=?1 AND kind='history' ORDER BY timestamp DESC,id";

pub(crate) fn observations(
    connection: &Connection,
    commander: &str,
) -> Result<Vec<crate::explorer_records::Observation>> {
    let mut statement = connection
        .prepare_cached(HISTORY_SQL)
        .map_err(|error| error.to_string())?;
    let mut records = statement
        .query([commander])
        .map_err(|error| error.to_string())?;
    let mut history = Vec::new();
    let mut skipped = 0;
    while let Some(record) = records.next().map_err(|error| error.to_string())? {
        let value = record.get_ref(0).map_err(|error| error.to_string())?;
        let parsed = value
            .as_str()
            .ok()
            .and_then(|raw| serde_json::from_str(raw).ok());
        if let Some(observation) = parsed {
            history.push(observation);
        } else {
            skipped += 1;
        }
    }
    if skipped > 0 {
        tracing::warn!(skipped, "Unreadable Explorer history observations skipped");
    }
    Ok(history)
}

#[derive(Debug, Default, Deserialize, ts_rs::TS)]
#[serde(default, deny_unknown_fields)]
#[ts(export)]
pub(crate) struct ExplorerHistoryFilter {
    pub(crate) page: u32,
    pub(crate) search: String,
    pub(crate) category: String,
    pub(crate) date: String,
}

#[derive(Debug, Default, Deserialize, PartialEq, Serialize, ts_rs::TS)]
#[serde(default)]
#[ts(export)]
pub(crate) struct ExplorerHistoryRow {
    pub(crate) id: String,
    pub(crate) event: String,
    pub(crate) timestamp: String,
    pub(crate) system: String,
    pub(crate) body: String,
    pub(crate) species: String,
    pub(crate) name: String,
    pub(crate) region: String,
}

#[derive(Debug, Serialize, ts_rs::TS)]
#[ts(export)]
pub(crate) struct ExplorerHistoryPage {
    pub(crate) rows: Vec<ExplorerHistoryRow>,
    pub(crate) categories: Vec<String>,
    pub(crate) total: u32,
    pub(crate) page: u32,
}

/// Keep one page while computing exact filtered counts and the category menu. Parse only the
/// display fields and borrow SQLite's current row to avoid retaining or copying event payloads.
pub(crate) fn page(
    connection: &Connection,
    commander: &str,
    filter: &ExplorerHistoryFilter,
) -> Result<ExplorerHistoryPage> {
    let search = filter.search.to_lowercase();
    let mut statement = connection
        .prepare_cached(HISTORY_SQL)
        .map_err(|error| error.to_string())?;
    let mut records = statement
        .query([commander])
        .map_err(|error| error.to_string())?;
    let mut categories = BTreeSet::new();
    let mut rows = Vec::with_capacity(PAGE_SIZE as usize);
    let mut total: u32 = 0;
    let mut skipped = 0;
    while let Some(record) = records.next().map_err(|error| error.to_string())? {
        let value = record.get_ref(0).map_err(|error| error.to_string())?;
        let parsed = value
            .as_str()
            .ok()
            .and_then(|raw| serde_json::from_str::<ExplorerHistoryRow>(raw).ok());
        let Some(row) = parsed else {
            skipped += 1;
            continue;
        };
        if !categories.contains(&row.event) {
            categories.insert(row.event.clone());
        }
        if (!filter.category.is_empty() && row.event != filter.category)
            || !row.timestamp.starts_with(&filter.date)
            || (!search.is_empty()
                && ![&row.system, &row.body, &row.species, &row.name]
                    .iter()
                    .any(|field| field.to_lowercase().contains(&search)))
        {
            continue;
        }
        if total / PAGE_SIZE <= filter.page {
            if total.is_multiple_of(PAGE_SIZE) {
                rows.clear();
            }
            rows.push(row);
        }
        total = total.saturating_add(1);
    }
    if skipped > 0 {
        tracing::warn!(skipped, "Unreadable Explorer history observations skipped");
    }
    Ok(ExplorerHistoryPage {
        rows,
        categories: categories.into_iter().collect(),
        total,
        page: filter.page.min(total.saturating_sub(1) / PAGE_SIZE),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Database;
    use rusqlite::params;
    use serde_json::json;

    #[test]
    fn history_page_matches_full_order_and_filters_and_clamps_out_of_range() {
        let db = Database::memory().unwrap();
        let commander = "EXAMPLE:Live";
        for n in 0..73 {
            let id = format!("{n:04}");
            let timestamp = if n < 60 {
                "2026-01-02T00:00:00Z"
            } else {
                "2026-01-01T00:00:00Z"
            };
            let event = if n % 2 == 0 { "FSDJump" } else { "ScanOrganic" };
            let system = if n % 3 == 0 { "ÉLITE" } else { "Other" };
            let data = json!({"id":id,"event":event,"timestamp":timestamp,"system":system,
                "body": "Body","species":"Species","name":"Entry","region":"Region","scan_type":"Sample"});
            db.connection.execute(
                "INSERT INTO explorer_records(commander,kind,id,timestamp,data) VALUES (?1,'history',?2,?3,?4)",
                params![commander,id,timestamp,data.to_string()],
            ).unwrap();
        }
        db.connection.execute(
            "INSERT INTO explorer_records(commander,kind,id,data) VALUES(?1,'history','invalid','{')",
            [commander],
        ).unwrap();
        let full = observations(&db.connection, commander).unwrap();
        let first = page(&db.connection, commander, &ExplorerHistoryFilter::default()).unwrap();
        assert_eq!(first.total, 73);
        assert_eq!(first.categories, ["FSDJump", "ScanOrganic"]);
        assert!(first
            .rows
            .iter()
            .map(|row| &row.id)
            .eq(full.iter().take(30).map(|row| &row.id)));
        let last = page(
            &db.connection,
            commander,
            &ExplorerHistoryFilter {
                page: 99,
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(last.page, 2);
        assert!(last
            .rows
            .iter()
            .map(|row| &row.id)
            .eq(full.iter().skip(60).map(|row| &row.id)));
        let filtered = page(
            &db.connection,
            commander,
            &ExplorerHistoryFilter {
                search: "élite".into(),
                date: "2026-01-02".into(),
                category: "FSDJump".into(),
                page: 0,
            },
        )
        .unwrap();
        assert_eq!(filtered.total, 10);
        assert!(filtered.rows.iter().map(|row| &row.id).eq(full
            .iter()
            .filter(|row| row.event == "FSDJump"
                && row.system == "ÉLITE"
                && row.timestamp.starts_with("2026-01-02"))
            .map(|row| &row.id)));
        let json = serde_json::to_value(first).unwrap();
        assert!(json["rows"][0].get("scan_type").is_none());
    }
}
