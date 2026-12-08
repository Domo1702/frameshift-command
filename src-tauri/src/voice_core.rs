//! Deterministic scripts and bounded scheduling for accepted unified notifications.
//! No journal detector, cloud provider, durable speech queue or visual-popup clock.
use crate::speech_messages::{SpeechLocale, Utterance};
use crate::speech_terms::Term;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, VecDeque};

use crate::voice_library::{
    DEFAULT_FEMALE_VOICE, DEFAULT_MALE_RATE, DEFAULT_MALE_VOICE, VOICE_PREFIX,
};

pub const CATEGORIES: [&str; 4] = ["hge", "exobiology", "mining", "other"];
pub const MAX_QUEUE: usize = 6;
pub const MAX_AGE_MS: i64 = 20_000;
pub const MAX_PLAY_MS: i64 = 25_000;
pub const SUSPEND_MS: i64 = 5_000;
pub const CATEGORY_COOLDOWN_MS: i64 = 1_500;
/// The Supertonic language code for the existing English scripts. Localized synthesis lands in L6.
pub fn suspension_gap(previous: i64, current: i64) -> bool {
    current < previous || current - previous > SUSPEND_MS
}
fn bounded_id(value: &str) -> String {
    value.chars().take(1024).collect()
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Profile {
    pub voice: String,
    pub fallback_voice: String,
    pub rate: i32,
    pub volume: u16,
}
impl Default for Profile {
    fn default() -> Self {
        Self {
            voice: String::new(),
            fallback_voice: String::new(),
            rate: 0,
            volume: 100,
        }
    }
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    pub enabled: bool,
    pub categories: BTreeMap<String, bool>,
    pub important_only: bool,
    pub suppress_repeats: bool,
    pub volume: u16,
    pub rate: i32,
    pub output: String,
    pub profiles: BTreeMap<String, Profile>,
    pub options: BTreeMap<String, bool>,
}
impl Default for Settings {
    fn default() -> Self {
        Self {
            enabled: false,
            categories: CATEGORIES
                .iter()
                .map(|c| (c.to_string(), *c != "other"))
                .collect(),
            important_only: true,
            suppress_repeats: true,
            volume: 80,
            rate: 0,
            output: String::new(),
            profiles: CATEGORIES
                .iter()
                .map(|c| (c.to_string(), default_profile(c)))
                .collect(),
            options: [
                ("hgeConfirmed", true),
                ("hgePredicted", false),
                ("hgeExpiring", false),
                ("bioSignals", true),
                ("bioSpecies", true),
                ("bioSamples", true),
                ("bioAnalysis", true),
                ("bioHighValue", true),
                ("miningConfirmed", true),
                ("miningPristine", true),
                ("miningCommunity", false),
                ("powerplayImportant", false),
                ("miningOperations", false),
                ("combatOperations", false),
                ("navigationAnnouncements", false),
            ]
            .into_iter()
            .map(|(k, v)| (k.into(), v))
            .collect(),
        }
    }
}
impl Settings {
    pub fn normalized(mut self) -> Self {
        let defaults = Self::default();
        self.rate = self.rate.clamp(-5, 5);
        self.volume = self.volume.min(100);
        self.output = bounded_id(&self.output);
        for c in CATEGORIES {
            self.categories
                .entry(c.into())
                .or_insert(defaults.categories[c]);
            let p = self.profiles.entry(c.into()).or_default();
            p.rate = p.rate.clamp(-5, 5);
            p.volume = p.volume.min(100);
            p.voice = bounded_id(&crate::voice_library::migrated_voice(&p.voice));
            p.fallback_voice = bounded_id(&p.fallback_voice);
        }
        for (k, v) in &defaults.options {
            self.options.entry(k.clone()).or_insert(*v);
        }
        self.options.retain(|k, _| defaults.options.contains_key(k));
        self.categories
            .retain(|k, _| CATEGORIES.contains(&k.as_str()));
        self.profiles
            .retain(|k, _| CATEGORIES.contains(&k.as_str()));
        self
    }
    pub fn option(&self, k: &str) -> bool {
        self.options.get(k) == Some(&true)
    }
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct Context {
    pub scope: String,
    pub system: String,
    pub visit: String,
    pub live: bool,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Voice {
    pub id: String,
    pub name: String,
    pub gender: String,
    pub language: String,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Output {
    pub id: String,
    pub name: String,
}
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Catalog {
    pub voices: Vec<Voice>,
    pub outputs: Vec<Output>,
}
/// The profile a new install starts with: Draven at rate +3, or Emma for the female categories.
pub fn default_profile(category: &str) -> Profile {
    if preferred_gender(category) == "Female" {
        Profile {
            voice: DEFAULT_FEMALE_VOICE.into(),
            ..Default::default()
        }
    } else {
        Profile {
            voice: DEFAULT_MALE_VOICE.into(),
            rate: DEFAULT_MALE_RATE,
            ..Default::default()
        }
    }
}
/// The voice and rate a profile asks for. WHY: a profile still on its category's default Supertonic voice and rate
/// while that voice is not installed was never the commander's choice, so it speaks as automatic at rate 0 with no
/// "requested voice unavailable" warning; Draven's +3 is not applied to a substitute voice. Once installed, the
/// default voice speaks as chosen.
pub fn requested_voice<'a>(
    category: &str,
    profile: &'a Profile,
    catalog: &Catalog,
) -> (&'a str, i32) {
    let default = default_profile(category);
    let untouched_default = profile.voice == default.voice && profile.rate == default.rate;
    if untouched_default && !catalog.voices.iter().any(|v| v.id == profile.voice) {
        return ("", 0);
    }
    (&profile.voice, profile.rate)
}
pub fn preferred_gender(category: &str) -> &'static str {
    if category == "exobiology" {
        "Female"
    } else {
        "Male"
    }
}
/// Whether a Tactical HUD alert of this priority is spoken. A line Elite Intel will speak follows the commander's
/// Tactical HUD notification choices alone. Spoken locally, it also needs voice announcements on, the Other
/// category on and, with "important only", an urgent priority (0 or 1).
pub fn speaks_hud_alert(settings: &Settings, through_elite_intel: bool, priority: u8) -> bool {
    through_elite_intel
        || (settings.enabled
            && settings.categories.get("other") == Some(&true)
            && (!settings.important_only || priority <= 1))
}
pub fn select_voice<'a>(
    catalog: &'a Catalog,
    category: &str,
    requested: &str,
) -> Option<(&'a Voice, Option<String>)> {
    if let Some(v) = catalog.voices.iter().find(|v| v.id == requested) {
        return Some((v, None));
    }
    let gender = preferred_gender(category);
    // WHY this order: the default Supertonic voice for the category first, then a Windows system voice, so a
    // missing pack still leaves Windows speaking in the right gender.
    let default = if gender == "Female" {
        DEFAULT_FEMALE_VOICE
    } else {
        DEFAULT_MALE_VOICE
    };
    let system = |v: &&Voice| !v.id.starts_with(VOICE_PREFIX);
    let of_gender = |v: &&Voice| v.gender.eq_ignore_ascii_case(gender);
    let v = catalog
        .voices
        .iter()
        .find(|v| v.id == default)
        .or_else(|| catalog.voices.iter().find(|v| system(v) && of_gender(v)))
        .or_else(|| catalog.voices.iter().find(system))
        .or_else(|| catalog.voices.iter().find(of_gender))
        .or_else(|| catalog.voices.first())?;
    let warning = if !requested.is_empty() {
        Some(format!(
            "Requested voice unavailable. Using {} ({}).",
            v.name, v.gender
        ))
    } else if !v.gender.eq_ignore_ascii_case(gender) {
        Some(format!(
            "No {gender} voice is available. Using {} ({}).",
            v.name, v.gender
        ))
    } else {
        None
    };
    Some((v, warning))
}
pub trait SpeechProvider {
    fn catalog(&mut self) -> Result<Catalog, String>;
    fn start(
        &mut self,
        text: &str,
        voice: &str,
        output: &str,
        rate: i32,
        volume: u16,
    ) -> Result<(), String>;
    fn start_localized(
        &mut self,
        text: &str,
        _locale: SpeechLocale,
        voice: &str,
        output: &str,
        rate: i32,
        volume: u16,
    ) -> Result<(), String> {
        self.start(text, voice, output, rate, volume)
    }
    fn speaking(&mut self) -> Result<bool, String>;
    fn cancel(&mut self) -> Result<(), String>;
    fn configure(&mut self, _settings: &Settings, _category: &str) {}
    fn fallback_allowed(&self) -> bool {
        true
    }
}
pub fn select_profile<'a>(
    catalog: &'a Catalog,
    category: &str,
    profile: &Profile,
    requested: &str,
) -> Option<(&'a Voice, Option<String>)> {
    if !requested.is_empty()
        && !requested.starts_with(VOICE_PREFIX)
        && catalog
            .voices
            .iter()
            .all(|voice| voice.id.starts_with(VOICE_PREFIX))
    {
        // WHY: keep legacy user choices intact, but require an explicit Supertonic voice for this profile.
        return None;
    }
    let missing =
        requested.starts_with(VOICE_PREFIX) && !catalog.voices.iter().any(|v| v.id == requested);
    if missing && !profile.fallback_voice.is_empty() {
        if let Some(v) = catalog
            .voices
            .iter()
            .find(|v| v.id == profile.fallback_voice && !v.id.starts_with(VOICE_PREFIX))
        {
            return Some((
                v,
                Some(format!(
                    "Requested Supertonic voice unavailable. Windows fallback: {} ({}).",
                    v.name, v.gender
                )),
            ));
        }
    }
    select_voice(catalog, category, requested)
}
#[derive(Clone, Debug)]
pub struct Playback {
    pub voice: Voice,
    pub text: String,
    pub warning: Option<String>,
}
#[cfg(test)]
pub fn play_job(
    provider: &mut dyn SpeechProvider,
    job: &Job,
    settings: &Settings,
    catalog: &Catalog,
) -> Result<Playback, String> {
    play_job_in_locale(provider, job, settings, catalog, SpeechLocale::english())
}

pub fn play_job_in_locale(
    provider: &mut dyn SpeechProvider,
    job: &Job,
    settings: &Settings,
    catalog: &Catalog,
    locale: SpeechLocale,
) -> Result<Playback, String> {
    let profile = settings
        .profiles
        .get(&job.script.category)
        .ok_or("Unknown voice profile")?;
    let (requested, profile_rate) = match job.preview_voice.as_deref() {
        Some(sample) => (sample, profile.rate),
        None => requested_voice(&job.script.category, profile, catalog),
    };
    let neural_missing =
        requested.starts_with(VOICE_PREFIX) && !catalog.voices.iter().any(|v| v.id == requested);
    if neural_missing && !provider.fallback_allowed() {
        return Err(
            "The Supertonic voice pack is unavailable and Windows fallback is disabled".into(),
        );
    }
    let (voice, warning) = select_profile(catalog, &job.script.category, profile, requested)
        .ok_or("No voice is available. Install the Supertonic voices in the Voice Library.")?;
    if !settings.output.is_empty() && !catalog.outputs.iter().any(|o| o.id == settings.output) {
        return Err("Selected audio output is unavailable. Select an available output in Voice Announcements.".into());
    }
    provider.configure(settings, &job.script.category);
    let text = job.script.text.render(locale.id)?;
    provider.start_localized(
        &text,
        locale,
        &voice.id,
        &settings.output,
        (settings.rate + profile_rate).clamp(-10, 10),
        ((settings.volume as u32 * profile.volume as u32) / 100) as u16,
    )?;
    Ok(Playback {
        voice: voice.clone(),
        text,
        warning,
    })
}
pub fn clean_name(value: &str) -> String {
    // Names only, plain text. Never pass markup, symbols, URLs or diagnostic payloads to SAPI.
    if value.contains("://") || value.contains(['$', '{', '}', '[', ']', '<', '>', '`']) {
        return String::new();
    }
    value
        .chars()
        .filter(|c| c.is_alphanumeric() || " -'’.(),".contains(*c))
        .take(90)
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}
fn name(v: &Value) -> String {
    clean_name(v.as_str().unwrap_or(""))
}
fn stamp(v: &Value) -> Option<i64> {
    crate::journal_fields::timestamp_ms(v.as_str()?)
}
#[derive(Clone, Debug)]
pub struct Script {
    pub category: String,
    pub kind: String,
    pub text: Utterance,
    pub priority: u8,
    pub repeat: String,
    pub due: i64,
}
fn script(
    category: &str,
    kind: &str,
    text: Utterance,
    priority: u8,
    repeat: String,
    now: i64,
) -> Script {
    Script {
        category: category.into(),
        kind: kind.into(),
        text,
        priority,
        repeat,
        due: now,
    }
}
pub fn scripts(e: &Value, s: &Settings, now: i64) -> Vec<Script> {
    if e["navigation"].is_object() {
        if e["navigation"]["speech"] != true || !s.option("navigationAnnouncements") {
            return vec![];
        }
        let kind = e["navigation"]["kind"].as_str().unwrap_or("");
        let text = match kind {
            "calculated" => Utterance::key("navigation.calculated"),
            "waypoint" => Utterance::key("navigation.waypoint"),
            "boost" => Utterance::key("navigation.boost"),
            "refuel" => Utterance::key("navigation.refuel"),
            "fsd" => Utterance::key("navigation.fsd"),
            "scheduled" => Utterance::key("navigation.scheduled"),
            "approaching" => Utterance::key("navigation.approaching"),
            "arrival" => Utterance::key("navigation.arrival"),
            "fuel" => Utterance::key("navigation.fuel"),
            "completed" => Utterance::key("navigation.completed"),
            "deviated" => Utterance::key("navigation.deviated"),
            _ => return vec![],
        };
        return vec![script(
            "other",
            kind,
            text,
            if ["fsd", "fuel"].contains(&kind) {
                0
            } else {
                2
            },
            format!("navigation:{}", e["id"].as_str().unwrap_or_default()),
            now,
        )];
    }
    if e["operation"].is_object() {
        if e["operation"]["speech"] != true || e["verification"] != "journal" {
            return vec![];
        }
        let kind = e["operation"]["kind"].as_str().unwrap_or("");
        let material = name(&e["operation"]["name"]);
        let value = e["operation"]["value"].as_u64();
        let (category, text, priority) = match kind {
            "core" if s.option("miningOperations") => (
                "mining",
                Utterance::template(
                    "mining.core",
                    vec![("material", Utterance::Term(Term::mining(material.clone())))],
                ),
                2,
            ),
            "composition" if s.option("miningOperations") => (
                "mining",
                Utterance::template(
                    "mining.composition",
                    vec![("material", Utterance::Term(Term::mining(material.clone())))],
                ),
                3,
            ),
            "cargo" if s.option("miningOperations") => {
                ("mining", Utterance::key("mining.cargoNearlyFull"), 2)
            }
            "cargo-full" if s.option("miningOperations") => {
                ("mining", Utterance::key("mining.cargoFull"), 1)
            }
            "heat-mining" if s.option("miningOperations") => {
                ("mining", Utterance::key("combat.overheat"), 0)
            }
            "interdicted" if s.option("combatOperations") => {
                ("other", Utterance::key("combat.interdiction"), 0)
            }
            "attack" if s.option("combatOperations") => {
                ("other", Utterance::key("combat.attack"), 0)
            }
            "shield-down" if s.option("combatOperations") => {
                ("other", Utterance::key("combat.shieldsOffline"), 0)
            }
            "shield-up" if s.option("combatOperations") => {
                ("other", Utterance::key("combat.shieldsRestored"), 2)
            }
            "hull" if s.option("combatOperations") => ("other", Utterance::key("combat.hull"), 0),
            "heat" if s.option("combatOperations") => {
                ("other", Utterance::key("combat.overheat"), 0)
            }
            "bounty" if s.option("combatOperations") => match value {
                Some(credits) => (
                    "other",
                    Utterance::template(
                        "combat.bounty",
                        vec![("credits", Utterance::Number(credits))],
                    ),
                    3,
                ),
                None => return vec![],
            },
            "bond" if s.option("combatOperations") => match value {
                Some(credits) => (
                    "other",
                    Utterance::template(
                        "combat.bond",
                        vec![("credits", Utterance::Number(credits))],
                    ),
                    3,
                ),
                None => return vec![],
            },
            _ => return vec![],
        };
        return vec![script(
            category,
            kind,
            text,
            priority,
            format!("operation:{kind}"),
            now,
        )];
    }
    let title = e["title"].as_str().unwrap_or("").to_lowercase();
    if title.contains("route updat") || title.contains("merit") {
        return vec![];
    }
    let cat = e["category"].as_str().unwrap_or("");
    let verified = e["verification"].as_str().unwrap_or("");
    let body = name(&e["body"]);
    let at = if body.is_empty() {
        Utterance::from("")
    } else {
        Utterance::template("biology.onSite", vec![("body", body.into())])
    };
    let mut result = vec![];
    let one = match cat {
        "hge" if verified == "journal" && (s.option("hgeConfirmed") || s.option("hgeExpiring")) => {
            if s.option("hgeExpiring") {
                if let Some(exp) = e["hgeSignals"]["expiresAt"]
                    .as_i64()
                    .filter(|v| *v > now + 5_000)
                {
                    let mut warning = script(
                        cat,
                        "hge-expiring",
                        Utterance::key("hge.expiring"),
                        1,
                        exp.to_string(),
                        now,
                    );
                    warning.due = (exp - 60_000).max(now + 1_000);
                    result.push(warning);
                }
            }
            if s.option("hgeConfirmed") {
                Some(script(
                    cat,
                    "hge-confirmed",
                    Utterance::key("hge.confirmed"),
                    1,
                    e["dedupKey"].as_str().unwrap_or("").into(),
                    now,
                ))
            } else {
                None
            }
        }
        "hge" if verified == "predicted" && s.option("hgePredicted") => Some(script(
            cat,
            "hge-predicted",
            Utterance::key("hge.predicted"),
            4,
            "system".into(),
            now,
        )),
        "exobiology" if e["sampleCollection"].is_object() => {
            let a = &e["sampleCollection"];
            let complete = a["complete"] == true;
            if !s.option(if complete {
                "bioAnalysis"
            } else {
                "bioSamples"
            }) {
                return vec![];
            }
            let organism = if s.option("bioSpecies") {
                name(&a["name"])
            } else {
                String::new()
            };
            let suffix = if organism.is_empty() {
                Utterance::from("")
            } else {
                Utterance::template(
                    "biology.speciesName",
                    vec![("organism", Utterance::Term(Term::species(organism)))],
                )
            };
            let text = if complete {
                Utterance::key("biology.analysis")
            } else {
                match a["progress"].as_u64() {
                    Some(1) => Utterance::key("biology.firstSample"),
                    Some(2) => Utterance::key("biology.secondSample"),
                    _ => Utterance::key("biology.sample"),
                }
            };
            Some(script(
                cat,
                if complete {
                    "bio-analysis"
                } else {
                    "bio-sample"
                },
                Utterance::Sequence(vec![text, suffix]),
                2,
                format!("{}:{}:{}", e["bodyKey"], a["name"], a["progress"]),
                now,
            ))
        }
        "exobiology"
            if e["scanSpecies"].is_object()
                && (s.option("bioSignals") || s.option("bioHighValue")) =>
        {
            let high = e["estimatedValue"]["basis"] == "organic"
                && e["estimatedValue"]["credits"].as_u64().unwrap_or(0) >= 10_000_000;
            if high && !s.option("bioHighValue") && !s.option("bioSignals") {
                return vec![];
            }
            let body = name(&e["scanSpecies"]["body"]);
            let place = if body.is_empty() {
                at.clone()
            } else {
                Utterance::template("biology.onBody", vec![("body", body.into())])
            };
            let first = e["scanSpecies"]["species"]
                .as_array()
                .and_then(|a| a.first())
                .map(name)
                .unwrap_or_default();
            let supported = if !first.is_empty() && s.option("bioSpecies") {
                Utterance::template(
                    "biology.possibleSpecies",
                    vec![("first", Utterance::Term(Term::species(first)))],
                )
            } else {
                Utterance::from("")
            };
            Some(script(
                cat,
                "bio-signals",
                Utterance::template(
                    if verified == "journal" {
                        "biology.signals"
                    } else {
                        "biology.possible"
                    },
                    vec![("place", place), ("supported", supported)],
                ),
                if high || verified == "journal" { 1 } else { 4 },
                format!("{}:{}", e["bodyKey"], e["scanSpecies"]["species"]),
                now,
            ))
        }
        "exobiology"
            if verified == "journal"
                && s.option("bioSignals")
                && e["title"] == "Biological signals confirmed" =>
        {
            Some(script(
                cat,
                "bio-signals",
                Utterance::template("biology.confirmation", vec![("at", at)]),
                1,
                e["bodyKey"].to_string(),
                now,
            ))
        }
        "exobiology"
            if s.option("bioHighValue")
                && e["estimatedValue"]["basis"] == "organic"
                && e["estimatedValue"]["credits"].as_u64().unwrap_or(0) >= 10_000_000 =>
        {
            Some(script(
                cat,
                "bio-high",
                Utterance::template(
                    if verified == "journal" {
                        "biology.valuable"
                    } else {
                        "biology.potentiallyValuable"
                    },
                    vec![("at", at)],
                ),
                1,
                e["bodyKey"].to_string(),
                now,
            ))
        }
        "mining" => {
            let findings = e["miningFindings"].as_array();
            let pristine = findings.is_some_and(|a| {
                a.iter()
                    .any(|f| f["source"] == "journal" && f["pristine"] == true)
            });
            let local = findings.is_some_and(|a| a.iter().any(|f| f["source"] == "journal"));
            let (kind, text, priority) = if pristine && s.option("miningPristine") {
                (
                    "mining-pristine",
                    Utterance::template("mining.pristine", vec![("at", at)]),
                    1,
                )
            } else if local && s.option("miningConfirmed") {
                (
                    "mining-confirmed",
                    Utterance::template("mining.hotspot", vec![("at", at)]),
                    3,
                )
            } else if !local
                && s.option("miningCommunity")
                && findings.is_some_and(|a| !a.is_empty())
            {
                (
                    "mining-community",
                    Utterance::template("mining.community", vec![("at", at)]),
                    4,
                )
            } else {
                return vec![];
            };
            Some(script(
                cat,
                kind,
                text,
                priority,
                e["bodyKey"].to_string(),
                now,
            ))
        }
        "powerplay"
            if s.option("powerplayImportant")
                && verified == "journal"
                && e["severity"] == "high"
                && !e["title"]
                    .as_str()
                    .unwrap_or("")
                    .to_lowercase()
                    .contains("merit") =>
        {
            Some(script(
                "other",
                "powerplay-important",
                Utterance::key("powerplay.important"),
                4,
                e["id"].to_string(),
                now,
            ))
        }
        _ => None,
    };
    if let Some(one) = one {
        result.insert(0, one);
    }
    result
}
#[derive(Clone, Debug)]
pub struct Job {
    pub preview_voice: Option<String>,
    pub id: String,
    pub script: Script,
    pub context: Context,
    pub created: i64,
    pub expires: i64,
    pub test: bool,
    pub protected: bool,
}
impl Job {
    pub fn fresh(&self, now: i64, context: &Context) -> bool {
        self.expires > now
            && now - self.created < MAX_AGE_MS
            && (self.test || (&self.context == context && context.live))
    }
}
#[derive(Default)]
pub struct Scheduler {
    pub context: Context,
    pub queue: Vec<Job>,
    pub seen: VecDeque<String>,
    pub repeats: VecDeque<String>,
    pub urgent_streak: u8,
    pub last_delivery: BTreeMap<String, i64>,
}
impl Scheduler {
    pub fn context(&mut self, c: Context) -> bool {
        if self.context == c {
            return false;
        }
        self.context = c;
        self.queue.clear();
        self.repeats.clear();
        self.last_delivery.clear();
        true
    }
    pub fn accept(&mut self, e: &Value, s: &Settings, now: i64) -> bool {
        if !s.enabled
            || !self.context.live
            || e["test"] == true
            || e["scope"] != self.context.scope
            || e["systemKey"]
                .as_str()
                .is_some_and(|v| v != self.context.system)
        {
            return false;
        }
        let Some(timestamp) = stamp(&e["timestamp"]) else {
            return false;
        };
        if now - timestamp > MAX_AGE_MS
            || timestamp > now + 2_000
            || e["expiresAt"].as_i64().is_some_and(|t| t <= now)
        {
            return false;
        }
        let id = e["id"].as_str().unwrap_or("");
        if id.is_empty() || id.len() > 200 {
            return false;
        }
        let mut accepted = false;
        for item in scripts(e, s, now) {
            if s.categories.get(&item.category) != Some(&true)
                || (s.important_only && item.priority == 4)
            {
                continue;
            }
            let key = format!("{id}:{}", item.kind);
            let repeat = format!("{}:{}:{}", self.context.visit, item.kind, item.repeat);
            if self.seen.contains(&key) || (s.suppress_repeats && self.repeats.contains(&repeat)) {
                continue;
            }
            self.seen.push_back(key.clone());
            self.repeats.push_back(repeat);
            while self.seen.len() > 2000 {
                self.seen.pop_front();
            }
            while self.repeats.len() > 256 {
                self.repeats.pop_front();
            }
            let expires = if item.kind == "hge-expiring" {
                e["hgeSignals"]["expiresAt"].as_i64().unwrap_or(now)
            } else {
                e["expiresAt"].as_i64().unwrap_or(timestamp + MAX_AGE_MS)
            }
            .min(item.due + MAX_AGE_MS);
            if ["bio-sample", "bio-analysis"].contains(&item.kind.as_str()) {
                let key = item.repeat.rsplit_once(':').map(|v| v.0);
                self.queue.retain(|j| {
                    j.script.kind != "bio-sample"
                        || j.script.repeat.rsplit_once(':').map(|v| v.0) != key
                });
            }
            let job = Job {
                id: key,
                script: item,
                context: self.context.clone(),
                created: timestamp,
                expires,
                test: false,
                preview_voice: None,
                protected: false,
            };
            // A delayed expiry warning gets a fresh bounded delivery window, never past signal expiry.
            let mut job = job;
            if job.script.kind == "hge-expiring" {
                job.created = job.script.due;
            }
            self.push(job);
            accepted = true;
        }
        accepted
    }
    pub fn push(&mut self, job: Job) {
        if self.queue.len() >= MAX_QUEUE {
            if let Some((i, worst)) = self
                .queue
                .iter()
                .enumerate()
                .max_by_key(|(_, j)| j.script.priority)
            {
                if worst.script.priority < job.script.priority {
                    return;
                }
                self.queue.remove(i);
            }
        }
        self.queue.push(job);
    }
    /// Whether a line waiting in the queue should cut off the one playing. A critical alert (priority 0) cuts
    /// off any lower line, even an older line on its protected turn; an urgent line (priority 1) cuts off a
    /// routine one that is not on its protected turn.
    pub fn preempts(&self, playing: &Job, now: i64) -> bool {
        let playing_priority = playing.script.priority;
        self.queue
            .iter()
            .filter(|waiting| waiting.script.due <= now)
            .any(|waiting| match waiting.script.priority {
                0 => playing_priority > 0,
                1 => !playing.protected && playing_priority > 1,
                _ => false,
            })
    }
    pub fn next(&mut self, now: i64) -> Option<Job> {
        self.queue.retain(|j| j.fresh(now, &self.context));
        let age = self.urgent_streak >= 3;
        let index = self
            .queue
            .iter()
            .enumerate()
            .filter(|(_, j)| {
                j.script.due <= now
                    && self
                        .last_delivery
                        .get(&j.script.category)
                        .is_none_or(|t| now - t >= CATEGORY_COOLDOWN_MS)
            })
            .min_by_key(|(_, j)| {
                if age {
                    (0, j.created)
                } else {
                    (j.script.priority, j.created)
                }
            })
            .map(|(i, _)| i)?;
        let mut job = self.queue.remove(index);
        self.last_delivery.insert(job.script.category.clone(), now);
        job.protected = age;
        if job.script.priority == 1 {
            self.urgent_streak += 1;
        } else {
            self.urgent_streak = 0;
        }
        Some(job)
    }
}
