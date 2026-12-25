//! Commander-scoped mining observations and trip accounting.
use crate::error::{AppError, ErrorCode};
use crate::localization::LocalizedMessage as Message;
use crate::{
    journal_fields::{event_name, label, text, timestamp_ms},
    state::Commander,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::sync::LazyLock;
use ts_rs::TS;

const MAX_SCANS: usize = 200;
const MAX_TRIPS: usize = 50;
const MAX_SALES: usize = 200;
const SCAN_AGE_MS: i64 = 20 * 60_000;

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Method {
    Laser,
    Core,
    Surface,
    Subsurface,
    Materials,
    Generic,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Rule {
    pub mineral: String,
    pub minimum: f64,
    pub preferred: f64,
    pub excellent: f64,
    pub remaining: f64,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase", deny_unknown_fields)]
pub struct Profile {
    pub version: u32,
    pub id: String,
    pub name: String,
    pub method: Method,
    pub rules: Vec<Rule>,
    pub ignored: Vec<String>,
    pub motherlodes: Vec<String>,
    pub auto_start: bool,
    pub auto_complete_sale: bool,
    pub notifications: bool,
    pub low_yield_notices: bool,
    pub production_milestone: u32,
    pub value_milestone: u64,
    pub scan_retention: usize,
    pub advisory_limpets: u64,
    pub low_limpets: u64,
    pub cargo_warning: u8,
    pub inactivity_minutes: u32,
    pub min_rate_seconds: u32,
    pub quote_hours: u32,
    pub show_value: bool,
    pub show_rate: bool,
}

impl Default for Profile {
    fn default() -> Self {
        Self {
            version: 1,
            id: "custom".into(),
            name: "Custom".into(),
            method: Method::Generic,
            rules: vec![],
            ignored: vec![],
            motherlodes: vec![],
            auto_start: false,
            auto_complete_sale: false,
            notifications: true,
            low_yield_notices: false,
            production_milestone: 25,
            value_milestone: 0,
            scan_retention: MAX_SCANS,
            advisory_limpets: 10,
            low_limpets: 4,
            cargo_warning: 90,
            inactivity_minutes: 20,
            min_rate_seconds: 120,
            quote_hours: 24,
            show_value: true,
            show_rate: true,
        }
    }
}

/// The canonical mineral id for a journal commodity name, or `None` for anything mining intelligence does not track.
pub fn mineral(raw: &str) -> Option<String> {
    let name = raw.trim();
    if name.is_empty() || name.len() > 96 || name.chars().any(char::is_control) {
        return None;
    }
    let symbol = crate::markets::commodity(name)
        .map(|entry| entry.symbol.clone())
        .unwrap_or_else(|| name.to_owned())
        .to_ascii_lowercase();
    Some(if symbol == "limpet" || symbol == "limpets" {
        "drones".into()
    } else {
        symbol
    })
}

fn valid_percent(v: f64) -> bool {
    (0. ..=100.).contains(&v)
}
fn percent(v: &Value) -> Option<f64> {
    v.as_f64().filter(|n| valid_percent(*n))
}

impl Profile {
    fn validate(mut self) -> crate::error::CommandResult<Self> {
        self.name = self.name.trim().to_owned();
        if self.version != 1
            || self.name.is_empty()
            || self.name.len() > 80
            || self.name.chars().any(char::is_control)
            || self.id.is_empty()
            || self.id.len() > 64
            || !self
                .id
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
            || self.rules.len() > 24
            || self.ignored.len() > 24
            || self.motherlodes.len() > 24
            || self.low_limpets > self.advisory_limpets
            || self.production_milestone > 10_000
            || self.value_milestone > 10_000_000_000
            || !(20..=MAX_SCANS).contains(&self.scan_retention)
            || self.advisory_limpets > 4096
            || !(1..=100).contains(&self.cargo_warning)
            || !(2..=240).contains(&self.inactivity_minutes)
            || !(30..=3600).contains(&self.min_rate_seconds)
            || !(1..=720).contains(&self.quote_hours)
        {
            return Err(AppError::localized(
                ErrorCode::InvalidInput,
                Message::MiningProfileSettings,
            ));
        }
        let mut unique = BTreeSet::new();
        for rule in &mut self.rules {
            rule.mineral = mineral(&rule.mineral).ok_or("Invalid mineral.")?;
            if ![rule.minimum, rule.preferred, rule.excellent, rule.remaining]
                .into_iter()
                .all(valid_percent)
                || rule.minimum > rule.preferred
                || rule.preferred > rule.excellent
                || !unique.insert(rule.mineral.clone())
            {
                return Err(AppError::localized(
                    ErrorCode::InvalidInput,
                    Message::MiningThresholds,
                ));
            }
        }
        for list in [&mut self.ignored, &mut self.motherlodes] {
            for key in list.iter_mut() {
                *key = mineral(key).ok_or("Invalid mineral.")?;
            }
            list.sort();
            list.dedup();
        }
        Ok(self)
    }
}

fn defaults() -> BTreeMap<String, Profile> {
    [
        (
            "platinum",
            "Platinum Laser Mining",
            Method::Laser,
            &["platinum"][..],
        ),
        ("osmium", "Osmium Mining", Method::Laser, &["osmium"]),
        (
            "mixed",
            "Mixed Mineral Mining",
            Method::Laser,
            &["platinum", "osmium", "painite"],
        ),
        (
            "core",
            "Core Mining",
            Method::Core,
            &["voidopal", "alexandrite", "monazite", "musgravite"],
        ),
        (
            "diamonds",
            "Low Temperature Diamonds",
            Method::Laser,
            &["lowtemperaturediamond"],
        ),
        ("materials", "Materials Collection", Method::Materials, &[]),
        ("custom", "Custom", Method::Generic, &[]),
    ]
    .into_iter()
    .map(|(id, name, method, minerals)| {
        let mut profile = Profile {
            id: id.into(),
            name: name.into(),
            method,
            ..Profile::default()
        };
        if method == Method::Core {
            profile.motherlodes = minerals.iter().filter_map(|name| mineral(name)).collect();
        } else {
            profile.rules = minerals
                .iter()
                .map(|name| Rule {
                    mineral: (*name).into(),
                    minimum: 25.,
                    preferred: 35.,
                    excellent: 45.,
                    remaining: 20.,
                })
                .collect();
        }
        (profile.id.clone(), profile)
    })
    .collect()
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Mineral {
    pub id: String,
    pub name: String,
    pub percent: f64,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Scan {
    pub id: String,
    pub at: i64,
    pub ship: String,
    pub system: String,
    pub body: Option<String>,
    pub profile: String,
    pub minerals: Vec<Mineral>,
    pub content: Option<Content>,
    pub motherlode: Option<String>,
    pub motherlode_name: Option<String>,
    pub remaining: Option<f64>,
    pub cached: bool,
    #[serde(default, deserialize_with = "stored_advice")]
    advice: Option<Advice>,
    #[serde(default)]
    trip_id: Option<String>,
}

fn scan(
    c: &Commander,
    v: &Value,
    id: &str,
    at: i64,
    ship: &str,
    profile: &Profile,
    cached: bool,
) -> Option<Scan> {
    let mut minerals = BTreeMap::new();
    if let Some(rows) = v["Materials"].as_array() {
        for row in rows.iter().take(64) {
            if let Some(key) = mineral(&text(row, "Name")) {
                if let Some(percent) = percent(&row["Proportion"]) {
                    minerals.entry(key.clone()).or_insert(Mineral {
                        id: key,
                        name: label(row, "Name"),
                        percent,
                    });
                }
            }
        }
    }
    let mut minerals: Vec<_> = minerals.into_values().collect();
    minerals.sort_by(|a, b| {
        b.percent
            .total_cmp(&a.percent)
            .then_with(|| a.id.cmp(&b.id))
    });
    let motherlode = mineral(&text(v, "MotherlodeMaterial"));
    let motherlode_name = motherlode.as_ref().map(|_| label(v, "MotherlodeMaterial"));
    let content = match text(v, "Content").as_str() {
        "$AsteroidMaterialContent_Low;" => Some(Content::Low),
        "$AsteroidMaterialContent_Medium;" => Some(Content::Medium),
        "$AsteroidMaterialContent_High;" => Some(Content::High),
        _ => None,
    };
    let remaining = percent(&v["Remaining"]);
    if minerals.is_empty() && motherlode.is_none() && content.is_none() && remaining.is_none() {
        return None;
    }
    Some(Scan {
        id: id.into(),
        at,
        ship: ship.into(),
        system: c.system_name().unwrap_or_default().to_owned(),
        body: c
            .operations
            .body
            .clone()
            .or_else(|| c.system.as_ref().and_then(|s| s.body.clone())),
        profile: profile.name.clone(),
        minerals,
        content,
        motherlode,
        motherlode_name,
        remaining,
        cached,
        advice: None,
        trip_id: None,
    })
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CargoRow {
    pub id: String,
    pub name: String,
    pub count: u64,
    pub stolen: Option<u64>,
    pub mission: bool,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Cargo {
    pub ship: String,
    pub at: i64,
    pub rows: Vec<CargoRow>,
    pub used: u64,
    pub limpets: u64,
    pub cached: bool,
}

fn inventory(v: &Value, at: i64, ship: &str, cached: bool) -> Option<Cargo> {
    if v["Vessel"].as_str().is_some_and(|item| item != "Ship") {
        return None;
    }
    let items = v["Inventory"].as_array()?;
    if items.len() > 1024 {
        return None;
    }
    let mut cargo = Cargo {
        ship: ship.into(),
        at,
        rows: Vec::with_capacity(items.len()),
        used: 0,
        limpets: 0,
        cached,
    };
    for item in items {
        let id = mineral(item["Name"].as_str()?)?;
        let count = item["Count"].as_u64()?;
        cargo.used = cargo.used.checked_add(count)?;
        let stolen = item["Stolen"].as_u64();
        if stolen.is_some_and(|t| t > count) {
            return None;
        }
        let mission = item["MissionID"].as_u64().is_some_and(|n| n > 0);
        if id == "drones" {
            cargo.limpets = cargo.limpets.checked_add(count)?;
        }
        if count > 0 {
            cargo.rows.push(CargoRow {
                id,
                name: label(item, "Name"),
                count,
                stolen,
                mission,
            });
        }
    }
    if let Some(count) = v.get("Count") {
        if count.as_u64() != Some(cargo.used) {
            return None;
        }
    }
    Some(cargo)
}

fn capacity(c: &Commander) -> Option<u64> {
    c.ships.get(c.current_ship.as_ref()?)?.cargo_capacity
}

/// A prospector's reading of the asteroid's material content.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "MiningContent")]
pub enum Content {
    // WHY: scans saved before the content was a code hold the English word.
    #[serde(alias = "Low")]
    Low,
    #[serde(alias = "Medium")]
    Medium,
    #[serde(alias = "High")]
    High,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, Ord, PartialEq, PartialOrd, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "MiningTier")]
pub enum Tier {
    InsufficientData,
    Skip,
    Optional,
    Recommended,
    Excellent,
}

/// Why a scan earned its recommendation, with the figures behind it. The screens put it into words through
/// `mining:miningIntelligence.reason.<code>`; `mineral` is the mineral's id and `name` the journal's name for it.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, TS)]
#[serde(tag = "code", rename_all = "camelCase")]
#[ts(export, rename = "MiningReason")]
pub enum Reason {
    CargoFull,
    NoRemaining,
    /// The scan's remaining content is below the rule's `threshold` percent.
    RemainingBelow {
        mineral: String,
        name: String,
        threshold: f64,
    },
    RemainingMissing {
        mineral: String,
        name: String,
    },
    Concentration {
        mineral: String,
        name: String,
        percent: f64,
        minimum: f64,
        preferred: f64,
        excellent: f64,
    },
    RulesMissing,
    NoPreferred,
    MotherlodeIgnored,
    PreferredMotherlode {
        mineral: String,
        name: String,
    },
    MotherlodeOutside,
    NoMotherlode,
    MaterialContent,
    NoMethodDetails,
    /// Advice saved before reasons were codes: its tier is kept, its English sentence is not.
    Unrecorded,
}

/// What the cargo hold or the limpets add to a recommendation's reason.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "MiningCaveat")]
pub enum Caveat {
    CargoUnverified,
    NoLimpets,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "MiningAdvice")]
pub struct Advice {
    pub tier: Tier,
    /// The tier's English verdict as the HUD shows it in English (`EXCELLENT YIELD`).
    pub label: String,
    pub reason: Reason,
    pub caveat: Option<Caveat>,
}

impl Advice {
    /// The reason in English, as the HUD notice states it: the English catalogue's sentences with the figures in.
    pub(crate) fn english_reason(&self) -> String {
        let reason = english_sentence(&code(&self.reason), &self.reason.english_figures());
        match self.caveat {
            Some(caveat) => format!("{reason} {}", english_sentence(&code(&caveat), &[])),
            None => reason,
        }
    }
}

/// The code serde writes for a reason (its `code` tag) or a caveat (the value itself).
fn code(value: &impl Serialize) -> String {
    match serde_json::to_value(value).expect("a reason or caveat serializes") {
        Value::String(code) => code,
        tagged => tagged["code"]
            .as_str()
            .expect("serde tags every reason with its code")
            .to_owned(),
    }
}

impl Reason {
    /// The figures the English sentence names, written as the HUD notice shows them.
    fn english_figures(&self) -> Vec<(&'static str, String)> {
        match self {
            Self::RemainingBelow {
                name, threshold, ..
            } => vec![
                ("mineral", name.clone()),
                ("percent", format!("{threshold:.0}")),
            ],
            Self::RemainingMissing { name, .. } | Self::PreferredMotherlode { name, .. } => {
                vec![("mineral", name.clone())]
            }
            Self::Concentration {
                name,
                percent,
                minimum,
                preferred,
                excellent,
                ..
            } => vec![
                ("mineral", name.clone()),
                ("percent", format!("{percent:.1}")),
                ("minimum", format!("{minimum:.0}")),
                ("preferred", format!("{preferred:.0}")),
                ("excellent", format!("{excellent:.0}")),
            ],
            _ => Vec::new(),
        }
    }
}

/// The English catalogue's sentence for a reason or caveat code (`mining:miningIntelligence.reason.<code>`).
fn english_sentence(code: &str, figures: &[(&str, String)]) -> String {
    static SENTENCES: LazyLock<Value> = LazyLock::new(|| {
        let catalogue: Value = serde_json::from_str(include_str!(
            "../../src/localization/locales/en-GB/mining.json"
        ))
        .expect("the bundled English mining catalogue must be valid JSON");
        catalogue["miningIntelligence"]["reason"].clone()
    });
    let template = SENTENCES[code]
        .as_str()
        .expect("every mining reason and caveat has an English sentence (tested)");
    figures
        .iter()
        .fold(template.to_owned(), |text, (name, value)| {
            text.replace(&format!("{{{{{name}}}}}"), value)
        })
}

/// Reads a scan's stored advice. Advice saved before reasons were codes holds an English sentence instead.
fn stored_advice<'de, D: serde::Deserializer<'de>>(stored: D) -> Result<Option<Advice>, D::Error> {
    #[derive(Deserialize)]
    #[serde(untagged)]
    enum Stored {
        Current(Advice),
        Legacy { tier: Tier, label: String },
    }
    // WHY: an old sentence is not read back into a code; the advice keeps its tier and reads as unrecorded.
    Ok(Option::<Stored>::deserialize(stored)?.map(|row| match row {
        Stored::Current(advice) => advice,
        Stored::Legacy { tier, label } => Advice {
            tier,
            label,
            reason: Reason::Unrecorded,
            caveat: None,
        },
    }))
}

fn advice(tier: Tier, reason: Reason) -> Advice {
    let label = match tier {
        Tier::InsufficientData => "INSUFFICIENT DATA",
        Tier::Skip => "SKIP",
        Tier::Optional => "OPTIONAL",
        Tier::Recommended => "RECOMMENDED",
        Tier::Excellent => "EXCELLENT YIELD",
    };
    Advice {
        tier,
        label: label.into(),
        reason,
        caveat: None,
    }
}

fn recommend(scan: &Scan, profile: &Profile, free: Option<u64>, limpets: Option<u64>) -> Advice {
    if free == Some(0) && profile.method != Method::Materials {
        return advice(Tier::Skip, Reason::CargoFull);
    }
    if scan.remaining == Some(0.) && profile.method == Method::Laser {
        return advice(Tier::Skip, Reason::NoRemaining);
    }
    let result = match profile.method {
        Method::Laser => {
            let mut matches = scan
                .minerals
                .iter()
                .filter_map(|item| {
                    if profile.ignored.contains(&item.id) {
                        return None;
                    }
                    let rule = profile.rules.iter().find(|rule| rule.mineral == item.id)?;
                    let tier = match scan.remaining {
                        Some(left) if left < rule.remaining => Tier::Skip,
                        None if rule.remaining > 0. => Tier::InsufficientData,
                        _ if item.percent >= rule.excellent => Tier::Excellent,
                        _ if item.percent >= rule.preferred => Tier::Recommended,
                        _ if item.percent >= rule.minimum => Tier::Optional,
                        _ => Tier::Skip,
                    };
                    let (mineral, name) = (item.id.clone(), item.name.clone());
                    let reason = if scan.remaining.is_some_and(|left| left < rule.remaining) {
                        Reason::RemainingBelow {
                            mineral,
                            name,
                            threshold: rule.remaining,
                        }
                    } else if tier == Tier::InsufficientData {
                        Reason::RemainingMissing { mineral, name }
                    } else {
                        Reason::Concentration {
                            mineral,
                            name,
                            percent: item.percent,
                            minimum: rule.minimum,
                            preferred: rule.preferred,
                            excellent: rule.excellent,
                        }
                    };
                    Some(advice(tier, reason))
                })
                .collect::<Vec<_>>();
            matches.sort_by_key(|row| std::cmp::Reverse(row.tier));
            matches.into_iter().next().unwrap_or_else(|| {
                if scan.minerals.is_empty() || profile.rules.is_empty() {
                    advice(Tier::InsufficientData, Reason::RulesMissing)
                } else {
                    advice(Tier::Skip, Reason::NoPreferred)
                }
            })
        }
        Method::Core => match &scan.motherlode {
            Some(id) if profile.ignored.contains(id) => {
                advice(Tier::Skip, Reason::MotherlodeIgnored)
            }
            Some(id) if profile.motherlodes.contains(id) => advice(
                Tier::Recommended,
                Reason::PreferredMotherlode {
                    mineral: id.clone(),
                    name: scan.motherlode_name.clone().unwrap_or_else(|| id.clone()),
                },
            ),
            Some(_) => advice(Tier::Optional, Reason::MotherlodeOutside),
            None => advice(Tier::InsufficientData, Reason::NoMotherlode),
        },
        Method::Materials if scan.content.is_some() => {
            advice(Tier::Optional, Reason::MaterialContent)
        }
        _ => advice(Tier::InsufficientData, Reason::NoMethodDetails),
    };
    if result.tier >= Tier::Optional && profile.method != Method::Materials {
        if free.is_none() {
            return Advice {
                caveat: Some(Caveat::CargoUnverified),
                ..advice(Tier::InsufficientData, result.reason)
            };
        }
        if limpets == Some(0) {
            return Advice {
                caveat: Some(Caveat::NoLimpets),
                ..advice(Tier::Optional, result.reason)
            };
        }
    }
    result
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Status {
    Active,
    Paused,
    AwaitingSale,
    Interrupted,
    Completed,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Concentrations {
    count: u64,
    sum: f64,
    high: f64,
    #[serde(default)]
    distribution: [u64; 5],
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
struct ProductionSample {
    at: i64,
    total: u64,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Sale {
    at: i64,
    mineral: String,
    count: u64,
    price: u64,
    revenue: u64,
    market_id: Option<u64>,
    system: String,
    station: Option<String>,
    attributed: bool,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Trip {
    id: String,
    commander: String,
    ship: String,
    profile: Profile,
    status: Status,
    started_at: i64,
    ended_at: Option<i64>,
    status_at: i64,
    last_activity_at: Option<i64>,
    tracked_ms: i64,
    paused_ms: i64,
    initial_cargo: Option<Cargo>,
    final_cargo: Option<Cargo>,
    locations: Vec<String>,
    scans: u64,
    qualifying_scans: u64,
    #[serde(default)]
    excellent_scans: u64,
    #[serde(default)]
    skipped_scans: u64,
    #[serde(default)]
    eligible_scans: u64,
    #[serde(default)]
    motherlodes: u64,
    #[serde(default)]
    production_timeline: VecDeque<ProductionSample>,
    cracked: u64,
    refined: BTreeMap<String, u64>,
    concentrations: BTreeMap<String, Concentrations>,
    launched_limpets: BTreeMap<String, u64>,
    limpet_purchases: u64,
    limpet_sales: u64,
    #[serde(default)]
    limpet_synthesis_events: u64,
    limpet_expenses: u64,
    sales: VecDeque<Sale>,
    sale_revenue: u64,
    attributed_revenue: u64,
    open_production: BTreeMap<String, u64>,
    mixed_cargo: BTreeSet<String>,
    uncertain: bool,
}

fn add(counts: &mut BTreeMap<String, u64>, key: &str, amount: u64) {
    if counts.len() < 256 || counts.contains_key(key) {
        let count = counts.entry(key.into()).or_default();
        *count = count.saturating_add(amount);
    }
}

impl Trip {
    fn status(&mut self, status: Status, at: i64) {
        if self.status == Status::Paused {
            self.paused_ms = self
                .paused_ms
                .saturating_add(at.saturating_sub(self.status_at).max(0));
        }
        self.status = status;
        self.status_at = at;
        self.last_activity_at = None;
        if status == Status::Completed {
            self.ended_at = Some(at);
        }
    }

    fn observe(
        &mut self,
        c: &Commander,
        v: &Value,
        found: Option<&Scan>,
        quality: Option<Tier>,
        at: i64,
    ) {
        let event = event_name(v);
        if self.status == Status::Active
            && (found.is_some()
                || matches!(event, "MiningRefined" | "AsteroidCracked")
                || (event == "LaunchDrone"
                    && matches!(v["Type"].as_str(), Some("Prospecting" | "Collection"))))
        {
            let limit = i64::from(self.profile.inactivity_minutes) * 60_000;
            if let Some(previous) = self.last_activity_at {
                let span = at.saturating_sub(previous);
                if (0..=limit).contains(&span) {
                    self.tracked_ms = self.tracked_ms.saturating_add(span);
                }
            }
            self.last_activity_at = Some(at);
            let system = c.system_name().unwrap_or_default().to_owned();
            if !system.is_empty() && self.locations.len() < 128 && !self.locations.contains(&system)
            {
                self.locations.push(system);
            }
            if let Some(scan) = found {
                self.scans = self.scans.saturating_add(1);
                if quality.is_some_and(|tier| tier >= Tier::Recommended) {
                    self.qualifying_scans = self.qualifying_scans.saturating_add(1);
                }
                if quality == Some(Tier::Excellent) {
                    self.excellent_scans = self.excellent_scans.saturating_add(1);
                }
                if quality == Some(Tier::Skip) {
                    self.skipped_scans = self.skipped_scans.saturating_add(1);
                }
                if quality.is_some_and(|tier| tier != Tier::InsufficientData) {
                    self.eligible_scans = self.eligible_scans.saturating_add(1);
                }
                if scan.motherlode.is_some() {
                    self.motherlodes = self.motherlodes.saturating_add(1);
                }
                for row in &scan.minerals {
                    if self.concentrations.len() < 256 || self.concentrations.contains_key(&row.id)
                    {
                        let stats = self.concentrations.entry(row.id.clone()).or_default();
                        stats.count += 1;
                        stats.sum += row.percent;
                        stats.high = stats.high.max(row.percent);
                        let band = ((row.percent / 20.) as usize).min(stats.distribution.len() - 1);
                        stats.distribution[band] = stats.distribution[band].saturating_add(1);
                    }
                }
            }
            if event == "AsteroidCracked" {
                self.cracked = self.cracked.saturating_add(1);
            }
        }
        let mineral = mineral(&text(v, "Type"));
        match event {
            "MiningRefined" => {
                if let Some(name) = mineral {
                    if self.status == Status::Active {
                        add(&mut self.refined, &name, 1);
                        add(&mut self.open_production, &name, 1);
                        let total = self
                            .refined
                            .values()
                            .copied()
                            .fold(0u64, u64::saturating_add);
                        let sample = ProductionSample { at, total };
                        if self
                            .production_timeline
                            .front()
                            .is_some_and(|row| row.at / 60_000 == at / 60_000)
                        {
                            self.production_timeline.pop_front();
                        }
                        self.production_timeline.push_front(sample);
                        self.production_timeline.truncate(240);
                    } else {
                        self.mixed_cargo.insert(name);
                    }
                }
            }
            "MarketBuy" | "CollectCargo" | "EjectCargo" | "CargoDepot" => {
                if let Some(name) = mineral {
                    self.mixed_cargo.insert(name);
                } else {
                    self.uncertain = true;
                }
            }
            "CargoTransfer" => self.uncertain = true,
            "LaunchDrone" => {
                if let Some(kind) = v["Type"].as_str().filter(|name| name.len() <= 64) {
                    add(&mut self.launched_limpets, kind, 1);
                }
            }
            "BuyDrones" => {
                self.limpet_purchases = self
                    .limpet_purchases
                    .saturating_add(v["Count"].as_u64().unwrap_or(0));
                self.limpet_expenses = self
                    .limpet_expenses
                    .saturating_add(v["TotalCost"].as_u64().unwrap_or(0));
            }
            "SellDrones" => {
                self.limpet_sales = self
                    .limpet_sales
                    .saturating_add(v["Count"].as_u64().unwrap_or(0));
            }
            "MarketSell" => {
                let Some(mineral) = mineral else { return };
                let (Some(count), Some(price), Some(revenue)) = (
                    v["Count"].as_u64(),
                    v["SellPrice"].as_u64(),
                    v["TotalSale"].as_u64(),
                ) else {
                    return;
                };
                if count == 0 {
                    return;
                }
                let open = self.open_production.entry(mineral.clone()).or_default();
                let attributed = !self.uncertain
                    && self.initial_cargo.is_some()
                    && !self.mixed_cargo.contains(&mineral)
                    && *open >= count
                    && v["StolenGoods"] != true
                    && v["BlackMarket"] != true;
                *open = open.saturating_sub(count);
                if !attributed {
                    self.mixed_cargo.insert(mineral.clone());
                }
                let market = c.companion.market.as_ref();
                let market_id = v["MarketID"].as_u64();
                let station = market
                    .filter(|m| market_id.is_some() && m.market_id == market_id)
                    .and_then(|m| m.station_name.clone());
                self.sales.push_front(Sale {
                    at,
                    mineral,
                    count,
                    price,
                    revenue,
                    market_id,
                    station,
                    system: c.system_name().unwrap_or_default().to_owned(),
                    attributed,
                });
                self.sales.truncate(MAX_SALES);
                self.sale_revenue = self.sale_revenue.saturating_add(revenue);
                if attributed {
                    self.attributed_revenue = self.attributed_revenue.saturating_add(revenue);
                }
            }
            "Synthesis" if text(v, "Name").eq_ignore_ascii_case("limpet") => {
                self.limpet_synthesis_events = self.limpet_synthesis_events.saturating_add(1);
            }
            _ => {}
        }
        // Unknown purchases or transfers taint attribution without growing storage indefinitely.
        if self.mixed_cargo.len() > 1024 || self.open_production.len() > 256 {
            self.mixed_cargo.clear();
            self.open_production.clear();
            self.uncertain = true;
        }
    }
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
pub struct MiningIntel {
    profiles: BTreeMap<String, Profile>,
    selected: Option<String>,
    scans: VecDeque<Scan>,
    last_scan: Option<Scan>,
    cargo: Option<Cargo>,
    cargo_pending: bool,
    suppressed_auto_start: bool,
    trip: Option<Trip>,
    trips: VecDeque<Trip>,
    cursor: Option<i64>,
    same_time_ids: BTreeSet<String>,
    unknown_scans: u64,
    ignored_duplicate: u64,
    invalid_cargo: u64,
}

/// Events after which the commander is no longer at the same mining location (left by jump or supercruise, docked,
/// launched a vehicle, changed ship, died, or the game session ended). Not the same question as the game-session
/// boundary in `hud_telemetry` (`LoadGame`, `Shutdown`, `Died`, `Resurrect`) or the Operations context change in
/// `operations::observe`; the lists differ on purpose.
const LOCATION_BOUNDARIES: &[&str] = &[
    "LoadGame",
    "Shutdown",
    "Died",
    "FSDJump",
    "StartJump",
    "CarrierJump",
    "SupercruiseEntry",
    "SupercruiseExit",
    "Docked",
    "LaunchSRV",
    "LaunchFighter",
    "ShipyardSwap",
    "ShipyardNew",
];
const CARGO_EVENTS: &[&str] = &[
    "MiningRefined",
    "BuyDrones",
    "SellDrones",
    "LaunchDrone",
    "Synthesis",
    "MarketBuy",
    "MarketSell",
    "CollectCargo",
    "EjectCargo",
    "CargoTransfer",
    "CargoDepot",
];

impl MiningIntel {
    fn profile(&self) -> Profile {
        if let Some(profile) = self.selected.as_ref().and_then(|id| self.profiles.get(id)) {
            return profile.clone();
        }
        static DEFAULT: std::sync::OnceLock<Profile> = std::sync::OnceLock::new();
        DEFAULT
            .get_or_init(|| {
                defaults()
                    .remove("platinum")
                    .expect("default mining profile")
            })
            .clone()
    }

    fn ship_cargo(&self, ship: &str) -> Option<&Cargo> {
        self.cargo
            .as_ref()
            .filter(|cargo| cargo.ship == ship && !self.cargo_pending)
    }

    fn start(&mut self, c: &Commander, ship: &str, at: i64) {
        let cargo = self.ship_cargo(ship).cloned();
        let mut mixed = BTreeSet::new();
        if let Some(snapshot) = &cargo {
            mixed.extend(snapshot.rows.iter().map(|row| row.id.clone()));
        }
        let profile = self.profile();
        self.trip = Some(Trip {
            id: format!("{}:{ship}:{at}", c.id),
            commander: c.id.clone(),
            ship: ship.into(),
            profile,
            status: Status::Active,
            started_at: at,
            ended_at: None,
            status_at: at,
            last_activity_at: None,
            tracked_ms: 0,
            paused_ms: 0,
            initial_cargo: cargo,
            final_cargo: None,
            locations: vec![],
            scans: 0,
            qualifying_scans: 0,
            excellent_scans: 0,
            skipped_scans: 0,
            eligible_scans: 0,
            motherlodes: 0,
            production_timeline: VecDeque::new(),
            cracked: 0,
            refined: BTreeMap::new(),
            concentrations: BTreeMap::new(),
            launched_limpets: BTreeMap::new(),
            limpet_purchases: 0,
            limpet_sales: 0,
            limpet_synthesis_events: 0,
            limpet_expenses: 0,
            sales: VecDeque::new(),
            sale_revenue: 0,
            attributed_revenue: 0,
            open_production: BTreeMap::new(),
            mixed_cargo: mixed,
            uncertain: false,
        });
    }

    fn finish(&mut self, at: i64) {
        if let Some(mut trip) = self.trip.take() {
            trip.final_cargo = self.ship_cargo(&trip.ship).cloned();
            trip.status(Status::Completed, at);
            self.trips.push_front(trip);
            self.trips.truncate(MAX_TRIPS);
        }
    }

    fn observe(
        &mut self,
        c: &Commander,
        v: &Value,
        source: &str,
        historical: bool,
        at: i64,
    ) -> bool {
        let event = event_name(v);
        if event.is_empty() {
            return false;
        }
        if !LOCATION_BOUNDARIES.contains(&event)
            && !CARGO_EVENTS.contains(&event)
            && !matches!(
                event,
                "Cargo" | "ProspectedAsteroid" | "AsteroidCracked" | "Loadout"
            )
        {
            return false;
        }
        if v["Taxi"] == true || v["Multicrew"] == true {
            return false;
        }
        let ship = c.current_ship.as_deref().unwrap_or_default();
        if ship.is_empty() {
            return false;
        }
        if historical && self.cursor.is_none() && self.trip.is_none() {
            if event == "Cargo" {
                self.cargo = inventory(v, at, ship, true);
                self.cargo_pending = self.cargo.is_none();
            } else if CARGO_EVENTS.contains(&event)
                || matches!(event, "LoadGame" | "Died" | "ShipyardSwap" | "ShipyardNew")
            {
                self.cargo_pending = true;
            }
            return true;
        }
        if self.cursor.is_some_and(|prev| at < prev) {
            return false;
        }
        if self.cursor != Some(at) {
            self.same_time_ids.clear();
            self.cursor = Some(at);
        }
        let event_id = crate::db::digest(format!("{source}|{event}|{v}").as_bytes());
        if self.same_time_ids.len() >= 4096 || !self.same_time_ids.insert(event_id.clone()) {
            if !historical {
                self.ignored_duplicate = self.ignored_duplicate.saturating_add(1);
            }
            return false;
        }
        let ship_changed = self.cargo.as_ref().is_some_and(|cargo| cargo.ship != ship)
            || self
                .last_scan
                .as_ref()
                .is_some_and(|scan| scan.ship != ship)
            || self.trip.as_ref().is_some_and(|trip| trip.ship != ship);
        if LOCATION_BOUNDARIES.contains(&event) || ship_changed {
            self.last_scan = None;
            if let Some(trip) = &mut self.trip {
                trip.last_activity_at = None;
                if ship_changed || matches!(event, "LoadGame" | "Shutdown" | "Died") {
                    trip.status(Status::Interrupted, at);
                    if event == "Died" || ship_changed {
                        trip.uncertain = true;
                    }
                }
            }
        }
        if ship_changed || matches!(event, "LoadGame" | "Died" | "ShipyardSwap" | "ShipyardNew") {
            self.cargo = None;
            self.cargo_pending = true;
        }
        if event == "Cargo" && !v["Vessel"].as_str().is_some_and(|v| v != "Ship") {
            if let Some(cargo) = inventory(v, at, ship, historical) {
                if let Some(trip) = &mut self.trip {
                    if trip.ship == ship && !trip.uncertain {
                        for row in &cargo.rows {
                            if row.id != "drones"
                                && (row.count
                                    > trip.open_production.get(&row.id).copied().unwrap_or(0)
                                    || row.mission
                                    || row.stolen.is_some_and(|n| n > 0))
                            {
                                trip.mixed_cargo.insert(row.id.clone());
                            }
                        }
                    }
                }
                self.cargo = Some(cargo);
                self.cargo_pending = false;
            } else {
                if v.get("Inventory").is_some() {
                    self.invalid_cargo = self.invalid_cargo.saturating_add(1);
                }
                self.cargo_pending = true;
            }
        }
        let profile = self.profile();
        let found = if event == "ProspectedAsteroid" {
            scan(c, v, &event_id, at, ship, &profile, historical)
        } else {
            None
        };
        if event == "ProspectedAsteroid" && found.is_none() {
            self.unknown_scans = self.unknown_scans.saturating_add(1);
        }
        let cargo = self.ship_cargo(ship);
        let free = cargo.and_then(|cargo| capacity(c)?.checked_sub(cargo.used));
        let recommendation = found
            .as_ref()
            .map(|scan| recommend(scan, &profile, free, cargo.map(|c| c.limpets)));
        let quality = recommendation.as_ref().map(|advice| advice.tier);
        if !historical
            && self.trip.is_none()
            && profile.auto_start
            && !self.suppressed_auto_start
            && (found.is_some()
                || (event == "MiningRefined" && mineral(&text(v, "Type")).is_some())
                || event == "AsteroidCracked")
        {
            self.start(c, ship, at);
        }
        if let Some(trip) = &mut self.trip {
            if trip.ship == ship && trip.status != Status::Interrupted {
                trip.observe(c, v, found.as_ref(), quality, at);
            } else if CARGO_EVENTS.contains(&event) {
                trip.uncertain = true;
            }
        }
        if self.trip.as_ref().is_some_and(|trip| {
            trip.status == Status::AwaitingSale
                && trip.profile.auto_complete_sale
                && !trip.uncertain
                && trip.attributed_revenue > 0
                && trip.open_production.values().all(|qty| *qty == 0)
                && event == "Cargo"
                && !self.cargo_pending
        }) {
            self.finish(at);
        }
        if CARGO_EVENTS.contains(&event)
            && !(event == "Synthesis" && !text(v, "Name").eq_ignore_ascii_case("limpet"))
        {
            self.cargo_pending = true;
        }
        if let Some(mut scan) = found {
            scan.advice = recommendation;
            scan.trip_id = self
                .trip
                .as_ref()
                .filter(|trip| trip.ship == ship)
                .map(|trip| trip.id.clone());
            self.last_scan = (!historical).then(|| scan.clone());
            self.scans.push_front(scan);
            self.scans.truncate(profile.scan_retention);
        }
        true
    }
}

/// Applies one journal event. Returns whether mining intelligence accepted it as a genuine observation (not a
/// demo, taxi or multicrew event, not out of order, not a duplicate), so the Operations session counts the same
/// facts (decision D3). Events it does not track return false.
pub fn observe(c: &mut Commander, v: &Value, source: &str, historical: bool, at: i64) -> bool {
    let event = event_name(v);
    if event.is_empty() || {
        !LOCATION_BOUNDARIES.contains(&event)
            && !CARGO_EVENTS.contains(&event)
            && !matches!(
                event,
                "Cargo" | "ProspectedAsteroid" | "AsteroidCracked" | "Loadout"
            )
    } {
        return false;
    }
    let mut state = std::mem::take(&mut c.operations.mining_intel);
    let accepted = state.observe(c, v, source, historical, at);
    c.operations.mining_intel = state;
    accepted
}

fn quantities(cargo: &Cargo) -> BTreeMap<String, u64> {
    let mut result = BTreeMap::new();
    for row in &cargo.rows {
        if row.id != "drones" && !row.mission && row.stolen.unwrap_or(0) == 0 {
            add(&mut result, &row.id, row.count);
        }
    }
    result
}

/// Where a mineral's price came from.
#[derive(Clone, Copy, Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, rename = "MiningQuoteSource")]
enum QuoteSource {
    /// The commander's own estimate (Mining Estimates).
    Manual,
    /// The last market the game wrote to `Market.json`.
    RecordedMarket,
    /// The commander's own sale (`MarketSell`).
    RecordedSale,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Quote {
    price: f64,
    at: i64,
    source: QuoteSource,
    location: Option<String>,
    demand: Option<u64>,
}

fn quotes(
    c: &Commander,
    keys: &BTreeMap<String, u64>,
    now: i64,
    max_hours: u32,
) -> BTreeMap<String, Quote> {
    let fresh = |t| (now - i64::from(max_hours) * 3_600_000..=now).contains(&t);
    let market = c.companion.market.as_ref().and_then(|m| {
        let at = timestamp_ms(m.timestamp.as_deref()?)?;
        Some((m, at, m.items.as_ref()?))
    });
    keys.keys()
        .filter_map(|name| {
            let manual = c
                .operations
                .mining_settings
                .price_quotes
                .get(name)
                .filter(|q| q.source == "Manual estimate")
                .and_then(|q| {
                    Some(Quote {
                        price: q.price,
                        at: timestamp_ms(&q.timestamp)?,
                        source: QuoteSource::Manual,
                        location: None,
                        demand: None,
                    })
                });
            let local = market.and_then(|(market, at, items)| {
                let row = items.iter().find(|r| r.name.eq_ignore_ascii_case(name))?;
                let price = row.sell_price.filter(|n| *n > 0 && *n <= 1_000_000_000)? as f64;
                Some(Quote {
                    price,
                    at,
                    source: QuoteSource::RecordedMarket,
                    location: market.station_name.clone(),
                    demand: row.demand,
                })
            });
            let recorded = c
                .operations
                .mining_intel
                .trip
                .iter()
                .chain(c.operations.mining_intel.trips.iter())
                .flat_map(|trip| &trip.sales)
                .find(|sale| &sale.mineral == name && sale.price > 0)
                .map(|sale| Quote {
                    price: sale.price as f64,
                    at: sale.at,
                    source: QuoteSource::RecordedSale,
                    location: sale.station.clone(),
                    demand: None,
                });
            let choices = [local, recorded, manual];
            let chosen = choices
                .iter()
                .flatten()
                .find(|q| fresh(q.at) && q.demand != Some(0))
                .or_else(|| choices.iter().flatten().max_by_key(|q| q.at))?;
            Some((name.clone(), chosen.clone()))
        })
        .collect()
}

fn valuation(
    keys: &BTreeMap<String, u64>,
    quotes: &BTreeMap<String, Quote>,
    now: i64,
    max_hours: u32,
) -> Value {
    let mut value = 0.;
    let mut priced: u64 = 0;
    let mut missing = Vec::new();
    let mut stale = Vec::new();
    let mut limited = Vec::new();
    let max_age = i64::from(max_hours) * 3_600_000;
    for (id, qty) in keys {
        match quotes.get(id) {
            Some(q) if (now - max_age..=now).contains(&q.at) => {
                let covered = q.demand.map_or(*qty, |demand| demand.min(*qty));
                if covered < *qty {
                    limited.push(id);
                }
                priced = priced.saturating_add(covered);
                value += q.price * covered as f64;
            }
            Some(_) => stale.push(id),
            None => missing.push(id),
        }
    }
    json!({"estimatedCr": (priced > 0).then_some(value.round()), "pricedTonnes": priced,
        "missing": missing, "stale": stale, "demandLimited": limited,
        "partial": !missing.is_empty() || !stale.is_empty() || !limited.is_empty() })
}

/// One mineral's concentrations across a trip's scans.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct ConcentrationSummary {
    pub scans: u64,
    pub average: f64,
    pub highest: f64,
    pub distribution: [u64; 5],
}

/// A mining trip's totals, as the settings screen and history show them.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TripSummary {
    pub id: String,
    pub status: Status,
    pub status_at: i64,
    pub profile: String,
    pub total_refined: u64,
    pub refined: BTreeMap<String, u64>,
    pub scans: u64,
    pub qualifying_scans: u64,
    pub excellent_scans: u64,
    pub skipped_scans: u64,
    pub motherlodes: u64,
    pub eligible_scans: u64,
    pub success_rate: Option<f64>,
    pub tonnes_per_limpet: Option<f64>,
    pub cracked: u64,
    pub elapsed_ms: i64,
    pub tracked_ms: i64,
    pub paused_ms: i64,
    pub tonnes_per_hour: Option<f64>,
    pub concentrations: BTreeMap<String, ConcentrationSummary>,
    pub sale_revenue: u64,
    pub attributed_revenue: u64,
    pub attribution_complete: bool,
    pub recorded_margin: Option<i64>,
    pub limpet_expenses: u64,
    pub launches: BTreeMap<String, u64>,
    pub last_sale_at: Option<i64>,
}

/// The part of a trip's summary the Tactical HUD shows.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TripBrief {
    pub status: Status,
    pub id: String,
    pub status_at: i64,
    pub sale_revenue: u64,
    pub last_sale_at: Option<i64>,
    pub total_refined: u64,
    pub scans: u64,
    pub qualifying_scans: u64,
    pub cracked: u64,
    pub tonnes_per_hour: Option<f64>,
    pub tracked_ms: i64,
}

impl TripSummary {
    /// The HUD's subset; the rate is left out when the profile hides it.
    pub fn brief(&self, show_rate: bool) -> TripBrief {
        TripBrief {
            status: self.status,
            id: self.id.clone(),
            status_at: self.status_at,
            sale_revenue: self.sale_revenue,
            last_sale_at: self.last_sale_at,
            total_refined: self.total_refined,
            scans: self.scans,
            qualifying_scans: self.qualifying_scans,
            cracked: self.cracked,
            tonnes_per_hour: self.tonnes_per_hour.filter(|_| show_rate),
            tracked_ms: self.tracked_ms,
        }
    }
}

/// A trip as the mining view carries it: the full summary on the settings screen, the brief one for the HUD.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(untagged)]
pub enum TripView {
    Full(Box<TripSummary>),
    Brief(TripBrief),
}

impl TripView {
    pub fn id(&self) -> &str {
        match self {
            Self::Full(trip) => &trip.id,
            Self::Brief(trip) => &trip.id,
        }
    }
    pub fn status(&self) -> Status {
        match self {
            Self::Full(trip) => trip.status,
            Self::Brief(trip) => trip.status,
        }
    }
    pub fn status_at(&self) -> i64 {
        match self {
            Self::Full(trip) => trip.status_at,
            Self::Brief(trip) => trip.status_at,
        }
    }
    pub fn sale_revenue(&self) -> u64 {
        match self {
            Self::Full(trip) => trip.sale_revenue,
            Self::Brief(trip) => trip.sale_revenue,
        }
    }
    pub fn last_sale_at(&self) -> Option<i64> {
        match self {
            Self::Full(trip) => trip.last_sale_at,
            Self::Brief(trip) => trip.last_sale_at,
        }
    }
    pub fn total_refined(&self) -> u64 {
        match self {
            Self::Full(trip) => trip.total_refined,
            Self::Brief(trip) => trip.total_refined,
        }
    }
}

fn trip_summary(trip: &Trip, now: i64) -> TripSummary {
    let total = trip
        .refined
        .values()
        .copied()
        .fold(0u64, u64::saturating_add);
    let rate = (trip.tracked_ms >= i64::from(trip.profile.min_rate_seconds) * 1000)
        .then_some(total as f64 * 3_600_000. / trip.tracked_ms as f64);
    let paused = trip
        .paused_ms
        .saturating_add(if trip.status == Status::Paused {
            (now - trip.status_at).max(0)
        } else {
            0
        });
    let elapsed = (trip.ended_at.unwrap_or(now) - trip.started_at).max(0);
    let avg = trip
        .concentrations
        .iter()
        .map(|(key, x)| {
            (
                key.clone(),
                ConcentrationSummary {
                    scans: x.count,
                    average: x.sum / x.count as f64,
                    highest: x.high,
                    distribution: x.distribution,
                },
            )
        })
        .collect::<BTreeMap<_, _>>();
    let sale_complete = !trip.uncertain
        && trip.initial_cargo.is_some()
        && trip.sale_revenue == trip.attributed_revenue;
    let margin = (sale_complete && trip.sale_revenue > 0).then(|| {
        (i128::from(trip.attributed_revenue) - i128::from(trip.limpet_expenses))
            .clamp(i128::from(i64::MIN), i128::from(i64::MAX)) as i64
    });
    let launches = trip
        .launched_limpets
        .values()
        .copied()
        .fold(0u64, u64::saturating_add);
    let success_rate = (trip.eligible_scans > 0)
        .then_some(100. * trip.qualifying_scans as f64 / trip.eligible_scans as f64);
    TripSummary {
        id: trip.id.clone(),
        status: trip.status,
        status_at: trip.status_at,
        profile: trip.profile.name.clone(),
        total_refined: total,
        refined: trip.refined.clone(),
        scans: trip.scans,
        qualifying_scans: trip.qualifying_scans,
        excellent_scans: trip.excellent_scans,
        skipped_scans: trip.skipped_scans,
        motherlodes: trip.motherlodes,
        eligible_scans: trip.eligible_scans,
        success_rate,
        tonnes_per_limpet: (launches > 0).then_some(total as f64 / launches as f64),
        cracked: trip.cracked,
        elapsed_ms: elapsed,
        tracked_ms: trip.tracked_ms,
        paused_ms: paused,
        tonnes_per_hour: rate,
        concentrations: avg,
        sale_revenue: trip.sale_revenue,
        attributed_revenue: trip.attributed_revenue,
        attribution_complete: sale_complete,
        recorded_margin: margin,
        limpet_expenses: trip.limpet_expenses,
        launches: trip.launched_limpets.clone(),
        last_sale_at: trip.sales.front().map(|sale| sale.at),
    }
}

fn visible_scan<'a>(state: &'a MiningIntel, ship: &str, now: i64) -> Option<&'a Scan> {
    state
        .last_scan
        .as_ref()
        .filter(|scan| scan.ship == ship && (now - SCAN_AGE_MS..=now + 10_000).contains(&scan.at))
}

pub fn commander_scope(c: &Commander) -> String {
    crate::db::digest(c.id.as_bytes())[..16].to_owned()
}

/// How full the hold is, for mining alerts: "filling" from the active profile's warning percentage, "full" at no
/// free space. One reading for the Tactical HUD, the Operations popup and voice.
#[derive(Clone, Copy, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum CargoLevel {
    #[default]
    Normal,
    Filling,
    Full,
}

/// The current ship's hold as `mining_intel` sees it.
pub struct CargoReading {
    pub level: CargoLevel,
    pub used: u64,
    pub capacity: u64,
}

pub fn cargo_reading(c: &Commander) -> Option<CargoReading> {
    let state = &c.operations.mining_intel;
    let profile = state.profile();
    let cargo = state.ship_cargo(c.current_ship.as_deref().unwrap_or_default())?;
    let capacity = capacity(c).filter(|n| *n > 0 && cargo.used <= *n)?;
    let level = if cargo.used == capacity {
        CargoLevel::Full
    } else if 100. * cargo.used as f64 / capacity as f64 >= f64::from(profile.cargo_warning) {
        CargoLevel::Filling
    } else {
        CargoLevel::Normal
    };
    Some(CargoReading {
        level,
        used: cargo.used,
        capacity,
    })
}

/// What a prospector scan found, rated by the active mining profile.
pub struct ScanFinding {
    /// The motherlode (core) material's display name, when the scan reported one.
    pub motherlode: Option<String>,
    /// True when the profile rates the scan Excellent; false for Recommended.
    pub excellent: bool,
    /// True when the profile rates the scan Recommended or better.
    pub worth_mining: bool,
    /// The highest-concentration mineral the profile is looking for, as (name, percent).
    pub best: Option<(String, f64)>,
}

/// The latest scan's finding, if `event_at` is that scan's time (so callers rate the event they just applied).
pub fn scan_finding(c: &Commander, event_at: i64) -> Option<ScanFinding> {
    let state = &c.operations.mining_intel;
    let scan = state
        .last_scan
        .as_ref()
        .filter(|scan| scan.at == event_at)?;
    let profile = state.profile();
    let cargo = state.ship_cargo(&scan.ship);
    let free = cargo.and_then(|cargo| capacity(c)?.checked_sub(cargo.used));
    let tier = recommend(scan, &profile, free, cargo.map(|c| c.limpets)).tier;
    let best = scan
        .minerals
        .iter()
        .filter(|m| profile.rules.iter().any(|rule| rule.mineral == m.id))
        .max_by(|a, b| a.percent.total_cmp(&b.percent))
        .map(|m| (m.name.clone(), m.percent));
    Some(ScanFinding {
        motherlode: scan
            .motherlode_name
            .clone()
            .or_else(|| scan.motherlode.clone()),
        excellent: tier == Tier::Excellent,
        worth_mining: tier >= Tier::Recommended,
        best,
    })
}

/// How many limpets are left, against the active profile's thresholds.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum LimpetLevel {
    Empty,
    Low,
    Advisory,
    Normal,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
pub struct CompletedTrip {
    pub id: String,
    pub at: i64,
}

/// What mining intelligence shows now: sent to the screens as JSON and read field by field by the Tactical HUD.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MiningView {
    pub scope: String,
    pub ship: String,
    pub method: Method,
    pub profile: String,
    pub scan: Option<Scan>,
    pub advice: Option<Advice>,
    pub capacity: Option<u64>,
    pub used: Option<u64>,
    pub free: Option<u64>,
    pub usage: Option<f64>,
    pub limpets: Option<u64>,
    pub limpet_level: Option<LimpetLevel>,
    pub cargo_at: Option<i64>,
    pub cargo_warning: bool,
    pub notices: bool,
    pub low_yield_notices: bool,
    pub production_milestone: u32,
    pub value_milestone: u64,
    pub trip: Option<TripView>,
    pub last_completed: Option<CompletedTrip>,
    pub valuation: Value,
    /// Only with `detail`: profiles, scan history and diagnostics for the settings screen.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<Value>,
}

/// The mining view as JSON, for the screens.
pub fn view(c: &Commander, now: i64, detail: bool) -> Value {
    serde_json::to_value(view_data(c, now, detail)).expect("mining view serialises")
}

pub fn view_data(c: &Commander, now: i64, detail: bool) -> MiningView {
    let state = &c.operations.mining_intel;
    let profile = state.profile();
    let ship = c.current_ship.as_deref().unwrap_or_default();
    let scan = visible_scan(state, ship, now);
    let cargo = state.ship_cargo(ship);
    let count = cargo.map(|c| c.limpets);
    let hold = capacity(c);
    let free = cargo.and_then(|cargo| hold?.checked_sub(cargo.used));
    let recommendation = scan.map(|scan| recommend(scan, &profile, free, count));
    let limpet_level = count.map(|n| {
        if n == 0 {
            LimpetLevel::Empty
        } else if n <= profile.low_limpets {
            LimpetLevel::Low
        } else if n <= profile.advisory_limpets {
            LimpetLevel::Advisory
        } else {
            LimpetLevel::Normal
        }
    });
    let trip = state.trip.as_ref();
    let summary = trip.map(|trip| {
        let full = trip_summary(trip, now);
        if detail {
            TripView::Full(Box::new(full))
        } else {
            TripView::Brief(full.brief(profile.show_rate))
        }
    });
    let mut value = Value::Null;
    if (detail || profile.show_value) && (cargo.is_some() || trip.is_some()) {
        let cargo_keys = cargo.map(quantities).unwrap_or_default();
        let production_keys = trip.map(|trip| &trip.refined);
        let mut keys = cargo_keys.clone();
        if let Some(production) = production_keys {
            keys.extend(production.iter().map(|(id, qty)| (id.clone(), *qty)));
        }
        let quotes = quotes(c, &keys, now, profile.quote_hours);
        value = json!({"cargo":cargo.map(|_| valuation(&cargo_keys, &quotes, now, profile.quote_hours)),
            "production":production_keys.map(|rows| valuation(rows, &quotes, now, profile.quote_hours))});
        if detail {
            value["quotes"] = json!(quotes);
        }
    }
    let usage = cargo.zip(hold).and_then(|(cargo, n)| {
        (n > 0 && cargo.used <= n).then_some(100. * cargo.used as f64 / n as f64)
    });
    let last_completed = state.trips.front().and_then(|trip| {
        trip.ended_at.map(|at| CompletedTrip {
            id: trip.id.clone(),
            at,
        })
    });
    let details = detail.then(|| {
        let profiles = if state.profiles.is_empty() {
            defaults()
        } else {
            state.profiles.clone()
        };
        json!({"profiles":profiles, "selected":profile.id, "cargo":cargo,
            "cargoPending":state.cargo_pending, "scans":state.scans, "activeTrip":trip,
            "history":state.trips.iter().map(|trip| json!({"trip":trip,"summary":trip_summary(trip,now)})).collect::<Vec<_>>(),
            "invalidScans":state.unknown_scans, "duplicateEvents":state.ignored_duplicate,
            "invalidCargo":state.invalid_cargo, "suggestStart":trip.is_none() && !profile.auto_start && scan.is_some(),
            "lastEventAt":state.cursor})
    });
    MiningView {
        scope: commander_scope(c),
        ship: ship.to_owned(),
        method: profile.method,
        profile: profile.name.clone(),
        scan: scan.cloned(),
        advice: recommendation,
        capacity: hold,
        used: cargo.map(|cargo| cargo.used),
        free,
        usage,
        limpets: count,
        limpet_level,
        cargo_at: cargo.map(|cargo| cargo.at),
        cargo_warning: usage.is_some_and(|pct| pct >= f64::from(profile.cargo_warning)),
        notices: profile.notifications,
        low_yield_notices: profile.low_yield_notices,
        production_milestone: profile.production_milestone,
        value_milestone: profile.value_milestone,
        trip: summary,
        last_completed,
        valuation: value,
        details,
    }
}

pub fn control(
    c: &mut Commander,
    action: &str,
    payload: Value,
    now: i64,
) -> crate::error::CommandResult<()> {
    let ship = c.current_ship.clone().unwrap_or_default();
    let mut state = std::mem::take(&mut c.operations.mining_intel);
    let result = (|| -> crate::error::CommandResult<()> {
        match action {
            "saveProfile" | "importProfile" => {
                if payload.to_string().len() > 16_384 {
                    return Err(AppError::localized(
                        ErrorCode::InvalidInput,
                        Message::MiningProfileSize,
                    ));
                }
                if action == "importProfile" && payload["version"].as_u64() != Some(1) {
                    return Err(AppError::localized(
                        ErrorCode::InvalidInput,
                        Message::MiningProfileVersion,
                    ));
                }
                let profile: Profile = serde_json::from_value(payload).map_err(|_| {
                    AppError::localized(ErrorCode::InvalidInput, Message::MiningProfileInvalid)
                })?;
                let profile = profile.validate()?;
                if state.profiles.is_empty() {
                    state.profiles = defaults();
                }
                if action == "importProfile" && state.profiles.contains_key(&profile.id) {
                    return Err(AppError::localized(
                        ErrorCode::Refused,
                        Message::MiningProfileExists,
                    ));
                }
                if state.profiles.len() >= 32 && !state.profiles.contains_key(&profile.id) {
                    return Err(AppError::localized(
                        ErrorCode::Refused,
                        Message::MiningProfileLimit,
                    ));
                }
                state.selected = Some(profile.id.clone());
                state.profiles.insert(profile.id.clone(), profile);
            }
            "restoreProfiles" => {
                state.profiles.extend(defaults());
                if state.selected.is_none() {
                    state.selected = Some("platinum".into());
                }
            }
            "selectProfile" | "deleteProfile" => {
                let id = payload.as_str().ok_or("Choose a profile.")?;
                if state.profiles.is_empty() {
                    state.profiles = defaults();
                }
                if !state.profiles.contains_key(id) {
                    return Err(AppError::localized(
                        ErrorCode::NotFound,
                        Message::MiningProfileUnknown,
                    ));
                }
                if action == "deleteProfile" {
                    if defaults().contains_key(id) {
                        return Err(AppError::localized(
                            ErrorCode::Refused,
                            Message::MiningBuiltInProfile,
                        ));
                    }
                    state.profiles.remove(id);
                    if state.selected.as_deref() == Some(id) {
                        state.selected = Some("platinum".into());
                    }
                } else {
                    state.selected = Some(id.into());
                }
            }
            "clearScan" => state.last_scan = None,
            "allowAutoStart" => state.suppressed_auto_start = false,
            "start" if state.trip.is_none() && !ship.is_empty() => {
                state.suppressed_auto_start = false;
                state.start(c, &ship, now);
            }
            "pause" | "resume" | "awaitSale" | "complete" => {
                let trip = state.trip.as_mut().ok_or_else(|| {
                    AppError::localized(ErrorCode::NotFound, Message::MiningNoOpenTrip)
                })?;
                let target = match (action, trip.status) {
                    ("pause", Status::Active) => Status::Paused,
                    ("resume", Status::Paused | Status::Interrupted | Status::AwaitingSale)
                        if trip.ship == ship =>
                    {
                        Status::Active
                    }
                    ("awaitSale", Status::Active | Status::Paused) => Status::AwaitingSale,
                    ("complete", _) => Status::Completed,
                    _ => {
                        return Err(AppError::localized(
                            ErrorCode::Refused,
                            Message::MiningControlUnavailable,
                        ))
                    }
                };
                if target == Status::Completed {
                    state.finish(now);
                    state.suppressed_auto_start = true;
                } else {
                    trip.status(target, now);
                }
            }
            _ => return Err("Unknown or unavailable mining action.".into()),
        }
        // Preserve immediate same-second journal entries, whose timestamps may have no fractions.
        let cutoff = now.div_euclid(1000) * 1000;
        if [
            "start",
            "pause",
            "resume",
            "awaitSale",
            "complete",
            "clearScan",
        ]
        .contains(&action)
            && state.cursor.is_none_or(|at| cutoff > at)
        {
            state.cursor = Some(cutoff);
            state.same_time_ids.clear();
        }
        Ok(())
    })();
    c.operations.mining_intel = state;
    result
}

pub fn replay(scenario: &str, cursor: usize) -> crate::error::CommandResult<Value> {
    let (c, now, count) = replay_commander(scenario, cursor)?;
    let mut result = view(&c, now, true);
    result["simulated"] = json!(true);
    result["eventCount"] = json!(count);
    Ok(result)
}

/// The fixture commander after the first `cursor` events of a replay scenario, with the time of the last event and
/// the scenario's event count.
pub(crate) fn replay_commander(
    scenario: &str,
    cursor: usize,
) -> crate::error::CommandResult<(Commander, i64, usize)> {
    let base = 1_767_268_800_000;
    let mut c = fixture_commander();
    let mut profile = if scenario == "core" {
        defaults().remove("core").expect("core profile")
    } else {
        c.operations.mining_intel.profile()
    };
    profile.auto_start = true;
    control(&mut c, "saveProfile", json!(profile), base)?;
    let mut events = vec![
        (
            0,
            json!({"event":"Cargo","Vessel":"Ship","Count":6,"Inventory":[{"Name":"drones","Count":6,"Stolen":0}]}),
        ),
        (
            5,
            json!({"event":"ProspectedAsteroid","Materials":[{"Name":"Platinum","Proportion":41.3}],"Content":"$AsteroidMaterialContent_High;","Remaining":82.0}),
        ),
        (8, json!({"event":"LaunchDrone","Type":"Prospecting"})),
        (125, json!({"event":"MiningRefined","Type":"Platinum"})),
        (125, json!({"event":"MiningRefined","Type":"Platinum"})),
        (
            130,
            json!({"event":"Cargo","Vessel":"Ship","Count":7,"Inventory":[{"Name":"drones","Count":5,"Stolen":0},{"Name":"platinum","Count":2,"Stolen":0}]}),
        ),
        (155, json!({"event":"SupercruiseEntry"})),
        (
            260,
            json!({"event":"Docked","StationName":"Fixture station","MarketID":42}),
        ),
        (
            269,
            json!({"event":"MarketSell","Type":"platinum","Count":2,"SellPrice":103_000,"TotalSale":206_000,"MarketID":42,"StolenGoods":false}),
        ),
        (
            270,
            json!({"event":"Cargo","Vessel":"Ship","Count":5,"Inventory":[{"Name":"drones","Count":5,"Stolen":0}]}),
        ),
    ];
    let full =
        json!({"event":"Cargo","Count":64,"Inventory":[{"Name":"platinum","Count":64,"Stolen":0}]});
    let rocky_scan = |concentration: f64, remaining: f64| {
        json!({"event":"ProspectedAsteroid",
        "Materials":[{"Name":"Platinum","Proportion":concentration},{"Name":"Osmium","Proportion":8.9}],
        "Remaining":remaining})
    };
    match scenario {
        "laser" => {}
        "core" => {
            events.truncate(1);
            events.extend([
                (5, json!({"event":"ProspectedAsteroid","MotherlodeMaterial":"Monazite","Remaining":100})),
                (8, json!({"event":"AsteroidCracked","Body":"Fixture A Ring"})),
                (125, json!({"event":"MiningRefined","Type":"Monazite"})),
                (135, json!({"event":"ProspectedAsteroid","Materials":[{"Name":"Monazite","Proportion":-1}]})),
            ]);
        }
        "stock" => {
            events.truncate(2);
            events.extend([
                (6, rocky_scan(9., 85.)),
                (7, rocky_scan(48., 12.)),
                (8, rocky_scan(48., 100.)),
                (9, rocky_scan(48., 100.)),
                (10, json!({"event":"Cargo","Count":59,"Inventory":[{"Name":"platinum","Count":59}]})),
                (11, full),
                (12, rocky_scan(48., 100.)),
                (13, json!({"event":"EjectCargo","Type":"platinum","Count":25})),
                (14, json!({"event":"Synthesis","Name":"Limpet"})),
                (15, json!({"event":"BuyDrones","Count":6,"TotalCost":606})),
                (16, json!({"event":"CargoTransfer","Transfers":[{"Type":"platinum","Count":6,"Direction":"toship"}]})),
                (17, json!({"event":"Cargo","Count":41,"Inventory":[{"Name":"drones","Count":10},{"Name":"platinum","Count":31}]})),
            ]);
        }
        "sale" => {
            events.truncate(6);
            events.extend([
                (131, json!({"event":"MarketBuy","Type":"platinum","Count":4,"TotalCost":150_000})),
                (132, json!({"event":"SupercruiseEntry"})),
                (260, json!({"event":"Docked","StationName":"Fixture station","MarketID":42})),
                (269, json!({"event":"MarketSell","Type":"platinum","Count":1,"SellPrice":103_000,"TotalSale":103_000,"MarketID":42})),
                (270, json!({"event":"Cargo","Count":10,"Inventory":[{"Name":"drones","Count":5},{"Name":"platinum","Count":5}]})),
                (176400, json!({"event":"Docked","StationName":"Fixture base","MarketID":55})),
            ]);
        }
        "recovery" => {
            events.truncate(3);
            events.extend([
                (9, json!({"control":"pause"})),
                (15, json!({"control":"resume"})),
                (125, json!({"event":"MiningRefined","Type":"Platinum"})),
                (
                    125,
                    json!({"duplicate":true,"event":"MiningRefined","Type":"Platinum"}),
                ),
                (130, json!({"event":"Died"})),
                (135, json!({"event":"LoadGame"})),
                (140, json!({"control":"resume"})),
            ]);
        }
        _ => return Err("Choose an available mining replay.".into()),
    }
    let count = events.len();
    if cursor > count {
        return Err("Choose a valid mining replay event.".into());
    }
    let mut now = base;
    for (i, (seconds, mut event)) in events.into_iter().take(cursor).enumerate() {
        now = base + seconds * 1000;
        if let Some(action) = event["control"].as_str() {
            control(&mut c, action, Value::Null, now)?;
        } else {
            let duplicate = event
                .as_object_mut()
                .and_then(|obj| obj.remove("duplicate"))
                .is_some();
            let source = if duplicate { i - 1 } else { i };
            observe(&mut c, &event, &format!("fixture:{source}"), false, now);
        }
    }
    Ok((c, now, count))
}

fn fixture_commander() -> Commander {
    Commander {
        current_ship: Some("1".into()),
        system: Some(crate::current_system::CurrentSystem {
            star_system: Some("Fixture mining system".into()),
            ..Default::default()
        }),
        ships: BTreeMap::from([(
            "1".into(),
            crate::ships::Ship {
                cargo_capacity: Some(64),
                ..Default::default()
            },
        )]),
        ..Commander::new(
            "mining-fixture".into(),
            "Mining replay".into(),
            crate::state::GameMode::Unknown,
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        db::{digest, Database},
        state::GalaxyState,
    };

    #[test]
    fn same_timestamp_refinery_events_and_a_sale_keep_production_separate() {
        let value = replay("laser", 10).unwrap();
        assert_eq!(value["trip"]["totalRefined"], 2);
        assert_eq!(value["used"], 5);
        assert_eq!(value["limpets"], 5);
        assert_eq!(value["trip"]["saleRevenue"], 206_000);
        assert_eq!(value["trip"]["attributedRevenue"], 206_000);
        assert_eq!(value["trip"]["trackedMs"], 120_000);
        assert_eq!(value["trip"]["tonnesPerHour"], 60.0);
        assert!(value["scan"].is_null());
        assert_eq!(value["details"]["scans"][0]["minerals"][0]["percent"], 41.3);
    }

    #[test]
    fn replay_exercises_depletion_price_age_core_and_interruption() {
        assert_eq!(replay("core", 4).unwrap()["trip"]["cracked"], 1);
        assert_eq!(replay("stock", 4).unwrap()["advice"]["tier"], "skip");
        assert_eq!(replay("stock", 8).unwrap()["free"], 0);
        assert_eq!(replay("stock", 14).unwrap()["limpets"], 10);
        assert_eq!(replay("sale", 11).unwrap()["trip"]["attributedRevenue"], 0);
        assert_eq!(
            replay("sale", 12).unwrap()["valuation"]["cargo"]["stale"],
            json!(["platinum"])
        );
        assert_eq!(replay("recovery", 7).unwrap()["trip"]["totalRefined"], 1);
        assert_eq!(
            replay("recovery", 8).unwrap()["trip"]["status"],
            "interrupted"
        );
        assert_eq!(replay("recovery", 10).unwrap()["trip"]["status"], "active");
    }

    #[test]
    fn invalid_and_stale_cargo_cannot_create_space_or_limpets() {
        let mut c = fixture_commander();
        let good = json!({"event":"Cargo", "Vessel":"Ship","Count":1,"Inventory":[{"Name":"drones","Count":1}]});
        observe(&mut c, &good, "j:1", false, 1000);
        assert_eq!(view(&c, 1100, true)["limpets"], 1);
        let bad = json!({"event":"Cargo","Vessel":"Ship","Count":0,"Inventory":[{"Name":"drones","Count":1}]});
        observe(&mut c, &bad, "j:2", false, 2000);
        assert!(view(&c, 2100, true)["limpets"].is_null());
        let srv = json!({"event":"Cargo","Vessel":"SRV","Count":0,"Inventory":[]});
        observe(&mut c, &srv, "j:3", false, 3000);
        assert!(view(&c, 3100, true)["used"].is_null());
        observe(&mut c, &good, "j:4", false, 4000);
        assert_eq!(view(&c, 4100, true)["free"], 63);
        c.current_ship = Some("2".into());
        assert!(view(&c, 4100, true)["free"].is_null());
    }

    #[test]
    fn core_recommendation_uses_motherlode_and_laser_observations_expire() {
        let mut c = fixture_commander();
        let mut profile = defaults().remove("core").unwrap();
        profile.motherlodes = vec!["monazite".into()];
        control(&mut c, "saveProfile", json!(profile), 1000).unwrap();
        observe(
            &mut c,
            &json!({"event":"Cargo","Vessel":"Ship","Count":12,
            "Inventory":[{"Name":"drones","Count":12}]}),
            "j:1",
            false,
            1000,
        );
        let core =
            json!({"event":"ProspectedAsteroid","MotherlodeMaterial":"Monazite","Remaining":0});
        observe(&mut c, &core, "j:2", false, 2000);
        observe(&mut c, &core, "j:2", false, 2000);
        assert_eq!(view(&c, 2100, true)["advice"]["tier"], "recommended");
        assert_eq!(view(&c, 2100, true)["details"]["duplicateEvents"], 1);
        assert_eq!(c.operations.mining_intel.scans.len(), 1);
        assert!(view(&c, 2001 + SCAN_AGE_MS, false)["scan"].is_null());
        observe(&mut c, &json!({"event":"FSDJump"}), "j:3", false, 3000);
        assert!(view(&c, 3100, false)["scan"].is_null());
    }

    #[test]
    fn advice_is_sent_as_codes_and_the_hud_notice_reads_them_in_english() {
        let mut c = fixture_commander();
        let mut profile = defaults().remove("core").unwrap();
        profile.motherlodes = vec!["monazite".into()];
        control(&mut c, "saveProfile", json!(profile), 1000).unwrap();
        let core = json!({"event":"ProspectedAsteroid","MotherlodeMaterial":"Monazite",
            "Content":"$AsteroidMaterialContent_High;"});
        observe(&mut c, &core, "j:1", false, 2000);
        let view = view_data(&c, 2100, false);
        let advice = view.advice.unwrap();
        assert_eq!(
            serde_json::to_value(&advice).unwrap(),
            json!({"tier":"insufficientData","label":"INSUFFICIENT DATA",
                "reason":{"code":"preferredMotherlode","mineral":"monazite","name":"Monazite"},
                "caveat":"cargoUnverified"})
        );
        assert_eq!(
            advice.english_reason(),
            "Preferred motherlode reported: Monazite. Cargo space is unverified."
        );
        assert_eq!(view.scan.unwrap().content, Some(Content::High));
        let concentration = advice_with(Reason::Concentration {
            mineral: "platinum".into(),
            name: "Platinum".into(),
            percent: 46.54,
            minimum: 20.,
            preferred: 30.,
            excellent: 40.,
        });
        assert_eq!(
            concentration.english_reason(),
            "Platinum 46.5% · minimum 20% · preferred 30% · excellent 40%."
        );
    }

    #[test]
    fn every_reason_and_caveat_has_an_english_sentence() {
        let (mineral, name) = (String::from("platinum"), String::from("Platinum"));
        let reasons = [
            Reason::CargoFull,
            Reason::NoRemaining,
            Reason::RemainingBelow {
                mineral: mineral.clone(),
                name: name.clone(),
                threshold: 50.,
            },
            Reason::RemainingMissing {
                mineral: mineral.clone(),
                name: name.clone(),
            },
            Reason::RulesMissing,
            Reason::NoPreferred,
            Reason::MotherlodeIgnored,
            Reason::PreferredMotherlode { mineral, name },
            Reason::MotherlodeOutside,
            Reason::NoMotherlode,
            Reason::MaterialContent,
            Reason::NoMethodDetails,
            Reason::Unrecorded,
        ];
        for reason in reasons {
            for caveat in [Caveat::CargoUnverified, Caveat::NoLimpets] {
                let text = Advice {
                    caveat: Some(caveat),
                    ..advice_with(reason.clone())
                }
                .english_reason();
                assert!(!text.contains("{{"), "{text}");
            }
        }
        assert_eq!(
            advice_with(Reason::RemainingBelow {
                mineral: "osmium".into(),
                name: "Osmium".into(),
                threshold: 50.,
            })
            .english_reason(),
            "Remaining content below 50% for Osmium."
        );
    }

    #[test]
    fn scans_saved_with_english_advice_and_content_still_load() {
        let saved = json!({"id":"j:1","at":1,"ship":"1","system":"Sol","body":null,"profile":"Core",
            "minerals":[],"content":"Medium","motherlode":null,"motherlodeName":null,"remaining":null,
            "cached":false,"advice":{"tier":"skip","label":"SKIP","reason":"The reported cargo hold is full."}});
        let scan: Scan = serde_json::from_value(saved).unwrap();
        assert_eq!(scan.content, Some(Content::Medium));
        assert_eq!(
            scan.advice,
            Some(Advice {
                tier: Tier::Skip,
                label: "SKIP".into(),
                reason: Reason::Unrecorded,
                caveat: None,
            })
        );
        let current: Scan = serde_json::from_value(serde_json::to_value(&scan).unwrap()).unwrap();
        assert_eq!(current, scan);
    }

    fn advice_with(reason: Reason) -> Advice {
        advice(Tier::Optional, reason)
    }

    #[test]
    fn invalid_profile_and_price_estimates_are_explicit() {
        let mut c = fixture_commander();
        let mut invalid = c.operations.mining_intel.profile();
        invalid.rules[0].minimum = 80.;
        assert!(control(&mut c, "saveProfile", json!(invalid), 2000).is_err());
        let cargo = json!({"event":"Cargo","Vessel":"Ship","Inventory":[{"Name":"platinum","Count":2},{"Name":"osmium","Count":1}]});
        observe(&mut c, &cargo, "j:1", false, 2000);
        let now = 172_800_000;
        c.companion.market = serde_json::from_value(
            json!({"timestamp":"1970-01-03T00:00:00Z","StationName":"Fixture",
            "Items":[{"Name":"platinum","SellPrice":1_234,"Demand":1}]}),
        )
        .unwrap();
        let value = view(&c, now, true);
        assert_eq!(value["valuation"]["cargo"]["estimatedCr"], 1234.);
        assert_eq!(value["valuation"]["cargo"]["partial"], true);
        assert_eq!(value["valuation"]["cargo"]["missing"], json!(["osmium"]));
        assert_eq!(
            value["valuation"]["cargo"]["demandLimited"],
            json!(["platinum"])
        );
        let stale = view(&c, now + 86_400_001, true);
        assert!(stale["valuation"]["cargo"]["estimatedCr"].is_null());
        assert_eq!(stale["valuation"]["cargo"]["stale"], json!(["platinum"]));
    }

    #[test]
    fn persistence_and_recovery_preserve_trip_counts() {
        let c = fixture_commander();
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("mining.sqlite");
        let mut db = Database::open(&path).unwrap();
        let id = c.id.clone();
        let mut state = GalaxyState {
            active: Some(id.clone()),
            ..Default::default()
        };
        state.commanders.insert(id.clone(), c);
        let c = state.commanders.get_mut(&id).unwrap();
        let now = 1_767_268_800_000;
        control(c, "start", Value::Null, now).unwrap();
        let refinery = json!({"event":"MiningRefined","Type":"Platinum"});
        observe(c, &refinery, "fixture:2", false, now + 1000);
        db.save_state(state).unwrap();
        drop(db);
        let mut reopened = Database::open(&path).unwrap();
        let c = reopened.state.commanders.get_mut(&id).unwrap();
        observe(c, &refinery, "fixture:2", true, now + 1000);
        assert_eq!(view(c, now + 1000, true)["trip"]["totalRefined"], 1);
        observe(
            c,
            &json!({"event":"Shutdown"}),
            "fixture:3",
            true,
            now + 2000,
        );
        assert_eq!(view(c, now + 2000, true)["trip"]["status"], "interrupted");
        control(c, "resume", Value::Null, now + 3000).unwrap();
        observe(c, &refinery, "fixture:4", false, now + 4000);
        assert_eq!(view(c, now + 4000, true)["trip"]["totalRefined"], 2);
    }

    #[test]
    fn mixed_stock_is_not_attributed_and_travel_does_not_end_the_trip() {
        let mut c = fixture_commander();
        let mut journal = |event: Value, at| {
            let source = digest(event.to_string().as_bytes());
            observe(&mut c, &event, &source, false, at);
        };
        journal(
            json!({"event":"Cargo","Inventory":[{"Name":"platinum","Count":2}]}),
            1000,
        );
        drop(journal);
        control(&mut c, "start", Value::Null, 1100).unwrap();
        observe(
            &mut c,
            &json!({"event":"MiningRefined","Type":"Platinum"}),
            "j:2",
            false,
            2000,
        );
        observe(&mut c, &json!({"event":"FSDJump"}), "j:3", false, 3000);
        observe(&mut c, &json!({"event":"Docked"}), "j:4", false, 4000);
        observe(
            &mut c,
            &json!({"event":"MarketSell","Type":"platinum","Count":1,"SellPrice":10000,"TotalSale":10000}),
            "j:5",
            false,
            5000,
        );
        let v = view(&c, 5000, true);
        assert_eq!(v["trip"]["status"], "active");
        assert_eq!(v["trip"]["saleRevenue"], 10_000);
        assert_eq!(v["trip"]["attributedRevenue"], 0);
        assert!(v["trip"]["recordedMargin"].is_null());
    }
}
