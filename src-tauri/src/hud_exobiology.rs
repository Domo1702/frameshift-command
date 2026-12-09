//! Tactical HUD projections built from the Commander journal and surface index.
use crate::companion::Status;
use crate::status_flags::{any_set, flags, flags2, is_set};
use crate::{
    error::{AppError, CommandResult, ErrorCode},
    journal_fields::{event_name, timestamp_ms},
    journal_fields::{label, text},
    localization::LocalizedMessage as Message,
    state::Commander,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet, VecDeque};
use ts_rs::TS;

const COORDINATE_WINDOW: i64 = 4_000;
const MAX_CHAINS: usize = 300;
const MAX_SALES: usize = 300;
const MAX_EXPEDITIONS: usize = 50;
const PI: f64 = std::f64::consts::PI;

/// The displayable name in field `key` (its localised form when present; at most 100 characters).
fn name(v: &Value, key: &str) -> Option<String> {
    crate::journal_fields::display_name(&label(v, key), 100)
}

fn symbol(raw: &str) -> Option<String> {
    let raw = raw.trim().to_ascii_lowercase();
    let code = raw.strip_prefix("$codex_ent_").unwrap_or(&raw);
    let code = code
        .strip_suffix("_genus_name;")
        .or_else(|| code.strip_suffix("_name;"))
        .unwrap_or(code);
    (!code.is_empty()
        && code.len() <= 100
        && code.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_'))
    .then(|| code.to_owned())
}

fn reference() -> &'static crate::reference_data::ExobiologyReference {
    crate::reference_data::exobiology_reference()
}
fn separation(genus: Option<&str>, species: &str) -> Option<f64> {
    let data = reference();
    let genus = genus.or_else(|| Some(data.species(species)?.genus.as_str()))?;
    data.genera
        .iter()
        .find(|r| r.id == genus)
        .map(|r| r.distance)
        .filter(|m| *m > 0.)
}

#[derive(Clone, Debug, Deserialize, Eq, Ord, PartialEq, PartialOrd, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BodyKey {
    address: String,
    id: u64,
}

impl BodyKey {
    fn from_scan(v: &Value) -> Option<Self> {
        Some(Self {
            address: crate::system_address::SystemAddress::of(v)?.to_string(),
            id: v["Body"].as_u64()?,
        })
    }
    fn row<'a>(&self, c: &'a Commander) -> Option<&'a crate::surface_body::SurfaceBody> {
        let key = c
            .explorer
            .systems
            .get(&self.address)?
            .body_ids
            .get(&self.id.to_string())?;
        c.surface_bodies.get(key).map(|row| &**row)
    }
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Point {
    latitude: f64,
    longitude: f64,
    pub at: i64,
}

fn point(latitude: Option<f64>, longitude: Option<f64>, at: i64) -> Option<Point> {
    Some(Point {
        latitude: latitude.filter(|n| (-90. ..=90.).contains(n))?,
        longitude: longitude.filter(|n| (-180. ..=180.).contains(n))?,
        at,
    })
}

fn distance(a: Point, b: Point, radius: f64) -> f64 {
    let (a_lat, b_lat) = (a.latitude.to_radians(), b.latitude.to_radians());
    let delta_lon = (b.longitude - a.longitude).to_radians();
    let h = (((b_lat - a_lat) * 0.5).sin().powi(2)
        + a_lat.cos() * b_lat.cos() * (delta_lon * 0.5).sin().powi(2))
    .clamp(0., 1.);
    2. * radius * h.sqrt().atan2((1. - h).sqrt())
}

fn bearing(a: Point, b: Point) -> Option<f64> {
    let (p, q, d) = (
        a.latitude.to_radians(),
        b.latitude.to_radians(),
        (b.longitude - a.longitude).to_radians(),
    );
    let y = d.sin() * q.cos();
    let x = p.cos() * q.sin() - p.sin() * q.cos() * d.cos();
    (x.hypot(y) > 1e-12).then(|| y.atan2(x).to_degrees().rem_euclid(360.))
}

fn project(from: Point, heading: f64, metres: f64, radius: f64) -> Point {
    let (p, l, b, d) = (
        from.latitude.to_radians(),
        from.longitude.to_radians(),
        heading.to_radians(),
        metres / radius,
    );
    let q = (p.sin() * d.cos() + p.cos() * d.sin() * b.cos())
        .clamp(-1., 1.)
        .asin();
    let delta = (b.sin() * d.sin() * p.cos()).atan2(d.cos() - p.sin() * q.sin());
    Point {
        latitude: q.to_degrees(),
        longitude: ((l + delta + PI).rem_euclid(2. * PI) - PI).to_degrees(),
        at: from.at,
    }
}

fn foot(status: &Status) -> bool {
    status.flags2.is_some_and(|n| {
        is_set(n, flags2::ON_FOOT)
            && is_set(n, flags2::ON_FOOT_ON_PLANET)
            && is_set(n, flags2::ON_FOOT_EXTERIOR)
            && !any_set(
                n,
                &[
                    flags2::IN_TAXI,
                    flags2::ON_FOOT_IN_STATION,
                    flags2::ON_FOOT_IN_HANGAR,
                    flags2::ON_FOOT_SOCIAL_SPACE,
                    flags2::TELEPRESENCE_MULTICREW,
                    flags2::PHYSICAL_MULTICREW,
                ],
            )
    })
}
fn site_position<'a>(
    c: &'a Commander,
    body: &BodyKey,
    now: i64,
    floor: i64,
    sample: bool,
    freshness: i64,
) -> Option<(&'a Status, Point)> {
    let status = c.companion.status.as_ref()?;
    let at = timestamp_ms(status.timestamp.as_deref()?)?;
    let window = if sample { COORDINATE_WINDOW } else { freshness };
    let flags = status.flags?;
    let body_name = Some(body.row(c)?.body.as_str()).filter(|n| !n.is_empty())?;
    if at < floor
        || !(now - window..=now).contains(&at)
        || status.frameshift_available != Some(true)
        || status.frameshift_commander_id.as_deref() != Some(c.id.as_str())
        || status.body_name.as_deref() != Some(body_name)
        || c.system_address()
            .is_none_or(|n| n.to_string() != body.address)
        || status.frameshift_system_address.as_deref() != Some(body.address.as_str())
        || !is_set(flags, flags::HAS_LAT_LONG)
        || any_set(flags, &[flags::SUPERCRUISE, flags::FSD_JUMP])
        || !foot(status) && (sample || !any_set(flags, &[flags::LANDED, flags::IN_SRV]))
    {
        return None;
    }
    Some((status, point(status.latitude, status.longitude, at)?))
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ChainStatus {
    Identified,
    Sampling,
    Analysed,
    Interrupted,
    Abandoned,
    UnknownProgress,
}
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Chain {
    pub id: String,
    body: BodyKey,
    genus: Option<String>,
    species: String,
    pub species_name: String,
    variant: Option<String>,
    variant_name: Option<String>,
    pub status: ChainStatus,
    progress: Option<u8>,
    positions: Vec<Option<Point>>,
    #[serde(default)]
    sample_times: Vec<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pending_final: Option<(i64, Option<Point>)>,
    #[serde(default)]
    was_logged: Option<bool>,
    started_at: i64,
    pub updated_at: i64,
    pub source: String,
    cached: bool,
}
impl Chain {
    fn matches(&self, body: &BodyKey, species: &str, variant: Option<&str>) -> bool {
        &self.body == body
            && self.species == species
            && (self.variant.is_none() || variant.is_none() || self.variant.as_deref() == variant)
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "ExobiologyBalance")]
pub enum Balance {
    Unsold,
    Sold,
    Uncertain,
    Lost,
}

/// One row of the reconciliation history. The screens name `event` through
/// `exobiology:exobiologyIntelligence.audit.<event>`.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, TS)]
#[serde(tag = "event", rename_all = "camelCase")]
#[ts(export, rename = "ExobiologyAuditRow")]
pub enum AuditRow {
    /// A death made `affected` unsold records uncertain; `source` is the `Died` record.
    // WHY: rows saved before the history was typed name their event in English.
    #[serde(alias = "Death observed")]
    DeathObserved {
        #[ts(type = "number")]
        at: i64,
        #[ts(type = "number")]
        affected: u64,
        source: String,
    },
    /// The commander settled an uncertain `record` as `status`.
    #[serde(alias = "Manual reconciliation")]
    ManualReconciliation {
        #[ts(type = "number")]
        at: i64,
        record: String,
        status: Balance,
    },
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Entry {
    id: String,
    body: BodyKey,
    genus: Option<String>,
    species: String,
    species_name: String,
    variant: Option<String>,
    at: i64,
    base_estimate: Option<u64>,
    status: Balance,
    expedition: Option<String>,
    sale: Option<String>,
    cached: bool,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct SaleLine {
    species: Option<String>,
    variant: Option<String>,
    base: u64,
    bonus: Option<u64>,
    matched: Option<String>,
    candidates: usize,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Sale {
    id: String,
    at: i64,
    market: Option<u64>,
    station: Option<String>,
    system: Option<String>,
    lines: Vec<SaleLine>,
}
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum TripStatus {
    Active,
    Paused,
    Interrupted,
    AwaitingSale,
    Completed,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Trip {
    id: String,
    name: String,
    status: TripStatus,
    started_at: i64,
    status_at: i64,
    ended_at: Option<i64>,
    tracked_ms: i64,
    systems: BTreeMap<String, String>,
    bodies: BTreeSet<BodyKey>,
    #[serde(default)]
    signal_counts: BTreeMap<String, u64>,
    species: BTreeSet<String>,
    analyses: u64,
    interrupted_chains: u64,
    base_sales: u64,
    bonuses: u64,
    incomplete_sales: u64,
}
impl Trip {
    fn change(&mut self, status: TripStatus, at: i64) {
        if self.status == TripStatus::Active {
            self.tracked_ms += (at - self.status_at).max(0);
        }
        self.status = status;
        self.status_at = at;
        if status == TripStatus::Completed {
            self.ended_at = Some(at);
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase", deny_unknown_fields)]
struct Settings {
    guidance: bool,
    estimates: bool,
    notices: bool,
    distance_unit: String,
    heading: bool,
    show_environment: bool,
    conditional_bonus: bool,
    north_up: bool,
    margin_m: u32,
    freshness_seconds: u32,
    history_limit: usize,
}
impl Default for Settings {
    fn default() -> Self {
        Self {
            guidance: true,
            estimates: true,
            notices: true,
            distance_unit: "metric".into(),
            heading: true,
            show_environment: true,
            conditional_bonus: true,
            north_up: false,
            margin_m: 12,
            freshness_seconds: 10,
            history_limit: MAX_EXPEDITIONS,
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Waypoint {
    id: String,
    name: String,
    body: BodyKey,
    point: Point,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
pub struct ExoHud {
    settings: Settings,
    chain: Option<Chain>,
    chains: VecDeque<Chain>,
    ledger: BTreeMap<String, Entry>,
    sales: VecDeque<Sale>,
    base_sales: u64,
    bonuses: u64,
    incomplete_sales: u64,
    audit: VecDeque<AuditRow>,
    trip: Option<Trip>,
    trips: VecDeque<Trip>,
    floor: i64,
    at: Option<i64>,
    seen: BTreeSet<String>,
    ignored: u64,
    missing_coordinates: u64,
    hydrated: bool,
    located_at: i64,
    last_analysis: Option<String>,
    waypoints: Vec<Waypoint>,
    surface_left: bool,
}

pub fn scope(c: &Commander) -> String {
    crate::db::digest(c.id.as_bytes())[..16].to_owned()
}

impl ExoHud {
    fn retire_chain(&mut self, state: ChainStatus, at: i64) {
        if let Some(mut chain) = self.chain.take() {
            if chain.status != ChainStatus::Analysed {
                chain.status = state;
                chain.updated_at = at;
            }
            self.chains.push_front(chain);
            self.chains.truncate(MAX_CHAINS);
        }
    }

    fn qualify(&mut self, v: &Value, at: i64) -> Option<String> {
        if at < self.floor || self.at.is_some_and(|last| at < last) {
            self.ignored += 1;
            return None;
        }
        let id = crate::db::digest(v.to_string().as_bytes());
        if self.at != Some(at) {
            self.seen.clear();
            self.at = Some(at);
        }
        if self.seen.len() >= 4096 || !self.seen.insert(id.clone()) {
            self.ignored += 1;
            return None;
        }
        Some(id)
    }

    fn record_scan(&mut self, c: &Commander, v: &Value, id: String, at: i64, cached: bool) {
        let Some(body) = BodyKey::from_scan(v) else {
            self.ignored += 1;
            return;
        };
        let Some(species) = symbol(&text(v, "Species")) else {
            self.ignored += 1;
            return;
        };
        let genus = symbol(&text(v, "Genus"));
        let variant = symbol(&text(v, "Variant"));
        let event = text(v, "ScanType").to_ascii_lowercase();
        if !matches!(event.as_str(), "log" | "sample" | "analyse") {
            self.ignored += 1;
            return;
        }
        let existing = self.chain.as_ref().is_some_and(|row| {
            row.status != ChainStatus::Analysed && row.matches(&body, &species, variant.as_deref())
        });
        if event == "analyse"
            && self.ledger.values().any(|entry| {
                entry.body == body
                    && entry.species == species
                    && entry.status != Balance::Lost
                    && (entry.variant == variant || entry.variant.is_none() || variant.is_none())
            })
        {
            return;
        }
        if event == "sample" && existing {
            let chain = self.chain.as_mut().expect("active chain");
            if chain.progress == Some(2) {
                if chain.pending_final.is_none() {
                    let position = (!cached)
                        .then(|| {
                            site_position(
                                c,
                                &body,
                                at,
                                self.located_at,
                                true,
                                i64::from(self.settings.freshness_seconds) * 1000,
                            )
                        })
                        .flatten()
                        .map(|(_, p)| p)
                        .filter(|point| {
                            chain
                                .positions
                                .iter()
                                .flatten()
                                .all(|other| other.at != point.at)
                        });
                    chain.pending_final = Some((at, position));
                }
                return;
            }
            if chain.progress.is_none() && !chain.positions.is_empty() {
                return;
            }
        }
        if !existing || event == "log" {
            self.retire_chain(ChainStatus::Abandoned, at);
            let species_name = name(v, "Species_Localised")
                .or_else(|| reference().species(&species).map(|s| s.name.clone()))
                .unwrap_or_else(|| species.clone());
            self.chain = Some(Chain {
                id: id.clone(),
                body: body.clone(),
                genus: genus.clone(),
                species: species.clone(),
                variant: variant.clone(),
                species_name,
                variant_name: name(v, "Variant_Localised"),
                status: ChainStatus::UnknownProgress,
                progress: None,
                positions: vec![],
                sample_times: vec![],
                pending_final: None,
                was_logged: v["WasLogged"].as_bool(),
                started_at: at,
                updated_at: at,
                source: id.clone(),
                cached,
            });
        }
        let chain = self.chain.as_mut().expect("active chain");
        chain.genus = genus.or(chain.genus.take());
        chain.variant = variant.or(chain.variant.take());
        chain.variant_name = name(v, "Variant_Localised").or(chain.variant_name.take());
        chain.updated_at = at;
        chain.source = id.clone();
        chain.cached = cached;
        chain.was_logged = v["WasLogged"].as_bool().or(chain.was_logged);
        let mut accepted = false;
        match event.as_str() {
            "log" => {
                chain.progress = Some(1);
                chain.status = ChainStatus::Identified;
                accepted = true;
            }
            "sample" => {
                if chain.progress == Some(1) {
                    chain.progress = Some(2);
                    chain.status = ChainStatus::Sampling;
                    accepted = true;
                } else if chain.progress.is_none() && chain.positions.is_empty() {
                    accepted = true;
                }
                // A third Sample cannot establish analysis. Keep the two confirmed stages until Analyse.
            }
            "analyse" => {
                chain.progress = Some(3);
                chain.status = ChainStatus::Analysed;
                accepted = true;
            }
            _ => {}
        }
        if accepted && chain.positions.len() < 3 {
            let mut observed_at = at;
            let provisional = if event == "analyse" {
                chain.pending_final.take()
            } else {
                None
            };
            let position = if let Some((sample_at, position)) = provisional {
                observed_at = sample_at;
                position.filter(|_| (0..=30_000).contains(&(at - sample_at)))
            } else {
                (!cached)
                    .then(|| {
                        site_position(
                            c,
                            &body,
                            at,
                            self.located_at
                                .max(chain.started_at.saturating_sub(COORDINATE_WINDOW)),
                            true,
                            i64::from(self.settings.freshness_seconds) * 1000,
                        )
                    })
                    .flatten()
                    .map(|(_, p)| p)
                    .filter(|p| {
                        chain
                            .positions
                            .iter()
                            .flatten()
                            .all(|previous| previous.at != p.at)
                    })
            };
            if position.is_none() {
                self.missing_coordinates += 1;
            }
            chain.positions.push(position);
            chain.sample_times.push(observed_at);
        }
        if let Some(trip) = self
            .trip
            .as_mut()
            .filter(|t| t.status == TripStatus::Active)
        {
            trip.bodies.insert(body.clone());
            trip.species.insert(species.clone());
        }
        if event != "analyse" {
            return;
        }
        self.last_analysis = Some(id.clone());
        let expedition = self
            .trip
            .as_mut()
            .filter(|t| t.status == TripStatus::Active)
            .map(|t| {
                t.analyses += 1;
                t.id.clone()
            });
        self.ledger.entry(id.clone()).or_insert(Entry {
            id,
            body,
            species: species.clone(),
            genus: chain.genus.clone(),
            species_name: chain.species_name.clone(),
            variant: chain.variant.clone(),
            at,
            base_estimate: crate::explorer_notices::organic_base_value(&species),
            status: Balance::Unsold,
            expedition,
            sale: None,
            cached,
        });
    }

    fn record_sale(&mut self, c: &Commander, v: &Value, id: String, at: i64) {
        let Some(rows) = v["BioData"]
            .as_array()
            .filter(|v| !v.is_empty() && v.len() <= 2048)
        else {
            self.ignored += 1;
            return;
        };
        let mut lines = Vec::new();
        for row in rows {
            let Some(base) = row["Value"].as_u64() else {
                self.incomplete_sales += 1;
                continue;
            };
            let bonus = row["Bonus"].as_u64();
            let species = symbol(&text(row, "Species"));
            let variant = symbol(&text(row, "Variant"));
            let candidates: Vec<_> = if let Some(species) = species.as_deref() {
                self.ledger
                    .values_mut()
                    .filter(|entry| {
                        entry.at <= at
                            && entry.species == species
                            && matches!(entry.status, Balance::Unsold | Balance::Uncertain)
                            && (variant.is_none()
                                || entry.variant.is_none()
                                || entry.variant == variant)
                    })
                    .collect()
            } else {
                vec![]
            };
            let count = candidates.len();
            let mut matched = None;
            if count == 1 && candidates[0].status == Balance::Unsold {
                let entry = candidates
                    .into_iter()
                    .next()
                    .expect("unique eligible sale match");
                entry.status = Balance::Sold;
                entry.sale = Some(id.clone());
                matched = Some(entry.id.clone());
                if let Some(trip) = self
                    .trip
                    .iter_mut()
                    .chain(self.trips.iter_mut())
                    .find(|t| entry.expedition.as_deref() == Some(&t.id))
                {
                    trip.base_sales = trip.base_sales.saturating_add(base);
                    trip.bonuses = trip.bonuses.saturating_add(bonus.unwrap_or(0));
                    if bonus.is_none() {
                        trip.incomplete_sales += 1;
                    }
                }
            } else {
                for entry in candidates {
                    entry.status = Balance::Uncertain;
                }
            }
            if matched.is_none() || bonus.is_none() {
                self.incomplete_sales += 1;
            }
            self.base_sales = self.base_sales.saturating_add(base);
            self.bonuses = self.bonuses.saturating_add(bonus.unwrap_or(0));
            lines.push(SaleLine {
                species,
                variant,
                base,
                bonus,
                matched,
                candidates: count,
            });
        }
        if !lines.is_empty() {
            let market = v["MarketID"].as_u64();
            let docked_market = c.system.as_ref().and_then(|s| s.station.market_id);
            // The station's name and system as the system record holds them while docked.
            let docked = json!(c.system);
            self.sales.push_front(Sale {
                id,
                at,
                market,
                station: (market.is_some() && market == docked_market)
                    .then(|| name(&docked, "StationName"))
                    .flatten(),
                system: name(v, "system")
                    .or_else(|| name(v, "StarSystem"))
                    .or_else(|| {
                        (market.is_some() && market == docked_market)
                            .then(|| name(&docked, "StarSystem"))
                            .flatten()
                    }),
                lines,
            });
            self.sales.truncate(MAX_SALES);
        }
    }

    fn watch(&mut self, c: &Commander, v: &Value, cached: bool, at: i64) {
        let event = event_name(v);
        if event == "Status" {
            if cached {
                return;
            }
            if let Some(chain) = self.chain.as_mut().filter(|chain| !chain.cached) {
                if chain.positions.iter().flatten().any(|point| point.at == at) {
                    return;
                }
                if let Some((sample_at, position)) = chain.pending_final.as_mut() {
                    if position.is_none() {
                        if let Some((_, point)) = site_position(
                            c,
                            &chain.body,
                            *sample_at,
                            self.located_at,
                            true,
                            i64::from(self.settings.freshness_seconds) * 1000,
                        ) {
                            *position = Some(point);
                            return;
                        }
                    }
                }
                for (i, sample_at) in chain.sample_times.iter().enumerate().rev() {
                    if chain.positions[i].is_some() {
                        continue;
                    }
                    let Some((_, point)) = site_position(
                        c,
                        &chain.body,
                        *sample_at,
                        self.located_at,
                        true,
                        i64::from(self.settings.freshness_seconds) * 1000,
                    ) else {
                        continue;
                    };
                    chain.positions[i] = Some(point);
                    self.missing_coordinates = self.missing_coordinates.saturating_sub(1);
                    break;
                }
            }
            return;
        }
        let same_location = matches!(event, "Touchdown" | "Disembark" | "Liftoff" | "Embark");
        let boundary = matches!(
            event,
            "LoadGame"
                | "Shutdown"
                | "Died"
                | "Resurrect"
                | "Location"
                | "FSDJump"
                | "CarrierJump"
                | "StartJump"
                | "SupercruiseEntry"
                | "LeaveBody"
                | "ApproachBody"
        );
        let scans = matches!(event, "Scan" | "SAASignalsFound" | "FSSBodySignals");
        if !boundary
            && !same_location
            && !scans
            && !matches!(event, "ScanOrganic" | "SellOrganicData")
        {
            return;
        }
        let Some(id) = self.qualify(v, at) else {
            return;
        };
        if boundary || same_location {
            self.located_at = at;
        }
        if matches!(
            event,
            "LeaveBody"
                | "StartJump"
                | "FSDJump"
                | "CarrierJump"
                | "SupercruiseEntry"
                | "Shutdown"
                | "Died"
        ) {
            self.surface_left = true;
        } else if matches!(
            event,
            "Location" | "Touchdown" | "ApproachBody" | "Disembark"
        ) {
            self.surface_left = false;
        }
        if boundary {
            if self
                .chain
                .as_ref()
                .is_some_and(|chain| chain.status != ChainStatus::Analysed)
            {
                if let Some(trip) = self
                    .trip
                    .as_mut()
                    .filter(|trip| trip.status == TripStatus::Active)
                {
                    trip.interrupted_chains += 1;
                }
            }
            self.retire_chain(ChainStatus::Interrupted, at);
        }
        if matches!(event, "Shutdown" | "LoadGame" | "Died") {
            if let Some(trip) = self
                .trip
                .as_mut()
                .filter(|trip| trip.status == TripStatus::Active)
            {
                trip.change(TripStatus::Interrupted, at);
            }
        }
        if let Some(trip) = self
            .trip
            .as_mut()
            .filter(|trip| trip.status == TripStatus::Active)
        {
            let address = v["SystemAddress"]
                .as_u64()
                .or(c.system_address().map(|a| a.0));
            if let Some(addr) = address.filter(|_| trip.systems.len() < 2048) {
                let key = addr.to_string();
                let system = c
                    .explorer
                    .systems
                    .get(&key)
                    .and_then(|row| crate::journal_fields::display_name(&row.name, 100));
                trip.systems
                    .entry(key)
                    .or_insert_with(|| system.unwrap_or_default());
                if scans && trip.bodies.len() < 8192 {
                    if let Some(body) = v["BodyID"].as_u64() {
                        if let Some(count) = v["Signals"].as_array().and_then(|rows| {
                            rows.iter()
                                .filter(|row| {
                                    text(row, "Type")
                                        .to_ascii_lowercase()
                                        .contains("biological")
                                })
                                .try_fold(0u64, |sum, row| sum.checked_add(row["Count"].as_u64()?))
                        }) {
                            trip.signal_counts.insert(format!("{addr}:{body}"), count);
                        }
                        trip.bodies.insert(BodyKey {
                            address: addr.to_string(),
                            id: body,
                        });
                    }
                }
            }
        }
        match event {
            "ScanOrganic" => self.record_scan(c, v, id, at, cached),
            "SellOrganicData" => self.record_sale(c, v, id, at),
            "Died" => {
                let mut affected = 0;
                for entry in self
                    .ledger
                    .values_mut()
                    .filter(|entry| entry.status == Balance::Unsold)
                {
                    entry.status = Balance::Uncertain;
                    affected += 1;
                }
                self.audit.push_front(AuditRow::DeathObserved {
                    at,
                    affected,
                    source: id,
                });
                self.audit.truncate(200);
            }
            _ => {}
        }
    }
}

pub fn observe(c: &mut Commander, v: &Value, historical: bool, at: i64) {
    if !matches!(
        Some(event_name(v)),
        Some(
            "LoadGame"
                | "Shutdown"
                | "Died"
                | "Resurrect"
                | "Location"
                | "FSDJump"
                | "CarrierJump"
                | "StartJump"
                | "SupercruiseEntry"
                | "LeaveBody"
                | "ApproachBody"
                | "Touchdown"
                | "Disembark"
                | "Liftoff"
                | "Embark"
                | "Scan"
                | "SAASignalsFound"
                | "FSSBodySignals"
                | "ScanOrganic"
                | "SellOrganicData"
                | "Status"
        )
    ) {
        return;
    }
    let mut state = std::mem::take(&mut c.operations.exo_hud);
    state.hydrated = true;
    state.watch(c, v, historical, at);
    c.operations.exo_hud = state;
}

pub fn needs_hydration(c: &Commander) -> bool {
    !c.operations.exo_hud.hydrated
        && (c.explorer.organics.values().any(|row| row.complete)
            || c.explorer
                .sales
                .values()
                .any(|row| row.event == "SellOrganicData"))
}

/// Rebuilds the exobiology ledger from the explorer records of a save made before it existed. `deaths` are the times
/// of the commander's recorded deaths (from the explorer history), which make unsold data uncertain.
pub fn hydrate(c: &mut Commander, deaths: &[String]) {
    if !needs_hydration(c) {
        return;
    }
    let mut state = std::mem::take(&mut c.operations.exo_hud);
    state.hydrated = true;
    if !state.ledger.is_empty() || state.at.is_some() {
        c.operations.exo_hud = state;
        return;
    }
    // Records in time order: analyses, then organic sales, then deaths at the same time. Each is identified by the
    // digest of its stored JSON (`Value` objects serialise with sorted keys), as before it was typed.
    enum Hydrated<'a> {
        Analysis(&'a crate::explorer_records::Organic),
        Sale(&'a crate::explorer_records::Sale),
        Death,
    }
    let mut records = Vec::new();
    for row in c.explorer.organics.values().filter(|row| row.complete) {
        if let Some(at) = row.completed_at.as_deref().and_then(timestamp_ms) {
            records.push((at, 0, Hydrated::Analysis(row)));
        }
    }
    for row in c
        .explorer
        .sales
        .values()
        .filter(|row| row.event == "SellOrganicData")
    {
        if let Some(at) = timestamp_ms(&row.timestamp) {
            records.push((at, 1, Hydrated::Sale(row)));
        }
    }
    for at in deaths.iter().filter_map(|stamp| timestamp_ms(stamp)) {
        records.push((at, 2, Hydrated::Death));
    }
    records.sort_by_key(|(at, rank, _)| (*at, *rank));
    for (at, _, record) in records {
        let stored = match record {
            Hydrated::Analysis(row) => json!(row),
            Hydrated::Sale(row) => json!(row),
            Hydrated::Death => Value::Null,
        };
        let id = crate::db::digest(stored.to_string().as_bytes());
        match record {
            Hydrated::Analysis(row) => {
                let (Some(address), Some(body), Some(species)) = (
                    row.system_address,
                    row.body_id,
                    symbol(row.species.as_deref().unwrap_or_default()),
                ) else {
                    continue;
                };
                state.ledger.entry(id.clone()).or_insert(Entry {
                    id,
                    body: BodyKey {
                        address: address.to_string(),
                        id: body,
                    },
                    species: species.clone(),
                    species_name: organic_name(&row.species_localised, &row.species)
                        .unwrap_or_else(|| species.clone()),
                    genus: symbol(row.genus.as_deref().unwrap_or_default()),
                    variant: symbol(row.variant.as_deref().unwrap_or_default()),
                    at,
                    base_estimate: crate::explorer_notices::organic_base_value(&species),
                    status: Balance::Unsold,
                    expedition: None,
                    sale: None,
                    cached: true,
                });
            }
            Hydrated::Sale(_) => state.record_sale(c, &stored, id, at),
            Hydrated::Death => {
                for entry in state
                    .ledger
                    .values_mut()
                    .filter(|entry| entry.status == Balance::Unsold)
                {
                    entry.status = Balance::Uncertain;
                }
            }
        }
        state.at = Some(at);
    }
    // Older indexes lack enough ordering and position context to restore a live chain.
    if state.at.is_some() {
        state.at = state.at.map(|at| at.saturating_add(1));
    }
    c.operations.exo_hud = state;
}

fn active_body(c: &Commander) -> Option<BodyKey> {
    let state = &c.operations.exo_hud;
    let addr = c.system_address()?.to_string();
    let sys = c.explorer.systems.get(&addr)?;
    let wanted = c
        .companion
        .status
        .as_ref()
        .filter(|row| {
            row.frameshift_available == Some(true)
                && row.frameshift_system_address.as_deref() == Some(addr.as_str())
                && row
                    .timestamp
                    .as_deref()
                    .and_then(timestamp_ms)
                    .is_some_and(|at| at >= state.located_at)
                && row.flags.is_some_and(|flags| {
                    is_set(flags, flags::HAS_LAT_LONG)
                        && !any_set(flags, &[flags::SUPERCRUISE, flags::FSD_JUMP])
                })
        })
        .and_then(|row| row.body_name.as_deref())
        .filter(|n| !n.is_empty())
        .or_else(|| {
            (!state.surface_left)
                .then(|| {
                    c.system
                        .as_ref()
                        .and_then(|s| s.body.as_deref())
                        .filter(|n| !n.is_empty())
                })
                .flatten()
        })?;
    let id = sys.body_ids.iter().find_map(|(id, key)| {
        c.surface_bodies
            .get(key)
            .filter(|row| row.body == wanted)
            .and_then(|_| id.parse().ok())
    })?;
    Some(BodyKey { address: addr, id })
}

/// An organism's display name: the localised name when the game gave one, otherwise the symbol.
fn organic_name(localised: &Option<String>, symbol: &Option<String>) -> Option<String> {
    let name = localised
        .as_deref()
        .filter(|n| !n.is_empty())
        .or(symbol.as_deref())?;
    crate::journal_fields::display_name(name, 100)
}
fn body_name(c: &Commander, body: &BodyKey) -> Option<String> {
    body.row(c)
        .and_then(|row| crate::journal_fields::display_name(&row.body, 100))
}

fn navigation(
    chain: &Chain,
    current: Point,
    radius: f64,
    allow_heading: bool,
    margin_m: u32,
) -> Guidance {
    let threshold = separation(chain.genus.as_deref(), &chain.species);
    let known: Vec<_> = chain
        .positions
        .iter()
        .enumerate()
        .filter_map(|(i, point)| {
            point.map(|point| (i + 1, point, distance(current, point, radius)))
        })
        .collect();
    let closest = known.iter().map(|(_, _, d)| *d).min_by(f64::total_cmp);
    let complete = chain
        .progress
        .is_some_and(|n| usize::from(n) == known.len())
        && !known.is_empty();
    // Includes coordinate quantisation and short observation lag. A sampler still decides acceptance.
    let margin = (radius * 0.0005_f64.to_radians()).max(f64::from(margin_m));
    let state = match (threshold, closest) {
        (Some(t), Some(d)) if d < t - margin => GuidanceStatus::MoreSeparation,
        (Some(t), Some(d)) if complete && d >= t + margin => GuidanceStatus::OutsideRecorded,
        (Some(_), Some(_)) if complete => GuidanceStatus::NearBoundary,
        _ => GuidanceStatus::Unknown,
    };
    let heading = if allow_heading
        && complete
        && matches!(
            state,
            GuidanceStatus::MoreSeparation | GuidanceStatus::NearBoundary
        ) {
        threshold.and_then(|threshold| {
            let headings: Vec<_> = bearing(known.last()?.1, current)
                .into_iter()
                .chain((0..24).map(|i| f64::from(i * 15)))
                .collect();
            let safe = threshold + margin;
            [0.35, 0.7, 1.0, 1.5, 2.].into_iter().find_map(|factor| {
                let step = (safe * factor).min(radius * PI / 4.);
                headings
                    .iter()
                    .map(|head| {
                        let target = project(current, *head, step, radius);
                        let clearance = known
                            .iter()
                            .map(|(_, point, _)| distance(target, *point, radius))
                            .fold(f64::INFINITY, f64::min);
                        (*head, clearance)
                    })
                    .filter(|(_, clearance)| *clearance >= safe)
                    .max_by(|a, b| a.1.total_cmp(&b.1))
                    .map(|(head, _)| Heading {
                        degrees: head,
                        projection_m: step,
                    })
            })
        })
    } else {
        None
    };
    Guidance {
        status: state,
        reference_m: threshold,
        nearest_m: closest,
        remaining_radial_m: closest.zip(threshold).map(|(d, t)| (t - d).max(0.)),
        precision_m: margin,
        complete_coordinates: complete,
        heading,
        distance_per_sample: known
            .iter()
            .map(|(i, p, d)| SampleDistance {
                index: *i,
                distance_m: *d,
                bearing_to: bearing(current, *p),
                remaining_radial_m: threshold.map(|t| (t - d).max(0.)),
            })
            .collect(),
    }
}

fn value_summary<'a>(entries: impl Iterator<Item = &'a Entry>) -> Value {
    let (mut unsold, mut uncertain, mut unknown, mut known, mut base, mut lost) =
        (0, 0, 0, 0, 0u64, 0);
    for entry in entries {
        match entry.status {
            Balance::Unsold => {
                unsold += 1;
                if let Some(value) = entry.base_estimate {
                    base = base.saturating_add(value);
                    known += 1;
                } else {
                    unknown += 1;
                }
            }
            Balance::Uncertain => uncertain += 1,
            Balance::Lost => lost += 1,
            Balance::Sold => {}
        }
    }
    json!({"unsold":unsold,"uncertain":uncertain,"lost":lost,"unknownPrices":unknown,
        "baseEstimate":(known > 0).then_some(base),"conditionalBonus":(known > 0).then(|| base.saturating_mul(4))})
}

fn trip_view(state: &ExoHud, trip: &Trip, now: i64, detail: bool) -> Expedition {
    let tracked = trip.tracked_ms
        + if trip.status == TripStatus::Active {
            (now - trip.status_at).max(0)
        } else {
            0
        };
    Expedition {
        id: trip.id.clone(),
        name: trip.name.clone(),
        status: trip.status,
        status_at: trip.status_at,
        started_at: trip.started_at,
        ended_at: trip.ended_at,
        // Durations change with time even while the journal is idle. Leave them to the inspector.
        elapsed_ms: detail.then(|| (trip.ended_at.unwrap_or(now) - trip.started_at).max(0)),
        tracked_ms: detail.then_some(tracked),
        system_count: trip.systems.len(),
        body_count: trip.bodies.len(),
        species_count: trip.species.len(),
        analyses: trip.analyses,
        interrupted_chains: trip.interrupted_chains,
        biological_signals: trip
            .signal_counts
            .values()
            .copied()
            .fold(0u64, u64::saturating_add),
        base_sales: trip.base_sales,
        bonuses: trip.bonuses,
        incomplete_sales: trip.incomplete_sales,
        details: detail.then(|| ExpeditionDetails {
            systems: trip.systems.clone(),
            bodies: trip.bodies.clone(),
            species: json!(trip.species),
            inventory: value_summary(
                state
                    .ledger
                    .values()
                    .filter(|entry| entry.expedition.as_deref() == Some(&trip.id)),
            ),
        }),
    }
}

/// What the exobiology view shows now: sent to the screens as JSON and read field by field by the Tactical HUD.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExobiologyView {
    pub scope: String,
    /// The sampling chain on the current body.
    pub chain: Option<Chain>,
    pub survey: Option<Value>,
    pub position: Option<Position>,
    pub guidance: Option<Guidance>,
    pub inventory: Option<Value>,
    pub trip: Option<Expedition>,
    pub notices: bool,
    pub distance_unit: String,
    pub freshness_seconds: u32,
    pub north_up: bool,
    pub show_environment: bool,
    /// Only with `detail`; `null` otherwise.
    pub waypoints: Option<Vec<Value>>,
    pub base_sales: u64,
    pub bonuses: u64,
    pub incomplete_sales: u64,
    pub last_sale: Option<SaleRef>,
    pub last_analysis: Option<String>,
    /// The newest death in the reconciliation history.
    pub last_loss: Option<AuditRow>,
    /// Only with `detail`: settings, bodies, chains, ledger and diagnostics for the settings screen.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<Value>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct SaleRef {
    pub id: String,
    pub at: i64,
}

/// Where the commander is on the surface, from Status.json.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Position {
    pub point: Point,
    pub heading: Option<f64>,
    pub altitude_m: Option<f64>,
    pub health: Option<f64>,
    pub oxygen: Option<f64>,
    pub temperature_k: Option<f64>,
    pub context: Context,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Context {
    OnFoot,
    Srv,
    Landed,
}

/// How far the commander is from the chain's earlier samples.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum GuidanceStatus {
    MoreSeparation,
    OutsideRecorded,
    NearBoundary,
    Unknown,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Guidance {
    pub status: GuidanceStatus,
    pub reference_m: Option<f64>,
    pub nearest_m: Option<f64>,
    pub remaining_radial_m: Option<f64>,
    pub precision_m: f64,
    pub complete_coordinates: bool,
    pub heading: Option<Heading>,
    pub distance_per_sample: Vec<SampleDistance>,
}

/// A suggested direction to walk for the next sample.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Heading {
    pub degrees: f64,
    pub projection_m: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SampleDistance {
    pub index: usize,
    pub distance_m: f64,
    pub bearing_to: Option<f64>,
    pub remaining_radial_m: Option<f64>,
}

/// An exobiology expedition's totals. Durations and the per-trip lists are only in the detailed view.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Expedition {
    pub id: String,
    pub name: String,
    pub status: TripStatus,
    pub status_at: i64,
    pub started_at: i64,
    pub ended_at: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub elapsed_ms: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tracked_ms: Option<i64>,
    pub system_count: usize,
    pub body_count: usize,
    pub species_count: usize,
    pub analyses: u64,
    pub interrupted_chains: u64,
    pub biological_signals: u64,
    pub base_sales: u64,
    pub bonuses: u64,
    pub incomplete_sales: u64,
    #[serde(flatten, skip_serializing_if = "Option::is_none")]
    pub details: Option<ExpeditionDetails>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct ExpeditionDetails {
    pub systems: BTreeMap<String, String>,
    pub bodies: BTreeSet<BodyKey>,
    pub species: Value,
    pub inventory: Value,
}

/// The exobiology view as JSON, for the screens.
pub fn view(c: &Commander, now: i64, detail: bool) -> Value {
    serde_json::to_value(view_data(c, now, detail)).expect("exobiology view serialises")
}

pub fn view_data(c: &Commander, now: i64, detail: bool) -> ExobiologyView {
    let state = &c.operations.exo_hud;
    let current_body = active_body(c);
    let chain = state
        .chain
        .as_ref()
        .filter(|chain| !chain.cached && current_body.as_ref() == Some(&chain.body));
    let current = current_body.as_ref().and_then(|body| {
        site_position(
            c,
            body,
            now,
            state.located_at.max(
                c.companion
                    .surface_session
                    .as_ref()
                    .and_then(|row| timestamp_ms(&row.timestamp))
                    .unwrap_or_default(),
            ),
            false,
            i64::from(state.settings.freshness_seconds) * 1000,
        )
    });
    let row = current_body.as_ref().and_then(|body| body.row(c));
    let radius = current
        .and_then(|(status, _)| status.planet_radius.filter(|m| *m > 0.))
        .or_else(|| row.and_then(|row| row.radius).filter(|m| *m > 0.));
    let guidance = chain
        .filter(|chain| chain.status != ChainStatus::Analysed)
        .zip(current)
        .zip(radius)
        .filter(|_| state.settings.guidance)
        .map(|((chain, (_, point)), radius)| {
            navigation(
                chain,
                point,
                radius,
                state.settings.heading,
                state.settings.margin_m,
            )
        });
    let waypoints: Vec<_> = state
        .waypoints
        .iter()
        .filter(|point| Some(&point.body) == current_body.as_ref())
        .map(|waypoint| {
            let nav = radius.zip(current).map(|(r, (_, from))| {
                (
                    distance(from, waypoint.point, r),
                    bearing(from, waypoint.point),
                )
            });
            json!({"point":waypoint.point,"name":waypoint.name,"id":waypoint.id,
            "distanceM":nav.map(|(d,_)|d),"bearing":nav.and_then(|(_,head)|head)})
        })
        .collect();
    let position = current.map(|(status, point)| Position {
        point,
        heading: status.heading.filter(|v| (0. ..=360.).contains(v)),
        altitude_m: status.altitude,
        health: status.health.filter(|v| (0. ..=1.).contains(v)),
        oxygen: status.oxygen.filter(|v| (0. ..=1.).contains(v)),
        temperature_k: status.temperature.filter(|v| *v > 0.),
        context: if foot(status) {
            Context::OnFoot
        } else if is_set(status.flags.unwrap_or_default(), flags::IN_SRV) {
            Context::Srv
        } else {
            Context::Landed
        },
    });
    let survey = row.map(|row| {
        json!({"body":row.body,"system":row.system,"signals":row.biological_signals(),
        "genera":row.genuses,"gravityG":row.surface_gravity.filter(|v|*v>=0.).map(|v|v/9.80665),
        "atmosphere":row.atmosphere,"surfaceTemperatureK":row.surface_temperature,
        "pressurePa":row.surface_pressure,"radiusM":radius,"landable":row.landable,
        "scannedAt":row.scanned_at,"mappedAt":row.mapped_at})
    });
    let inventory = state.settings.estimates.then(|| {
        let mut totals = value_summary(state.ledger.values());
        if !state.settings.conditional_bonus {
            totals["conditionalBonus"] = Value::Null;
        }
        totals
    });
    let details = detail.then(|| {
        let bodies:Vec<_> = c.explorer.current_system.parse::<u64>().ok().and_then(|addr| c.explorer.systems.get(&addr.to_string()).map(|sys| (addr,sys)))
            .into_iter().flat_map(|(addr,sys)| sys.body_ids.iter().filter_map(move |(id,key)| {
                let row = c.surface_bodies.get(key)?;
                let count = row.biological_signals();
                if count.is_none() && row.landable != Some(true) && row.mapped_at.is_none() { return None; }
                let body = BodyKey{address:addr.to_string(),id:id.parse().ok()?};
                let prefix = format!("{}:{}:",body.address,body.id);
                let identified = c.explorer.organics.range(prefix.clone()..)
                    .take_while(|(key,_)|key.starts_with(&prefix))
                    .map(|(_,r)|json!({"species":organic_name(&r.species_localised,&r.species),
                        "variant":organic_name(&r.variant_localised,&r.variant),"complete":r.complete})).collect::<Vec<_>>();
                Some(json!({"key":body,"body":row.body,"signals":count,"identified":identified,
                    "genera":row.genuses,"analysed":identified.iter().filter(|r|r["complete"]==true).count(),
                    "radius":row.radius,"landable":row.landable,"atmosphere":row.atmosphere,"mappedAt":row.mapped_at}))
            })).take(300).collect();
        let mut ledger: Vec<_> = state.ledger.values().collect();
        ledger.sort_by_key(|entry| std::cmp::Reverse(entry.at));
        let ledger: Vec<_> = ledger
            .into_iter()
            .take(500)
            .map(|entry| json!({"entry":entry,"bodyName":body_name(c,&entry.body)}))
            .collect();
        json!({"settings":state.settings,"bodies":bodies,"chains":state.chains,"ledger":ledger,
            "ledgerCount":state.ledger.len(),"sales":state.sales,"expeditions":state.trips.iter().map(|trip|trip_view(state,trip,now,true)).collect::<Vec<_>>(),
            "audit":state.audit,"ignored":state.ignored,"missingCoordinates":state.missing_coordinates,"eventAt":state.at})
    });
    ExobiologyView {
        scope: scope(c),
        chain: chain.cloned(),
        survey,
        position,
        guidance,
        inventory,
        trip: state
            .trip
            .as_ref()
            .map(|trip| trip_view(state, trip, now, detail)),
        notices: state.settings.notices,
        distance_unit: state.settings.distance_unit.clone(),
        freshness_seconds: state.settings.freshness_seconds,
        north_up: state.settings.north_up,
        show_environment: state.settings.show_environment,
        waypoints: detail.then_some(waypoints),
        base_sales: state.base_sales,
        bonuses: state.bonuses,
        incomplete_sales: state.incomplete_sales,
        last_sale: state.sales.front().map(|sale| SaleRef {
            id: sale.id.clone(),
            at: sale.at,
        }),
        last_analysis: state.last_analysis.clone(),
        last_loss: state
            .audit
            .iter()
            .find(|row| matches!(row, AuditRow::DeathObserved { .. }))
            .cloned(),
        details,
    }
}

fn valid_name(value: &Value) -> CommandResult<String> {
    let label = value.as_str().unwrap_or_default().trim();
    if label.is_empty() || label.chars().count() > 80 || label.chars().any(|c| c.is_control()) {
        return Err(AppError::localized(
            ErrorCode::InvalidInput,
            Message::ExpeditionName,
        ));
    }
    Ok(label.to_owned())
}

pub fn control(c: &mut Commander, action: &str, data: Value, now: i64) -> CommandResult<()> {
    let waypoint_body = if action == "addWaypoint" {
        active_body(c)
    } else {
        None
    };
    let state = &mut c.operations.exo_hud;
    match action {
        "settings" => {
            let prefs: Settings =
                serde_json::from_value(data).map_err(|_| "Invalid Exobiology preferences.")?;
            if !matches!(prefs.distance_unit.as_str(), "metric" | "kilometres")
                || !(5..=500).contains(&prefs.margin_m)
                || !(2..=30).contains(&prefs.freshness_seconds)
                || !(5..=MAX_EXPEDITIONS).contains(&prefs.history_limit)
            {
                return Err("Choose valid Exobiology preferences.".into());
            }
            state.settings = prefs;
        }
        "addWaypoint" => {
            if state.waypoints.len() >= 50 {
                return Err(AppError::localized(
                    ErrorCode::Refused,
                    Message::ExpeditionWaypointLimit,
                ));
            }
            let body = waypoint_body.ok_or_else(|| {
                AppError::localized(ErrorCode::Refused, Message::ExpeditionBodyRequired)
            })?;
            let name = valid_name(&data["name"])?;
            let point = point(data["latitude"].as_f64(), data["longitude"].as_f64(), now)
                .ok_or_else(|| {
                    AppError::localized(ErrorCode::InvalidInput, Message::ExpeditionCoordinates)
                })?;
            state.waypoints.push(Waypoint {
                id: format!("waypoint-{now}"),
                name,
                body,
                point,
            });
        }
        "removeWaypoint" => {
            let id = data.as_str().ok_or("Choose a waypoint to remove.")?;
            state.waypoints.retain(|point| point.id != id);
        }
        "start" if state.trip.is_none() => {
            state.trip = Some(Trip {
                id: format!("exo-{now}"),
                name: valid_name(&data)?,
                status: TripStatus::Active,
                started_at: now,
                status_at: now,
                ended_at: None,
                tracked_ms: 0,
                systems: BTreeMap::new(),
                bodies: BTreeSet::new(),
                signal_counts: BTreeMap::new(),
                species: BTreeSet::new(),
                analyses: 0,
                interrupted_chains: 0,
                base_sales: 0,
                bonuses: 0,
                incomplete_sales: 0,
            });
        }
        "rename" => {
            state
                .trip
                .as_mut()
                .ok_or_else(|| {
                    AppError::localized(ErrorCode::Refused, Message::ExpeditionStartFirst)
                })?
                .name = valid_name(&data)?
        }
        "pause" | "resume" | "awaitSale" | "complete" => {
            let trip = state.trip.as_mut().ok_or_else(|| {
                AppError::localized(ErrorCode::NotFound, Message::ExpeditionNoOpenTrip)
            })?;
            let next = match (action, trip.status) {
                ("pause", TripStatus::Active) => TripStatus::Paused,
                (
                    "resume",
                    TripStatus::Paused | TripStatus::Interrupted | TripStatus::AwaitingSale,
                ) => TripStatus::Active,
                (
                    "awaitSale",
                    TripStatus::Active | TripStatus::Paused | TripStatus::Interrupted,
                ) => TripStatus::AwaitingSale,
                ("complete", _) => TripStatus::Completed,
                _ => {
                    return Err(AppError::localized(
                        ErrorCode::Refused,
                        Message::ExpeditionActionUnavailable,
                    ))
                }
            };
            trip.change(next, now);
            if next == TripStatus::Completed {
                state
                    .trips
                    .push_front(state.trip.take().expect("completed expedition"));
                state.trips.truncate(state.settings.history_limit);
            }
        }
        "reconcile" => {
            let id = data["id"].as_str().ok_or("Choose a record to reconcile.")?;
            let record = state
                .ledger
                .get_mut(id)
                .filter(|entry| entry.status == Balance::Uncertain)
                .ok_or_else(|| {
                    AppError::localized(ErrorCode::StateChanged, Message::ExpeditionRecordResolved)
                })?;
            let after = match data["status"].as_str() {
                Some("lost") => Balance::Lost,
                Some("unsold") => Balance::Unsold,
                Some("sold") => Balance::Sold,
                _ => return Err("Choose a reconciliation outcome.".into()),
            };
            record.status = after;
            state.audit.push_front(AuditRow::ManualReconciliation {
                at: now,
                record: id.into(),
                status: after,
            });
            state.audit.truncate(200);
        }
        _ => return Err("Unknown or unavailable Exobiology action.".into()),
    }
    // A replay of older events must not change who was in a manually controlled trip.
    if matches!(
        action,
        "start" | "pause" | "resume" | "awaitSale" | "complete"
    ) {
        state.floor = state.floor.max(now.div_euclid(1000) * 1000);
    }
    Ok(())
}

fn fixture_event(base: i64, offset: i64, mut event: Value) -> Value {
    let time = chrono::DateTime::from_timestamp_millis(base + offset).expect("fixture timestamp");
    event["timestamp"] = json!(time.to_rfc3339());
    event
}

pub fn replay(scenario: &str, cursor: usize) -> CommandResult<Value> {
    let (state, now, count) = replay_state(scenario, cursor)?;
    let mut out = state
        .active
        .as_ref()
        .and_then(|id| state.commanders.get(id))
        .map_or_else(
            // WHY: before the replay's LoadGame there is no commander; the screen shows the empty view of an unnamed one.
            || {
                let nobody = Commander::new(
                    String::new(),
                    String::new(),
                    crate::state::GameMode::Unknown,
                );
                view(&nobody, now, true)
            },
            |c| view(c, now, true),
        );
    out["simulated"] = json!(true);
    out["eventCount"] = json!(count);
    Ok(out)
}

/// The galaxy state after the first `cursor` events of a replay scenario, with the time of the last event and the
/// scenario's event count.
pub(crate) fn replay_state(
    scenario: &str,
    cursor: usize,
) -> CommandResult<(crate::state::GalaxyState, i64, usize)> {
    let base = 1_767_268_800_000;
    let species = |stage: &str| {
        json!({"event":"ScanOrganic","ScanType":stage,"SystemAddress":42,"Body":3,
        "Genus":"$Codex_Ent_Bacterial_Genus_Name;","Species":"$Codex_Ent_Bacterial_01_Name;",
        "Species_Localised":"Bacterium Aurasus","Variant":"$Codex_Ent_Bacterial_01_A_Name;"})
    };
    let status = |longitude: f64| {
        json!({"event":"Status","Flags":2097152,"Flags2":32785,
        "GuiFocus":0,"BodyName":"Fixture A 3","Latitude":0.0,"Longitude":longitude,
        "PlanetRadius":1_000_000.0,"Heading":90,"Oxygen":0.98,"Health":1.0})
    };
    let system = json!({"event":"Location","StarSystem":"Fixture A","SystemAddress":42,"Body":"Fixture A 3","BodyID":3});
    let body = json!({"event":"Scan","SystemAddress":42,"BodyID":3,"BodyName":"Fixture A 3","Radius":1_000_000,
        "SurfaceGravity":3.626,"Atmosphere":"thin carbon dioxide atmosphere","SurfaceTemperature":153.,"Landable":true});
    let sale = json!({"event":"SellOrganicData","MarketID":7,"BioData":[{
        "Species":"$Codex_Ent_Bacterial_01_Name;","Variant":"$Codex_Ent_Bacterial_01_A_Name;","Value":1_000_000,"Bonus":4_000_000}]});
    let mut records = vec![
        (
            0,
            json!({"event":"LoadGame","FID":"EXO-FIXTURE","Commander":"Exobiology fixture","ShipID":1}),
        ),
        (50, system),
        (90, body),
        (
            100,
            json!({"event":"SAASignalsFound","SystemAddress":42,"BodyID":3,"BodyName":"Fixture A 3",
            "Signals":[{"Type":"$SAA_SignalType_Biological;","Count":2}]}),
        ),
    ];
    match scenario {
        "chain" => records.extend([
            (1000,status(179.99)),(1500,species("Log")),(3000,status(-179.995)),(4000,status(-179.975)),
            (4250,species("Sample")),(5400,status(-179.985)),(6400,status(-179.94)),
            (6450,species("Sample")),(10_650,species("Analyse")),
        ]),
        "loss" => records.extend([
            (1000,species("Analyse")),(1000,species("Analyse")),(2000,json!({"event":"Died"})),
            (3000,json!({"event":"LoadGame","FID":"EXO-FIXTURE","Commander":"Exobiology fixture","ShipID":1})),
        ]),
        "sale" => records.extend([
            (1000,species("Analyse")),(1200,json!({"event":"Docked","StationName":"Fixture Vista","StarSystem":"Fixture A","MarketID":7})),
            (2000,sale),
        ]),
        "partial" => records.extend([(1000,species("Sample")),(1000,species("Sample")),(2500,species("Analyse"))]),
        _ => return Err("Choose an available Exobiology replay.".into()),
    }
    let count = records.len();
    if cursor > count {
        return Err("Choose an available replay step.".into());
    }
    let mut state = crate::state::GalaxyState::default();
    let mut now = base;
    for (i, (offset, event)) in records.into_iter().take(cursor).enumerate() {
        now = base + offset;
        state.apply(
            &fixture_event(base, offset, event),
            &format!("phase-3-replay:{i}"),
            false,
        );
        if i == 3 {
            if let Some(c) = state
                .active
                .as_ref()
                .and_then(|id| state.commanders.get_mut(id))
            {
                control(c, "start", json!("Fixture expedition"), now)?;
            }
        }
    }
    Ok((state, now, count))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{db::Database, state::GalaxyState};

    #[test]
    fn great_circle_wraps_antimeridian_and_handles_degenerate_bearings() {
        let start = Point {
            latitude: 0.,
            longitude: 179.99,
            at: 0,
        };
        let next = Point {
            longitude: -179.99,
            ..start
        };
        assert!((distance(start, next, 1_000_000.) - 349.06585).abs() < 0.001);
        assert!((bearing(start, next).unwrap() - 90.).abs() < 1e-8);
        assert!(bearing(start, start).is_none());
        let pole = Point {
            latitude: 90.,
            longitude: 11.,
            at: 0,
        };
        assert!(
            distance(
                pole,
                Point {
                    longitude: -23.,
                    ..pole
                },
                1_000_000.
            )
            .abs()
                < 1e-8
        );
        assert!(bearing(
            pole,
            Point {
                latitude: -90.,
                ..pole
            }
        )
        .is_none());
        let to = project(start, 90., 550., 1_000_000.);
        assert!((distance(start, to, 1_000_000.) - 550.).abs() < 1e-7);
        assert!(to.longitude < 0.);
    }

    #[test]
    fn all_applicable_samples_are_checked_and_completed_analysis_is_unique() {
        let within = replay("chain", 7).unwrap();
        assert_eq!(within["guidance"]["status"], "moreSeparation");
        assert_eq!(within["guidance"]["referenceM"], 500.);
        assert_eq!(
            replay("chain", 8).unwrap()["guidance"]["status"],
            "outsideRecorded"
        );
        let between = replay("chain", 10).unwrap();
        assert_eq!(between["chain"]["progress"], 2);
        assert_eq!(
            between["guidance"]["distancePerSample"]
                .as_array()
                .unwrap()
                .len(),
            2
        );
        assert_eq!(between["guidance"]["status"], "moreSeparation");
        assert!(between["guidance"]["heading"].is_object());
        let pending = replay("chain", 12).unwrap();
        assert_eq!(pending["chain"]["progress"], 2);
        assert_eq!(pending["details"]["ledgerCount"], 0);
        let full = replay("chain", 13).unwrap();
        assert_eq!(full["chain"]["status"], "analysed");
        assert_eq!(full["details"]["ledgerCount"], 1);
        assert_eq!(full["trip"]["analyses"], 1);
        assert_eq!(full["chain"]["positions"][2]["longitude"], -179.94);
        assert!(full["guidance"].is_null());
    }

    #[test]
    fn partial_records_and_death_keep_inexact_inventory_out_of_estimates() {
        let partial = replay("partial", 6).unwrap();
        assert_eq!(partial["chain"]["status"], "unknownProgress");
        assert!(partial["chain"]["progress"].is_null());
        let loss = replay("loss", 8).unwrap();
        assert_eq!(loss["details"]["ledgerCount"], 1);
        assert_eq!(loss["inventory"]["uncertain"], 1);
        assert!(loss["inventory"]["baseEstimate"].is_null());
        assert_eq!(loss["trip"]["status"], "interrupted");
        assert_eq!(loss["lastLoss"]["event"], "deathObserved");
        assert_eq!(loss["details"]["audit"][0]["event"], "deathObserved");
    }

    #[test]
    fn reconciliation_history_saved_in_english_reads_as_codes() {
        let saved = json!([
            {"at":2,"event":"Manual reconciliation","record":"r1","status":"lost"},
            {"at":1,"event":"Death observed","affected":3,"source":"j:9"}
        ]);
        let rows: Vec<AuditRow> = serde_json::from_value(saved).unwrap();
        assert_eq!(
            rows,
            [
                AuditRow::ManualReconciliation {
                    at: 2,
                    record: "r1".into(),
                    status: Balance::Lost,
                },
                AuditRow::DeathObserved {
                    at: 1,
                    affected: 3,
                    source: "j:9".into(),
                },
            ]
        );
        assert_eq!(
            serde_json::to_value(&rows[1]).unwrap(),
            json!({"event":"deathObserved","at":1,"affected":3,"source":"j:9"})
        );
    }

    #[test]
    fn recorded_sale_and_conditional_estimates_remain_separate() {
        let sale = replay("sale", 7).unwrap();
        assert_eq!(sale["baseSales"], 1_000_000);
        assert_eq!(sale["bonuses"], 4_000_000);
        assert_eq!(sale["inventory"]["unsold"], 0);
        assert_eq!(sale["details"]["ledger"][0]["entry"]["status"], "sold");
        assert_eq!(sale["trip"]["baseSales"], 1_000_000);
    }

    #[test]
    fn ambiguous_sale_retains_authoritative_revenue_and_disputed_matches() {
        let mut c = Commander::fixture("fixture");
        for body in [3, 4] {
            let event = json!({"event":"ScanOrganic","ScanType":"Analyse","SystemAddress":42,"Body":body,"Species":"bacterial_01"});
            observe(&mut c, &event, false, 10_000 + body);
        }
        let sale = json!({"event":"SellOrganicData","BioData":[{"Species":"bacterial_01","Value":100,"Bonus":400}]});
        observe(&mut c, &sale, false, 20_000);
        observe(&mut c, &sale, true, 20_000);
        let v = view(&c, 20_000, true);
        assert_eq!(v["baseSales"], 100);
        assert_eq!(v["bonuses"], 400);
        assert_eq!(v["inventory"]["uncertain"], 2);
        assert!(v["details"]["sales"][0]["lines"][0]["matched"].is_null());
    }

    #[test]
    fn commander_scoped_expeditions_survive_reopening_the_database() {
        let tmp = tempfile::tempdir().unwrap();
        let file = tmp.path().join("exo.sqlite");
        let mut state = GalaxyState::default();
        for id in ["first", "second"] {
            state.commanders.insert(id.into(), Commander::fixture(id));
        }
        let c = state.commanders.get_mut("first").unwrap();
        control(c, "start", json!("Expedition"), 1000).unwrap();
        observe(
            c,
            &json!({"event":"ScanOrganic","ScanType":"Analyse","SystemAddress":42,"Body":3,"Species":"bacterial_01"}),
            false,
            1800,
        );
        control(c, "pause", Value::Null, 2000).unwrap();
        Database::open(&file).unwrap().save_state(state).unwrap();
        let db = Database::open(&file).unwrap();
        let one = view(&db.state.commanders["first"], 3000, true);
        let two = view(&db.state.commanders["second"], 3000, true);
        assert_ne!(one["scope"], two["scope"]);
        assert_eq!(one["trip"]["status"], "paused");
        assert_eq!(one["trip"]["analyses"], 1);
        assert!(two["trip"].is_null());
        assert_eq!(two["details"]["ledgerCount"], 0);
    }

    #[test]
    fn delayed_status_delivery_respects_body_and_capture_time() {
        let base = 1_767_268_800_000;
        let mut state = GalaxyState::default();
        for (i,event) in [
            json!({"event":"LoadGame","FID":"SAMPLE-FIXTURE","Commander":"Fixture"}),
            json!({"event":"Location","StarSystem":"Fixture","SystemAddress":42,"Body":"Fixture 3","BodyID":3}),
            json!({"event":"Scan","BodyID":3,"BodyName":"Fixture 3","SystemAddress":42,"Radius":1_000_000}),
            json!({"event":"Status","Flags":2097152,"Flags2":32785,"BodyName":"Other body","Latitude":1.0,"Longitude":2.0}),
        ].into_iter().enumerate() {
            state.apply(&fixture_event(base,i as i64*100,event),"synthetic",false);
        }
        let log = json!({"event":"ScanOrganic","ScanType":"Log","SystemAddress":42,"Body":3,"Species":"bacterial_01"});
        state.apply(&fixture_event(base, 500, log), "synthetic-log", false);
        let id = state.active.clone().unwrap();
        let chain = |s: &GalaxyState| {
            view(&s.commanders[&id], base + 1000, false)["chain"]["positions"][0].clone()
        };
        assert!(chain(&state).is_null());
        let status = json!({"event":"Status","Flags":2097152,"Flags2":32785,"BodyName":"Fixture 3","Latitude":1.0,"Longitude":2.0});
        state.apply(
            &fixture_event(base, 510, status.clone()),
            "synthetic-future",
            false,
        );
        assert!(chain(&state).is_null());
        state.apply(
            &fixture_event(base, 490, status),
            "synthetic-delayed",
            false,
        );
        assert_eq!(chain(&state)["latitude"], 1.0);
    }

    #[test]
    fn legacy_inventory_import_preserves_sales_and_is_idempotent() {
        let file = tempfile::tempdir().unwrap();
        let path = file.path().join("legacy-exo.sqlite");
        let mut state = GalaxyState::default();
        let mut c = Commander::fixture("fixture");
        c.explorer.organics.insert("legacy-analysis".into(),serde_json::from_value(json!({
            "complete":true,"Species":"bacterial_01","system_address":42,"body_id":3,"completed_at":"2026-01-01T10:00:00Z"
        })).unwrap());
        c.explorer.sales.insert("legacy-sale".into(),serde_json::from_value(json!({
            "event":"SellOrganicData","timestamp":"2026-01-01T12:00:00Z","BioData":[{"Species":"bacterial_01","Value":100,"Bonus":400}]
        })).unwrap());
        state.commanders.insert(c.id.clone(), c);
        Database::open(&path).unwrap().save_state(state).unwrap();
        for _ in 0..2 {
            let restored = Database::open(&path).unwrap();
            let output = view(
                &restored.state.commanders["fixture"],
                1_767_268_800_000,
                true,
            );
            assert_eq!(output["baseSales"], 100);
            assert_eq!(output["bonuses"], 400);
            assert_eq!(output["details"]["ledgerCount"], 1);
            assert_eq!(output["details"]["ledger"][0]["entry"]["status"], "sold");
            assert!(output["chain"].is_null());
        }
    }
}
