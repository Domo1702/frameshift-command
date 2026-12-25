use crate::journal_fields::{id, label, number, text};
use crate::missions::{Mission, MissionStatus};
use crate::shared::Shared;
use crate::signals::same_location;
use crate::surface_body::{field, set};
use crate::system_address::{body_key, SystemAddress};
use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;

/// The game build a journal comes from, as its file header says. Stored and sent as the words shown; empty before
/// the first file header.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub enum GameMode {
    Legacy,
    Live,
    #[serde(rename = "Live Odyssey")]
    LiveOdyssey,
    #[default]
    #[serde(rename = "", other)]
    Unknown,
}
impl std::fmt::Display for GameMode {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            Self::Legacy => "Legacy",
            Self::Live => "Live",
            Self::LiveOdyssey => "Live Odyssey",
            Self::Unknown => "",
        })
    }
}
impl GameMode {
    /// The mode word in a commander key ("F1:Live"): Legacy keeps its own profile, every live build shares one.
    pub fn key(self) -> &'static str {
        if self == Self::Legacy {
            "Legacy"
        } else {
            "Live"
        }
    }
}
/// How much a record can be trusted: seen live in the journal, reported by a community service, predicted from
/// rules, shown from cache, or unknown. Stored and sent as the upper-case words.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, ts_rs::TS)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
#[ts(export)]
pub enum Classification {
    LiveConfirmed,
    CommunityReported,
    Predicted,
    Cached,
    /// Set by the front end for its own simulated results; the backend never produces it.
    Simulated,
    /// Set by the front end for results computed only from local data; the backend never produces it.
    LocalOnly,
    /// Also any value this version does not know, so stored records always load.
    #[default]
    #[serde(other)]
    Unknown,
}
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Evidence {
    pub provider: String,
    pub source_id: String,
    pub retrieved_at: String,
    pub observed_at: String,
    pub classification: Classification,
    #[ts(optional = nullable)]
    pub expires_at: Option<String>,
}
/// The ship's hold: the last `Cargo` event (or Cargo.json) with its evidence, kept current by market, collect, eject
/// and refine events. Field names are the journal's.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Cargo {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub timestamp: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub event: Option<String>,
    /// Always "Ship": SRV cargo is not kept.
    #[serde(rename = "Vessel", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub vessel: Option<String>,
    /// The total the game reported, in tonnes.
    #[serde(rename = "Count", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub count: Option<u64>,
    #[serde(rename = "Inventory")]
    pub inventory: Vec<CargoItem>,
    pub evidence: Evidence,
    /// The ship the hold belonged to when it was reported.
    pub frameshift_ship_id: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct CargoItem {
    /// The commodity symbol, lower case in Cargo.json (`platinum`, `drones` for limpets).
    #[serde(rename = "Name")]
    pub name: String,
    #[serde(
        rename = "Name_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub name_localised: Option<String>,
    #[serde(rename = "Count")]
    #[ts(type = "number")]
    pub count: u64,
    #[serde(rename = "Stolen", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub stolen: Option<u64>,
    /// Set on mission cargo.
    #[serde(rename = "MissionID", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub mission_id: Option<u64>,
}

/// One engineering material and how many the commander holds: set by the Materials snapshot, adjusted by every
/// collect, discard, trade, craft, synthesis and reward since.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Material {
    /// The journal symbol as written (`iron`, `shieldemitters`).
    pub name: String,
    /// The game's display name, from the snapshot.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub display_name: Option<String>,
    /// "Raw", "Manufactured" or "Encoded" (mission rewards carry the game's category symbol).
    pub category: String,
    #[ts(type = "number")]
    pub count: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
}

/// How far the commander has got with an engineer, as EngineerProgress reports it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub enum EngineerAccess {
    Known,
    Invited,
    Acquainted,
    Unlocked,
    Barred,
    #[serde(other)]
    Unknown,
}

/// One engineer's access and workshop grade. Rank-only updates keep the last reported access. Field names are the
/// journal's; fields not declared here (the event name and time of a single-engineer update) stay in `other`.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Engineer {
    /// The engineer's name (empty only if a record ever omits it).
    #[serde(rename = "Engineer", default)]
    pub engineer: String,
    #[serde(
        rename = "EngineerID",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub engineer_id: Option<u64>,
    #[serde(rename = "Progress", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub progress: Option<EngineerAccess>,
    /// The workshop grade unlocked (1 to 5), once unlocked.
    #[serde(rename = "Rank", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub rank: Option<u64>,
    /// Percent towards the next grade.
    #[serde(
        rename = "RankProgress",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub rank_progress: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

impl Cargo {
    /// The units of `name` (any case) in the hold.
    pub fn units(&self, name: &str) -> Option<u64> {
        self.inventory
            .iter()
            .find(|item| item.name.eq_ignore_ascii_case(name))
            .map(|item| item.count)
    }
}

/// Reads a stored projection, or none when it no longer matches its type, so one odd stored record can never stop the
/// state from loading.
pub(crate) fn lenient<'de, D, T>(d: D) -> std::result::Result<Option<T>, D::Error>
where
    D: serde::Deserializer<'de>,
    T: serde::de::DeserializeOwned,
{
    let value = Value::deserialize(d)?;
    if value.is_null() {
        return Ok(None);
    }
    Ok(serde_json::from_value(value)
        .map_err(|e| tracing::warn!(error = %e, "A stored record no longer matches its type and was dropped"))
        .ok())
}

/// Reads a stored list of projections, dropping (and logging) any entry that no longer matches its type.
pub(crate) fn lenient_vec<'de, D, T>(d: D) -> std::result::Result<Vec<T>, D::Error>
where
    D: serde::Deserializer<'de>,
    T: serde::de::DeserializeOwned,
{
    let rows = Option::<Vec<Value>>::deserialize(d)?.unwrap_or_default();
    Ok(rows
        .into_iter()
        .filter_map(|value| {
            serde_json::from_value(value)
                .map_err(|e| tracing::warn!(error = %e, "A stored record no longer matches its type and was dropped"))
                .ok()
        })
        .collect())
}

/// Reads stored surface bodies like `lenient_shared_map`, settling rows from older versions (`SurfaceBody::from_stored`).
fn stored_surface_bodies<'de, D>(
    d: D,
) -> std::result::Result<Shared<BTreeMap<String, Shared<crate::surface_body::SurfaceBody>>>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let rows = Option::<BTreeMap<String, Value>>::deserialize(d)?.unwrap_or_default();
    Ok(Shared::new(
        rows.into_iter()
            .filter_map(|(key, row)| {
                crate::surface_body::SurfaceBody::from_stored(row)
                    .map_err(|e| {
                        tracing::warn!(error = %e, key, "A stored record no longer matches its type and was dropped")
                    })
                    .ok()
                    .map(|row| (key, Shared::new(row)))
            })
            .collect(),
    ))
}

/// `lenient_map` for a map shared between state copies (see `shared`).
pub(crate) fn lenient_shared_map<'de, D, T>(
    d: D,
) -> std::result::Result<Shared<BTreeMap<String, T>>, D::Error>
where
    D: serde::Deserializer<'de>,
    T: serde::de::DeserializeOwned,
{
    lenient_map(d).map(Shared::new)
}

/// Reads a stored map of projections, dropping (and logging) any entry that no longer matches its type.
pub(crate) fn lenient_map<'de, D, T>(d: D) -> std::result::Result<BTreeMap<String, T>, D::Error>
where
    D: serde::Deserializer<'de>,
    T: serde::de::DeserializeOwned,
{
    let rows = BTreeMap::<String, Value>::deserialize(d)?;
    Ok(rows
        .into_iter()
        .filter_map(|(key, value)| {
            serde_json::from_value(value)
                .map_err(|e| {
                    tracing::warn!(error = %e, key, "A stored record no longer matches its type and was dropped")
                })
                .ok()
                .map(|row| (key, row))
        })
        .collect())
}

impl Evidence {
    /// Evidence for a journal record observed at `timestamp` and read by the app at `retrieved_at`.
    pub fn journal(source: &str, timestamp: &str, historical: bool, retrieved_at: &str) -> Self {
        Self {
            provider: "Journal".into(),
            source_id: source.into(),
            retrieved_at: retrieved_at.into(),
            observed_at: timestamp.into(),
            classification: if historical {
                Classification::Cached
            } else {
                Classification::LiveConfirmed
            },
            expires_at: None,
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Commander {
    #[serde(default)]
    pub navigation: crate::navigation::Navigation,
    #[serde(default)]
    pub operations: crate::operations::Operations,
    #[serde(default)]
    pub carrier: crate::carrier::Fleet,
    #[serde(default)]
    pub powerplay: crate::powerplay::Powerplay,
    pub id: String,
    pub name: String,
    pub mode: GameMode,
    pub credits: Option<i64>,
    pub assets: Option<i64>,
    #[serde(default, deserialize_with = "lenient")]
    pub system: Option<crate::current_system::CurrentSystem>,
    pub current_ship: Option<String>,
    #[serde(deserialize_with = "lenient_map")]
    pub materials: BTreeMap<String, Material>,
    #[serde(deserialize_with = "lenient_map")]
    pub ships: BTreeMap<String, crate::ships::Ship>,
    #[serde(default, deserialize_with = "lenient_vec")]
    pub stored_modules: Vec<crate::inventory::StoredModule>,
    #[serde(deserialize_with = "lenient_map")]
    pub engineers: BTreeMap<String, Engineer>,
    #[serde(deserialize_with = "lenient_map")]
    pub missions: BTreeMap<String, crate::missions::Mission>,
    #[serde(default, deserialize_with = "lenient_map")]
    pub signals: BTreeMap<String, crate::signals::Signal>,
    /// Discoveries reported for another system address, held until a Location or jump places them.
    #[serde(default, deserialize_with = "lenient_map")]
    pub pending_signals: BTreeMap<String, crate::signals::Signal>,
    #[serde(default, deserialize_with = "lenient")]
    pub signal_scan: Option<crate::signals::NavBeaconScan>,
    #[serde(default, deserialize_with = "lenient")]
    pub signal_flight: Option<crate::signals::SignalFlight>,
    #[serde(default, deserialize_with = "lenient_map")]
    pub hotspots: BTreeMap<String, crate::signals::Hotspot>,
    /// Shared per body as well, so a scan re-sends only the bodies it changed (see `shared`).
    #[serde(default, deserialize_with = "stored_surface_bodies")]
    pub surface_bodies: Shared<BTreeMap<String, Shared<crate::surface_body::SurfaceBody>>>,
    #[serde(default, deserialize_with = "lenient")]
    pub cargo: Option<Cargo>,
    #[serde(default, deserialize_with = "lenient")]
    pub backpack: Option<crate::inventory::Inventory>,
    #[serde(default, deserialize_with = "lenient")]
    pub ranks: Option<crate::profile::Ranks>,
    #[serde(default, deserialize_with = "lenient")]
    pub reputation: Option<crate::profile::Reputation>,
    #[serde(default)]
    pub companion: crate::companion::Companion,
    #[serde(default)]
    pub known_systems: Shared<BTreeMap<String, crate::current_system::KnownSystem>>,
    #[serde(default)]
    pub explorer: crate::explorer::ExplorerState,
    pub last_event: Option<String>,
    pub evidence: Option<Evidence>,
    pub warnings: Vec<String>,
}
impl Commander {
    /// The current star system's name, when known.
    pub fn system_name(&self) -> Option<&str> {
        self.system.as_ref()?.star_system.as_deref()
    }
    /// The current star system's address, when known.
    pub fn system_address(&self) -> Option<SystemAddress> {
        self.system.as_ref()?.address()
    }
    /// The current system's name and address as a small journal-shaped record (null when unknown), for helpers
    /// that compare a location with events.
    pub fn system_identity(&self) -> Value {
        self.system
            .as_ref()
            .map_or(Value::Null, crate::current_system::CurrentSystem::identity)
    }
    /// The current system record, created empty when there is none yet.
    pub fn system_mut(&mut self) -> &mut crate::current_system::CurrentSystem {
        self.system.get_or_insert_with(Default::default)
    }
    /// A commander as the journal first names it: its key (`<FID or name>:<game mode>`), name and game mode.
    /// Everything else starts empty and fills in from events.
    /// A named Live commander for tests.
    #[cfg(test)]
    pub fn fixture(id: &str) -> Self {
        Self::new(id.into(), "QA".into(), GameMode::Live)
    }
    pub fn new(id: String, name: String, mode: GameMode) -> Self {
        Self {
            navigation: Default::default(),
            operations: Default::default(),
            carrier: Default::default(),
            powerplay: Default::default(),
            id,
            name,
            mode,
            credits: Default::default(),
            assets: Default::default(),
            system: Default::default(),
            current_ship: Default::default(),
            materials: Default::default(),
            ships: Default::default(),
            stored_modules: Default::default(),
            engineers: Default::default(),
            missions: Default::default(),
            signals: Default::default(),
            pending_signals: Default::default(),
            signal_scan: Default::default(),
            signal_flight: Default::default(),
            hotspots: Default::default(),
            surface_bodies: Default::default(),
            cargo: Default::default(),
            backpack: Default::default(),
            ranks: Default::default(),
            reputation: Default::default(),
            companion: Default::default(),
            known_systems: Default::default(),
            explorer: Default::default(),
            last_event: Default::default(),
            evidence: Default::default(),
            warnings: Default::default(),
        }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct GalaxyState {
    pub commanders: BTreeMap<String, Commander>,
    pub active: Option<String>,
    pub mode: GameMode,
    pub events_processed: u64,
    pub last_source: Option<String>,
    /// A journal has started and no commander has logged in yet. The last commander stays selected for display,
    /// but nothing before the login is credited to them.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub awaiting_login: bool,
}
/// Whether a journal `BodyName` names a planetary ring ("Sol 5 A Ring"); belt clusters and bodies never end in " Ring".
pub fn is_ring(body_name: &str) -> bool {
    body_name.to_ascii_lowercase().ends_with(" ring")
}
fn fid_is_missing(v: &Value) -> bool {
    text(v, "FID").is_empty()
}
/// An identifier used as one part of a longer key. A missing part keeps the text "null" it always had, so keys
/// already stored still match.
fn key_part(v: &Value, key: &str) -> String {
    id(v, key).unwrap_or_else(|| "null".into())
}
fn rows(v: &Value, key: &str) -> Vec<Value> {
    v[key]
        .as_array()
        .map(|rows| rows.iter().filter(|r| r.is_object()).cloned().collect())
        .unwrap_or_default()
}

// A craft changes one module, not cargo racks, fuel tanks or every fitted stat.
// Keep affected calculations unavailable until the next complete Loadout. In
// particular, all crafts may change mass, so live range must not use old mass.
fn warn(c: &mut Commander, message: &str) {
    if !c.warnings.iter().any(|x| x == message) {
        c.warnings.push(message.into());
    }
}
fn backpack_changes(c: &mut Commander, event: &Value, evidence: &Evidence) {
    let mut backpack = match c.backpack.take() {
        Some(backpack) => backpack,
        None => {
            warn(
                c,
                "Backpack changes without an initial snapshot: quantities may be incomplete.",
            );
            crate::inventory::Inventory {
                items: Some(vec![]),
                components: Some(vec![]),
                consumables: Some(vec![]),
                data: Some(vec![]),
                incomplete: Some(true),
                ..Default::default()
            }
        }
    };
    for (field, sign) in [("Added", 1), ("Removed", -1)] {
        for row in rows(event, field) {
            let kind = text(&row, "Type")
                .trim_start_matches("$MICRORESOURCE_CATEGORY_")
                .trim_end_matches(';')
                .to_lowercase();
            let category = match kind.as_str() {
                "item" | "items" => "Items",
                "component" | "components" => "Components",
                "consumable" | "consumables" => "Consumables",
                "data" => "Data",
                _ => {
                    warn(
                        c,
                        "Unknown backpack resource type; waiting for a full snapshot.",
                    );
                    continue;
                }
            };
            if number(&row, "Count") <= 0 || text(&row, "Name").is_empty() {
                continue;
            }
            let items = backpack.category_mut(category).get_or_insert_with(Vec::new);
            let name = text(&row, "Name");
            let (owner, mission) = (row["OwnerID"].as_u64(), row["MissionID"].as_u64());
            let index = items.iter().position(|r| {
                r.name.eq_ignore_ascii_case(&name) && r.owner_id == owner && r.mission_id == mission
            });
            let previous = index.map(|i| items[i].count).unwrap_or(0);
            let next = previous + sign * number(&row, "Count");
            if let Some(i) = index {
                if next > 0 {
                    items[i].count = next;
                } else {
                    items.remove(i);
                }
            } else if next > 0 {
                let mut added = row.clone();
                added["Count"] = json!(next);
                match serde_json::from_value(added) {
                    Ok(item) => items.push(item),
                    Err(e) => {
                        tracing::warn!(error = %e, "Backpack change with an unexpected shape was ignored")
                    }
                }
            }
            if next < 0 {
                warn(
                    c,
                    "Backpack delta exceeds recorded stock; waiting for a full snapshot.",
                );
            }
        }
    }
    backpack.evidence = Some(evidence.clone());
    c.backpack = Some(backpack);
}
fn material_delta(c: &mut Commander, name: &str, category: &str, count: i64, evidence: &Evidence) {
    let key = name.to_lowercase();
    let capacity = material_capacity(&key);
    if !c.materials.contains_key(&key) {
        warn(
            c,
            "Material changes without an initial snapshot: quantities may be incomplete.",
        );
    }
    let row = c.materials.entry(key).or_insert_with(|| Material {
        name: name.into(),
        display_name: None,
        category: category.into(),
        count: 0,
        evidence: None,
    });
    let next = i64::try_from(row.count)
        .unwrap_or(i64::MAX)
        .saturating_add(count)
        .max(0);
    // A pickup reports the bundle size even when fewer slots remain. Cap the
    // accepted stock before later trades/crafts subtract from it. Full snapshots
    // remain authoritative; special/new materials have no inferred capacity.
    row.count = capacity
        .map_or(next, |limit| next.min(limit))
        .unsigned_abs();
    if !category.is_empty() {
        row.category = category.into();
    }
    row.evidence = Some(evidence.clone());
}
fn material_capacity(symbol: &str) -> Option<i64> {
    static LIMITS: std::sync::OnceLock<BTreeMap<String, i64>> = std::sync::OnceLock::new();
    LIMITS
        .get_or_init(|| {
            include_str!("../../data/material.csv")
                .lines()
                .skip(1)
                .filter_map(|line| {
                    let fields: Vec<_> = line.split(',').collect();
                    if fields.len() < 5 || matches!(fields[4], "None" | "0") {
                        return None;
                    }
                    let grade: usize = fields[2].parse().ok()?;
                    let limit = *[0, 300, 250, 200, 150, 100].get(grade)?;
                    (grade > 0).then(|| (fields[1].to_lowercase(), limit))
                })
                .collect()
        })
        .get(symbol)
        .copied()
}
/// The surface body row an event names, created if new. Its system name is the current one when the event is for
/// the current system; a row for another system keeps the name it had (null when new).
fn body_for_event<'a>(
    c: &'a mut Commander,
    v: &Value,
    body: &str,
) -> &'a mut crate::surface_body::SurfaceBody {
    let address = SystemAddress::of(v).or_else(|| c.system_address());
    let system = (address == c.system_address())
        .then(|| c.system_name().map(str::to_owned))
        .flatten();
    let row = c
        .surface_bodies
        .entry(body_key(address, body))
        .or_insert_with(|| {
            crate::surface_body::SurfaceBody::new(body, None, address.map(|a| a.0)).into()
        });
    let row = &mut **row;
    if system.is_some() {
        row.system = system;
    }
    row
}
/// A journal record read as its typed projection, or none (logged) when a declared field has an unexpected type.
pub(crate) fn typed<T: serde::de::DeserializeOwned>(row: Value, what: &str) -> Option<T> {
    serde_json::from_value(row)
        .map_err(
            |e| tracing::warn!(error = %e, what, "Record with an unexpected shape was ignored"),
        )
        .ok()
}
fn leave_station(c: &mut Commander) {
    if let Some(previous) = c.companion.station_location.take() {
        c.companion.last_docked_location = Some(previous);
    }
    if let Some(system) = c.system.as_mut() {
        system.station = Default::default();
        system.docked = Some(false);
    }
}
fn rotate_console_art(c: &mut Commander, kind: &str, key: String) {
    c.companion
        .dashboard_artwork
        .get_or_insert_with(Default::default)
        .rotate(kind, key);
}
fn observe_station(c: &mut Commander, event: &Value, evidence: &Evidence, docked: bool) {
    let mut station = event.clone();
    station["Docked"] = json!(docked);
    station["evidence"] = json!(evidence);
    if station["services_evidence"].is_null() && event["StationServices"].is_array() {
        station["services_evidence"] = json!(evidence);
    }
    if station["StarSystem"].is_null() {
        station["StarSystem"] = json!(c.system_name());
    }
    if station["SystemAddress"].is_null() {
        station["SystemAddress"] = json!(c.system.as_ref().and_then(|s| s.system_address));
    }
    rotate_console_art(
        c,
        "station",
        format!(
            "{}:{}",
            text(&station, "StarSystem"),
            if station["MarketID"].is_number() {
                station["MarketID"].to_string()
            } else {
                text(&station, "StationName").to_lowercase()
            }
        ),
    );
    c.companion.station_location = typed(station, "Station record");
    let mut fields = crate::current_system::StationFields::from_event(event);
    fields.station_services_name = event["StationName"].as_str().map(str::to_owned);
    fields.station_evidence = Some(evidence.clone());
    let system = c.system_mut();
    system.station = fields;
    system.docked = Some(docked);
}
impl GalaxyState {
    /// Applies one journal event, read now. Callers that apply a batch use `apply_at` with one time for all of it.
    pub fn apply(&mut self, v: &Value, source: &str, historical: bool) {
        self.apply_at(v, source, historical, Utc::now());
    }
    /// Applies one journal event read at `now`. The projection never reads the clock itself, so the same events and
    /// time always give the same state.
    pub fn apply_at(&mut self, v: &Value, source: &str, historical: bool, now: DateTime<Utc>) {
        let event = text(v, "event");
        let timestamp = text(v, "timestamp");
        self.events_processed += 1;
        self.last_source = Some(source.into());
        if event == "Fileheader" {
            self.mode = if text(v, "gameversion").starts_with("3.") {
                GameMode::Legacy
            } else if v["Odyssey"].as_bool() == Some(true) {
                GameMode::LiveOdyssey
            } else {
                GameMode::Live
            };
            // WHY: a session that ends at the main menu never logs in. Clearing the commander here left every page
            // "Unavailable" until the next login, so keep showing the last one instead.
            self.awaiting_login = true;
            return;
        }
        if event == "Commander" || event == "LoadGame" {
            let fid = text(v, "FID");
            let name = if event == "LoadGame" {
                text(v, "Commander")
            } else {
                text(v, "Name")
            };
            if !fid.is_empty() || !name.is_empty() {
                let mode = self.mode.key();
                let identity = if fid.is_empty() { name.clone() } else { fid };
                let same_commander = self
                    .active
                    .clone()
                    .filter(|_| !self.awaiting_login)
                    .filter(|k| self.commanders.get(k).is_some_and(|c| c.name == name));
                let key = if let (true, Some(active)) = (fid_is_missing(v), same_commander) {
                    active
                } else {
                    format!("{identity}:{mode}")
                };
                self.active = Some(key.clone());
                self.awaiting_login = false;
                let c = self
                    .commanders
                    .entry(key.clone())
                    .or_insert_with(|| Commander::new(key, name.clone(), self.mode));
                if !name.is_empty() {
                    c.name = name;
                }
                c.mode = self.mode;
            }
        }
        if self.awaiting_login {
            return;
        }
        let Some(key) = self.active.clone() else {
            return;
        };
        let Some(c) = self.commanders.get_mut(&key) else {
            self.active = None;
            return;
        };
        let evidence = Evidence::journal(source, &timestamp, historical, &now.to_rfc3339());
        crate::carrier::apply(&mut c.carrier, v);
        crate::explorer::apply(c, v, &evidence);
        c.last_event = Some(timestamp.clone());
        c.evidence = Some(evidence.clone());
        if matches!(
            event.as_str(),
            "LoadGame" | "Location" | "FSDJump" | "CarrierJump"
        ) {
            c.companion.material_collections.take();
        }
        match event.as_str() {
            "LoadGame" => {
                leave_station(c);
                // The docked state is unknown until the game reports it.
                c.system_mut().docked = None;
                c.companion.status.take();
                c.companion.surface_session = Some(crate::companion::SurfaceSession {
                    timestamp: timestamp.clone(),
                });
                c.signals.clear();
                c.pending_signals.clear();
                c.signal_scan = None;
                c.signal_flight = None;
                c.credits = v["Credits"].as_i64();
                if v["ShipID"].is_number() {
                    c.current_ship = id(v, "ShipID");
                }
                if let (true, Some(ship_key)) = (v["Ship"].is_string(), id(v, "ShipID")) {
                    let row = c.ships.entry(ship_key).or_default();
                    row.ship = v["Ship"].as_str().map(str::to_owned);
                    row.ship_id = v["ShipID"].as_u64();
                    row.ship_name = v["ShipName"].as_str().map(str::to_owned);
                    row.evidence = Some(evidence.clone());
                }
            }
            "Location" | "FSDJump" | "CarrierJump" => {
                if event == "CarrierJump" {
                    let mut row = v.clone();
                    row["evidence"] = json!(evidence);
                    c.companion.carrier_jump = typed(row, "CarrierJump");
                }
                if !text(v, "StarSystem").is_empty() {
                    rotate_console_art(c, "system", text(v, "StarSystem").to_lowercase());
                }
                // The game can emit discovery records before its Location record.
                // Preserve this session's matching records; real jumps clear the old visit.
                let (at_address, at_system) =
                    (v["SystemAddress"].as_u64(), v["StarSystem"].as_str());
                let here = |row: &crate::signals::Signal| {
                    same_location(
                        row.system_address,
                        row.system.as_deref(),
                        at_address,
                        at_system,
                    )
                };
                if event == "Location" {
                    c.signals.retain(|_, row| here(row));
                } else {
                    c.signals.clear();
                }
                for (key, row) in std::mem::take(&mut c.pending_signals) {
                    if here(&row) {
                        c.signals.insert(key, row);
                    }
                }
                for row in c.signals.values_mut() {
                    row.system = at_system.map(str::to_owned);
                }
                c.signal_scan = None;
                c.signal_flight = None;
                let mut system = crate::current_system::CurrentSystem::from_record(v);
                system.evidence = Some(evidence.clone());
                c.system = Some(system);
                if v["StationName"].is_string() {
                    let station = &mut c.system_mut().station;
                    station.station_services_name = v["StationName"].as_str().map(str::to_owned);
                    station.station_evidence = Some(evidence.clone());
                }
                if (v["Docked"] == true || v["OnFoot"] == true) && v["StationName"].is_string() {
                    observe_station(c, v, &evidence, v["Docked"] == true);
                } else {
                    c.companion.station_location.take();
                }
                if let Some(known) = crate::current_system::KnownSystem::from_arrival(v, &evidence)
                {
                    c.known_systems.insert(known.name.clone(), known);
                }
                if let Some(ship_key) = &c.current_ship {
                    if let Some(s) = c.ships.get_mut(ship_key) {
                        s.star_system = v["StarSystem"].as_str().map(str::to_owned);
                        s.fuel_reading_after = v["timestamp"].as_str().map(str::to_owned);
                    }
                }
            }
            "FuelScoop" | "RefuelAll" | "RefuelPartial" => {
                if let Some(ship) = c.current_ship.as_ref().and_then(|s| c.ships.get_mut(s)) {
                    ship.fuel_reading_after = v["timestamp"].as_str().map(str::to_owned);
                }
            }
            "Docked" => {
                // Taxi travel may deliver Docked before a complete system record.
                if v["StarSystem"].is_string() && v["StarSystem"].as_str() != c.system_name() {
                    rotate_console_art(c, "system", text(v, "StarSystem").to_lowercase());
                    c.system = Some(crate::current_system::CurrentSystem {
                        star_system: v["StarSystem"].as_str().map(str::to_owned),
                        system_address: v["SystemAddress"].as_u64(),
                        evidence: Some(evidence.clone()),
                        ..Default::default()
                    });
                    c.signals.clear();
                }
                observe_station(c, v, &evidence, true);
            }
            "Undocked" => {
                leave_station(c);
            }
            "Disembark" => {
                if v["StationName"].is_string() && (v["OnStation"] == true || v["OnPlanet"] == true)
                {
                    // The merge overlays this event's fields on the stored record, so it works on the JSON.
                    let old = c
                        .companion
                        .station_location
                        .as_ref()
                        .map_or(Value::Null, |s| json!(s));
                    let same = old["StationName"] == v["StationName"]
                        && (v["MarketID"].is_null() || old["MarketID"] == v["MarketID"]);
                    let mut location = if same { old } else { json!({}) };
                    if let (Some(target), Some(source)) = (location.as_object_mut(), v.as_object())
                    {
                        target.extend(source.clone());
                    }
                    location["OnFoot"] = json!(true);
                    observe_station(c, &location, &evidence, false);
                } else {
                    leave_station(c);
                }
            }
            "Embark" => {
                if v["OnStation"] == true {
                    if let Some(mut location) =
                        c.companion.station_location.as_ref().map(|s| json!(s))
                    {
                        if v["MarketID"].is_null() || location["MarketID"] == v["MarketID"] {
                            location["OnFoot"] = json!(false);
                            observe_station(c, &location, &evidence, true);
                        } else {
                            leave_station(c);
                        }
                    }
                } else {
                    leave_station(c);
                }
            }
            "ApproachSettlement" => {
                let mut nearby = v.clone();
                nearby["evidence"] = json!(evidence);
                c.companion.nearby_settlement = typed(nearby, "ApproachSettlement");
            }
            "Materials" => {
                let categories: Vec<_> = ["Raw", "Manufactured", "Encoded"]
                    .into_iter()
                    .filter(|k| v[*k].is_array())
                    .collect();
                c.companion.materials_snapshot = Some(crate::companion::MaterialsSnapshot {
                    timestamp: timestamp.clone(),
                    categories: categories.iter().map(|c| (*c).to_owned()).collect(),
                });
                c.materials.clear();
                c.warnings.retain(|x| !x.starts_with("Material changes"));
                for category in ["Raw", "Manufactured", "Encoded"] {
                    for row in rows(v, category) {
                        let name = text(&row, "Name");
                        c.materials.insert(
                            name.to_lowercase(),
                            Material {
                                display_name: Some(label(&row, "Name")),
                                name,
                                category: category.into(),
                                count: number(&row, "Count").max(0).unsigned_abs(),
                                evidence: Some(evidence.clone()),
                            },
                        );
                    }
                }
            }
            "MaterialCollected" | "MaterialDiscarded" => {
                material_delta(
                    c,
                    &text(v, "Name"),
                    &text(v, "Category"),
                    number(v, "Count") * if event == "MaterialCollected" { 1 } else { -1 },
                    &evidence,
                );
                // A bounded pickup feed survives batched watcher snapshots. History,
                // trades and inventory snapshots must never become collection alerts.
                if !historical
                    && event == "MaterialCollected"
                    && number(v, "Count") > 0
                    && !text(v, "Name").is_empty()
                {
                    let mut pickups = c.companion.material_collections.take().unwrap_or_default();
                    pickups.push(crate::companion::MaterialPickup {
                        id: format!("{source}:{}", self.events_processed),
                        name: text(v, "Name"),
                        category: text(v, "Category"),
                        collected: number(v, "Count"),
                        evidence: evidence.clone(),
                    });
                    if pickups.len() > 8 {
                        pickups.drain(..pickups.len() - 8);
                    }
                    c.companion.material_collections = Some(pickups);
                }
            }
            "MaterialTrade" => {
                for (k, sign) in [("Paid", -1), ("Received", 1)] {
                    let r = &v[k];
                    material_delta(
                        c,
                        &text(r, "Material"),
                        &text(r, "Category"),
                        number(r, "Quantity") * sign,
                        &evidence,
                    );
                }
            }
            "EngineerCraft" | "Synthesis" | "TechnologyBroker" => {
                for row in rows(
                    v,
                    if event == "EngineerCraft" {
                        "Ingredients"
                    } else {
                        "Materials"
                    },
                ) {
                    material_delta(
                        c,
                        &text(&row, "Name"),
                        &text(&row, "Category"),
                        -number(&row, "Count"),
                        &evidence,
                    );
                }
                if event == "EngineerCraft" {
                    if let (Some(ship_id), Some(slot)) =
                        (c.current_ship.as_ref(), v["Slot"].as_str())
                    {
                        let mut row = v.clone();
                        row["frameshift_ship_id"] = json!(ship_id);
                        row["evidence"] = json!(evidence);
                        c.companion
                            .keyed
                            .insert(format!("EngineerCraft:{ship_id}:{slot}"), row);
                    }
                    if let Some(ship) = c.current_ship.as_ref().and_then(|s| c.ships.get_mut(s)) {
                        ship.invalidate_engineered_readings(v);
                    }
                }
            }
            "Loadout" => {
                if let Some(key) = id(v, "ShipID") {
                    c.current_ship = Some(key.clone());
                    c.assets = v["ShipValue"].as_i64();
                    if let Some(mut ship) = crate::ships::Ship::from_record(v) {
                        ship.star_system = c.system_name().map(str::to_owned);
                        ship.loadout_status = Some(
                            if historical {
                                "Cached journal loadout"
                            } else {
                                "Verified at event time"
                            }
                            .into(),
                        );
                        ship.evidence = Some(evidence.clone());
                        c.ships.insert(key, ship);
                    }
                }
            }
            "ShipyardSwap" | "ShipyardNew" => {
                if let Some(ship_key) = id(v, "ShipID") {
                    c.current_ship = Some(ship_key.clone());
                    if v["ShipType"].is_string() {
                        let ship = c.ships.entry(ship_key).or_default();
                        ship.ship = v["ShipType"].as_str().map(str::to_owned);
                        ship.ship_id = v["ShipID"].as_u64();
                        ship.evidence = Some(evidence.clone());
                    }
                }
            }
            "ShipyardSell" => {
                if let Some(key) = id(v, "SellShipID") {
                    c.ships.remove(&key);
                }
            }
            "StoredShips" => {
                let owned = rows(v, "ShipsHere")
                    .into_iter()
                    .chain(rows(v, "ShipsRemote"))
                    .filter_map(|s| id(&s, "ShipID"))
                    .collect::<Vec<_>>();
                c.ships
                    .retain(|key, _| owned.contains(key) || c.current_ship.as_ref() == Some(key));
                for field in ["ShipsHere", "ShipsRemote"] {
                    for row in rows(v, field) {
                        let Some(key) = id(&row, "ShipID") else {
                            continue;
                        };
                        let Some(mut ship) = crate::ships::Ship::from_record(&row) else {
                            continue;
                        };
                        if field == "ShipsHere" {
                            ship.star_system = c.system_name().map(str::to_owned);
                        }
                        ship.ship = ship.ship_type.clone();
                        ship.modules = c.ships.get(&key).and_then(|old| old.modules.clone());
                        ship.loadout_status = Some("Stored ship; cached or unknown loadout".into());
                        ship.evidence = Some(evidence.clone());
                        c.ships.insert(key, ship);
                    }
                }
            }
            "ModuleBuy" | "ModuleSell" | "ModuleStore" | "ModuleRetrieve" | "MassModuleStore"
            | "ModuleSwap" => {
                if let Some(ship) = c.current_ship.as_ref().and_then(|s| c.ships.get_mut(s)) {
                    ship.loadout_stale_stats = None;
                    ship.loadout_status = Some("Changed since last Loadout; cached".into());
                }
            }
            "StoredModules" => {
                c.stored_modules = rows(v, "Items")
                    .into_iter()
                    .filter_map(|row| {
                        serde_json::from_value::<crate::inventory::StoredModule>(row)
                            .map_err(|e| tracing::warn!(error = %e, "Stored module with an unexpected shape was ignored"))
                            .ok()
                    })
                    .map(|mut module| {
                        module.evidence = Some(evidence.clone());
                        module
                    })
                    .collect();
            }
            "EngineerProgress" => {
                let engineers = if v["Engineers"].is_array() {
                    rows(v, "Engineers")
                } else {
                    vec![v.clone()]
                };
                for row in engineers {
                    let Some(key) = id(&row, "EngineerID") else {
                        continue;
                    };
                    // Rank-only updates omit Progress. Retain the last explicit access state.
                    let mut merged = match c.engineers.get(&key) {
                        Some(old) => serde_json::to_value(old)
                            .ok()
                            .and_then(|v| v.as_object().cloned())
                            .unwrap_or_default(),
                        None => Map::new(),
                    };
                    for (field, value) in row.as_object().into_iter().flatten() {
                        merged.insert(field.clone(), value.clone());
                    }
                    let Ok(mut engineer) =
                        serde_json::from_value::<Engineer>(Value::Object(merged))
                    else {
                        tracing::warn!(
                            source,
                            "Engineer record with an unexpected shape was ignored"
                        );
                        continue;
                    };
                    engineer.evidence = Some(evidence.clone());
                    c.engineers.insert(key, engineer);
                }
            }
            "EngineerContribution" => {
                // TotalQuantity is an absolute game counter, not an additive history delta.
                if v["TotalQuantity"].as_u64().is_some() {
                    let key = format!(
                        "EngineerContribution:{}:{}:{}:{}:{}",
                        key_part(v, "EngineerID"),
                        text(v, "Type"),
                        text(v, "Commodity").to_lowercase(),
                        text(v, "Material").to_lowercase(),
                        text(v, "Faction").to_lowercase()
                    );
                    let mut row = v.clone();
                    row["evidence"] = json!(evidence);
                    c.companion.keyed.insert(key, row);
                }
            }
            "Statistics" => {
                let mut row = v.clone();
                row["evidence"] = json!(evidence);
                c.companion.statistics = typed(row, "Statistics");
            }
            "MissionAccepted" => {
                if let (Some(key), Some(mut mission)) =
                    (id(v, "MissionID"), Mission::from_record(v))
                {
                    mission.status = Some(MissionStatus::Active);
                    mission.evidence = Some(evidence.clone());
                    c.missions.insert(key, mission);
                }
            }
            "Missions" => {
                let active = rows(v, "Active");
                for (mid, mission) in &mut c.missions {
                    if mission.is_active()
                        && !active
                            .iter()
                            .any(|r| id(r, "MissionID").as_ref() == Some(mid))
                    {
                        mission.status = Some(MissionStatus::NotInLatestSnapshot);
                    }
                }
                for row in active {
                    let Some(key) = id(&row, "MissionID") else {
                        continue;
                    };
                    // The snapshot row updates the fields it carries and keeps the rest of what was recorded.
                    let mut merged = match c.missions.get(&key) {
                        Some(old) => serde_json::to_value(old)
                            .ok()
                            .and_then(|v| v.as_object().cloned())
                            .unwrap_or_default(),
                        None => serde_json::Map::new(),
                    };
                    for (k, val) in row.as_object().into_iter().flatten() {
                        merged.insert(k.clone(), val.clone());
                    }
                    let Some(mut mission) = Mission::from_record(&Value::Object(merged)) else {
                        continue;
                    };
                    mission.status = Some(MissionStatus::Active);
                    mission.evidence = Some(evidence.clone());
                    if let Some(expires) = row["Expires"].as_i64() {
                        if let Ok(t) = DateTime::parse_from_rfc3339(&timestamp) {
                            mission.expiry = Some((t + Duration::seconds(expires)).to_rfc3339());
                        }
                    }
                    c.missions.insert(key, mission);
                }
            }
            "MissionCompleted" | "MissionFailed" | "MissionAbandoned" | "MissionRedirected"
            | "CargoDepot" => {
                if let Some(key) = id(v, "MissionID") {
                    let mission = c.missions.entry(key).or_insert_with(|| Mission {
                        mission_id: v["MissionID"].as_u64(),
                        ..Default::default()
                    });
                    mission.last_progress = typed(v.clone(), "Mission progress");
                    mission.evidence = Some(evidence.clone());
                    match event.as_str() {
                        "MissionRedirected" => {
                            mission.destination_system =
                                v["NewDestinationSystem"].as_str().map(str::to_owned);
                            mission.destination_station =
                                v["NewDestinationStation"].as_str().map(str::to_owned);
                        }
                        "MissionCompleted" => mission.status = Some(MissionStatus::Completed),
                        "MissionFailed" => mission.status = Some(MissionStatus::Failed),
                        "MissionAbandoned" => mission.status = Some(MissionStatus::Abandoned),
                        _ => {}
                    }
                }
                if event == "MissionCompleted" {
                    for m in rows(v, "MaterialsReward") {
                        material_delta(
                            c,
                            &text(&m, "Name"),
                            &text(&m, "Category"),
                            number(&m, "Count"),
                            &evidence,
                        );
                    }
                }
            }
            "SupercruiseEntry" | "SupercruiseExit" => {
                if same_location(
                    v["SystemAddress"].as_u64(),
                    v["StarSystem"].as_str(),
                    c.system_address().map(|a| a.0),
                    c.system_name(),
                ) {
                    let mut row = v.clone();
                    row["system"] = json!(c.system_name());
                    row["in_supercruise"] = json!(event == "SupercruiseEntry");
                    row["evidence"] = json!(evidence);
                    if let Some(flight) = typed(row, "Supercruise record") {
                        c.signal_flight = Some(flight);
                    }
                }
            }
            "NavBeaconScan" => {
                let mut row = v.clone();
                row["system"] = json!(c.system_name());
                row["evidence"] = json!(evidence);
                if let Some(scan) = typed(row, "NavBeaconScan") {
                    c.signal_scan = Some(scan);
                }
            }
            "FSSSignalDiscovered" => {
                // Preserve every reported signal, including named stations and carriers.
                // Buffer discoveries for another address until Location/FSDJump resolves it.
                {
                    let mut row = v.clone();
                    row["system"] = json!(c.system_name());
                    let mut ev = evidence.clone();
                    if let (Ok(t), Some(seconds)) = (
                        DateTime::parse_from_rfc3339(&timestamp),
                        v["TimeRemaining"]
                            .as_f64()
                            .filter(|s| s.is_finite() && *s >= 0.0 && *s <= 31_536_000.0),
                    ) {
                        ev.expires_at = Some(
                            (t + Duration::milliseconds((seconds * 1000.0) as i64)).to_rfc3339(),
                        );
                    }
                    row["evidence"] = json!(ev);
                    // Named stations/carriers are refreshed. Other observations have
                    // no stable journal ID, so retain them independently.
                    let named_object = v["IsStation"].as_bool() == Some(true)
                        || matches!(text(v, "SignalType").as_str(), "FleetCarrier" | "Station");
                    let key = if named_object && !text(v, "SignalName").is_empty() {
                        format!(
                            "object:{}:{}:{}",
                            key_part(v, "SystemAddress"),
                            text(v, "SignalType"),
                            text(v, "SignalName")
                        )
                    } else {
                        format!("{source}:{timestamp}:{}", text(v, "SignalName"))
                    };
                    if let Some(mut signal) = typed::<crate::signals::Signal>(row, "Signal") {
                        if same_location(
                            signal.system_address,
                            signal.system.as_deref(),
                            c.system_address().map(|a| a.0),
                            c.system_name(),
                        ) {
                            c.signals.insert(key, signal);
                        } else {
                            signal.system = None;
                            c.pending_signals.insert(key, signal);
                        }
                    }
                }
            }
            "Scan" => {
                if v["Materials"].is_array()
                    || v.get("Landable").is_some()
                    || v["Rings"].is_array()
                    || v.get("ReserveLevel").is_some()
                {
                    let body = text(v, "BodyName");
                    if !body.is_empty() {
                        let row = body_for_event(c, v, &body);
                        set(&mut row.materials, field(v, "Materials"));
                        set(&mut row.landable, field(v, "Landable"));
                        set(&mut row.surface_gravity, field(v, "SurfaceGravity"));
                        set(&mut row.volcanism, field(v, "Volcanism"));
                        set(&mut row.rings, field(v, "Rings"));
                        set(&mut row.reserve_level, field(v, "ReserveLevel"));
                        if v["Rings"].is_array() || v.get("ReserveLevel").is_some() {
                            row.ring_evidence = Some(evidence.clone());
                        }
                        if v["Materials"].is_array() {
                            row.composition_evidence = Some(evidence.clone());
                        }
                        row.body_evidence = Some(evidence.clone());
                    }
                }
            }
            "SAASignalsFound" => {
                let body = text(v, "BodyName");
                if is_ring(&body) {
                    for signal in rows(v, "Signals") {
                        let kind = text(&signal, "Type");
                        if kind.starts_with('$') {
                            continue;
                        }
                        let hotspot = crate::signals::Hotspot {
                            system: c.system_name().map(str::to_owned),
                            system_address: v["SystemAddress"].as_u64(),
                            body: body.clone(),
                            kind: label(&signal, "Type"),
                            count: signal["Count"].as_u64(),
                            evidence: evidence.clone(),
                        };
                        c.hotspots.insert(
                            body_key(SystemAddress::of(v), format!("{body}:{kind}")),
                            hotspot,
                        );
                    }
                } else if !body.is_empty() {
                    let row = body_for_event(c, v, &body);
                    set(&mut row.signals, field(v, "Signals"));
                    row.signal_evidence = Some(evidence.clone());
                }
            }
            "Cargo" => {
                if v["Inventory"].is_array() && v["Vessel"].as_str().is_none_or(|s| s == "Ship") {
                    let mut row = v.clone();
                    row["evidence"] = json!(evidence);
                    row["frameshift_ship_id"] = json!(c.current_ship);
                    match serde_json::from_value(row) {
                        Ok(cargo) => c.cargo = Some(cargo),
                        Err(e) => {
                            tracing::warn!(error = %e, source, "Cargo record with an unexpected shape was ignored")
                        }
                    }
                    if let Some(ledger) = c.companion.cargo_costs.as_mut() {
                        for (name, basis) in ledger {
                            let count = v["Inventory"]
                                .as_array()
                                .into_iter()
                                .flatten()
                                .find(|r| text(r, "Name").eq_ignore_ascii_case(name))
                                .and_then(|r| r["Count"].as_u64())
                                .unwrap_or(0);
                            if basis.quantity != Some(count) {
                                basis.cost = None;
                                basis.quantity = Some(count);
                            }
                        }
                    }
                }
            }
            "MarketBuy" | "MarketSell" | "CollectCargo" | "EjectCargo" | "MiningRefined" => {
                let name = text(v, "Type").to_lowercase();
                if !name.is_empty() {
                    let count =
                        v["Count"]
                            .as_u64()
                            .unwrap_or(if event == "MiningRefined" { 1 } else { 0 });
                    let owned = c
                        .cargo
                        .as_ref()
                        .filter(|cargo| cargo.frameshift_ship_id == c.current_ship)
                        .map(|cargo| cargo.units(&name).unwrap_or(0));
                    let ledger = c.companion.cargo_costs.get_or_insert_with(Default::default);
                    let basis = ledger
                        .get(&name)
                        .filter(|b| b.ship == c.current_ship)
                        .cloned()
                        .unwrap_or_default();
                    let previous = basis.quantity.or(owned);
                    let remove = event == "MarketSell" || event == "EjectCargo";
                    let quantity = previous.map(|n| {
                        if remove {
                            n.saturating_sub(count)
                        } else {
                            n.saturating_add(count)
                        }
                    });
                    let cost = if event == "MarketBuy" && previous == Some(0) {
                        v["TotalCost"].as_f64()
                    } else if event == "MarketBuy" && basis.quantity == previous {
                        basis.cost.zip(v["TotalCost"].as_f64()).map(|(a, b)| a + b)
                    } else if let (true, Some(before), Some(after)) =
                        (remove, previous.filter(|n| *n >= count && *n > 0), quantity)
                    {
                        basis.cost.map(|n| n * after as f64 / before as f64)
                    } else {
                        None
                    };
                    ledger.insert(
                        name.clone(),
                        crate::companion::CargoCost {
                            quantity,
                            cost,
                            timestamp: timestamp.clone(),
                            ship: c.current_ship.clone(),
                        },
                    );
                    if let Some(cargo) = c.cargo.as_mut() {
                        if let Some(row) = cargo
                            .inventory
                            .iter_mut()
                            .find(|r| r.name.eq_ignore_ascii_case(&name))
                        {
                            if let Some(n) = quantity {
                                row.count = n;
                            }
                        } else if !remove {
                            cargo.inventory.push(CargoItem {
                                name: name.clone(),
                                name_localised: None,
                                count,
                                stolen: None,
                                mission_id: None,
                            });
                        }
                        cargo.timestamp = Some(timestamp.clone());
                        cargo.evidence = evidence.clone();
                    }
                }
            }
            "Backpack" | "BackpackMaterials" | "Resupply" => {
                let snapshot = (v["Items"].is_array() || v["Components"].is_array())
                    .then(|| crate::inventory::Inventory::from_record(v))
                    .flatten();
                if let Some(mut backpack) = snapshot {
                    backpack.evidence = Some(evidence.clone());
                    c.backpack = Some(backpack);
                    c.warnings.retain(|w| {
                        !w.starts_with("Backpack changes")
                            && !w.starts_with("Backpack delta")
                            && !w.starts_with("Unknown backpack")
                    });
                }
            }
            "BackpackChange" => backpack_changes(c, v, &evidence),
            "ShipLocker" => {
                if ["Items", "Components", "Consumables", "Data"]
                    .iter()
                    .all(|k| v[k].is_array())
                {
                    if let Some(mut locker) = crate::inventory::Inventory::from_record(v) {
                        locker.evidence = Some(evidence.clone());
                        c.companion.ship_locker = Some(locker);
                    }
                } else if let Some(old) = c.companion.ship_locker.as_mut() {
                    // An empty ShipLocker event announces a newer ShipLocker.json; until it is read, the stored one is
                    // only cached.
                    old.pending_refresh_at = Some(timestamp.clone());
                    if let Some(evidence) = old.evidence.as_mut() {
                        evidence.classification = Classification::Cached;
                    }
                }
            }
            "Rank" | "Promotion" | "Progress" => {
                c.ranks
                    .get_or_insert_with(Default::default)
                    .record(&event, v);
            }
            "Powerplay" | "PowerplayJoin" | "PowerplayDefect" | "PowerplayLeave" => {
                let mut row = v.clone();
                if event == "PowerplayLeave" {
                    row["Power"] = Value::Null;
                }
                if event == "PowerplayDefect" {
                    row["Power"] = v["ToPower"].clone();
                }
                row["evidence"] = json!(evidence);
                c.companion.powerplay = typed(row, "Powerplay");
            }
            "SquadronStartup" | "SquadronCreated" | "JoinedSquadron" | "LeftSquadron"
            | "KickedFromSquadron" | "DisbandedSquadron" => {
                let mut row = v.clone();
                if ["LeftSquadron", "KickedFromSquadron", "DisbandedSquadron"]
                    .contains(&event.as_str())
                {
                    row["SquadronName"] = Value::Null;
                }
                row["evidence"] = json!(evidence);
                c.companion.squadron = typed(row, "Squadron");
            }
            "FSSDiscoveryScan" => {
                if let Some(address) = SystemAddress::of(v).or_else(|| c.system_address()) {
                    let mut row = v.clone();
                    row["evidence"] = json!(evidence);
                    if let Some(row) = typed(row, "FSSDiscoveryScan") {
                        c.companion
                            .system_survey
                            .get_or_insert_with(Default::default)
                            .insert(address.to_string(), row);
                    }
                }
            }
            "Reputation" => {
                c.reputation = Some(crate::profile::Reputation::from_record(v));
            }
            "Status" => {
                let mut status = v.clone();
                status["frameshift_ship_id"] = json!(c.current_ship);
                status["frameshift_commander_id"] = json!(key);
                status["frameshift_system"] = json!(c.system_name());
                status["frameshift_system_address"] =
                    json!(c.system_address().map(|a| a.to_string()));
                status["frameshift_available"] = json!(true);
                c.companion.status = typed(status, "Status");
            }
            "Market" | "Outfitting" | "Shipyard" | "ModuleInfo" | "CarrierStats"
            | "CarrierTradeOrder" | "CarrierBuy"
                if event != "Market" || v["Items"].is_array() =>
            {
                let mut row = v.clone();
                row["evidence"] = json!(evidence);
                if event == "Market" {
                    c.companion.market = typed(row, "Market");
                } else if let Some(slot) = c.companion.latest_mut(&event) {
                    *slot = typed(row, "Station record");
                }
            }
            _ => {}
        }
        crate::powerplay::apply(c, v, &evidence);
        crate::operations::apply(c, v, source, historical, now.timestamp_millis());
        crate::navigation::apply(c, v, source, historical);
        // Absolute journal balances reconcile the running ledger, including zero.
        if event == "CarrierBankTransfer" {
            if let Some(balance) = v["PlayerBalance"].as_i64().filter(|n| *n >= 0) {
                c.credits = Some(balance);
            }
        } else if let Some(credits) = c.credits.as_mut() {
            *credits = credits.saturating_add(credit_delta(&event, v));
        }
    }
}

// Field mappings validated against the Frontier journal manual and EDMC's
// monitor.py. Costs/receipts apply only once; fine assessments are not payments.
fn credit_delta(event: &str, v: &Value) -> i64 {
    let amount = |field: &str| v[field].as_i64().filter(|n| *n >= 0).unwrap_or(0);
    match event {
        "MissionCompleted" | "CommunityGoalReward" => amount("Reward"),
        "MarketBuy" | "BuyDrones" => -amount("TotalCost"),
        "MarketSell" | "SellDrones" => amount("TotalSale"),
        "BuyMicroResources" | "BuySuit" | "BuyWeapon" | "CarrierBuy" => -amount("Price"),
        "SellMicroResources" | "SellSuit" | "SellWeapon" => amount("Price"),
        "ModuleBuy" => amount("SellPrice").saturating_sub(amount("BuyPrice")),
        "ModuleSell" | "ModuleSellRemote" => amount("SellPrice"),
        "ShipyardBuy" => amount("SellPrice").saturating_sub(amount("ShipPrice")),
        "ShipyardSell" | "SellShipOnRebuy" => amount("ShipPrice"),
        "ShipyardTransfer" => -amount("TransferPrice"),
        "FetchRemoteModule" => -amount("TransferCost"),
        "PayFines" | "PayBounties" | "PayLegacyFines" | "NPCcrewPaidWage" | "NPCCrewPaidWage" => {
            -amount("Amount")
        }
        "RedeemVoucher" | "PowerplaySalary" => amount("Amount"),
        "SellExplorationData" | "MultiSellExplorationData" => amount("TotalEarnings"),
        "SellOrganicData" => rows(v, "BioData").iter().fold(0i64, |total, row| {
            total
                .saturating_add(number(row, "Value"))
                .saturating_add(number(row, "Bonus"))
        }),
        "BookDropship" | "BookTaxi" => -amount("Cost"),
        "CancelDropship" | "CancelTaxi" => amount("Refund"),
        "UpgradeSuit" | "UpgradeWeapon" | "Repair" | "RepairAll" | "RefuelAll"
        | "RefuelPartial" | "RestockVehicle" | "BuyAmmo" | "ModuleTransfer" | "ModuleRetrieve"
        | "ModuleStore" | "BuyExplorationData" | "BuyTradeData" | "CrewHire"
        | "PowerplayFastTrack" | "Resurrect" => -amount("Cost"),
        _ => 0,
    }
}

#[cfg(test)]
mod tests {
    /// Applies a journal folder's events in order (read-only) and records one Commander field every time it changes,
    /// for comparing two versions of a projection through all of its updates. Run with FRAMESHIFT_JOURNAL_DIR=<folder>
    /// FRAMESHIFT_TRACE_FIELD=<field, e.g. cargo> FRAMESHIFT_STATE_TRACE=<file>.
    #[test]
    #[ignore = "manual before/after comparison"]
    fn journal_field_trace() {
        let dir = std::env::var("FRAMESHIFT_JOURNAL_DIR").expect("FRAMESHIFT_JOURNAL_DIR");
        let field = std::env::var("FRAMESHIFT_TRACE_FIELD").expect("FRAMESHIFT_TRACE_FIELD");
        let at = chrono::DateTime::parse_from_rfc3339("2026-11-30T12:00:00Z")
            .unwrap()
            .with_timezone(&chrono::Utc);
        let mut files: Vec<_> = std::fs::read_dir(&dir)
            .unwrap()
            .filter_map(|e| e.ok().map(|e| e.path()))
            .filter(|p| {
                p.file_name()
                    .and_then(|n| n.to_str())
                    .is_some_and(|n| n.starts_with("Journal."))
            })
            .collect();
        files.sort();
        let mut state = GalaxyState::default();
        let mut trace = Vec::new();
        let mut last = Value::Null;
        // Surface bodies are traced body by body: only bodies whose allocation changed are serialised.
        let mut bodies_before = Shared::default();
        let mut bodies_last = BTreeMap::<String, Value>::new();
        let mut companion_last = serde_json::Map::new();
        let mut explorer_before = crate::explorer::ExplorerState::default();
        let mut explorer_entries: BTreeMap<String, Value> = BTreeMap::new();
        let mut explorer_fields = Value::Null;
        for file in files {
            let text = std::fs::read_to_string(&file).unwrap_or_default();
            for (line, event) in text.lines().enumerate() {
                let Ok(event) = serde_json::from_str::<Value>(event) else {
                    continue;
                };
                state.apply_at(&event, &format!("trace:{line}"), true, at);
                let Some(c) = state
                    .active
                    .as_ref()
                    .and_then(|id| state.commanders.get(id))
                else {
                    continue;
                };
                if field == "surface_bodies" {
                    let now = &c.surface_bodies;
                    if !Shared::same(now, &bodies_before) {
                        for (key, body) in now.iter() {
                            if bodies_before
                                .get(key)
                                .is_none_or(|b| !Shared::same(b, body))
                            {
                                let value = serde_json::to_value(&**body).unwrap();
                                if bodies_last.get(key) != Some(&value) {
                                    trace.push(json!({"event":event["event"],"timestamp":event["timestamp"],"key":key,"value":value}));
                                    bodies_last.insert(key.clone(), value);
                                }
                            }
                        }
                        for key in bodies_before.keys().filter(|k| !now.contains_key(*k)) {
                            trace.push(json!({"event":event["event"],"timestamp":event["timestamp"],"key":key,"removed":true}));
                            bodies_last.remove(key);
                        }
                        bodies_before = now.clone();
                    }
                    continue;
                }
                if field == "explorer" {
                    // Map entries are traced one by one, only for maps that changed; the newest observation once.
                    let e = &c.explorer;
                    let maps: [(&str, Value, bool); 3] = [
                        (
                            "systems",
                            serde_json::to_value(&*e.systems).unwrap(),
                            Shared::same(&e.systems, &explorer_before.systems),
                        ),
                        (
                            "organics",
                            serde_json::to_value(&*e.organics).unwrap_or_default(),
                            Shared::same(&e.organics, &explorer_before.organics),
                        ),
                        (
                            "sales",
                            serde_json::to_value(&*e.sales).unwrap_or_default(),
                            Shared::same(&e.sales, &explorer_before.sales),
                        ),
                    ];
                    for (map, value, same) in maps {
                        if same {
                            continue;
                        }
                        let entries = value.as_object().cloned().unwrap_or_default();
                        for (key, entry) in &entries {
                            let id = format!("{map}/{key}");
                            if explorer_entries.get(&id) != Some(entry) {
                                trace.push(json!({"event":event["event"],"timestamp":event["timestamp"],"key":id,"value":entry}));
                                explorer_entries.insert(id, entry.clone());
                            }
                        }
                        let prefix = format!("{map}/");
                        let gone: Vec<String> = explorer_entries
                            .keys()
                            .filter(|k| {
                                k.starts_with(&prefix) && !entries.contains_key(&k[prefix.len()..])
                            })
                            .cloned()
                            .collect();
                        for id in gone {
                            trace.push(json!({"event":event["event"],"timestamp":event["timestamp"],"key":id,"removed":true}));
                            explorer_entries.remove(&id);
                        }
                    }
                    let fields = json!({"route":e.route,"route_updated":e.route_updated,"active_sample":e.active_sample,
                        "revision":e.revision,"latest_id":e.latest_id,"current_system":e.current_system,
                        "last_death":e.last_death,"recent_len":e.recent.len()});
                    if fields != explorer_fields {
                        trace.push(json!({"event":event["event"],"timestamp":event["timestamp"],"key":"fields","value":fields}));
                        explorer_fields = fields;
                    }
                    if e.latest_id != explorer_before.latest_id {
                        trace.push(json!({"event":event["event"],"timestamp":event["timestamp"],"key":"observation","value":e.recent.last()}));
                    }
                    explorer_before = e.clone();
                    continue;
                }
                if field == "companion" {
                    // Traced record by record: `SystemSurvey` alone is tens of kilobytes.
                    let now = match serde_json::to_value(&c.companion).unwrap() {
                        Value::Object(map) => map,
                        _ => serde_json::Map::new(),
                    };
                    for (key, value) in &now {
                        if companion_last.get(key) != Some(value) {
                            trace.push(json!({"event":event["event"],"timestamp":event["timestamp"],"key":key,"value":value}));
                        }
                    }
                    for key in companion_last.keys().filter(|k| !now.contains_key(*k)) {
                        trace.push(json!({"event":event["event"],"timestamp":event["timestamp"],"key":key,"removed":true}));
                    }
                    companion_last = now;
                    continue;
                }
                // Only the traced field is serialised; add an arm for each projection being compared.
                let value = match field.as_str() {
                    "cargo" => serde_json::to_value(&c.cargo),
                    "ships" => serde_json::to_value(&c.ships),
                    "missions" => serde_json::to_value(&c.missions),
                    "materials" => serde_json::to_value(&c.materials),
                    "engineers" => serde_json::to_value(&c.engineers),
                    "system" => serde_json::to_value(&c.system),
                    "ranks" => serde_json::to_value(&c.ranks),
                    "reputation" => serde_json::to_value(&c.reputation),
                    "backpack" => serde_json::to_value(&c.backpack),
                    "stored_modules" => serde_json::to_value(&c.stored_modules),
                    "warnings" => serde_json::to_value(&c.warnings),
                    "signals" => serde_json::to_value(&c.signals),
                    "pending_signals" => serde_json::to_value(&c.pending_signals),
                    "signal_scan" => serde_json::to_value(&c.signal_scan),
                    "signal_flight" => serde_json::to_value(&c.signal_flight),
                    "hotspots" => serde_json::to_value(&c.hotspots),
                    "known_systems" => serde_json::to_value(&c.known_systems),
                    "carrier" => serde_json::to_value(&c.carrier),
                    "navigation" => serde_json::to_value(&c.navigation),
                    "operations" => serde_json::to_value(&c.operations).map(|mut v| {
                        // The mining and exobiology parts are typed already and traced by their own harnesses.
                        if let Some(o) = v.as_object_mut() {
                            o.remove("mining_intel");
                            o.remove("exo_hud");
                            o.remove("combat_intel");
                        }
                        v
                    }),
                    "exobiology_view" => Ok(crate::hud_exobiology::view(
                        c,
                        event["timestamp"]
                            .as_str()
                            .and_then(crate::journal_fields::timestamp_ms)
                            .unwrap_or(0),
                        true,
                    )),
                    "opportunity" => Ok(json!(crate::exobiology_intelligence::opportunity(
                        c, &event
                    ))),
                    other => panic!("No trace arm for {other}"),
                }
                .unwrap();
                if value != last {
                    trace.push(json!({"event":event["event"],"timestamp":event["timestamp"],"value":value}));
                    last = value;
                }
            }
        }
        let path = std::env::var("FRAMESHIFT_STATE_TRACE").expect("FRAMESHIFT_STATE_TRACE");
        std::fs::write(path, serde_json::to_string_pretty(&trace).unwrap()).unwrap();
    }
    /// Loads a state saved by another version and writes it back, to check stored data still loads unchanged after a
    /// type change. Run with FRAMESHIFT_STATE_INPUT=<file> FRAMESHIFT_STATE_TRACE=<file>.
    #[test]
    #[ignore = "manual before/after comparison"]
    fn state_round_trip() {
        let input = std::env::var("FRAMESHIFT_STATE_INPUT").expect("FRAMESHIFT_STATE_INPUT");
        let state: GalaxyState =
            serde_json::from_str(&std::fs::read_to_string(input).unwrap()).unwrap();
        let path = std::env::var("FRAMESHIFT_STATE_TRACE").expect("FRAMESHIFT_STATE_TRACE");
        std::fs::write(path, serde_json::to_string_pretty(&state).unwrap()).unwrap();
    }
    /// Imports a journal folder (read-only, through links) with one older file held back, then adds that file so the
    /// state is rebuilt from history, and writes the result. Run with FRAMESHIFT_JOURNAL_DIR=<folder>
    /// FRAMESHIFT_STATE_TRACE=<file>.
    #[cfg(unix)]
    #[test]
    #[ignore = "manual before/after comparison"]
    fn journal_rebuild_state_trace() {
        let dir = std::path::PathBuf::from(
            std::env::var("FRAMESHIFT_JOURNAL_DIR").expect("FRAMESHIFT_JOURNAL_DIR"),
        );
        let mut files: Vec<_> = std::fs::read_dir(&dir)
            .unwrap()
            .filter_map(|e| e.ok().map(|e| e.path()))
            .filter(|p| {
                p.file_name()
                    .and_then(|n| n.to_str())
                    .is_some_and(|n| n.starts_with("Journal."))
            })
            .collect();
        files.sort();
        let late = files.remove(files.len() / 2);
        let links = tempfile::tempdir().unwrap();
        for file in &files {
            std::os::unix::fs::symlink(file, links.path().join(file.file_name().unwrap())).unwrap();
        }
        let mut db = crate::db::Database::memory().unwrap();
        crate::journal::scan(&mut db, links.path(), true).unwrap();
        std::os::unix::fs::symlink(&late, links.path().join(late.file_name().unwrap())).unwrap();
        crate::journal::scan(&mut db, links.path(), true).unwrap();
        let path = std::env::var("FRAMESHIFT_STATE_TRACE").expect("FRAMESHIFT_STATE_TRACE");
        std::fs::write(path, serde_json::to_string_pretty(&db.state).unwrap()).unwrap();
    }
    /// Imports a journal folder (read-only) into an in-memory database and writes the resulting state, for comparing
    /// two versions on real play. Run with FRAMESHIFT_JOURNAL_DIR=<folder> FRAMESHIFT_STATE_TRACE=<file>.
    #[test]
    #[ignore = "manual before/after comparison"]
    fn journal_state_trace() {
        let dir = std::env::var("FRAMESHIFT_JOURNAL_DIR").expect("FRAMESHIFT_JOURNAL_DIR");
        let mut db = crate::db::Database::memory().unwrap();
        crate::journal::scan(&mut db, std::path::Path::new(&dir), true).unwrap();
        let path = std::env::var("FRAMESHIFT_STATE_TRACE").expect("FRAMESHIFT_STATE_TRACE");
        std::fs::write(path, serde_json::to_string_pretty(&db.state).unwrap()).unwrap();
    }
    /// Applies a journal that exercises every system and body key (with and without `SystemAddress`) and writes the
    /// resulting state, for comparing two versions. Run with FRAMESHIFT_KEY_TRACE=<file>.
    #[test]
    #[ignore = "manual before/after comparison"]
    fn system_key_state_trace() {
        let at = chrono::DateTime::parse_from_rfc3339("2026-11-30T12:00:00Z")
            .unwrap()
            .with_timezone(&chrono::Utc);
        let mut events: Vec<Value> = include_str!("../../fixtures/demo.jsonl")
            .lines()
            .filter_map(|l| serde_json::from_str(l).ok())
            .collect();
        let organic = |address: Option<u64>, kind: &str| {
            let mut e = json!({"event":"ScanOrganic","ScanType":kind,"Body":3,"Genus":"$Codex_Ent_Bacterial_Genus_Name;",
                "Species":"$Codex_Ent_Bacterial_01_Name;","Species_Localised":"Bacterium Aurasus","Variant":"$Codex_Ent_Bacterial_01_A_Name;"});
            if let Some(a) = address {
                e["SystemAddress"] = json!(a);
            }
            e
        };
        events.extend([
            json!({"event":"LoadGame","FID":"F-KEYS","Commander":"Keys","ShipID":1,"GameMode":"Solo"}),
            // A legacy journal: no addresses anywhere.
            json!({"event":"Location","StarSystem":"Old Sys","Body":"Old Sys A","BodyID":1,"StarPos":[1.0,2.0,3.0]}),
            json!({"event":"Scan","BodyName":"Old Sys A 1","BodyID":4,"Landable":true,"Materials":[{"Name":"iron","Percent":20.0}],"Radius":1000.0}),
            json!({"event":"SAASignalsFound","BodyName":"Old Sys A 1","BodyID":4,"Signals":[{"Type":"$SAA_SignalType_Biological;","Count":1}]}),
            json!({"event":"FSSDiscoveryScan","BodyCount":5,"SystemName":"Old Sys"}),
            organic(None, "Log"),
            json!({"event":"Status","Flags":2097152,"Latitude":1.0,"Longitude":2.0,"BodyName":"Old Sys A 1"}),
            // Current journals.
            json!({"event":"FSDJump","StarSystem":"Fixture A","SystemAddress":42,"StarPos":[4.0,5.0,6.0],"Body":"Fixture A","BodyID":0,
                "ControllingPower":"Zemina Torval","PowerplayState":"Fortified","Powers":["Zemina Torval"]}),
            json!({"event":"FSSDiscoveryScan","SystemAddress":42,"BodyCount":20}),
            json!({"event":"Scan","SystemAddress":42,"BodyID":3,"BodyName":"Fixture A 3","Landable":true,"Radius":1000000.0,
                "Materials":[{"Name":"carbon","Percent":20.0}],"SurfaceGravity":3.6}),
            json!({"event":"Scan","SystemAddress":42,"BodyID":5,"BodyName":"Fixture A 5 A Ring","ReserveLevel":"Pristine"}),
            json!({"event":"FSSBodySignals","SystemAddress":42,"BodyID":3,"BodyName":"Fixture A 3","Signals":[{"Type":"$SAA_SignalType_Biological;","Count":2}]}),
            json!({"event":"SAASignalsFound","SystemAddress":42,"BodyID":6,"BodyName":"Fixture A 5 A Ring","Signals":[{"Type":"Platinum","Count":3}]}),
            json!({"event":"SAASignalsFound","SystemAddress":42,"BodyID":3,"BodyName":"Fixture A 3","Signals":[{"Type":"$SAA_SignalType_Biological;","Count":2}],"Genuses":[{"Genus":"$Codex_Ent_Bacterial_Genus_Name;"}]}),
            organic(Some(42), "Log"), organic(Some(42), "Sample"),
            json!({"event":"Scan","BodyID":7,"BodyName":"Fixture A 7","Landable":true}),
            json!({"event":"NavRoute","Route":[{"StarSystem":"Fixture A","SystemAddress":42,"StarPos":[4.0,5.0,6.0]},{"StarSystem":"Fixture B","SystemAddress":43,"StarPos":[5.0,5.0,6.0]}]}),
            json!({"event":"Status","Flags":2097152,"Latitude":1.0,"Longitude":2.0,"BodyName":"Fixture A 3"}),
            json!({"event":"CarrierJump","StarSystem":"Fixture B","SystemAddress":43,"StarPos":[5.0,5.0,6.0]}),
            json!({"event":"Location","StarSystem":"No Address Again"}),
            json!({"event":"Scan","BodyName":"Elsewhere 1","BodyID":2,"SystemAddress":44,"Landable":true}),
        ]);
        let mut state = GalaxyState::default();
        for (i, mut event) in events.into_iter().enumerate() {
            if event["timestamp"].is_null() {
                event["timestamp"] = json!(format!("2026-11-30T11:{:02}:00Z", i % 60));
            }
            state.apply_at(&event, &format!("keys:{i}"), false, at);
        }
        let path = std::env::var("FRAMESHIFT_KEY_TRACE").expect("FRAMESHIFT_KEY_TRACE");
        std::fs::write(path, serde_json::to_string_pretty(&state).unwrap()).unwrap();
    }
    #[test]
    fn the_same_events_read_at_the_same_time_give_the_same_state() {
        let read_at = chrono::DateTime::parse_from_rfc3339("2026-11-01T12:00:00Z")
            .unwrap()
            .with_timezone(&chrono::Utc);
        let events = [
            json!({"event":"LoadGame","FID":"F1","Commander":"QA","timestamp":"2026-11-01T11:00:00Z"}),
            json!({"event":"Location","StarSystem":"Sol","SystemAddress":1,"timestamp":"2026-11-01T11:00:01Z"}),
            json!({"event":"MaterialCollected","Category":"Raw","Name":"iron","Count":3,"timestamp":"2026-11-01T11:00:02Z"}),
        ];
        let build = || {
            let mut s = super::GalaxyState::default();
            for (i, e) in events.iter().enumerate() {
                s.apply_at(e, &format!("fixture:{i}"), false, read_at);
            }
            serde_json::to_value(&s).unwrap()
        };
        let first = build();
        std::thread::sleep(std::time::Duration::from_millis(5));
        assert_eq!(first, build());
        assert_eq!(
            first["commanders"]["F1:Live"]["evidence"]["retrieved_at"],
            json!(read_at.to_rfc3339())
        );
    }
    #[test]
    fn game_modes_and_classifications_keep_their_stored_words() {
        use super::{Classification, GameMode};
        for (mode, text) in [
            (GameMode::Legacy, "Legacy"),
            (GameMode::Live, "Live"),
            (GameMode::LiveOdyssey, "Live Odyssey"),
            (GameMode::Unknown, ""),
        ] {
            assert_eq!(serde_json::to_value(mode).unwrap(), json!(text));
            assert_eq!(
                serde_json::from_value::<GameMode>(json!(text)).unwrap(),
                mode
            );
        }
        assert_eq!(GameMode::LiveOdyssey.key(), "Live");
        assert_eq!(
            serde_json::from_value::<Classification>(json!("LIVE_CONFIRMED")).unwrap(),
            Classification::LiveConfirmed
        );
        assert_eq!(
            serde_json::from_value::<Classification>(json!("SOMETHING_NEW")).unwrap(),
            Classification::Unknown
        );
    }
    #[test]
    fn events_without_an_id_never_create_null_records() {
        let mut s = super::GalaxyState::default();
        for v in [
            json!({"event":"LoadGame","FID":"F1","Commander":"QA","Ship":"python"}),
            json!({"event":"Loadout","Ship":"python","Modules":[]}),
            json!({"event":"ShipyardSwap","ShipType":"anaconda"}),
            json!({"event":"MissionAccepted","Name":"Mission_Courier"}),
            json!({"event":"MissionCompleted","Name":"Mission_Courier","MaterialsReward":[{"Name":"iron","Category":"Raw","Count":2}]}),
            json!({"event":"EngineerProgress","Engineers":[{"Engineer":"Nobody","Progress":"Known"}]}),
        ] {
            s.apply(&v, "fixture", true);
        }
        let c = &s.commanders["F1:Live"];
        assert!(c.ships.is_empty(), "{:?}", c.ships.keys());
        assert_eq!(c.current_ship, None);
        assert!(c.missions.is_empty());
        assert!(c.engineers.is_empty());
        assert_eq!(
            c.materials["iron"].count, 2,
            "rewards still apply without a mission ID"
        );
    }
    #[test]
    fn rings_are_recognised_by_the_journal_suffix_only() {
        assert!(super::is_ring("Sol 5 A Ring"));
        assert!(super::is_ring("COL 285 SECTOR 1 B RING"));
        assert!(!super::is_ring("Sol 5 A Belt Cluster 1"));
        assert!(!super::is_ring("Herring"));
        assert!(!super::is_ring("Ring"));
    }
    #[test]
    fn console_profile_and_survey_observations_clear_memberships_and_isolate_systems() {
        use serde_json::json;
        let mut s = super::GalaxyState::default();
        for v in [
            json!({"event":"LoadGame","FID":"F1","Commander":"QA"}),
            json!({"event":"Location","StarSystem":"Sol","SystemAddress":1}),
            json!({"event":"PowerplayJoin","Power":"Aisling Duval"}),
            json!({"event":"SquadronStartup","SquadronName":"Actual Squadron"}),
            json!({"event":"FSSDiscoveryScan","SystemAddress":1,"BodyCount":20}),
        ] {
            s.apply(&v, "synthetic", false);
        }
        assert_eq!(
            s.commanders["F1:Live"]
                .companion
                .powerplay
                .as_ref()
                .unwrap()
                .power
                .as_deref(),
            Some("Aisling Duval")
        );
        assert_eq!(
            s.commanders["F1:Live"]
                .companion
                .system_survey
                .as_ref()
                .unwrap()["1"]
                .body_count,
            Some(20)
        );
        s.apply(
            &json!({"event":"PowerplayLeave","Power":"Aisling Duval"}),
            "synthetic",
            false,
        );
        s.apply(
            &json!({"event":"LeftSquadron","SquadronName":"Actual Squadron"}),
            "synthetic",
            false,
        );
        assert!(s.commanders["F1:Live"]
            .companion
            .powerplay
            .as_ref()
            .unwrap()
            .power
            .is_none());
        assert!(s.commanders["F1:Live"]
            .companion
            .squadron
            .as_ref()
            .unwrap()
            .squadron_name
            .is_none());
        s.apply(
            &json!({"event":"LoadGame","FID":"F2","Commander":"Second"}),
            "synthetic",
            false,
        );
        assert!(!s.commanders["F2:Live"].companion.powerplay.is_some());
    }
    use super::*;
    fn state() -> GalaxyState {
        let mut s = GalaxyState::default();
        s.apply(
            &json!({"event":"LoadGame","Commander":"Test","FID":"F1","Credits":500}),
            "fixture",
            true,
        );
        s
    }
    #[test]
    fn engineering_evidence_keeps_access_and_absolute_contributions() {
        let mut s = state();
        s.apply(&json!({"event":"EngineerProgress","EngineerID":1,"Engineer":"Felicity Farseer","Progress":"Unlocked","Rank":3}),"synthetic",false);
        s.apply(&json!({"event":"EngineerProgress","EngineerID":1,"Engineer":"Felicity Farseer","Rank":4,"RankProgress":20}),"synthetic",false);
        assert_eq!(
            s.commanders["F1:Live"].engineers["1"].progress,
            Some(EngineerAccess::Unlocked)
        );
        assert_eq!(s.commanders["F1:Live"].engineers["1"].rank, Some(4));
        for total in [1, 2, 2] {
            s.apply(&json!({"event":"EngineerContribution","EngineerID":2,"Engineer":"Elvira Martuuk","Type":"Commodity","Commodity":"SoontillRelics","Quantity":1,"TotalQuantity":total}),"synthetic",false);
        }
        let rows: Vec<_> = s.commanders["F1:Live"]
            .companion
            .keyed_with("EngineerContribution:")
            .map(|(_, v)| v)
            .collect();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0]["TotalQuantity"], 2);
        s.apply(
            &json!({"event":"Statistics","Exploration":{"Greatest_Distance_From_Start":1200}}),
            "synthetic",
            false,
        );
        assert_eq!(
            s.commanders["F1:Live"]
                .companion
                .statistics
                .as_ref()
                .unwrap()
                .exploration
                .as_ref()
                .unwrap()["Greatest_Distance_From_Start"],
            1200
        );
        s.apply(
            &json!({"event":"EngineerProgress","EngineerID":1,"Progress":"Barred"}),
            "synthetic",
            false,
        );
        assert_eq!(
            s.commanders["F1:Live"].engineers["1"].progress,
            Some(EngineerAccess::Barred)
        );
        s.apply(
            &json!({"event":"LoadGame","Commander":"Other","FID":"F2"}),
            "synthetic",
            false,
        );
        let companion = &s.commanders["F2:Live"].companion;
        assert_eq!(
            crate::companion::Companion {
                surface_session: companion.surface_session.clone(),
                ..Default::default()
            },
            *companion
        );
    }
    #[test]
    fn snapshot_replaces_deltas() {
        let mut s = state();
        s.apply(
            &json!({"event":"MaterialCollected","Name":"iron","Category":"Raw","Count":3}),
            "fixture",
            true,
        );
        s.apply(
            &json!({"event":"Materials","Raw":[{"Name":"iron","Count":10}]}),
            "fixture",
            true,
        );
        s.apply(
            &json!({"event":"MaterialDiscarded","Name":"iron","Category":"Raw","Count":2}),
            "fixture",
            false,
        );
        assert_eq!(s.commanders["F1:Live"].materials["iron"].count, 8);
        assert!(s.commanders["F1:Live"].warnings.is_empty());
    }
    #[test]
    fn material_pickup_feed_is_live_bounded_and_separate_from_inventory_changes() {
        let mut s = state();
        s.apply(
            &json!({"event":"MaterialCollected","Name":"iron","Category":"Raw","Count":3}),
            "history",
            true,
        );
        assert!(!s.commanders["F1:Live"]
            .companion
            .material_collections
            .is_some());
        s.apply(
            &json!({"event":"Materials","Raw":[{"Name":"iron","Count":270}]}),
            "history",
            true,
        );
        for _ in 0..10 {
            s.apply(
                &json!({"event":"MaterialCollected","Name":"iron","Category":"Raw","Count":3}),
                "live",
                false,
            );
        }
        let c = &s.commanders["F1:Live"];
        let feed = c.companion.material_collections.as_ref().unwrap();
        assert_eq!(feed.len(), 8);
        assert_ne!(feed[0].id, feed[1].id);
        assert_eq!(
            feed[0].evidence.classification,
            Classification::LiveConfirmed
        );
        assert_eq!(c.materials["iron"].count, 300);
        let original = c.companion.material_collections.as_ref().unwrap().clone();
        s.apply(
            &json!({"event":"MaterialDiscarded","Name":"iron","Category":"Raw","Count":3}),
            "live",
            false,
        );
        s.apply(&json!({"event":"MaterialTrade","Received":{"Material":"iron","Category":"Raw","Quantity":1}}),"live",false);
        assert_eq!(
            *s.commanders["F1:Live"]
                .companion
                .material_collections
                .as_ref()
                .unwrap(),
            original
        );
        s.apply(
            &json!({"event":"FSDJump","StarSystem":"Next","StarPos":[0,0,0]}),
            "live",
            false,
        );
        assert!(!s.commanders["F1:Live"]
            .companion
            .material_collections
            .is_some());
        s.apply(
            &json!({"event":"LoadGame","Commander":"Other","FID":"F2"}),
            "live",
            false,
        );
        assert!(!s.commanders["F2:Live"]
            .companion
            .material_collections
            .is_some());
    }
    #[test]
    fn material_bundle_overflow_is_capped_before_consumption_for_all_categories() {
        let mut s = state();
        s.apply(&json!({"event":"Materials","Raw":[{"Name":"cadmium","Count":199}],"Manufactured":[{"Name":"pharmaceuticalisolators","Count":99}],"Encoded":[{"Name":"dataminedwake","Count":99},{"Name":"ancientbiologicaldata","Count":200}]}),"snapshot",true);
        for (name, category, limit) in [
            ("cadmium", "Raw", 200),
            ("pharmaceuticalisolators", "Manufactured", 100),
            ("dataminedwake", "Encoded", 100),
        ] {
            s.apply(
                &json!({"event":"MaterialCollected","Name":name,"Category":category,"Count":3}),
                "live",
                false,
            );
            assert_eq!(s.commanders["F1:Live"].materials[name].count, limit);
            s.apply(
                &json!({"event":"Synthesis","Materials":[{"Name":name,"Count":4}]}),
                "live",
                false,
            );
            assert_eq!(s.commanders["F1:Live"].materials[name].count, limit - 4);
        }
        s.apply(&json!({"event":"MaterialCollected","Name":"ancientbiologicaldata","Category":"Encoded","Count":3}),"live",false);
        s.apply(&json!({"event":"MaterialCollected","Name":"new_material","Category":"Manufactured","Count":400}),"live",false);
        assert_eq!(
            s.commanders["F1:Live"].materials["ancientbiologicaldata"].count,
            203
        );
        assert_eq!(s.commanders["F1:Live"].materials["new_material"].count, 400);
        s.apply(
            &json!({"event":"Materials","Raw":[{"Name":"cadmium","Count":17}]}),
            "fresh",
            false,
        );
        assert_eq!(s.commanders["F1:Live"].materials["cadmium"].count, 17);
    }
    #[test]
    fn odyssey_deltas_do_not_double_apply_semantic_events_and_keep_locker_snapshot() {
        let mut s = state();
        s.apply(&json!({"event":"Backpack","Items":[],"Components":[{"Name":"circuit","Count":4,"OwnerID":0}],"Consumables":[],"Data":[]}),"fixture",true);
        s.apply(
            &json!({"event":"CollectItems","Name":"circuit","Count":2}),
            "fixture",
            true,
        );
        s.apply(&json!({"event":"BackpackChange","Added":[{"Name":"circuit","Count":2,"Type":"Component","OwnerID":0}]}),"fixture",true);
        let components = |s: &GalaxyState| {
            s.commanders["F1:Live"]
                .backpack
                .as_ref()
                .and_then(|b| b.components.clone())
                .unwrap()
        };
        assert_eq!(components(&s)[0].count, 6);
        s.apply(&json!({"event":"BackpackChange","Added":[{"Name":"circuit","Count":3,"Type":"Component","OwnerID":7,"MissionID":12}]}),"fixture",true);
        assert_eq!(components(&s).len(), 2);
        s.apply(&json!({"event":"ShipLocker","Items":[],"Components":[{"Name":"circuit","Count":9}],"Consumables":[],"Data":[]}),"fixture",true);
        s.apply(
            &json!({"event":"ShipLocker","timestamp":"2026-10-11T12:00:00Z"}),
            "fixture",
            true,
        );
        assert_eq!(
            s.commanders["F1:Live"]
                .companion
                .ship_locker
                .as_ref()
                .unwrap()
                .components
                .as_ref()
                .unwrap()[0]
                .count,
            9
        );
        assert_eq!(
            s.commanders["F1:Live"]
                .companion
                .ship_locker
                .as_ref()
                .and_then(|l| l.evidence.as_ref())
                .map(|e| e.classification),
            Some(Classification::Cached)
        );
        s.apply(
            &json!({"event":"BuyMicroResources","Price":20}),
            "fixture",
            true,
        );
        s.apply(
            &json!({"event":"SellMicroResources","Price":30}),
            "fixture",
            true,
        );
        assert_eq!(s.commanders["F1:Live"].credits, Some(510));
    }
    #[test]
    fn known_coordinates_are_scoped_and_old_state_schema_remains_readable() {
        let mut s = state();
        s.apply(
            &json!({"event":"Location","StarSystem":"Sol","StarPos":[0,0,0]}),
            "fixture",
            true,
        );
        assert_eq!(
            s.commanders["F1:Live"].known_systems["Sol"].coords,
            [0.0; 3]
        );
        let mut raw = serde_json::to_value(&s.commanders["F1:Live"]).unwrap();
        raw.as_object_mut().unwrap().remove("known_systems");
        assert!(serde_json::from_value::<Commander>(raw)
            .unwrap()
            .known_systems
            .is_empty());
    }
    #[test]
    fn engineers_and_commanders_are_isolated() {
        let mut s = state();
        s.apply(&json!({"event":"EngineerProgress","Engineers":[{"EngineerID":1,"Engineer":"Farseer","Progress":"Unlocked","Rank":5}]}),"fixture",true);
        s.apply(
            &json!({"event":"LoadGame","Commander":"Other","FID":"F2"}),
            "fixture",
            true,
        );
        assert!(s.commanders["F2:Live"].engineers.is_empty());
        assert_eq!(s.commanders["F1:Live"].engineers["1"].rank, Some(5));
    }
    #[test]
    fn expiry_is_original_event_time() {
        let mut s = state();
        s.apply(
            &json!({"event":"Location","StarSystem":"Sol"}),
            "fixture",
            true,
        );
        s.apply(&json!({"event":"FSSSignalDiscovered","timestamp":"2026-10-11T12:00:00Z","USSType":"$USS_Type_VeryValuableSalvage;","SignalName":"USS","TimeRemaining":600}),"fixture",true);
        let signal = s.commanders["F1:Live"].signals.values().next().unwrap();
        assert_eq!(
            signal.evidence.expires_at.as_deref(),
            Some("2026-10-11T12:10:00+00:00")
        );
    }
    #[test]
    fn all_signal_types_are_recorded_and_scoped_to_a_visit() {
        let mut s = state();
        s.apply(
            &json!({"event":"Location","StarSystem":"Sol","SystemAddress":1}),
            "fixture",
            true,
        );
        s.apply(
            &json!({"event":"NavBeaconScan","timestamp":"2026-10-12T12:00:00Z","NumBodies":10}),
            "fixture",
            false,
        );
        for (i, kind) in [
            "$USS_Type_VeryValuableSalvage;",
            "$USS_Type_ValuableSalvage;",
            "$USS_Type_Combat;",
        ]
        .iter()
        .enumerate()
        {
            s.apply(&json!({"event":"FSSSignalDiscovered","timestamp":"2026-10-12T12:00:01Z","SystemAddress":1,"SignalName":"USS","USSType":kind,"TimeRemaining":600.5,"ThreatLevel":i}), &format!("fixture:{i}"), false);
        }
        let station = json!({"event":"FSSSignalDiscovered","timestamp":"2026-10-12T12:00:02Z","SystemAddress":1,"SignalName":"Galileo","IsStation":true});
        s.apply(&station, "fixture:station", false);
        s.apply(&station, "fixture:station-again", false);
        let zone = json!({"event":"FSSSignalDiscovered","timestamp":"2026-10-12T12:00:02Z","SystemAddress":1,"SignalName":"Combat Zone","SignalType":"Combat"});
        s.apply(&zone, "fixture:zone-one", false);
        s.apply(&zone, "fixture:zone-two", false);
        s.apply(
            &json!({"event":"FSSSignalDiscovered","SystemAddress":999,"SignalName":"Wrong system"}),
            "fixture",
            false,
        );
        let c = &s.commanders["F1:Live"];
        assert_eq!(c.signals.len(), 6);
        assert_eq!(c.signal_scan.as_ref().and_then(|s| s.num_bodies), Some(10));
        assert!(c
            .signals
            .values()
            .find(|r| r.signal_name.as_deref() == Some("Galileo"))
            .unwrap()
            .evidence
            .expires_at
            .is_none());
        assert_eq!(
            c.signals
                .values()
                .find(|r| r.uss_type.as_deref() == Some("$USS_Type_ValuableSalvage;"))
                .unwrap()
                .evidence
                .expires_at
                .as_deref(),
            Some("2026-10-12T12:10:01.500+00:00")
        );
        s.apply(
            &json!({"event":"FSDJump","StarSystem":"Sirius","SystemAddress":2}),
            "fixture",
            false,
        );
        assert!(s.commanders["F1:Live"].signals.is_empty());
        assert!(s.commanders["F1:Live"].signal_scan.is_none());
        s.apply(
            &json!({"event":"FSDJump","StarSystem":"Sol","SystemAddress":1}),
            "fixture",
            false,
        );
        assert!(s.commanders["F1:Live"].signals.is_empty());
    }
    #[test]
    fn discoveries_before_location_are_resolved_without_showing_another_system() {
        let mut s = state();
        s.apply(
            &json!({"event":"Location","StarSystem":"Previous","SystemAddress":1}),
            "fixture",
            true,
        );
        s.apply(
            &json!({"event":"LoadGame","FID":"F1","Commander":"Test"}),
            "fixture",
            false,
        );
        let signal = json!({"event":"FSSSignalDiscovered","timestamp":"2026-10-12T12:02:55Z","SystemAddress":2,"SignalName":"Aikin Relay","IsStation":true});
        s.apply(&signal, "fixture:pre-location", false);
        assert!(s.commanders["F1:Live"].signals.is_empty());
        assert_eq!(s.commanders["F1:Live"].pending_signals.len(), 1);
        s.apply(
            &json!({"event":"Location","StarSystem":"HIP 359","SystemAddress":2}),
            "fixture",
            false,
        );
        assert_eq!(s.commanders["F1:Live"].signals.len(), 1);
        assert_eq!(
            s.commanders["F1:Live"]
                .signals
                .values()
                .next()
                .unwrap()
                .system
                .as_deref(),
            Some("HIP 359")
        );
        assert!(s.commanders["F1:Live"].pending_signals.is_empty());
        // Same-address discoveries made before a session's Location also survive.
        s.apply(
            &json!({"event":"LoadGame","FID":"F1","Commander":"Test"}),
            "fixture",
            false,
        );
        s.apply(&signal, "fixture:same-address", false);
        s.apply(
            &json!({"event":"Location","StarSystem":"HIP 359","SystemAddress":2}),
            "fixture",
            false,
        );
        assert_eq!(s.commanders["F1:Live"].signals.len(), 1);
        s.apply(
            &json!({"event":"FSDJump","StarSystem":"Other","SystemAddress":3}),
            "fixture",
            false,
        );
        s.apply(
            &json!({"event":"FSDJump","StarSystem":"HIP 359","SystemAddress":2}),
            "fixture",
            false,
        );
        assert!(s.commanders["F1:Live"].signals.is_empty());
    }
    #[test]
    fn beacon_to_supercruise_preserves_system_and_merges_new_emissions() {
        let mut s = state();
        s.apply(&json!({"event":"Location","StarSystem":"Sol","SystemAddress":1,"StarPos":[0,0,0],"Factions":[{"Name":"Test","Influence":0.5}]}), "fixture", true);
        s.apply(&json!({"event":"FSSSignalDiscovered","SignalName":"Nav Beacon","SystemAddress":1,"SignalType":"NavBeacon"}), "fixture:beacon", false);
        s.apply(&json!({"event":"NavBeaconScan","timestamp":"2026-10-12T12:00:00Z","SystemAddress":1,"NumBodies":40}), "fixture", false);
        let system = s.commanders["F1:Live"].system.clone();
        let scan = s.commanders["F1:Live"].signal_scan.clone();
        s.apply(
            &json!({"event":"StartJump","JumpType":"Supercruise"}),
            "fixture",
            false,
        );
        s.apply(&json!({"event":"SupercruiseEntry","timestamp":"2026-10-12T12:00:10Z","StarSystem":"Sol","SystemAddress":1}), "fixture", false);
        assert!(
            s.commanders["F1:Live"]
                .signal_flight
                .as_ref()
                .unwrap()
                .in_supercruise
        );
        assert_eq!(s.commanders["F1:Live"].system, system);
        assert_eq!(s.commanders["F1:Live"].signal_scan, scan);
        assert_eq!(s.commanders["F1:Live"].signals.len(), 1);
        s.apply(&json!({"event":"FSSSignalDiscovered","timestamp":"2026-10-12T12:00:11Z","SystemAddress":1,"SignalName":"USS","USSType":"$USS_Type_VeryValuableSalvage;","TimeRemaining":600}), "fixture:hge", false);
        assert_eq!(s.commanders["F1:Live"].signals.len(), 2);
        s.apply(
            &json!({"event":"SupercruiseExit","StarSystem":"Sol","SystemAddress":1}),
            "fixture",
            false,
        );
        assert!(
            !s.commanders["F1:Live"]
                .signal_flight
                .as_ref()
                .unwrap()
                .in_supercruise
        );
        assert_eq!(s.commanders["F1:Live"].signals.len(), 2);
    }
    #[test]
    fn geology_is_not_a_hotspot() {
        let mut s = state();
        s.apply(&json!({"event":"SAASignalsFound","BodyName":"Sol 1","Signals":[{"Type":"$SAA_SignalType_Geological;","Count":2}]}),"fixture",true);
        assert!(s.commanders["F1:Live"].hotspots.is_empty());
    }
    #[test]
    fn live_credit_ledger_handles_tradeins_receipts_payments_and_zero_balance() {
        let mut s = state();
        for event in [
            json!({"event":"ModuleBuy","BuyPrice":100,"SellPrice":40}),
            json!({"event":"ModuleSell","SellPrice":20}),
            json!({"event":"BuyDrones","TotalCost":30}),
            json!({"event":"ShipyardTransfer","TransferPrice":50}),
            json!({"event":"PayFines","Amount":10}),
            json!({"event":"SellOrganicData","BioData":[{"Value":100,"Bonus":400}]}),
            json!({"event":"MissionAbandoned","Fine":5000}),
        ] {
            s.apply(&event, "live", false);
        }
        assert_eq!(s.commanders["F1:Live"].credits, Some(870));
        s.apply(
            &json!({"event":"CarrierBankTransfer","PlayerBalance":0}),
            "live",
            false,
        );
        assert_eq!(s.commanders["F1:Live"].credits, Some(0));
        s.apply(
            &json!({"event":"RedeemVoucher","Amount":100}),
            "live",
            false,
        );
        assert_eq!(s.commanders["F1:Live"].credits, Some(100));
    }
    #[test]
    fn status_readings_are_tagged_with_current_ship() {
        let mut s = state();
        s.apply(
            &json!({"event":"Loadout","ShipID":1,"Ship":"sidewinder","Modules":[]}),
            "live",
            false,
        );
        s.apply(
            &json!({"event":"Status","Fuel":{"FuelMain":2},"Cargo":4}),
            "live",
            false,
        );
        assert_eq!(
            s.commanders["F1:Live"]
                .companion
                .status
                .as_ref()
                .unwrap()
                .frameshift_ship_id
                .as_deref(),
            Some("1")
        );
        s.apply(&json!({"event":"ShipyardSwap","ShipID":2}), "live", false);
        assert_eq!(
            s.commanders["F1:Live"]
                .companion
                .status
                .as_ref()
                .unwrap()
                .frameshift_ship_id
                .as_deref(),
            Some("1")
        );
    }

    #[test]
    fn engineering_invalidates_only_affected_ship_readings_until_next_loadout() {
        let mut s = state();
        let loadout = json!({"event":"Loadout","ShipID":10,"Ship":"lakonminer","CargoCapacity":235,"FuelCapacity":{"Main":32},"Modules":[
            {"Slot":"TinyHardpoint2","Item":"hpt_heatsinklauncher_turret_tiny"},
            {"Slot":"Slot06_Size4","Item":"int_shieldgenerator_size4_class2"},
            {"Slot":"SmallHardpoint1","Item":"hpt_beamlaser_fixed_small"}]});
        s.apply(&loadout, "live", false);
        s.apply(&json!({"event":"EngineerCraft","Slot":"TinyHardpoint2","Module":"hpt_heatsinklauncher_turret_tiny"}),"live",false);
        assert_eq!(
            s.commanders["F1:Live"].ships["10"].loadout_stale_stats,
            Some(["range"].map(String::from).to_vec())
        );
        assert_eq!(
            s.commanders["F1:Live"].ships["10"].cargo_capacity,
            Some(235)
        );
        s.apply(&json!({"event":"EngineerCraft","Slot":"Slot06_Size4","Module":"int_shieldgenerator_size4_class2"}),"live",false);
        assert_eq!(
            s.commanders["F1:Live"].ships["10"].loadout_stale_stats,
            Some(["range", "shield"].map(String::from).to_vec())
        );
        s.apply(&json!({"event":"EngineerCraft","Slot":"SmallHardpoint1","Module":"hpt_beamlaser_fixed_small"}),"live",false);
        assert_eq!(
            s.commanders["F1:Live"].ships["10"].loadout_stale_stats,
            Some(["range", "shield", "dps"].map(String::from).to_vec())
        );
        s.apply(&json!({"event":"ModuleSwap"}), "live", false);
        assert!(s.commanders["F1:Live"].ships["10"]
            .loadout_stale_stats
            .is_none());
        s.apply(&json!({"event":"EngineerCraft","Slot":"TinyHardpoint2","Module":"hpt_heatsinklauncher_turret_tiny"}),"live",false);
        assert!(s.commanders["F1:Live"].ships["10"]
            .loadout_stale_stats
            .is_none());
        s.apply(&loadout, "live", false);
        assert!(s.commanders["F1:Live"].ships["10"]
            .loadout_stale_stats
            .is_none());
        s.apply(
            &json!({"event":"EngineerCraft","Slot":"TinyHardpoint2","Module":"different_module"}),
            "live",
            false,
        );
        assert!(s.commanders["F1:Live"].ships["10"]
            .loadout_stale_stats
            .is_none());
        s.apply(
            &json!({"event":"ShipyardSwap","ShipID":11,"ShipType":"Mamba"}),
            "live",
            false,
        );
        assert!(s.commanders["F1:Live"].ships["11"]
            .loadout_stale_stats
            .is_none());
    }

    #[test]
    fn station_services_are_scoped_to_observed_station_and_clear_on_departure() {
        let mut s = state();
        s.apply(&json!({"event":"Location","StarSystem":"Sol","StationName":"Galileo","StationServices":["Repair"],"timestamp":"2026-10-14T00:00:00Z"}),"live",false);
        assert_eq!(
            s.commanders["F1:Live"]
                .system
                .as_ref()
                .unwrap()
                .station
                .station_services_name
                .as_deref(),
            Some("Galileo")
        );
        assert_eq!(
            s.commanders["F1:Live"]
                .system
                .as_ref()
                .unwrap()
                .station
                .station_evidence
                .as_ref()
                .unwrap()
                .provider,
            "Journal"
        );
        s.apply(&json!({"event":"Docked","StationName":"Other station","StationType":"Coriolis","timestamp":"2026-10-14T00:01:00Z"}),"live",false);
        assert!(s.commanders["F1:Live"]
            .system
            .as_ref()
            .unwrap()
            .station
            .station_services
            .is_none());
        assert_eq!(
            s.commanders["F1:Live"]
                .system
                .as_ref()
                .unwrap()
                .station
                .station_services_name
                .as_deref(),
            Some("Other station")
        );
        s.apply(&json!({"event":"Docked","StationName":"Other station","StationServices":["Refuel"],"timestamp":"2026-10-14T00:02:00Z"}),"live",false);
        assert_eq!(
            s.commanders["F1:Live"]
                .system
                .as_ref()
                .unwrap()
                .station
                .station_services,
            Some(vec!["Refuel".to_string()])
        );
        s.apply(&json!({"event":"Undocked"}), "live", false);
        assert!(s.commanders["F1:Live"]
            .system
            .as_ref()
            .unwrap()
            .station
            .station_services
            .is_none());
        assert!(s.commanders["F1:Live"]
            .system
            .as_ref()
            .unwrap()
            .station
            .station_evidence
            .is_none());
        s.apply(
            &json!({"event":"FSDJump","StarSystem":"Sirius"}),
            "live",
            false,
        );
        assert!(s.commanders["F1:Live"]
            .system
            .as_ref()
            .unwrap()
            .station
            .station_services_name
            .is_none());
    }
    #[test]
    fn console_location_handles_taxi_onfoot_departures_and_artwork_persistence() {
        let mut s = state();
        s.apply(&json!({"event":"Location","StarSystem":"Sol","SystemAddress":1,"Docked":true,"StationName":"Galileo","StationType":"Coriolis","StationServices":["refuel"],"StationFaction":{"Name":"Faction"},"StationState":"UnderRepairs","DistFromStarLS":123.4,"LandingPads":{"Small":1},"MarketID":42,"timestamp":"2026-10-15T08:00:00Z"}),"fixture:1",true);
        assert_eq!(
            s.commanders["F1:Live"]
                .companion
                .station_location
                .as_ref()
                .unwrap()
                .station_faction
                .as_ref()
                .map(|f| f.name.as_str()),
            Some("Faction")
        );
        assert_eq!(
            s.commanders["F1:Live"]
                .companion
                .dashboard_artwork
                .as_ref()
                .unwrap()
                .system_index,
            Some(0)
        );
        s.apply(&json!({"event":"Docked","StationName":"New Port","StationType":"OnFootSettlement","StarSystem":"Sirius","SystemAddress":2,"MarketID":43,"Taxi":true,"timestamp":"2026-10-15T08:01:00Z"}),"fixture:2",false);
        let c = &s.commanders["F1:Live"];
        assert_eq!(c.system_name(), Some("Sirius"));
        assert!(c
            .system
            .as_ref()
            .unwrap()
            .station
            .station_services
            .is_none());
        assert_eq!(
            c.companion.station_location.as_ref().unwrap().taxi,
            Some(true)
        );
        s.apply(&json!({"event":"Disembark","OnPlanet":true,"StationName":"New Port","MarketID":43,"timestamp":"2026-10-15T08:01:01Z"}),"fixture:3",false);
        assert_eq!(
            s.commanders["F1:Live"]
                .companion
                .station_location
                .as_ref()
                .unwrap()
                .on_foot,
            Some(true)
        );
        assert_eq!(
            s.commanders["F1:Live"]
                .companion
                .station_location
                .as_ref()
                .unwrap()
                .docked,
            Some(false)
        );
        s.apply(&json!({"event":"Location","StarSystem":"Sirius","SystemAddress":2,"OnFoot":true,"StationName":"New Port","StationType":"OnFootSettlement","timestamp":"2026-10-15T08:02:00Z"}),"fixture:4",true);
        assert_eq!(
            s.commanders["F1:Live"]
                .companion
                .dashboard_artwork
                .as_ref()
                .unwrap()
                .system_index,
            Some(1)
        );
        s.apply(
            &json!({"event":"Location","StarSystem":"Sirius","SystemAddress":2,"Docked":false}),
            "fixture:5",
            false,
        );
        assert!(!s.commanders["F1:Live"].companion.station_location.is_some());
        s.apply(
            &json!({"event":"FSDJump","StarSystem":"Sirius","SystemAddress":2}),
            "fixture:6",
            false,
        );
        assert_eq!(
            s.commanders["F1:Live"]
                .companion
                .dashboard_artwork
                .as_ref()
                .unwrap()
                .system_index,
            Some(1)
        );
        let mut restored: GalaxyState =
            serde_json::from_value(serde_json::to_value(s).unwrap()).unwrap();
        restored.apply(
            &json!({"event":"LoadGame","FID":"F1","Commander":"Test"}),
            "fixture:7",
            true,
        );
        restored.apply(
            &json!({"event":"Location","StarSystem":"Sirius","SystemAddress":2,"Docked":false}),
            "fixture:8",
            true,
        );
        assert_eq!(
            restored.commanders["F1:Live"]
                .companion
                .dashboard_artwork
                .as_ref()
                .unwrap()
                .system_index,
            Some(1)
        );
        restored.apply(
            &json!({"event":"ShipyardSwap","ShipID":99,"ShipType":"federation_corvette"}),
            "fixture:9",
            false,
        );
        assert_eq!(
            restored.commanders["F1:Live"].ships["99"].ship.as_deref(),
            Some("federation_corvette")
        );
        restored.apply(
            &json!({"event":"FSDJump","StarSystem":"Sol","SystemAddress":1}),
            "fixture:10",
            false,
        );
        assert_eq!(
            restored.commanders["F1:Live"]
                .companion
                .dashboard_artwork
                .as_ref()
                .unwrap()
                .system_index,
            Some(2)
        );
    }

    #[test]
    fn cargo_snapshots_costs_and_ship_switches_remain_truthful() {
        let mut s = GalaxyState::default();
        for e in [
            json!({"event":"LoadGame","FID":"T1","Commander":"Synthetic","ShipID":1,"Ship":"Anaconda"}),
            json!({"event":"Cargo","Vessel":"Ship","Inventory":[]}),
            json!({"event":"MarketBuy","Type":"gold","Count":10,"TotalCost":1000}),
        ] {
            s.apply(&e, "synthetic", false);
        }
        let c = &s.commanders["T1:Live"];
        assert_eq!(c.cargo.as_ref().unwrap().inventory[0].count, 10);
        assert_eq!(
            c.companion.cargo_costs.as_ref().unwrap()["gold"].cost,
            Some(1000.0)
        );
        s.apply(
            &json!({"event":"MarketSell","Type":"gold","Count":4,"TotalSale":800}),
            "synthetic",
            false,
        );
        assert_eq!(
            s.commanders["T1:Live"]
                .companion
                .cargo_costs
                .as_ref()
                .unwrap()["gold"]
                .cost,
            Some(600.0)
        );
        s.apply(
            &json!({"event":"Cargo","Vessel":"Ship","Inventory":[{"Name":"gold","Count":8}]}),
            "synthetic",
            false,
        );
        assert!(s.commanders["T1:Live"]
            .companion
            .cargo_costs
            .as_ref()
            .unwrap()["gold"]
            .cost
            .is_none());
        s.apply(
            &json!({"event":"Cargo","Vessel":"SRV","Inventory":[{"Name":"gold","Count":1}]}),
            "synthetic",
            false,
        );
        assert_eq!(
            s.commanders["T1:Live"].cargo.as_ref().unwrap().inventory[0].count,
            8
        );
        s.apply(
            &json!({"event":"ShipyardSwap","ShipID":2,"ShipType":"Mamba"}),
            "synthetic",
            false,
        );
        s.apply(
            &json!({"event":"MarketBuy","Type":"gold","Count":2,"TotalCost":200}),
            "synthetic",
            false,
        );
        assert!(s.commanders["T1:Live"]
            .companion
            .cargo_costs
            .as_ref()
            .unwrap()["gold"]
            .cost
            .is_none());
    }
    #[test]
    fn market_journal_pointer_never_overwrites_authoritative_items() {
        let mut s = GalaxyState::default();
        s.apply(
            &json!({"event":"LoadGame","FID":"T1","Commander":"Synthetic"}),
            "synthetic",
            false,
        );
        s.apply(
            &json!({"event":"Market","MarketID":42,"Items":[{"Name":"gold","BuyPrice":100}]}),
            "synthetic",
            false,
        );
        s.apply(&json!({"event":"Market","MarketID":42}), "synthetic", false);
        assert_eq!(
            s.commanders["T1:Live"]
                .companion
                .market
                .as_ref()
                .unwrap()
                .items
                .as_ref()
                .unwrap()[0]
                .buy_price,
            Some(100)
        );
        s.apply(
            &json!({"event":"LoadGame","FID":"T2","Commander":"Second"}),
            "synthetic",
            false,
        );
        assert!(!s.commanders["T2:Live"].companion.market.is_some());
    }
}
