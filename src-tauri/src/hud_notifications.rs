use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, VecDeque};

pub fn supports_voice(category: &str) -> bool {
    matches!(
        category,
        "safety"
            | "combat"
            | "missions"
            | "navigation"
            | "materials"
            | "mining"
            | "exobiology"
            | "system"
    )
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Priority {
    Information,
    Success,
    Warning,
    Critical,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Category {
    pub enabled: bool,
    pub visual: bool,
    pub voice: bool,
    pub minimum: Priority,
    pub cooldown_seconds: u32,
    pub duration_seconds: Option<u32>,
}
impl Default for Category {
    fn default() -> Self {
        Self {
            enabled: true,
            visual: true,
            voice: false,
            minimum: Priority::Information,
            cooldown_seconds: 2,
            duration_seconds: None,
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Preferences {
    pub enabled: bool,
    pub voice: bool,
    pub visual: bool,
    pub history: bool,
    pub persist: bool,
    pub streamer: bool,
    pub compact: bool,
    pub missed_summary: bool,
    pub max_visible: usize,
    pub retention: usize,
    pub days: u32,
    pub mine_threshold: f64,
    pub durations: BTreeMap<String, u32>,
    pub categories: BTreeMap<String, Category>,
    pub priorities: BTreeMap<String, bool>,
}
impl Default for Preferences {
    fn default() -> Self {
        Self {
            enabled: false,
            voice: false,
            visual: true,
            history: true,
            persist: false,
            streamer: true,
            compact: false,
            missed_summary: false,
            max_visible: 3,
            retention: 120,
            days: 7,
            durations: BTreeMap::new(),
            mine_threshold: 30.,
            categories: BTreeMap::new(),
            priorities: BTreeMap::new(),
        }
    }
}
impl Preferences {
    pub fn category(&self, name: &str) -> Category {
        self.categories
            .get(name)
            .cloned()
            .unwrap_or_else(|| Category {
                enabled: !matches!(name, "navigation" | "exploration" | "system"),
                ..Category::default()
            })
    }
    fn duration(&self, priority: Priority, category: &Category) -> i64 {
        let default = match priority {
            Priority::Critical => 8,
            Priority::Warning => 6,
            _ => 4,
        };
        i64::from(
            category
                .duration_seconds
                .or_else(|| self.durations.get(priority.key()).copied())
                .unwrap_or(default)
                .clamp(1, 15),
        ) * 1000
    }
}
impl Priority {
    fn key(self) -> &'static str {
        match self {
            Self::Critical => "critical",
            Self::Warning => "warning",
            Self::Success => "success",
            Self::Information => "information",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Notice {
    pub id: String,
    pub source_id: String,
    pub session: String,
    pub category: String,
    pub priority: Priority,
    pub title: String,
    pub message: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub localized_title: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub localized_detail: Option<crate::localization::LocalizedMessage>,
    pub icon: String,
    pub system: Option<String>,
    pub body: Option<String>,
    pub created_at: i64,
    pub expires_at: i64,
    pub duration_ms: i64,
    pub suppressed: bool,
    pub acknowledged: bool,
    pub dismissed: bool,
    #[serde(skip)]
    key: String,
    #[serde(skip)]
    aggregate: Option<(String, u64)>,
}

/// Where an alert came from: the journal or status record that raised it, and the game session and location.
pub struct Origin<'a> {
    pub source_id: &'a str,
    pub session: &'a str,
    pub system: Option<&'a str>,
    pub body: Option<&'a str>,
}

pub struct Candidate {
    pub category: &'static str,
    pub priority: Priority,
    pub title: &'static str,
    pub message: String,
    pub icon: &'static str,
    pub key: String,
    pub aggregate: Option<(String, u64)>,
    pub valid_until: Option<i64>,
    pub distinct_transition: bool,
    pub localized_detail: Option<crate::localization::LocalizedMessage>,
}

impl Candidate {
    pub fn new(
        category: &'static str,
        priority: Priority,
        title: &'static str,
        message: String,
        icon: &'static str,
        key: impl Into<String>,
    ) -> Self {
        Self {
            category,
            priority,
            title,
            message,
            icon,
            key: key.into(),
            aggregate: None,
            valid_until: None,
            distinct_transition: false,
            localized_detail: None,
        }
    }
}

#[derive(Default, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Counters {
    pub evaluated: u64,
    pub generated: u64,
    pub aggregated: u64,
    pub deduplicated: u64,
    pub suppressed: u64,
    pub expired: u64,
    pub voice_requested: u64,
}
// WHY: the voice output that reads these fields is desktop only.
#[cfg_attr(not(feature = "desktop"), allow(dead_code))]
pub struct Announcement {
    pub id: String,
    pub speech_key: &'static str,
    pub category: String,
    pub priority: Priority,
    pub created_at: i64,
    pub expires_at: i64,
    pub repeat: String,
}

fn speech_key(title: &str) -> Option<&'static str> {
    Some(match title {
        "IMPORTANT EVENTS MISSED" => "hud.importantEventsMissed",
        "ROUTE UPDATED" => "hud.routeUpdated",
        "HUD ACTIVITY CHANGED" => "hud.hudActivityChanged",
        "COMBAT MISSION EXPIRING" => "hud.combatMissionExpiring",
        "BIOLOGICAL SPECIES IDENTIFIED" => "hud.biologicalSpeciesIdentified",
        "BIOLOGICAL SAMPLE LOGGED" => "hud.biologicalSampleLogged",
        "ANALYSIS COMPLETE" => "hud.analysisComplete",
        "SAMPLE PROGRESS UNCONFIRMED" => "hud.sampleProgressUnconfirmed",
        "OUTSIDE RECORDED SAMPLE RANGES" => "hud.outsideRecordedSampleRanges",
        "VISTA GENOMICS SALE RECORDED" => "hud.vistaGenomicsSaleRecorded",
        "ORGANIC DATA STATUS UNCERTAIN" => "hud.organicDataStatusUncertain",
        "EXOBIOLOGY EXPEDITION STARTED" => "hud.exobiologyExpeditionStarted",
        "EXOBIOLOGY EXPEDITION PAUSED" => "hud.exobiologyExpeditionPaused",
        "EXOBIOLOGY EXPEDITION RESUMED" => "hud.exobiologyExpeditionResumed",
        "EXOBIOLOGY EXPEDITION INTERRUPTED" => "hud.exobiologyExpeditionInterrupted",
        "EXPEDITION AWAITING SALE" => "hud.expeditionAwaitingSale",
        "LIMPET ADVISORY" => "hud.limpetAdvisory",
        "LIMPETS REPLENISHED" => "hud.limpetsReplenished",
        "LOW LIMPETS" => "hud.lowLimpets",
        "NO LIMPETS REMAIN" => "hud.noLimpetsRemain",
        "CARGO HOLD FULL" => "hud.cargoHoldFull",
        "CARGO HOLD FILLING" => "hud.cargoHoldFilling",
        "MINING TRIP STARTED" => "hud.miningTripStarted",
        "MINING TRIP PAUSED" => "hud.miningTripPaused",
        "MINING TRIP RESUMED" => "hud.miningTripResumed",
        "MINING TRIP COMPLETED" => "hud.miningTripCompleted",
        "AWAITING MINING SALE" => "hud.awaitingMiningSale",
        "COMMODITY SALE RECORDED" => "hud.commoditySaleRecorded",
        "PRODUCTION MILESTONE" => "hud.productionMilestone",
        "ESTIMATED VALUE MILESTONE" => "hud.estimatedValueMilestone",
        "LOW FUEL" => "hud.lowFuel",
        "LOW FUEL CLEARED" => "hud.lowFuelCleared",
        "OVERHEATING" => "hud.overheating",
        "FSD COOLDOWN COMPLETE" => "hud.fsdCooldownComplete",
        "DESTINATION REACHED" => "hud.destinationReached",
        "SHIELDS RESTORED" => "hud.shieldsRestored",
        "SHIELDS OFFLINE" => "hud.shieldsOffline",
        "HULL DAMAGE REPORTED" => "hud.hullDamageReported",
        "HEAT DAMAGE REPORTED" => "hud.heatDamageReported",
        "HEAT WARNING" => "hud.heatWarning",
        "INTERDICTION REPORTED" => "hud.interdictionReported",
        "ESCAPED INTERDICTION" => "hud.escapedInterdiction",
        "FIGHTER DESTROYED" => "hud.fighterDestroyed",
        "UNDER ATTACK" => "hud.underAttack",
        "HIGH-VALUE BOUNTY AWARDED" => "hud.highValueBountyAwarded",
        "BOUNTY AWARDED" => "hud.bountyAwarded",
        "COMBAT BOND AWARDED" => "hud.combatBondAwarded",
        "SYSTEM ENTERED" => "hud.systemEntered",
        "ROUTE CLEARED" => "hud.routeCleared",
        "DOCKED" => "hud.docked",
        "UNDOCKED" => "hud.undocked",
        "LANDING COMPLETE" => "hud.landingComplete",
        "LIFTOFF" => "hud.liftoff",
        "MATERIAL COLLECTED" => "hud.materialCollected",
        "MATERIAL DISCOVERED" => "hud.materialDiscovered",
        "CARGO COLLECTED" => "hud.cargoCollected",
        "CARGO EJECTED" => "hud.cargoEjected",
        "MINERAL REFINED" => "hud.mineralRefined",
        "MOTHERLODE DETECTED" => "hud.motherlodeDetected",
        "HIGH-YIELD PLATINUM" => "hud.highYieldPlatinum",
        "PROSPECTOR ANALYSIS" => "hud.prospectorAnalysis",
        "ASTEROID CRACKED" => "hud.asteroidCracked",
        "ORGANIC SPECIMEN LOGGED" => "hud.organicSpecimenLogged",
        "ORGANIC SAMPLE RECORDED" => "hud.organicSampleRecorded",
        "ORGANIC ANALYSIS COMPLETE" => "hud.organicAnalysisComplete",
        "BIOLOGICAL SIGNALS REPORTED" => "hud.biologicalSignalsReported",
        "MISSION ACCEPTED" => "hud.missionAccepted",
        "MISSION COMPLETED" => "hud.missionCompleted",
        "MISSION FAILED" => "hud.missionFailed",
        "MISSION ABANDONED" => "hud.missionAbandoned",
        "MISSION REDIRECTED" => "hud.missionRedirected",
        "PREFERRED MINERAL DETECTED" => "hud.preferredMineralDetected",
        "PROSPECTOR ADVISORY" => "hud.prospectorAdvisory",
        "EXCELLENT YIELD" => "hud.excellentYield",
        _ => return None,
    })
}

#[derive(Default)]
pub struct Engine {
    pub active: Vec<Notice>,
    pub history: VecDeque<Notice>,
    pub counts: Counters,
    pub speech: Vec<Announcement>,
    missed: VecDeque<i64>,
    cooldowns: BTreeMap<String, i64>,
}
impl Engine {
    pub fn maintain(&mut self, prefs: &Preferences, now: i64) {
        let before = self.active.len();
        self.active.retain(|n| n.expires_at > now);
        self.counts.expired += (before - self.active.len()) as u64;
        let capacity = prefs.max_visible.clamp(1, 3);
        self.active.retain(|n| {
            let rule = prefs.category(&n.category);
            prefs.visual
                && rule.enabled
                && rule.visual
                && n.priority >= rule.minimum
                && prefs.priorities.get(n.priority.key()) != Some(&false)
        });
        self.active.truncate(capacity);
        if !prefs.history {
            self.history.clear();
        }
        let cutoff = now - i64::from(prefs.days.clamp(1, 30)) * 86_400_000;
        self.history.retain(|n| n.created_at >= cutoff);
        self.history.truncate(prefs.retention.clamp(20, 200));
        self.cooldowns
            .retain(|_, at| now.saturating_sub(*at) <= 60_000);
    }

    pub fn reset_session(&mut self) {
        self.active.clear();
        self.cooldowns.clear();
        self.speech.clear();
        self.missed.clear();
    }

    pub fn publish_routed(
        &mut self,
        origin: Origin,
        mut item: Candidate,
        now: i64,
        eligible: bool,
        visual_eligible: bool,
        prefs: &Preferences,
    ) {
        let Origin {
            source_id,
            session,
            system,
            body,
        } = origin;
        #[cfg(feature = "desktop")]
        use crate::flight_recorder::trace::{self, Fact, Route};
        if !prefs.enabled {
            #[cfg(feature = "desktop")]
            trace::record(Fact::Notice(Route::Disabled));
            return;
        }
        if item.valid_until.is_some_and(|expiry| expiry <= now) {
            #[cfg(feature = "desktop")]
            trace::record(Fact::Notice(Route::Expired));
            return;
        }
        self.counts.evaluated += 1;
        let category = prefs.category(item.category);
        if !category.enabled || item.priority < category.minimum {
            #[cfg(feature = "desktop")]
            trace::record(Fact::Notice(Route::Filtered));
            return;
        }
        self.maintain(prefs, now);
        if prefs.streamer && matches!(item.category, "communications" | "wing") {
            item.message = "Details hidden".into();
            item.key = item.title.into();
        }
        let key = format!("{}:{}", item.category, item.key);
        let show = visual_eligible
            && prefs.visual
            && category.visual
            && prefs.priorities.get(item.priority.key()) != Some(&false);
        let duration_ms = prefs
            .duration(item.priority, &category)
            .min(item.valid_until.map_or(i64::MAX, |expiry| expiry - now));
        // Aggregation is confined to the current session, item and visible delivery window.
        if show && item.aggregate.is_some() {
            if let Some(active) = self.active.iter_mut().find(|n| {
                n.key == key && n.session == session && now.saturating_sub(n.created_at) <= 6_000
            }) {
                if let (Some((name, total)), Some((_, count))) =
                    (&mut active.aggregate, item.aggregate.as_ref())
                {
                    *total = total.saturating_add(*count);
                    active.message = format!("{name} +{total}");
                    active.expires_at = now + duration_ms;
                    if let Some(saved) = self.history.iter_mut().find(|n| n.id == active.id) {
                        *saved = active.clone();
                    }
                    self.counts.aggregated += 1;
                    #[cfg(feature = "desktop")]
                    trace::record(Fact::Notice(Route::Aggregated));
                    return;
                }
            }
        }
        let cooldown_key = if item.priority == Priority::Critical
            || item.aggregate.is_some()
            || item.distinct_transition
        {
            key.clone()
        } else {
            item.category.into()
        };
        let cooldown = i64::from(if item.priority == Priority::Critical {
            2
        } else {
            category.cooldown_seconds.min(60)
        }) * 1000;
        if self
            .cooldowns
            .get(&cooldown_key)
            .is_some_and(|at| now - at < cooldown)
        {
            self.counts.deduplicated += 1;
            #[cfg(feature = "desktop")]
            trace::record(Fact::Notice(Route::Duplicate));
            return;
        }
        if self.cooldowns.len() >= 256 {
            self.cooldowns.pop_first();
        }
        self.cooldowns.insert(cooldown_key, now);
        let capacity = prefs.max_visible.clamp(1, 3);
        #[cfg(feature = "desktop")]
        let allowed = show;
        let show = show
            && (self.active.len() < capacity
                || self
                    .active
                    .last()
                    .is_some_and(|n| n.priority <= item.priority));
        #[cfg(feature = "desktop")]
        trace::record(Fact::Notice(if show {
            Route::Visible
        } else if !visual_eligible {
            Route::Hidden
        } else if !allowed {
            Route::Policy
        } else {
            Route::Capacity
        }));
        let id = format!("{source_id}-{}", item.category);
        let notice = Notice {
            id,
            source_id: source_id.into(),
            session: session.into(),
            category: item.category.into(),
            priority: item.priority,
            title: item.title.into(),
            message: item.message,
            localized_title: match item.title {
                "SHIELDS RESTORED" => Some("operations.shieldUp"),
                "SHIELDS OFFLINE" => Some("operations.shieldDown"),
                "HULL DAMAGE REPORTED" => Some("events.reportedHull"),
                "HEAT DAMAGE REPORTED" => Some("operations.heatDamage"),
                "HEAT WARNING" => Some("operations.overheating"),
                "INTERDICTION REPORTED" => Some("operations.interdicted"),
                "ESCAPED INTERDICTION" => Some("operations.escaped"),
                "FIGHTER DESTROYED" => Some("operations.fighterDestroyed"),
                "UNDER ATTACK" => Some("operations.attack"),
                "BOUNTY AWARDED" => Some("operations.bounty"),
                "HIGH-VALUE BOUNTY AWARDED" => Some("events.bountyHigh"),
                "COMBAT BOND AWARDED" => Some("operations.bond"),
                "LOW FUEL" => Some("events.fuelLow"),
                "LOW LIMPETS" => Some("events.limpetsLow"),
                "CARGO HOLD FULL" => Some("operations.cargoFull"),
                "CARGO HOLD FILLING" => Some("operations.cargoFilling"),
                _ => None,
            }
            .map(str::to_owned),
            localized_detail: item.localized_detail,
            icon: item.icon.into(),
            system: system.map(str::to_owned),
            body: body.map(str::to_owned),
            created_at: now,
            expires_at: now + duration_ms,
            duration_ms,
            suppressed: !show,
            acknowledged: false,
            dismissed: false,
            key,
            aggregate: item.aggregate,
        };
        self.counts.generated += 1;
        if !show {
            self.counts.suppressed += 1;
        }
        if prefs.missed_summary && !eligible && notice.priority >= Priority::Warning {
            self.missed.push_back(now);
            while self.missed.len() > 32 {
                self.missed.pop_front();
            }
        }
        let speech_key = speech_key(item.title);
        if let Some(speech_key) = speech_key.filter(|_| {
            eligible
                && prefs.voice
                && category.voice
                && supports_voice(&notice.category)
                && self.speech.len() < 3
        }) {
            self.speech.push(Announcement {
                id: notice.id.clone(),
                speech_key,
                category: notice.category.clone(),
                priority: notice.priority,
                created_at: now,
                expires_at: notice.expires_at,
                repeat: notice.key.clone(),
            });
            self.counts.voice_requested += 1;
        }
        if prefs.history {
            self.history.push_front(notice.clone());
            self.history.truncate(prefs.retention.clamp(20, 200));
        }
        if show {
            self.active.insert(0, notice);
            self.active.sort_by(|a, b| {
                b.priority
                    .cmp(&a.priority)
                    .then(b.created_at.cmp(&a.created_at))
            });
            self.active.truncate(capacity);
        }
    }

    pub fn dismiss(&mut self, id: &str) {
        self.active.retain(|n| n.id != id);
        if let Some(row) = self.history.iter_mut().find(|row| row.id == id) {
            row.acknowledged = true;
            row.dismissed = true;
        }
    }

    pub fn take_missed(&mut self, now: i64) -> usize {
        self.missed
            .drain(..)
            .filter(|at| now - at <= 120_000)
            .count()
    }
}
