use crate::journal_fields::{display_name, timestamp_ms};
use crate::status_flags::{flags, flags2, is_set};
use crate::{
    db::{digest, Database, Result},
    hud_adaptive::{
        AdaptiveHud, AdaptiveHudSettings, AdaptiveHudView, HudActivity, HudGameplayContext, HudMode,
    },
    hud_notifications::{Candidate, Engine, Notice, Preferences, Priority},
    tactical_hud::Telemetry,
};
use chrono::{DateTime, Utc};
use rusqlite::{params, OptionalExtension};
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, VecDeque},
    path::Path,
};

#[cfg(feature = "desktop")]
pub const HISTORY_PREF: &str = "tactical_hud_history_v1";
const ACTIVITY_TTL: i64 = 600_000;

#[cfg(feature = "desktop")]
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Capability {
    field: &'static str,
    classification: &'static str,
    source: &'static str,
    data_type: &'static str,
    units: &'static str,
    context: &'static str,
    freshness: &'static str,
}
#[cfg(feature = "desktop")]
macro_rules! field {
    ($key:literal,$class:literal,$src:literal,$kind:literal,$unit:literal,$context:literal,$valid:literal) => {
        Capability {
            field: $key,
            classification: $class,
            source: $src,
            data_type: $kind,
            units: $unit,
            context: $context,
            freshness: $valid,
        }
    };
}
#[cfg(feature = "desktop")]
pub const CAPABILITIES: &[Capability] = &[
    field!(
        "session.commander",
        "DIRECT",
        "LoadGame / Commander",
        "text",
        "",
        "session",
        "Until session ends"
    ),
    field!(
        "session.ship",
        "DIRECT",
        "LoadGame / Loadout / ShipyardSwap / ShipyardNew",
        "text",
        "",
        "ship",
        "Until ship changes"
    ),
    field!(
        "session.shipName",
        "DIRECT",
        "LoadGame / Loadout / SetUserShipName",
        "text",
        "",
        "ship",
        "Until ship changes"
    ),
    field!(
        "session.version",
        "DIRECT",
        "FileHeader / LoadGame",
        "text",
        "",
        "session",
        "Until session ends"
    ),
    field!(
        "nav.system",
        "DIRECT",
        "FSDJump / Location / CarrierJump",
        "text",
        "",
        "navigation",
        "Until system changes"
    ),
    field!(
        "nav.body",
        "DIRECT",
        "Location / ApproachBody / Status.json",
        "text",
        "",
        "navigation",
        "Until body or system changes"
    ),
    field!(
        "nav.station",
        "DIRECT",
        "Docked / Location",
        "text",
        "",
        "station",
        "Until undock or transit"
    ),
    field!(
        "nav.destination",
        "SNAPSHOT",
        "NavRoute.json",
        "text",
        "",
        "navigation",
        "Until route clear or session change"
    ),
    field!(
        "nav.jumping",
        "DERIVED",
        "Status.json flags and StartJump",
        "bool",
        "",
        "navigation",
        "Until next transition"
    ),
    field!(
        "nav.docked",
        "DIRECT",
        "Status.json Flags",
        "bool",
        "",
        "ship",
        "Latest session snapshot"
    ),
    field!(
        "nav.landed",
        "DIRECT",
        "Status.json Flags",
        "bool",
        "",
        "ship",
        "Latest session snapshot"
    ),
    field!(
        "nav.supercruise",
        "DIRECT",
        "Status.json Flags",
        "bool",
        "",
        "ship",
        "Latest session snapshot"
    ),
    field!(
        "player.context",
        "DERIVED",
        "Status.json Flags and Flags2",
        "text",
        "",
        "player",
        "Latest session snapshot"
    ),
    field!(
        "ship.shields",
        "DIRECT",
        "Status.json Flags / ShieldState",
        "bool",
        "",
        "ship",
        "Latest session snapshot"
    ),
    field!(
        "ship.lowFuel",
        "DIRECT",
        "Status.json Flags",
        "bool",
        "",
        "ship",
        "Latest session snapshot"
    ),
    field!(
        "ship.overheating",
        "DIRECT",
        "Status.json Flags",
        "bool",
        "",
        "ship",
        "Latest session snapshot"
    ),
    field!(
        "ship.hardpoints",
        "DIRECT",
        "Status.json Flags",
        "bool",
        "",
        "ship",
        "Latest session snapshot"
    ),
    field!(
        "ship.fuel",
        "DIRECT",
        "Status.json Fuel.FuelMain",
        "number",
        "t",
        "ship",
        "Latest session snapshot"
    ),
    field!(
        "ship.pips",
        "DERIVED",
        "Status.json Pips",
        "array",
        "pips",
        "ship",
        "Valid main-ship [SYS, ENG, WEP] allocation totals 12 half-pips"
    ),
    field!(
        "ship.cargo",
        "DIRECT",
        "Status.json Cargo",
        "number",
        "t",
        "ship",
        "Latest session snapshot"
    ),
    field!(
        "mining.limpets",
        "SNAPSHOT",
        "Cargo.json Inventory",
        "integer",
        "limpets",
        "ship",
        "Same ship and session, complete manifest only"
    ),
    field!(
        "ship.hull",
        "SNAPSHOT",
        "HullDamage Health",
        "number",
        "%",
        "ship",
        "10 minutes or ship change"
    ),
    field!(
        "player.heading",
        "DIRECT",
        "Status.json Heading",
        "number",
        "°",
        "surface",
        "Latest session snapshot"
    ),
    field!(
        "player.latitude",
        "DIRECT",
        "Status.json Latitude",
        "number",
        "°",
        "surface",
        "Latest session snapshot"
    ),
    field!(
        "player.longitude",
        "DIRECT",
        "Status.json Longitude",
        "number",
        "°",
        "surface",
        "Latest session snapshot"
    ),
    field!(
        "player.altitude",
        "DIRECT",
        "Status.json Altitude",
        "number",
        "m",
        "surface",
        "Latest session snapshot; reference varies"
    ),
    field!(
        "player.health",
        "DIRECT",
        "Status.json Health",
        "number",
        "%",
        "on foot",
        "Latest session snapshot; fraction converted to percent"
    ),
    field!(
        "player.oxygen",
        "DIRECT",
        "Status.json Oxygen",
        "number",
        "%",
        "on foot",
        "Latest session snapshot; fraction converted to percent"
    ),
    field!(
        "interface.focus",
        "DIRECT",
        "Status.json GuiFocus",
        "number",
        "",
        "session",
        "Latest valid session snapshot"
    ),
    field!(
        "mining.prospector",
        "SNAPSHOT",
        "ProspectedAsteroid",
        "object",
        "",
        "mining",
        "10 minutes or new instance"
    ),
    field!(
        "exo.sample",
        "SNAPSHOT",
        "ScanOrganic",
        "object",
        "",
        "exobiology",
        "10 minutes or body change; no inferred sample count"
    ),
    field!(
        "exobiology.sampling",
        "DERIVED",
        "Ordered ScanOrganic chain",
        "object",
        "samples",
        "Commander and body",
        "Current chain and retained history"
    ),
    field!(
        "exobiology.position",
        "SNAPSHOT",
        "Same-body Status.json",
        "object",
        "degrees and metres",
        "Planet surface",
        "Configured freshness window"
    ),
    field!(
        "exobiology.separation",
        "DERIVED",
        "Status.json, captured samples, body radius and bundled spacing reference",
        "object",
        "metres and degrees",
        "Current sample chain",
        "Fresh position and applicable coordinates"
    ),
    field!(
        "exobiology.baseEstimate",
        "ESTIMATE",
        "Completed analyses and bundled species reference",
        "number",
        "Cr",
        "Unresolved inventory excluded",
        "Reconciled on analysis or sale"
    ),
    field!(
        "exobiology.sale",
        "DIRECT",
        "SellOrganicData Value and Bonus",
        "object",
        "Cr",
        "Recorded sale",
        "Durable sale journal"
    ),
    field!(
        "combat.target",
        "SNAPSHOT",
        "ShipTargeted / ShipTargetted",
        "object",
        "",
        "combat",
        "Configurable display age; clear on target loss or context change"
    ),
    field!(
        "combat.target.range",
        "UNAVAILABLE",
        "None",
        "number",
        "m",
        "target",
        "No documented range to selected ship"
    ),
    field!(
        "combat.target.legalStatus",
        "SNAPSHOT",
        "ShipTargeted LegalStatus",
        "text",
        "",
        "locked stage 3 target",
        "Only the current scan reports it"
    ),
    field!(
        "combat.target.subsystem",
        "SNAPSHOT",
        "ShipTargeted Subsystem / SubSystem",
        "text and percentage",
        "%",
        "locked stage 3 target",
        "Only while this scan is displayed"
    ),
    field!(
        "combat.vouchers.earned",
        "DIRECT",
        "Bounty / FactionKillBond / CapShipBond",
        "integer",
        "Cr",
        "Commander history",
        "Retained journal events"
    ),
    field!(
        "combat.vouchers.redeemed",
        "DIRECT",
        "RedeemVoucher Amount",
        "integer",
        "net Cr",
        "Commander history",
        "Retained journal events"
    ),
    field!(
        "combat.vouchers.pending",
        "ESTIMATED",
        "Matched recorded awards and redemptions",
        "integer",
        "Cr",
        "Commander history",
        "Unavailable after ambiguous sale or loss"
    ),
    field!(
        "combat.mission.progress",
        "ESTIMATED",
        "MissionAccepted / Bounty",
        "integer",
        "awards",
        "single eligible solo mission",
        "While journal evidence can attribute the award"
    ),
    field!(
        "combat.crew",
        "DIRECT",
        "WingJoin / WingAdd / WingLeave / Fighter events",
        "object",
        "",
        "session",
        "Clears at session boundary"
    ),
    field!(
        "combat.advisory",
        "DERIVED",
        "Status.json",
        "text",
        "",
        "main-ship cockpit",
        "Current validated status snapshot"
    ),
    field!(
        "ship.capacitorCharge",
        "UNAVAILABLE",
        "None",
        "number",
        "%",
        "main-ship cockpit",
        "Pips give allocation only"
    ),
    field!(
        "combat.bounty",
        "SNAPSHOT",
        "Bounty TotalReward",
        "number",
        "Cr",
        "combat",
        "Latest award, up to 10 minutes"
    ),
    field!(
        "ship.shieldPercent",
        "UNAVAILABLE",
        "None",
        "number",
        "%",
        "ship",
        "The game only reports shield state"
    ),
    field!(
        "mining.marketEstimate",
        "ESTIMATED",
        "External prices required",
        "number",
        "Cr",
        "mining",
        "Deferred"
    ),
    field!(
        "exo.predictedPayout",
        "UNAVAILABLE",
        "None",
        "number",
        "Cr",
        "exobiology",
        "Deferred"
    ),
    field!(
        "demo.fixture",
        "SIMULATED",
        "Built-in fixtures",
        "object",
        "",
        "preview",
        "Explicit demo provider only"
    ),
];

#[derive(Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Reading {
    value: Value,
    source: &'static str,
    at: i64,
    expires_at: Option<i64>,
}
#[derive(Default, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Diagnostics {
    directory: String,
    journal_file: String,
    checkpoint: u64,
    status_at: Option<i64>,
    last_event: Option<String>,
    last_event_at: Option<i64>,
    received: u64,
    processed: u64,
    replayed: u64,
    invalid: u64,
    ignored: u64,
    out_of_order: u64,
    parse_errors: u64,
    file_errors: u64,
    processing_ms: f64,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct EventReceipt {
    kind: String,
    source: &'static str,
    quality: &'static str,
    replay: bool,
    simulated: bool,
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct View {
    pub revision: u64,
    pub lifecycle: Lifecycle,
    pub session: String,
    pub session_ms: i64,
    mining: Option<crate::mining_intel::MiningView>,
    exobiology: Option<crate::hud_exobiology::ExobiologyView>,
    combat: Option<crate::combat_intel::CombatHudSummary>,
    adaptive: AdaptiveHudView,
    clock_correction_ms: i64,
    facts: BTreeMap<&'static str, Reading>,
    active: Vec<Notice>,
    history: VecDeque<Notice>,
    diagnostics: Diagnostics,
    notifications: crate::hud_notifications::Counters,
}
struct Boundary {
    source: String,
    /// The source's journal file order (migration 010).
    order: String,
    position: i64,
    stamp: i64,
    active: bool,
}
/// Where the HUD's journal source is, shown on screen with these exact words.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, ts_rs::TS)]
#[ts(export)]
// WHY: the journal watcher (desktop only) reports the Initialising and Replaying phases.
#[cfg_attr(not(feature = "desktop"), allow(dead_code))]
pub enum Lifecycle {
    Disconnected,
    Initialising,
    Replaying,
    Discovering,
    Live,
    Degraded,
    #[serde(rename = "Simulated replay")]
    SimulatedReplay,
}
/// One poll of the journal folder: what the Tactical HUD reads on each pass of the journal watcher.
#[derive(Clone, Copy)]
pub struct Poll<'a> {
    pub db: &'a Database,
    pub directory: &'a Path,
    /// The parsed `Status.json`, when the game wrote one.
    pub status: Option<&'a Value>,
    /// Start of the current game session, in Unix milliseconds; 0 when unknown.
    pub session_ms: i64,
    /// True while replaying older journals; replayed events never notify.
    pub historical: bool,
    /// Rebuild the HUD's session facts when the importer replaced persisted history.
    pub history_reconciled: bool,
    /// True when this poll read new journal lines.
    pub journal_changed: bool,
    /// PC UTC minus game time, used only for game timestamp comparisons.
    pub clock_correction_ms: i64,
}
pub struct Production {
    revision: u64,
    lifecycle: Lifecycle,
    session: String,
    session_ms: i64,
    clock_correction_ms: i64,
    mining: Option<crate::mining_intel::MiningView>,
    exobiology: Option<crate::hud_exobiology::ExobiologyView>,
    combat: Option<crate::combat_intel::CombatHudSummary>,
    pub adaptive: AdaptiveHud,
    adaptive_origin: std::time::Instant,
    adaptive_tick: u64,
    adaptive_scope: String,
    combat_expiry_noticed: std::collections::BTreeSet<String>,
    cursor: i64,
    /// Last (source_order, position) applied, to drop rows that arrive out of journal order.
    order: Option<(String, i64)>,
    flags: Option<(u64, bool, i64)>,
    context_since: i64,
    ship_since: i64,
    ship_id: Option<u64>,
    facts: BTreeMap<&'static str, Reading>,
    pub engine: Engine,
    pub prefs: Preferences,
    diagnostics: Diagnostics,
    recent: VecDeque<EventReceipt>,
}
impl Default for Production {
    fn default() -> Self {
        Self {
            revision: 0,
            lifecycle: Lifecycle::Disconnected,
            session: String::new(),
            session_ms: 0,
            clock_correction_ms: 0,
            mining: None,
            exobiology: None,
            combat: None,
            adaptive: AdaptiveHud::default(),
            adaptive_origin: std::time::Instant::now(),
            adaptive_tick: 0,
            adaptive_scope: String::new(),
            combat_expiry_noticed: Default::default(),
            cursor: 0,
            order: None,
            flags: None,
            context_since: 0,
            ship_since: 0,
            ship_id: None,
            facts: BTreeMap::new(),
            engine: Engine::default(),
            prefs: Preferences::default(),
            diagnostics: Diagnostics::default(),
            recent: VecDeque::new(),
        }
    }
}
pub fn now_ms() -> i64 {
    Utc::now().timestamp_millis()
}
fn stamp(value: &Value) -> Option<i64> {
    timestamp_ms(value["timestamp"].as_str()?)
}
/// The first of `keys` holding a displayable name (at most 80 characters).
pub(super) fn name(value: &Value, keys: &[&str]) -> Option<String> {
    keys.iter()
        .find_map(|key| value[*key].as_str().and_then(|s| display_name(s, 80)))
}
pub(super) fn number(value: &Value, lo: f64, hi: f64) -> Option<f64> {
    value
        .as_f64()
        .filter(|n| n.is_finite() && (lo..=hi).contains(n))
}
fn timely(now: i64, at: i64) -> bool {
    (now - 120_000..=now + 10_000).contains(&at)
}
use crate::journal::source_range;
impl Production {
    #[cfg(feature = "desktop")]
    pub fn revision(&self) -> u64 {
        self.revision
    }
    fn changed(&mut self) {
        self.revision = self.revision.wrapping_add(1);
    }
    fn phase(&mut self, value: Lifecycle) {
        if self.lifecycle != value {
            self.lifecycle = value;
            self.changed();
        }
    }
    #[cfg(feature = "desktop")]
    pub fn lifecycle(&mut self, value: Lifecycle) {
        self.phase(value);
        if matches!(
            value,
            Lifecycle::Disconnected | Lifecycle::Replaying | Lifecycle::Initialising
        ) {
            self.clock_correction_ms = 0;
            self.reset();
            self.cursor = 0;
            self.diagnostics = Diagnostics::default();
        }
        if value == Lifecycle::Degraded {
            self.diagnostics.file_errors += 1;
            self.clear_active();
            self.changed();
        }
    }
    fn reset(&mut self) {
        self.adaptive.reset();
        self.session.clear();
        self.session_ms = 0;
        self.mining = None;
        self.exobiology = None;
        self.combat = None;
        self.combat_expiry_noticed.clear();
        self.order = None;
        self.flags = None;
        self.context_since = 0;
        self.ship_since = 0;
        self.ship_id = None;
        self.diagnostics.last_event = None;
        self.diagnostics.last_event_at = None;
        self.diagnostics.status_at = None;
        self.facts.clear();
        self.recent.clear();
        self.engine.reset_session();
        self.changed();
    }
    fn fact(
        &mut self,
        key: &'static str,
        source: &'static str,
        at: i64,
        value: Option<Value>,
        ttl: Option<i64>,
    ) {
        if let Some(value) = value {
            let next = Reading {
                value,
                source,
                at,
                expires_at: ttl.map(|ms| at + ms),
            };
            if self.facts.get(key) != Some(&next) {
                self.facts.insert(key, next);
                self.changed();
            }
        } else if self.facts.remove(key).is_some() {
            self.changed();
        }
    }
    fn text(&self, key: &str) -> Option<&str> {
        self.facts.get(key)?.value.as_str()
    }
    fn clear(&mut self, keys: &[&str]) {
        for key in keys {
            if self.facts.remove(*key).is_some() {
                self.changed();
            }
        }
    }
    pub fn clear_active(&mut self) {
        if !self.engine.active.is_empty() {
            self.engine.active.clear();
            self.changed();
        }
    }
    fn deliver(&mut self, item: Candidate, id: &str, now: i64, eligible: bool) {
        // The visibility decision still governs all notices. Activity routing only reduces ordinary visual noise.
        let visible = eligible
            && (item.priority >= Priority::Warning
                || self.adaptive.allows_visual_notice(item.category));
        let system = self.text("nav.system").map(str::to_owned);
        let body = self.text("nav.body").map(str::to_owned);
        let origin = crate::hud_notifications::Origin {
            source_id: id,
            session: &self.session,
            system: system.as_deref(),
            body: body.as_deref(),
        };
        self.engine
            .publish_routed(origin, item, now, eligible, visible, &self.prefs);
        self.changed();
    }
    pub fn latest(&self, now: i64) -> View {
        View {
            revision: self.revision,
            lifecycle: self.lifecycle,
            session: self.session.clone(),
            session_ms: self.session_ms,
            mining: self.mining.clone(),
            exobiology: self.exobiology.clone(),
            combat: self.combat.clone(),
            adaptive: self.adaptive.view.clone(),
            clock_correction_ms: self.clock_correction_ms,
            facts: self
                .facts
                .iter()
                .filter(|(_, v)| v.expires_at.is_none_or(|until| until > self.game_now(now)))
                .map(|(k, v)| (*k, v.clone()))
                .collect(),
            active: self
                .engine
                .active
                .iter()
                .filter(|n| n.expires_at > now)
                .filter(|n| {
                    n.priority >= Priority::Warning
                        || self.adaptive.allows_visual_notice(&n.category)
                })
                .cloned()
                .collect(),
            history: self.engine.history.clone(),
            diagnostics: self.diagnostics.clone(),
            notifications: self.engine.counts.clone(),
        }
    }
    pub fn preferences(&mut self, prefs: Preferences, now: i64) {
        if prefs.streamer {
            for n in self
                .engine
                .history
                .iter_mut()
                .chain(self.engine.active.iter_mut())
            {
                if matches!(n.category.as_str(), "communications" | "wing") {
                    n.message = "Details hidden".into();
                }
            }
        }
        self.prefs = prefs;
        self.engine.maintain(&self.prefs, now);
        self.changed();
    }
    pub fn history_action(&mut self, action: &str, id: &str) -> Result<()> {
        match action {
            "dismiss" => self.engine.dismiss(id),
            "read" => {
                if let Some(n) = self.engine.history.iter_mut().find(|n| n.id == id) {
                    n.acknowledged = true;
                }
            }
            "clear-active" => self.engine.active.clear(),
            "clear-history" => self.engine.history.clear(),
            _ => return Err("Unknown HUD notification action".into()),
        }
        self.changed();
        Ok(())
    }
    pub fn diagnostics_export(&self) -> Value {
        let history: Vec<_> = self
            .adaptive
            .view
            .history
            .iter()
            .map(|row| json!({"from":row.from,"to":row.to,"reason":row.reason}))
            .collect();
        let evidence: Vec<_> = self.adaptive.view.evidence.iter()
            .map(|item| json!({"events":item.events,"activity":item.activity,"explanation":item.explanation}))
            .collect();
        json!({"schemaVersion":3,"lifecycle":self.lifecycle,"revision":self.revision,"events":self.recent,
            "adaptive":{"activity":self.adaptive.view.activity,"confidence":self.adaptive.view.confidence,
              "requested":self.adaptive.view.requested,"layout":self.adaptive.view.layout,
              "hybrid":self.adaptive.view.hybrid,"reason":self.adaptive.view.reason,
              "vehicle":self.adaptive.view.context.vehicle,"movement":self.adaptive.view.context.movement,
              "guiFocus":self.adaptive.view.context.gui_focus,"generation":self.adaptive.view.context_generation,
              "evidence":evidence,"history":history},
            "counters":{"received":self.diagnostics.received,"ignored":self.diagnostics.ignored,"invalid":self.diagnostics.invalid,
              "replayed":self.diagnostics.replayed,"parseErrors":self.diagnostics.parse_errors,"fileErrors":self.diagnostics.file_errors,
              "processingMs":self.diagnostics.processing_ms},"notifications":self.engine.counts})
    }
    fn boundary(db: &Database, directory: &Path) -> Result<Option<Boundary>> {
        let (lo, hi) = source_range(directory);
        db.connection.query_row("SELECT source,source_order,position,event,timestamp FROM journal_events
            WHERE source_order>=?1 AND source_order<?2 AND origin IN (0,1,2,5)
              AND (event='LoadGame' OR event='Shutdown' OR event='ShutDown' OR event='Died' OR event='Resurrect')
            ORDER BY source_order DESC,position DESC,rowid DESC LIMIT 1",params![lo,hi],|r| {
            let event:String=r.get(3)?;
            let at:String=r.get(4)?;
            Ok(Boundary {source:r.get(0)?,order:r.get(1)?,position:r.get(2)?,stamp:DateTime::parse_from_rfc3339(&at)
                .map_or(0,|t|t.timestamp_millis()),active:matches!(event.as_str(),"LoadGame"|"Resurrect")})
        }).optional().map_err(|e|e.to_string())
    }
    /// Start of the current game session in Unix milliseconds, or 0 when no session is active.
    pub fn session_boundary(db: &Database, directory: &Path) -> Result<i64> {
        Ok(Self::boundary(db, directory)?
            .filter(|b| b.active)
            .map_or(0, |b| b.stamp))
    }

    pub fn advance(&mut self, poll: Poll, eligible: bool, now: i64) -> Result<()> {
        let Poll {
            db,
            directory,
            status,
            session_ms,
            historical,
            history_reconciled,
            journal_changed,
            clock_correction_ms,
        } = poll;
        self.clock_correction_ms = clock_correction_ms;
        self.adaptive_tick =
            u64::try_from(self.adaptive_origin.elapsed().as_millis()).unwrap_or(u64::MAX);
        let scope = db
            .state
            .active
            .as_deref()
            .map_or_else(String::new, |id| digest(id.as_bytes()));
        if self.adaptive_scope != scope {
            self.adaptive_scope = scope;
            self.adaptive.reset();
            self.changed();
        }
        // WHY: locally scheduled notices keep their wall-clock expiry and cooldowns. Only game
        // facts are timed against the corrected clock.
        let game_now = self.game_now(now);
        let start = std::time::Instant::now();
        let revision = self.revision;
        if self.diagnostics.directory != directory.to_string_lossy() {
            self.diagnostics.directory = directory.to_string_lossy().into();
            self.changed();
        }
        if journal_changed || historical || self.cursor == 0 || self.session_ms != session_ms {
            self.ingest(db, directory, historical, history_reconciled, eligible, now)?;
        }
        let before = self.engine.active.len();
        self.engine.maintain(&self.prefs, now);
        if before != self.engine.active.len() {
            self.changed();
        }
        if !eligible {
            self.clear_active();
        }
        let status = status.filter(|v| {
            self.session_ms > 0
                && Telemetry::from_status(v, self.session_ms)
                    .gui_focus
                    .is_some()
                && stamp(v).is_some_and(|at| at <= game_now + 10_000)
        });
        let live_observations = !historical && !history_reconciled;
        self.read_status(status, !live_observations, eligible, now);
        self.refresh_adaptive(status, now, live_observations, eligible);
        if eligible && self.prefs.missed_summary && live_observations {
            let count = self.engine.take_missed(now);
            if count > 0 {
                self.deliver(
                    Candidate::new(
                        "safety",
                        Priority::Warning,
                        "IMPORTANT EVENTS MISSED",
                        format!("{count} recent events in history"),
                        "bell",
                        "missed",
                    ),
                    &format!("missed-{now}"),
                    now,
                    true,
                );
            }
        }
        let cargo = db
            .state
            .active
            .as_ref()
            .and_then(|id| db.state.commanders.get(id))
            .and_then(|c| {
                let snapshot = c.cargo.as_ref()?;
                let at = timestamp_ms(snapshot.timestamp.as_deref()?)?;
                if self.session_ms <= 0
                    || !(self.session_ms.max(self.ship_since)..=game_now + 10_000).contains(&at)
                    || snapshot.vessel.as_deref() != Some("Ship")
                {
                    return None;
                }
                let inventory = &snapshot.inventory;
                let total = inventory
                    .iter()
                    .try_fold(0u64, |sum, i| sum.checked_add(i.count))?;
                if snapshot.count != Some(total) {
                    return None;
                }
                let limpets = inventory
                    .iter()
                    .filter(|i| i.name == "drones")
                    .try_fold(0u64, |sum, i| sum.checked_add(i.count))?;
                Some((at, limpets))
            });
        if let Some((at, count)) = cargo {
            self.fact("mining.limpets", "Cargo.json", at, Some(json!(count)), None);
        } else {
            self.clear(&["mining.limpets"]);
        }
        let route = db
            .state
            .active
            .as_ref()
            .and_then(|id| db.state.commanders.get(id))
            .and_then(|c| {
                let route = c.explorer.route.as_ref()?;
                let at = timestamp_ms(&route.timestamp)?;
                let destination = display_name(&route.stops.last()?.star_system, 80)?;
                (self.session_ms > 0 && (self.session_ms..=game_now + 10_000).contains(&at))
                    .then_some((at, destination))
            });
        if let Some((at, destination)) = route {
            if live_observations
                && timely(game_now, at)
                && self.text("nav.destination") != Some(&destination)
            {
                self.deliver(
                    Candidate::new(
                        "navigation",
                        Priority::Information,
                        "ROUTE UPDATED",
                        destination.clone(),
                        "route",
                        "route",
                    ),
                    &format!("route-{at}"),
                    now,
                    eligible,
                );
            }
            self.fact(
                "nav.destination",
                "NavRoute.json",
                at,
                Some(json!(destination)),
                None,
            );
        } else {
            self.clear(&["nav.destination"]);
        }
        self.refresh_mining(db, now, live_observations, eligible);
        self.refresh_exobiology(db, now, live_observations, eligible);
        self.refresh_combat(db, now);
        if live_observations {
            self.combat_mission_expiry(now, eligible);
        }
        self.phase(if self.session_ms == 0 {
            Lifecycle::Discovering
        } else if status.is_some() {
            Lifecycle::Live
        } else {
            Lifecycle::Degraded
        });
        if self.revision != revision {
            self.diagnostics.processing_ms = start.elapsed().as_secs_f64() * 1000.;
        }
        Ok(())
    }

    fn game_now(&self, wall_now: i64) -> i64 {
        wall_now.saturating_sub(self.clock_correction_ms)
    }

    #[cfg(feature = "desktop")]
    pub fn adaptive_preferences(&mut self, mode: HudMode, settings: AdaptiveHudSettings, now: i64) {
        self.adaptive.configure(mode, settings);
        let context = self.adaptive.view.context.clone();
        if self.adaptive.evaluate(
            context,
            self.adaptive_tick,
            now,
            &self.adaptive_scope,
            false,
        ) {
            self.changed();
        }
    }

    #[cfg(feature = "desktop")]
    pub fn adaptive_override(
        &mut self,
        mode: Option<HudMode>,
        now: i64,
    ) -> crate::error::CommandResult<()> {
        self.adaptive_tick =
            u64::try_from(self.adaptive_origin.elapsed().as_millis()).unwrap_or(u64::MAX);
        self.adaptive
            .temporary(mode, self.adaptive_tick)
            .map_err(|message| {
                crate::error::AppError::localized(crate::error::ErrorCode::Refused, message)
            })?;
        let context = self.adaptive.view.context.clone();
        if self.adaptive.evaluate(
            context,
            self.adaptive_tick,
            now,
            &self.adaptive_scope,
            false,
        ) {
            self.changed();
        }
        Ok(())
    }

    #[cfg(feature = "desktop")]
    pub fn maintain_adaptive(&mut self, now: i64, eligible: bool) -> bool {
        if self.lifecycle != Lifecycle::Live || self.session_ms <= 0 {
            return false;
        }
        self.adaptive_tick =
            u64::try_from(self.adaptive_origin.elapsed().as_millis()).unwrap_or(u64::MAX);
        let revision = self.revision;
        self.evaluate_adaptive(self.adaptive.view.context.clone(), now, true, eligible);
        self.revision != revision
    }

    fn refresh_adaptive(&mut self, status: Option<&Value>, now: i64, record: bool, eligible: bool) {
        let mut context = HudGameplayContext::observed(status, self.session_ms);
        context.system = self.text("nav.system").map(str::to_owned);
        context.body = self.text("nav.body").map(str::to_owned);
        context.station = self.text("nav.station").map(str::to_owned);
        self.evaluate_adaptive(context, now, record, eligible);
    }

    fn evaluate_adaptive(
        &mut self,
        context: HudGameplayContext,
        now: i64,
        record: bool,
        eligible: bool,
    ) {
        let previous = self.adaptive.view.activity;
        if self.adaptive.evaluate(
            context,
            self.adaptive_tick,
            now,
            &self.adaptive_scope,
            record && self.session_ms > 0,
        ) {
            self.changed();
            let next = self.adaptive.view.activity;
            #[cfg(feature = "desktop")]
            {
                use crate::flight_recorder::{
                    trace::{self, Fact},
                    Context,
                };
                trace::event(
                    Fact::Adaptive {
                        activity: next,
                        reason: self.adaptive.view.reason,
                    },
                    Context {
                        revision: Some(self.revision),
                        ..Default::default()
                    },
                );
            }
            if record && eligible && self.adaptive.transition_notices() && previous != next {
                let activity = match next {
                    HudActivity::Mining => Some("Mining"),
                    HudActivity::Exobiology => Some("Exobiology"),
                    HudActivity::Combat => Some("Combat"),
                    _ => None,
                };
                if let Some(activity) = activity {
                    self.deliver(
                        Candidate::new(
                            "system",
                            Priority::Information,
                            "HUD ACTIVITY CHANGED",
                            activity.into(),
                            "info",
                            "adaptive",
                        ),
                        &format!("adaptive-{}", self.adaptive.view.presentation_revision),
                        now,
                        eligible,
                    );
                }
            }
        }
    }

    pub fn refresh_combat(&mut self, db: &Database, now: i64) {
        let next = db
            .state
            .active
            .as_ref()
            .and_then(|id| db.state.commanders.get(id))
            .filter(|_| self.session_ms > 0)
            .map(|c| crate::combat_intel::summary(c, self.game_now(now)));
        if self.combat != next {
            #[cfg(feature = "desktop")]
            crate::flight_recorder::trace::projection(
                crate::flight_recorder::trace::Projection::Combat,
                next.is_some(),
                None,
            );
            self.combat = next;
            self.changed();
        }
    }

    fn combat_mission_expiry(&mut self, now: i64, eligible: bool) {
        let Some(combat) = &self.combat else { return };
        let Some(mission) = &combat.mission else {
            return;
        };
        let Some(expires) = mission.expires_at.as_deref().and_then(timestamp_ms) else {
            return;
        };
        let window = i64::from(combat.preferences.mission_expiry_minutes) * 60_000;
        if !(1..=window).contains(&(expires - self.game_now(now))) {
            return;
        }
        let id = format!("combat-mission-expiry-{}-{expires}", mission.id);
        if self.combat_expiry_noticed.insert(id.clone()) {
            self.deliver(
                Candidate::new(
                    "missions",
                    Priority::Warning,
                    "COMBAT MISSION EXPIRING",
                    "Check the mission deadline".into(),
                    "mission",
                    &id,
                ),
                &id,
                now,
                eligible,
            );
        }
    }

    pub fn refresh_exobiology(&mut self, db: &Database, now: i64, notify: bool, eligible: bool) {
        use crate::hud_exobiology::{AuditRow, ChainStatus, GuidanceStatus, TripStatus};
        let game_now = self.game_now(now);
        let next = db
            .state
            .active
            .as_ref()
            .and_then(|id| db.state.commanders.get(id))
            .filter(|_| self.session_ms > 0)
            .map(|c| crate::hud_exobiology::view_data(c, game_now, false));
        if self.exobiology == next {
            return;
        }
        #[cfg(feature = "desktop")]
        crate::flight_recorder::trace::projection(
            crate::flight_recorder::trace::Projection::Exobiology,
            next.is_some(),
            Some(notify && eligible && next.as_ref().is_some_and(|v| v.notices)),
        );
        let previous = std::mem::replace(&mut self.exobiology, next);
        self.changed();
        let Some(current) = self
            .exobiology
            .as_ref()
            .filter(|view| notify && view.notices)
        else {
            return;
        };
        let previous = previous.as_ref();
        let fresh =
            |at: Option<i64>| at.is_some_and(|at| at >= self.session_ms && timely(game_now, at));
        let chain = current.chain.as_ref();
        let previous_chain = previous.and_then(|view| view.chain.as_ref());
        let mut notices = Vec::new();
        if let Some(chain) = chain.filter(|chain| {
            previous_chain.map(|old| &old.source) != Some(&chain.source)
                && fresh(Some(chain.updated_at))
        }) {
            let (title, priority) = match chain.status {
                ChainStatus::Identified => ("BIOLOGICAL SPECIES IDENTIFIED", Priority::Information),
                ChainStatus::Sampling => ("BIOLOGICAL SAMPLE LOGGED", Priority::Success),
                ChainStatus::Analysed => ("ANALYSIS COMPLETE", Priority::Success),
                _ => ("SAMPLE PROGRESS UNCONFIRMED", Priority::Information),
            };
            if chain.status != ChainStatus::Analysed
                || current.last_analysis.as_deref() == Some(chain.source.as_str())
            {
                notices.push((
                    Candidate::new(
                        "exobiology",
                        priority,
                        title,
                        chain.species_name.clone(),
                        "dna",
                        title,
                    ),
                    chain.source.clone(),
                ));
            }
        }
        let status = current.guidance.as_ref().map(|guidance| guidance.status);
        let old_status = previous
            .and_then(|view| view.guidance.as_ref())
            .map(|guidance| guidance.status);
        let position_at = current.position.as_ref().map(|position| position.point.at);
        if status == Some(GuidanceStatus::OutsideRecorded)
            && old_status != status
            && chain.map(|chain| &chain.id) == previous_chain.map(|chain| &chain.id)
            && fresh(position_at)
        {
            notices.push((
                Candidate::new(
                    "exobiology",
                    Priority::Information,
                    "OUTSIDE RECORDED SAMPLE RANGES",
                    "Calculated separation. Confirm with the sampler.".into(),
                    "heading",
                    "separation",
                ),
                // WHY: ids here and below were formatted as JSON (with quotes); stored notification ids keep that form.
                format!(
                    "exo-clear-{}-{}",
                    json!(chain.map(|chain| &chain.id)),
                    json!(position_at)
                ),
            ));
        }
        if let Some(sale) = current.last_sale.as_ref().filter(|sale| {
            previous.and_then(|view| view.last_sale.as_ref()) != Some(*sale) && fresh(Some(sale.at))
        }) {
            notices.push((
                Candidate::new(
                    "exobiology",
                    Priority::Success,
                    "VISTA GENOMICS SALE RECORDED",
                    "See recorded proceeds in Exobiology Intelligence.".into(),
                    "credits",
                    "bio-sale",
                ),
                format!("exo-sale-{}", json!(sale.id)),
            ));
        }
        if let Some(AuditRow::DeathObserved { source, .. }) =
            current.last_loss.as_ref().filter(|loss| {
                previous.and_then(|view| view.last_loss.as_ref()) != Some(*loss)
                    && matches!(loss, AuditRow::DeathObserved { at, affected, .. }
                        if fresh(Some(*at)) && *affected > 0)
            })
        {
            notices.push((
                Candidate::new(
                    "exobiology",
                    Priority::Warning,
                    "ORGANIC DATA STATUS UNCERTAIN",
                    "Review unsold records after the reported death.".into(),
                    "dna",
                    "bio-loss",
                ),
                format!("exo-loss-{}", json!(source)),
            ));
        }
        let previous_trip = previous.and_then(|view| view.trip.as_ref());
        if let Some(trip) = current.trip.as_ref().filter(|trip| {
            (previous_trip.map(|old| &old.id) != Some(&trip.id)
                || previous_trip.map(|old| old.status) != Some(trip.status))
                && fresh(Some(trip.status_at))
        }) {
            let title = match trip.status {
                TripStatus::Active if previous_trip.map(|old| &old.id) == Some(&trip.id) => {
                    "EXOBIOLOGY EXPEDITION RESUMED"
                }
                TripStatus::Active => "EXOBIOLOGY EXPEDITION STARTED",
                TripStatus::Paused => "EXOBIOLOGY EXPEDITION PAUSED",
                TripStatus::AwaitingSale => "EXPEDITION AWAITING SALE",
                TripStatus::Interrupted | TripStatus::Completed => {
                    "EXOBIOLOGY EXPEDITION INTERRUPTED"
                }
            };
            notices.push((
                Candidate::new(
                    "exobiology",
                    Priority::Information,
                    title,
                    trip.name.clone(),
                    "route",
                    "exo-expedition",
                ),
                format!("exo-expedition-{}-{}", json!(trip.id), trip.status_at),
            ));
        }
        for (mut notice, source) in notices {
            notice.distinct_transition = true;
            self.deliver(notice, &source, now, eligible);
        }
    }
    pub fn refresh_mining(&mut self, db: &Database, now: i64, notify: bool, eligible: bool) {
        use crate::mining_intel::{LimpetLevel, Tier};
        let game_now = self.game_now(now);
        let next = db
            .state
            .active
            .as_ref()
            .and_then(|id| db.state.commanders.get(id))
            .filter(|_| self.session_ms > 0)
            .map(|commander| crate::mining_intel::view_data(commander, game_now, false));
        if self.mining == next {
            return;
        }
        #[cfg(feature = "desktop")]
        crate::flight_recorder::trace::projection(
            crate::flight_recorder::trace::Projection::Mining,
            next.is_some(),
            Some(notify && eligible && next.as_ref().is_some_and(|v| v.notices)),
        );
        let previous = std::mem::replace(&mut self.mining, next);
        self.changed();
        let Some(current) = self.mining.clone().filter(|view| notify && view.notices) else {
            return;
        };
        let previous_trip = previous.as_ref().and_then(|view| view.trip.as_ref());
        let mut candidates = Vec::new();
        if let Some(scan) = current.scan.as_ref().filter(|scan| {
            previous
                .as_ref()
                .and_then(|view| view.scan.as_ref())
                .map(|old| &old.id)
                != Some(&scan.id)
                && scan.at >= self.session_ms
                && timely(game_now, scan.at)
        }) {
            let tier = current.advice.as_ref().map(|advice| advice.tier);
            let title = match tier {
                _ if scan.motherlode_name.is_some() => Some("MOTHERLODE DETECTED"),
                Some(Tier::Excellent) => Some("EXCELLENT YIELD"),
                Some(Tier::Recommended) => Some("PREFERRED MINERAL DETECTED"),
                Some(Tier::Optional | Tier::Skip) if current.low_yield_notices => {
                    Some("PROSPECTOR ADVISORY")
                }
                _ => None,
            };
            if let Some(title) = title {
                let reason = scan
                    .motherlode_name
                    .clone()
                    .or_else(|| {
                        current
                            .advice
                            .as_ref()
                            .map(|advice| advice.english_reason())
                    })
                    .unwrap_or_default();
                let success = scan.motherlode.is_some()
                    || matches!(tier, Some(Tier::Excellent | Tier::Recommended));
                candidates.push((
                    Candidate::new(
                        "mining",
                        if success {
                            Priority::Success
                        } else {
                            Priority::Information
                        },
                        title,
                        reason,
                        "limpet",
                        "prospector",
                    ),
                    scan.id.clone(),
                ));
            }
        }
        if let Some(at) = current
            .cargo_at
            .filter(|at| *at >= self.session_ms && timely(game_now, *at))
        {
            let shipments_match = previous.as_ref().is_some_and(|old| {
                old.scope == current.scope
                    && old.ship == current.ship
                    && old.profile == current.profile
            });
            let remembered = |name| self.facts.get(name).map(|fact| &fact.value);
            let previous_level = if shipments_match {
                remembered("mining.limpetLevel")
                    .and_then(|value| serde_json::from_value::<LimpetLevel>(value.clone()).ok())
            } else {
                None
            };
            let level = current.limpet_level;
            let mining_context = current.trip.is_some() || current.scan.is_some();
            if mining_context && previous_level != level {
                if let Some((title, priority)) = match level {
                    Some(LimpetLevel::Advisory) => Some(("LIMPET ADVISORY", Priority::Warning)),
                    Some(LimpetLevel::Low) => Some(("LOW LIMPETS", Priority::Warning)),
                    Some(LimpetLevel::Empty) => Some(("NO LIMPETS REMAIN", Priority::Critical)),
                    Some(LimpetLevel::Normal)
                        if matches!(
                            previous_level,
                            Some(LimpetLevel::Empty | LimpetLevel::Low | LimpetLevel::Advisory)
                        ) =>
                    {
                        Some(("LIMPETS REPLENISHED", Priority::Success))
                    }
                    _ => None,
                } {
                    let units = current.limpets.unwrap_or_default();
                    candidates.push((
                        Candidate::new(
                            "mining",
                            priority,
                            title,
                            format!("{units} reported"),
                            "limpet",
                            "limpets",
                        ),
                        format!("cargo-limpets-{at}"),
                    ));
                }
            }
            let full = current.free == Some(0);
            let cargo_level = if full {
                "full"
            } else if current.cargo_warning {
                "filling"
            } else {
                "normal"
            };
            let previous_cargo = shipments_match
                .then(|| remembered("mining.cargoLevel").and_then(Value::as_str))
                .flatten();
            if mining_context && cargo_level != "normal" && previous_cargo != Some(cargo_level) {
                let used = current.used.unwrap_or_default();
                let (title, priority) = if full {
                    ("CARGO HOLD FULL", Priority::Critical)
                } else {
                    ("CARGO HOLD FILLING", Priority::Warning)
                };
                candidates.push((
                    Candidate::new(
                        "mining",
                        priority,
                        title,
                        format!("{used} t reported"),
                        "cargo",
                        "cargo-capacity",
                    ),
                    format!("cargo-space-{at}"),
                ));
            }
            self.fact(
                "mining.limpetLevel",
                "Cargo.json",
                at,
                Some(json!(current.limpet_level)),
                None,
            );
            self.fact(
                "mining.cargoLevel",
                "Cargo.json",
                at,
                Some(json!(cargo_level)),
                None,
            );
        }
        use crate::mining_intel::Status as TripStatus;
        let trip = current.trip.as_ref();
        let trip_id = trip.map(|trip| trip.id()).unwrap_or_default();
        let same_trip = trip
            .zip(previous_trip)
            .is_some_and(|(trip, old)| trip.id() == old.id());
        let status = trip.map(|trip| trip.status());
        if let Some(at) = trip
            .map(|trip| trip.status_at())
            .filter(|at| *at >= self.session_ms && timely(game_now, *at))
        {
            if !same_trip || status != previous_trip.map(|old| old.status()) {
                let title = match status {
                    Some(TripStatus::Active) if same_trip => Some("MINING TRIP RESUMED"),
                    Some(TripStatus::Active) => Some("MINING TRIP STARTED"),
                    Some(TripStatus::Paused) => Some("MINING TRIP PAUSED"),
                    Some(TripStatus::AwaitingSale) => Some("AWAITING MINING SALE"),
                    _ => None,
                };
                if let Some(title) = title {
                    candidates.push((
                        Candidate::new(
                            "mining",
                            Priority::Information,
                            title,
                            String::new(),
                            "refinery",
                            "trip-status",
                        ),
                        format!("trip-status-{trip_id}-{at}"),
                    ));
                }
            }
        }
        if let Some(done) = current.last_completed.as_ref().filter(|done| {
            previous
                .as_ref()
                .and_then(|view| view.last_completed.as_ref())
                != Some(*done)
                && done.at >= self.session_ms
                && timely(game_now, done.at)
        }) {
            candidates.push((
                Candidate::new(
                    "mining",
                    Priority::Success,
                    "MINING TRIP COMPLETED",
                    String::new(),
                    "refinery",
                    "trip-status",
                ),
                // WHY: earlier versions formatted the id as JSON (with quotes); stored notification ids keep that form.
                format!("trip-finished-{}", json!(done.id)),
            ));
        }
        if let (true, Some(trip), Some(previous_trip)) = (same_trip, trip, previous_trip) {
            let sale = trip.sale_revenue();
            let previous_sale = previous_trip.sale_revenue();
            if sale > previous_sale && trip.last_sale_at().is_some_and(|at| timely(game_now, at)) {
                candidates.push((
                    Candidate::new(
                        "mining",
                        Priority::Success,
                        "COMMODITY SALE RECORDED",
                        format!("{} Cr recorded", sale - previous_sale),
                        "coins",
                        "trip-sale",
                    ),
                    format!("trip-sale-{trip_id}-{sale}"),
                ));
            }
            let previous_total = previous_trip.total_refined();
            let total = trip.total_refined();
            if let Some(step) = Some(u64::from(current.production_milestone)).filter(|n| *n > 0) {
                if total / step > previous_total / step {
                    candidates.push((
                        Candidate::new(
                            "mining",
                            Priority::Success,
                            "PRODUCTION MILESTONE",
                            format!("{total} t refined"),
                            "refinery",
                            "trip-production",
                        ),
                        format!("trip-production-{trip_id}-{}", total / step),
                    ));
                }
            }
            let estimated = |view: &crate::mining_intel::MiningView| {
                view.valuation["production"]["estimatedCr"]
                    .as_f64()
                    .unwrap_or_default()
            };
            let value = estimated(&current);
            let previous_value = previous.as_ref().map(estimated).unwrap_or_default();
            if let Some(step) = Some(current.value_milestone as f64).filter(|n| *n > 0.) {
                if value >= step && previous_value < step {
                    candidates.push((
                        Candidate::new(
                            "mining",
                            Priority::Success,
                            "ESTIMATED VALUE MILESTONE",
                            format!("Approx. {value:.0} Cr"),
                            "coins",
                            "trip-value",
                        ),
                        format!("trip-value-{trip_id}"),
                    ));
                }
            }
        }
        candidates.sort_by_key(|(candidate, _)| std::cmp::Reverse(candidate.priority));
        for (mut candidate, source) in candidates {
            candidate.distinct_transition = candidate.key != "prospector";
            self.deliver(candidate, &source, now, eligible);
        }
    }

    fn ingest(
        &mut self,
        db: &Database,
        directory: &Path,
        historical: bool,
        history_reconciled: bool,
        eligible: bool,
        now: i64,
    ) -> Result<()> {
        let (lo, hi) = source_range(directory);
        let previous = self.cursor;
        let game_now = self.game_now(now);
        let boundary = Self::boundary(db, directory)?
            .filter(|b| b.active && (1..=game_now + 10_000).contains(&b.stamp));
        if let Some(b) = boundary {
            let session = digest(format!("{}:{}:{}", b.source, b.position, b.stamp).as_bytes())
                [..24]
                .to_owned();
            let reset = self.session != session || historical || history_reconciled;
            if reset {
                if self.session == session {
                    // WHY: importing older rows for the same live session must not erase the active resolver.
                    let adaptive = std::mem::take(&mut self.adaptive);
                    self.reset();
                    self.adaptive = adaptive;
                } else {
                    self.reset();
                }
                self.session = session;
                self.session_ms = b.stamp;
                let previous:Option<String>=db.connection.query_row(
                    "SELECT data FROM journal_events WHERE source_order>=?1 AND source_order<?2 AND event IN ('FileHeader','Fileheader')
                     AND (source_order<?3 OR (source_order=?3 AND position<?4)) ORDER BY source_order DESC,position DESC LIMIT 1",
                    params![lo,hi,b.order,b.position],|r|r.get(0)).optional().map_err(|e|e.to_string())?;
                if let Some(v) = previous.and_then(|s| serde_json::from_str::<Value>(&s).ok()) {
                    self.fact(
                        "session.version",
                        "Player Journal",
                        stamp(&v).unwrap_or(b.stamp),
                        name(&v, &["gameversion"]).map(|s| json!(s)),
                        None,
                    );
                }
            }
            let cutoff = if reset { 0 } else { previous };
            let mut query=db.connection.prepare(
                "SELECT rowid,source,source_order,position,digest,CASE WHEN length(data)<262144 THEN data END,reconciled FROM journal_events
                 WHERE source_order>=?1 AND source_order<?2 AND origin IN (0,1,2,5)
                   AND (source_order>?3 OR (source_order=?3 AND position>=?4)) AND rowid>?5
                 ORDER BY source_order,position,rowid").map_err(|e|e.to_string())?;
            let mut rows = query
                .query(params![lo, hi, b.order, b.position, cutoff])
                .map_err(|e| e.to_string())?;
            while let Some(row) = rows.next().map_err(|e| e.to_string())? {
                let read = || -> rusqlite::Result<_> {
                    Ok((
                        row.get::<_, i64>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, i64>(3)?,
                        row.get::<_, String>(4)?,
                        row.get::<_, Option<String>>(5)?,
                        row.get::<_, bool>(6)?,
                    ))
                };
                let (rowid, source, order, position, hash, raw, reconciled) =
                    read().map_err(|e| e.to_string())?;
                self.diagnostics.received += 1;
                if self
                    .order
                    .as_ref()
                    .is_some_and(|(file, pos)| (&order, position) <= (file, *pos))
                {
                    self.diagnostics.out_of_order += 1;
                    continue;
                }
                self.order = Some((order, position));
                let Some(raw) = raw.and_then(|s| serde_json::from_str::<Value>(&s).ok()) else {
                    self.diagnostics.invalid += 1;
                    continue;
                };
                let Some(at) = stamp(&raw).filter(|at| (b.stamp..=game_now + 10_000).contains(at))
                else {
                    self.diagnostics.invalid += 1;
                    continue;
                };
                if self
                    .diagnostics
                    .last_event_at
                    .is_some_and(|previous| at < previous)
                {
                    self.diagnostics.out_of_order += 1;
                    continue;
                }
                let replay = historical || reconciled || rowid <= previous || !timely(game_now, at);
                if replay {
                    self.diagnostics.replayed += 1;
                }
                let id = digest(format!("{source}:{position}:{hash}").as_bytes())[..24].to_owned();
                self.apply_event(&raw, id, at, now, replay, eligible);
            }
        } else if self.session_ms != 0 {
            self.reset();
        }
        self.cursor = db
            .connection
            .query_row(
                "SELECT coalesce(max(rowid),0) FROM journal_events",
                [],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        let checkpoint:Option<(String,u64)>=db.connection.query_row(
            "SELECT source,position FROM checkpoints WHERE source_order>=?1 AND source_order<?2 ORDER BY source_order DESC LIMIT 1",
            params![lo,hi],|r|Ok((r.get(0)?,r.get(1)?))).optional().map_err(|e|e.to_string())?;
        if let Some((file, position)) = checkpoint {
            self.diagnostics.journal_file = Path::new(&file)
                .file_name()
                .map_or_else(String::new, |s| s.to_string_lossy().into());
            self.diagnostics.checkpoint = position;
            self.diagnostics.parse_errors = db
                .connection
                .query_row(
                    "SELECT COUNT(*) FROM diagnostics WHERE source=?1",
                    [file],
                    |r| r.get(0),
                )
                .map_err(|e| e.to_string())?;
        }
        #[cfg(feature = "desktop")]
        {
            use crate::flight_recorder::trace::{self, Fact};
            let d = &self.diagnostics;
            trace::record(Fact::Ingest {
                invalid: d.invalid,
                out_of_order: d.out_of_order,
                replayed: d.replayed,
                received: d.received,
            });
        }
        self.changed();
        Ok(())
    }

    fn read_status(&mut self, status: Option<&Value>, historical: bool, eligible: bool, now: i64) {
        let Some(v) = status else {
            self.flags = None;
            self.diagnostics.status_at = None;
            let previous = self.facts.len();
            self.facts.retain(|_, r| r.source != "Status.json");
            if previous != self.facts.len() {
                self.changed();
            }
            return;
        };
        let at = stamp(v).unwrap_or_default();
        let flags = v["Flags"].as_u64().unwrap_or_default();
        let flags2 = v["Flags2"].as_u64().unwrap_or_default();
        let context = if is_set(flags2, flags2::IN_TAXI) {
            "Taxi"
        } else if is_set(flags2, flags2::ON_FOOT) {
            "On foot"
        } else if is_set(flags, flags::IN_SRV) {
            "SRV"
        } else if is_set(flags, flags::IN_FIGHTER) {
            "Fighter"
        } else if [
            flags2::IN_MULTICREW,
            flags2::TELEPRESENCE_MULTICREW,
            flags2::PHYSICAL_MULTICREW,
        ]
        .into_iter()
        .any(|bit| is_set(flags2, bit))
        {
            "Multicrew"
        } else if is_set(flags, flags::IN_MAIN_SHIP) {
            "Cockpit"
        } else {
            "Unknown"
        };
        let ship = context == "Cockpit" && at >= self.ship_since;
        if let Some((old, was_ship, previous_at)) = self.flags {
            if at < previous_at {
                return;
            }
            if !historical
                && was_ship
                && ship
                && !is_set(flags, flags::DOCKED)
                && timely(self.game_now(now), at)
            {
                use Priority::{Information, Success, Warning};
                for (index, on, category, title, priority, icon) in [
                    (flags::LOW_FUEL, true, "safety", "LOW FUEL", Warning, "fuel"),
                    (
                        flags::LOW_FUEL,
                        false,
                        "safety",
                        "LOW FUEL CLEARED",
                        Success,
                        "fuel",
                    ),
                    (
                        flags::OVERHEATING,
                        true,
                        "safety",
                        "OVERHEATING",
                        Warning,
                        "alert",
                    ),
                    (
                        flags::FSD_COOLDOWN,
                        false,
                        "navigation",
                        "FSD COOLDOWN COMPLETE",
                        Information,
                        "cooldown",
                    ),
                ] {
                    if is_set(old, index) != on && is_set(flags, index) == on {
                        self.deliver(
                            Candidate::new(category, priority, title, String::new(), icon, title),
                            &format!("status-{at}-{index}-{on}"),
                            now,
                            eligible,
                        );
                    }
                }
            }
        }
        if self
            .text("player.context")
            .is_some_and(|previous| previous != context)
        {
            self.clear(&["combat.target", "combat.shieldReport"]);
        }
        self.flags = Some((flags, ship, at));
        self.diagnostics.status_at = Some(at);
        let position = is_set(flags, flags::HAS_LAT_LONG);
        let num = |show: bool, key: &str, min: f64, max: f64, multiple: f64| -> Option<Value> {
            show.then(|| number(&v[key], min, max))
                .flatten()
                .map(|n| json!(n * multiple))
        };
        let pips = v["Pips"]
            .as_array()
            .filter(|a| ship && a.len() == 3)
            .and_then(|a| {
                a.iter()
                    .map(|n| n.as_u64().filter(|p| *p <= 8))
                    .collect::<Option<Vec<_>>>()
            })
            .filter(|p| p.iter().sum::<u64>() == 12)
            .map(|p| json!(p.into_iter().map(|n| n as f64 / 2.).collect::<Vec<_>>()));
        for (key, val) in [
            ("player.context", Some(json!(context))),
            ("interface.focus", v["GuiFocus"].as_u64().map(|n| json!(n))),
            (
                "nav.docked",
                ship.then(|| json!(is_set(flags, flags::DOCKED))),
            ),
            (
                "nav.landed",
                ship.then(|| json!(is_set(flags, flags::LANDED))),
            ),
            (
                "nav.supercruise",
                ship.then(|| json!(is_set(flags, flags::SUPERCRUISE))),
            ),
            (
                "nav.jumping",
                ship.then(|| {
                    json!(
                        is_set(flags, flags::FSD_CHARGING)
                            || is_set(flags, flags::FSD_JUMP)
                            || is_set(flags2, flags2::FSD_HYPERDRIVE_CHARGING)
                    )
                }),
            ),
            (
                "ship.shields",
                ship.then(|| json!(is_set(flags, flags::SHIELDS_UP))),
            ),
            (
                "ship.hardpoints",
                ship.then(|| json!(is_set(flags, flags::HARDPOINTS_DEPLOYED))),
            ),
            (
                "ship.lowFuel",
                ship.then(|| json!(is_set(flags, flags::LOW_FUEL))),
            ),
            (
                "ship.overheating",
                ship.then(|| json!(is_set(flags, flags::OVERHEATING))),
            ),
            (
                "ship.fuel",
                ship.then(|| number(&v["Fuel"]["FuelMain"], 0., 1e5))
                    .flatten()
                    .map(|n| json!(n)),
            ),
            ("ship.cargo", num(ship, "Cargo", 0., 1e5, 1.)),
            ("ship.pips", pips),
            (
                "combat.advisory",
                ship.then(|| crate::alert_rules::combat_status_advisory(flags))
                    .flatten()
                    .map(|message| json!(message)),
            ),
            (
                "ship.flightAssist",
                ship.then(|| json!(!is_set(flags, flags::FLIGHT_ASSIST_OFF))),
            ),
            (
                "ship.silentRunning",
                ship.then(|| json!(is_set(flags, flags::SILENT_RUNNING))),
            ),
            (
                "ship.inDanger",
                ship.then(|| json!(is_set(flags, flags::IN_DANGER))),
            ),
            (
                "ship.beingInterdicted",
                ship.then(|| json!(is_set(flags, flags::BEING_INTERDICTED))),
            ),
            (
                "ship.inWing",
                ship.then(|| json!(is_set(flags, flags::IN_WING))),
            ),
            (
                "ship.fsdCooldown",
                ship.then(|| json!(is_set(flags, flags::FSD_COOLDOWN))),
            ),
            (
                "ship.fsdCharging",
                ship.then(|| {
                    json!(
                        is_set(flags, flags::FSD_CHARGING)
                            || is_set(flags2, flags2::FSD_HYPERDRIVE_CHARGING)
                    )
                }),
            ),
            (
                "ship.fireGroup",
                ship.then(|| v["FireGroup"].as_u64().or_else(|| v["Firegroup"].as_u64()))
                    .flatten()
                    .map(|n| json!(n)),
            ),
            ("player.latitude", num(position, "Latitude", -90., 90., 1.)),
            (
                "player.longitude",
                num(position, "Longitude", -180., 180., 1.),
            ),
            ("player.heading", num(position, "Heading", 0., 360., 1.)),
            ("player.altitude", num(position, "Altitude", -1e8, 1e9, 1.)),
            (
                "player.health",
                num(context == "On foot", "Health", 0., 1., 100.),
            ),
            (
                "player.oxygen",
                num(context == "On foot", "Oxygen", 0., 1., 100.),
            ),
        ] {
            if key == "ship.shields" && ship {
                if let Some(previous) = self
                    .facts
                    .get("combat.shieldReport")
                    .filter(|reading| reading.at >= at)
                    .cloned()
                {
                    self.fact(
                        key,
                        previous.source,
                        previous.at,
                        Some(previous.value),
                        None,
                    );
                    continue;
                }
            }
            self.fact(key, "Status.json", at, val, None);
        }
        if position && at >= self.context_since {
            self.body(v, &["BodyName"], "Status.json", at);
        }
    }

    fn body(&mut self, raw: &Value, keys: &[&str], source: &'static str, at: i64) {
        if let Some(body) = name(raw, keys) {
            if self.text("nav.body").is_some_and(|old| old != body) {
                self.clear(&["exo.sample", "combat.target", "mining.prospector"]);
                self.adaptive.invalidate_body();
            }
            self.fact("nav.body", source, at, Some(json!(body)), None);
        }
    }

    fn apply_event(
        &mut self,
        raw: &Value,
        id: String,
        at: i64,
        now: i64,
        replay: bool,
        eligible: bool,
    ) {
        let kind = match raw["event"].as_str() {
            Some("Fileheader") => "FileHeader",
            Some("ShipTargetted") => "ShipTargeted",
            Some(kind) => kind,
            None => return,
        };
        self.adaptive.observe(
            kind,
            raw,
            at,
            self.game_now(now),
            self.adaptive_tick,
            replay,
        );
        let source = "Player Journal";
        let read = |keys: &[&str]| name(raw, keys).map(|s| json!(s));
        let mut payload = Value::Null;
        let mut arrival = None;
        let mut suppress_notice = false;
        let known = match kind {
            "LoadGame" | "Commander" => {
                if let Some(commander) = name(raw, &["Commander", "Name"]) {
                    if self
                        .text("session.commander")
                        .is_some_and(|old| old != commander)
                    {
                        self.facts.retain(|key, _| *key == "session.version");
                        self.engine.reset_session();
                        self.flags = None;
                        self.ship_id = None;
                        self.ship_since = at;
                        self.context_since = at;
                    }
                    self.fact(
                        "session.commander",
                        source,
                        at,
                        Some(json!(commander)),
                        None,
                    );
                }
                if kind == "LoadGame" {
                    self.ship_id = raw["ShipID"].as_u64();
                    self.fact("session.shipName", source, at, read(&["ShipName"]), None);
                    self.fact(
                        "session.ship",
                        source,
                        at,
                        read(&["Ship_Localised", "Ship"]),
                        None,
                    );
                    if let Some(v) = read(&["gameversion"]) {
                        self.fact("session.version", source, at, Some(v), None);
                    }
                }
                true
            }
            "FileHeader" => {
                if let Some(v) = read(&["gameversion"]) {
                    self.fact("session.version", source, at, Some(v), None);
                }
                true
            }
            "Loadout" | "ShipyardSwap" | "ShipyardNew" => {
                let ship_id = raw[if kind == "ShipyardNew" {
                    "NewShipID"
                } else {
                    "ShipID"
                }]
                .as_u64();
                // A loadout for the same ship can omit its name. A ship change always invalidates it.
                if kind != "Loadout"
                    || ship_id.is_none()
                    || ship_id != self.ship_id
                    || raw.get("ShipName").is_some()
                {
                    self.fact("session.shipName", source, at, read(&["ShipName"]), None);
                }
                self.ship_id = ship_id;
                self.ship_since = at;
                self.clear(&[
                    "combat.target",
                    "mining.prospector",
                    "ship.hull",
                    "ship.shields",
                    "combat.shieldReport",
                ]);
                self.fact(
                    "session.ship",
                    source,
                    at,
                    read(&["Ship_Localised", "Ship", "ShipType"]),
                    None,
                );
                if kind == "Loadout" {
                    self.fact(
                        "ship.hull",
                        source,
                        at,
                        number(&raw["HullHealth"], 0., 1.).map(|n| json!(n * 100.)),
                        Some(ACTIVITY_TTL),
                    );
                }
                true
            }
            "SetUserShipName" => {
                if self.ship_id.is_some() && self.ship_id == raw["ShipID"].as_u64() {
                    self.fact(
                        "session.shipName",
                        source,
                        at,
                        read(&["UserShipName"]),
                        None,
                    );
                }
                true
            }
            "Location" | "FSDJump" | "CarrierJump" | "SupercruiseExit" => {
                if let Some(system) = name(raw, &["StarSystem"]) {
                    if self.text("nav.system") != Some(&system) {
                        self.context_since = at;
                        self.clear(&[
                            "combat.target",
                            "mining.prospector",
                            "exo.sample",
                            "nav.body",
                            "nav.station",
                        ]);
                        if matches!(kind, "FSDJump" | "CarrierJump")
                            && self.text("nav.destination") == Some(&system)
                        {
                            arrival = Some(Candidate::new(
                                "navigation",
                                Priority::Success,
                                "DESTINATION REACHED",
                                system.clone(),
                                "route",
                                "arrival",
                            ));
                        }
                    }
                    self.fact("nav.system", source, at, Some(json!(system)), None);
                }
                self.body(raw, &["Body"], source, at);
                if kind != "SupercruiseExit" {
                    self.fact("nav.jumping", source, at, Some(json!(false)), None);
                    self.fact(
                        "nav.station",
                        source,
                        at,
                        if raw["Docked"] == true {
                            read(&["StationName"])
                        } else {
                            None
                        },
                        None,
                    );
                }
                true
            }
            "Docked" => {
                self.fact("nav.station", source, at, read(&["StationName"]), None);
                self.clear(&["combat.target", "mining.prospector"]);
                true
            }
            "Undocked" => {
                self.clear(&["nav.station"]);
                true
            }
            "ApproachBody" | "Touchdown" | "ApproachSettlement" => {
                self.body(raw, &["Body", "BodyName"], source, at);
                true
            }
            "LeaveBody" | "SupercruiseEntry" | "StartJump" => {
                self.context_since = at;
                self.clear(&[
                    "nav.body",
                    "nav.station",
                    "combat.target",
                    "exo.sample",
                    "mining.prospector",
                ]);
                if raw["JumpType"] == "Hyperspace" {
                    self.fact("nav.jumping", source, at, Some(json!(true)), None);
                }
                true
            }
            "Embark" | "Disembark" | "VehicleSwitch" | "LaunchSRV" | "DockSRV" | "DockFighter"
            | "FighterDestroyed" => {
                self.clear(&["combat.target", "mining.prospector"]);
                true
            }
            "NavRouteClear" => {
                self.clear(&["nav.destination"]);
                true
            }
            "ShieldState" => {
                if let Some(up) = raw["ShieldsUp"].as_bool() {
                    let value = json!(up);
                    suppress_notice = self.facts.get("combat.shieldReport").is_some_and(|prev| {
                        prev.value == value
                            && timely(self.game_now(now), prev.at)
                            && self
                                .facts
                                .get("ship.shields")
                                .is_some_and(|reading| reading.value == value)
                    });
                    self.fact("combat.shieldReport", source, at, Some(value.clone()), None);
                    self.fact("ship.shields", source, at, Some(value), None);
                }
                true
            }
            "HullDamage"
                if raw["PlayerPilot"] == true && raw["Fighter"] == false && raw["SRV"] != true =>
            {
                self.fact(
                    "ship.hull",
                    source,
                    at,
                    number(&raw["Health"], 0., 1.).map(|n| json!(n * 100.)),
                    Some(ACTIVITY_TTL),
                );
                true
            }
            "ProspectedAsteroid" => {
                let materials: Vec<_> = raw["Materials"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .take(16)
                    .filter_map(|v| {
                        Some(json!({
                            "name":name(v,&["Name_Localised","Name"])?,"id":name(v,&["Name"])?,
                            "percent":number(&v["Proportion"],0.,100.)?
                        }))
                    })
                    .collect();
                payload = json!({"remaining":number(&raw["Remaining"],0.,100.),
                    "motherlode":read(&["MotherlodeMaterial_Localised","MotherlodeMaterial"]),"materials":materials});
                self.fact(
                    "mining.prospector",
                    source,
                    at,
                    Some(payload.clone()),
                    Some(ACTIVITY_TTL),
                );
                true
            }
            "ScanOrganic" => {
                if let Some(stage) = name(raw, &["ScanType"])
                    .filter(|v| matches!(v.as_str(), "Log" | "Sample" | "Analyse"))
                {
                    payload = json!({"stage":stage,"species":read(&["Species_Localised","Species"]),
                        "body":raw["Body"].as_u64(),"systemAddress":raw["SystemAddress"].as_u64()});
                    self.fact(
                        "exo.sample",
                        source,
                        at,
                        Some(payload.clone()),
                        Some(ACTIVITY_TTL),
                    );
                }
                true
            }
            "ShipTargeted" => {
                let data = crate::combat_intel::CombatTargetScan::from_event(raw, &id, at)
                    .map(|scan| json!(scan));
                self.fact("combat.target", source, at, data, Some(ACTIVITY_TTL));
                true
            }
            "Bounty" => {
                self.fact(
                    "combat.bounty",
                    source,
                    at,
                    raw["TotalReward"].as_u64().map(|n| json!(n)),
                    Some(ACTIVITY_TTL),
                );
                true
            }
            "Cargo" | "NavRoute" | "Resurrect" | "FSSBodySignals" | "SAASignalsFound" | "Scan"
            | "Interdiction" | "FuelScoop" | "RefuelAll" | "RefuelPartial" | "JetConeBoost" => true,
            _ => false,
        };
        let rule = arrival.or_else(|| {
            if suppress_notice {
                return None;
            }
            if !replay
                && (matches!(kind, "ProspectedAsteroid" | "ScanOrganic")
                    || (matches!(kind, "MiningRefined" | "AsteroidCracked")
                        && self.mining.as_ref().is_some_and(|view| !view.notices)))
            {
                return None;
            }
            notification_rule(
                kind,
                raw,
                &payload,
                self.prefs.mine_threshold,
                self.combat.as_ref().map(|view| &view.preferences),
            )
        });
        if !known && rule.is_none() {
            self.diagnostics.ignored += 1;
            return;
        }
        self.diagnostics.processed += 1;
        self.diagnostics.last_event = Some(kind.into());
        self.diagnostics.last_event_at = Some(at);
        if self.recent.len() >= 80 {
            self.recent.pop_front();
        }
        self.recent.push_back(EventReceipt {
            kind: kind.into(),
            source,
            quality: if matches!(kind, "ShipTargeted" | "ScanOrganic" | "ProspectedAsteroid") {
                "SNAPSHOT"
            } else {
                "DIRECT"
            },
            replay,
            simulated: false,
        });
        if !replay {
            if let Some(notice) = rule {
                self.deliver(notice, &id, now, eligible);
            }
        }
    }
}

fn notification_rule(
    kind: &str,
    raw: &Value,
    payload: &Value,
    threshold: f64,
    combat: Option<&crate::combat_intel::CombatPreferences>,
) -> Option<Candidate> {
    use Priority::{Critical, Information, Success, Warning};
    let detail = |keys: &[&str]| name(raw, keys);
    let optional = |keys: &[&str]| detail(keys).unwrap_or_default();
    // Ship-safety and combat alerts: whether they fire and how serious they are is decided once, in alert_rules,
    // for the HUD, the Operations popup and voice alike. The HUD only chooses its wording and icon.
    if matches!(
        kind,
        "ShieldState"
            | "HullDamage"
            | "HeatWarning"
            | "HeatDamage"
            | "Interdicted"
            | "EscapeInterdiction"
            | "FighterDestroyed"
            | "UnderAttack"
            | "Bounty"
            | "FactionKillBond"
            | "CapShipBond"
    ) {
        let alert = crate::alert_rules::journal_with_hull_threshold(
            raw,
            false,
            combat.map_or(40, |p| p.hull_warning_percent),
        )?;
        let (category, title, icon) = match alert.kind.as_str() {
            "shield-up" => ("safety", "SHIELDS RESTORED", "shieldBlue"),
            "shield-down" => ("safety", "SHIELDS OFFLINE", "shield"),
            "hull" => ("safety", "HULL DAMAGE REPORTED", "hull"),
            "heat" | "heat-mining" if kind == "HeatDamage" => {
                ("safety", "HEAT DAMAGE REPORTED", "alert")
            }
            "heat" | "heat-mining" => ("safety", "HEAT WARNING", "alert"),
            "interdicted" => ("safety", "INTERDICTION REPORTED", "alert"),
            "interdiction-escape" => ("combat", "ESCAPED INTERDICTION", "check"),
            "fighter-destroyed" => ("combat", "FIGHTER DESTROYED", "alert"),
            "attack" => ("combat", "UNDER ATTACK", "alert"),
            "bounty"
                if combat.is_some_and(|p| {
                    p.high_value_award > 0 && alert.value.is_some_and(|cr| cr >= p.high_value_award)
                }) =>
            {
                ("combat", "HIGH-VALUE BOUNTY AWARDED", "credits")
            }
            "bounty" => ("combat", "BOUNTY AWARDED", "credits"),
            _ => ("combat", "COMBAT BOND AWARDED", "credits"),
        };
        let priority = match alert.severity {
            crate::alert_rules::Severity::Critical => Critical,
            crate::alert_rules::Severity::Warning => Warning,
            crate::alert_rules::Severity::Success => Success,
            crate::alert_rules::Severity::Info => Information,
        };
        let message = match alert.value {
            Some(credits) => format!("{credits} Cr"),
            None => alert.detail,
        };
        let mut candidate = Candidate::new(category, priority, title, message, icon, title);
        candidate.localized_detail = alert.localized_detail;
        return Some(candidate);
    }
    let (category, priority, title, icon, message) = match kind {
        "FSDJump" | "CarrierJump" => (
            "navigation",
            Information,
            "SYSTEM ENTERED",
            "route",
            detail(&["StarSystem"])?,
        ),
        "NavRouteClear" => (
            "navigation",
            Information,
            "ROUTE CLEARED",
            "route",
            String::new(),
        ),
        "Docked" => (
            "navigation",
            Information,
            "DOCKED",
            "aim",
            optional(&["StationName"]),
        ),
        "Undocked" => (
            "navigation",
            Information,
            "UNDOCKED",
            "aim",
            optional(&["StationName"]),
        ),
        "Touchdown" if raw["PlayerControlled"] != false => (
            "navigation",
            Information,
            "LANDING COMPLETE",
            "altitude",
            optional(&["Body"]),
        ),
        "Liftoff" if raw["PlayerControlled"] != false => (
            "navigation",
            Information,
            "LIFTOFF",
            "altitude",
            optional(&["Body"]),
        ),
        "MaterialCollected" => {
            let material = detail(&["Name_Localised", "Name"])?;
            let count = raw["Count"].as_u64().filter(|n| (1..=1000).contains(n))?;
            let key = format!("{}:{}", optional(&["Category"]), detail(&["Name"])?);
            let mut n = Candidate::new(
                "materials",
                Success,
                "MATERIAL COLLECTED",
                format!("{material} +{count}"),
                "material",
                key,
            );
            n.aggregate = Some((material, count));
            return Some(n);
        }
        "MaterialDiscovered" => (
            "materials",
            Success,
            "MATERIAL DISCOVERED",
            "material",
            detail(&["Name_Localised", "Name"])?,
        ),
        "CollectCargo" => (
            "materials",
            Success,
            "CARGO COLLECTED",
            "crate",
            detail(&["Type_Localised", "Type"])?,
        ),
        "EjectCargo" => (
            "materials",
            Information,
            "CARGO EJECTED",
            "crate",
            format!(
                "{} ×{}",
                detail(&["Type_Localised", "Type"])?,
                raw["Count"].as_u64()?
            ),
        ),
        "MiningRefined" => (
            "mining",
            Success,
            "MINERAL REFINED",
            "refinery",
            detail(&["Type_Localised", "Type"])?,
        ),
        "ProspectedAsteroid" => {
            let motherlode = name(payload, &["motherlode"]);
            let platinum = payload["materials"]
                .as_array()?
                .iter()
                .find(|v| {
                    v["id"]
                        .as_str()
                        .is_some_and(|id| id.eq_ignore_ascii_case("platinum"))
                })
                .and_then(|v| v["percent"].as_f64());
            let high = platinum.is_some_and(|n| n >= threshold.clamp(0., 100.));
            let title = if motherlode.is_some() {
                "MOTHERLODE DETECTED"
            } else if high {
                "HIGH-YIELD PLATINUM"
            } else {
                "PROSPECTOR ANALYSIS"
            };
            let message = motherlode
                .or_else(|| platinum.map(|n| format!("Platinum {n:.1}%")))
                .unwrap_or_default();
            (
                "mining",
                if high { Success } else { Information },
                title,
                "limpet",
                message,
            )
        }
        "AsteroidCracked" => (
            "mining",
            Success,
            "ASTEROID CRACKED",
            "limpet",
            String::new(),
        ),
        "ScanOrganic" => {
            let title = match payload["stage"].as_str()? {
                "Log" => "ORGANIC SPECIMEN LOGGED",
                "Sample" => "ORGANIC SAMPLE RECORDED",
                "Analyse" => "ORGANIC ANALYSIS COMPLETE",
                _ => return None,
            };
            (
                "exobiology",
                Success,
                title,
                "dna",
                name(payload, &["species"]).unwrap_or_default(),
            )
        }
        "FSSBodySignals" | "SAASignalsFound" => {
            let count = raw["Signals"]
                .as_array()?
                .iter()
                .find(|v| v["Type"] == "$SAA_SignalType_Biological;")?["Count"]
                .as_u64()?;
            (
                "exobiology",
                Information,
                "BIOLOGICAL SIGNALS REPORTED",
                "dna",
                format!("{count} reported"),
            )
        }
        "FSSSignalDiscovered" if raw["SignalName"] == "$USS_Type_VeryValuableSalvage;" => (
            "signals",
            Information,
            "HIGH GRADE EMISSIONS DETECTED",
            "hge",
            String::new(),
        ),
        "FSSSignalDiscovered" if raw["SignalName"].as_str()?.starts_with("$USS_Type_") => (
            "signals",
            Information,
            "SIGNAL SOURCE DETECTED",
            "radio",
            detail(&["SignalName_Localised", "SignalName"])?,
        ),
        "Scan" if raw["WasDiscovered"] == false => (
            "exploration",
            Information,
            "UNDISCOVERED BODY SCANNED",
            "planet",
            detail(&["BodyName"])?,
        ),
        "MissionAccepted" | "MissionCompleted" | "MissionFailed" | "MissionAbandoned"
        | "MissionRedirected" => {
            let mission = raw["MissionID"].as_u64()?;
            let (priority, title) = match kind {
                "MissionAccepted" => (Information, "MISSION ACCEPTED"),
                "MissionCompleted" => (Success, "MISSION COMPLETED"),
                "MissionFailed" => (Warning, "MISSION FAILED"),
                "MissionAbandoned" => (Warning, "MISSION ABANDONED"),
                _ => (Information, "MISSION REDIRECTED"),
            };
            return Some(Candidate::new(
                "missions",
                priority,
                title,
                optional(&["LocalisedName", "Name"]),
                "mission",
                format!("{kind}-{mission}"),
            ));
        }
        "WingInvite" => (
            "wing",
            Information,
            "WING INVITATION",
            "wing",
            optional(&["Name"]),
        ),
        "WingAdd" => (
            "wing",
            Information,
            "WING MEMBER JOINED",
            "wing",
            optional(&["Name"]),
        ),
        "WingJoin" => ("wing", Information, "WING JOINED", "wing", String::new()),
        "WingLeave" => ("wing", Information, "WING LEFT", "wing", String::new()),
        "ReceiveText"
            if matches!(
                raw["Channel"].as_str()?,
                "player" | "wing" | "local" | "system" | "squadron"
            ) && raw["From"].as_str().is_some_and(|n| !n.starts_with('$')) =>
        {
            (
                "communications",
                Information,
                "COMMANDER MESSAGE",
                "mail",
                optional(&["From_Localised", "From"]),
            )
        }
        _ => return None,
    };
    let mut item = Candidate::new(category, priority, title, message, icon, title);
    if kind == "FSSSignalDiscovered" {
        item.valid_until = stamp(raw)
            .zip(number(&raw["TimeRemaining"], 0., 86400.))
            .map(|(at, seconds)| at + (seconds * 1000.) as i64);
    }
    Some(item)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        hud_notifications::{Category, Priority},
        journal,
    };
    use std::{fs::OpenOptions, io::Write};
    /// Records the exobiology view (brief and detailed) and every exobiology notification `refresh_exobiology`
    /// produces across the exobiology replay scenarios, for comparing two versions. Run with
    /// FRAMESHIFT_EXOBIOLOGY_TRACE=<file>.
    #[test]
    #[ignore = "manual before/after comparison"]
    fn exobiology_notification_trace() {
        let mut trace = Vec::new();
        for scenario in ["chain", "loss", "sale", "partial"] {
            let count = crate::hud_exobiology::replay_state(scenario, 0).unwrap().2;
            let mut p = Production::default();
            p.prefs.enabled = true;
            p.prefs.categories.insert(
                "exobiology".into(),
                crate::hud_notifications::Category::default(),
            );
            p.session_ms = 1_767_268_800_000;
            for cursor in 0..=count {
                let (state, now, _) =
                    crate::hud_exobiology::replay_state(scenario, cursor).unwrap();
                let views: Vec<_> = state
                    .active
                    .as_ref()
                    .and_then(|id| state.commanders.get(id))
                    .map(|c| {
                        [false, true]
                            .map(|detail| crate::hud_exobiology::view(c, now, detail))
                            .to_vec()
                    })
                    .unwrap_or_default();
                let mut db = crate::db::Database::memory().unwrap();
                db.state = state;
                p.refresh_exobiology(&db, now, true, true);
                let notices: Vec<_> = p
                    .engine
                    .history
                    .iter()
                    .map(|n| serde_json::to_value(n).unwrap())
                    .collect();
                trace.push(
                    json!({"scenario":scenario,"cursor":cursor,"views":views,"notices":notices}),
                );
            }
        }
        let path =
            std::env::var("FRAMESHIFT_EXOBIOLOGY_TRACE").expect("FRAMESHIFT_EXOBIOLOGY_TRACE");
        std::fs::write(path, serde_json::to_string_pretty(&trace).unwrap()).unwrap();
    }
    /// Records every mining notification `refresh_mining` produces across the mining replay scenarios, for comparing
    /// two versions of the HUD. Run with FRAMESHIFT_MINING_TRACE=<file>.
    #[test]
    #[ignore = "manual before/after comparison"]
    fn mining_notification_trace() {
        let mut trace = Vec::new();
        for scenario in ["laser", "core", "stock", "sale", "recovery"] {
            let count = crate::mining_intel::replay_commander(scenario, 0)
                .unwrap()
                .2;
            let mut p = Production::default();
            p.prefs.enabled = true;
            p.prefs.categories.insert(
                "mining".into(),
                crate::hud_notifications::Category::default(),
            );
            p.session_ms = 1_767_268_800_000;
            for cursor in 0..=count {
                let (c, now, _) = crate::mining_intel::replay_commander(scenario, cursor).unwrap();
                let mut db = crate::db::Database::memory().unwrap();
                let id = c.id.clone();
                db.state.commanders.insert(id.clone(), c);
                db.state.active = Some(id);
                p.refresh_mining(&db, now, true, true);
                let notices: Vec<_> = p
                    .engine
                    .history
                    .iter()
                    .map(|n| serde_json::to_value(n).unwrap())
                    .collect();
                trace.push(json!({"scenario":scenario,"cursor":cursor,"notices":notices,
                    "facts":p.facts.iter().filter(|(k,_)| k.starts_with("mining.")).map(|(k,v)| (k.to_string(), v.value.clone())).collect::<BTreeMap<_,_>>()}));
            }
        }
        let path = std::env::var("FRAMESHIFT_MINING_TRACE").expect("FRAMESHIFT_MINING_TRACE");
        std::fs::write(path, serde_json::to_string_pretty(&trace).unwrap()).unwrap();
    }
    #[test]
    fn hud_cards_use_the_shared_alert_rules() {
        let card = |raw: Value| {
            notification_rule(
                raw["event"].as_str().unwrap(),
                &raw,
                &Value::Null,
                30.,
                None,
            )
            .map(|c| (c.title, c.priority))
        };
        let hull = |health: f64| json!({"event":"HullDamage","Health":health,"PlayerPilot":true,"Fighter":false});
        assert_eq!(
            card(hull(0.8)),
            None,
            "no card above 40%, as for the popup and voice"
        );
        assert_eq!(
            card(hull(0.35)),
            Some(("HULL DAMAGE REPORTED", Priority::Warning))
        );
        assert_eq!(
            card(hull(0.2)),
            Some(("HULL DAMAGE REPORTED", Priority::Critical))
        );
        assert_eq!(
            card(json!({"event":"FactionKillBond","Reward":4000})),
            Some(("COMBAT BOND AWARDED", Priority::Success))
        );
        assert_eq!(
            card(json!({"event":"Interdicted"})),
            Some(("INTERDICTION REPORTED", Priority::Warning))
        );
    }

    fn append(file: &Path, events: &[Value]) {
        let mut file = OpenOptions::new()
            .create(true)
            .append(true)
            .open(file)
            .unwrap();
        for event in events {
            writeln!(file, "{event}").unwrap();
        }
    }
    fn event(kind: &str, at: i64, mut payload: Value) -> Value {
        payload["event"] = json!(kind);
        payload["timestamp"] = json!(DateTime::<Utc>::from_timestamp_millis(at)
            .unwrap()
            .to_rfc3339());
        payload
    }
    fn status(at: i64, flags: u64, focus: u8) -> Value {
        event(
            "Status",
            at,
            json!({"Flags":flags|(1<<24),"GuiFocus":focus}),
        )
    }
    fn update(
        p: &mut Production,
        db: &mut Database,
        dir: &Path,
        s: Option<&Value>,
        past: bool,
        visible: bool,
        now: i64,
    ) {
        let added = journal::scan(db, dir, past).unwrap();
        let session = Production::session_boundary(db, dir).unwrap();
        let poll = Poll {
            db,
            directory: dir,
            status: s,
            session_ms: session,
            historical: past,
            history_reconciled: false,
            journal_changed: added > 0,
            clock_correction_ms: 0,
        };
        p.advance(poll, visible, now).unwrap();
    }
    fn enabled() -> Production {
        let mut p = Production::default();
        p.prefs.enabled = true;
        p
    }

    #[test]
    fn custom_ship_name_follows_the_current_ship() {
        let mut hud = enabled();
        let now = 1_791_600_000_000;
        let events = [
            (
                "LoadGame",
                json!({"Commander":"Test","Ship":"python","ShipID":42,"ShipName":"Wayfarer"}),
                Some("Wayfarer"),
            ),
            (
                "Loadout",
                json!({"Ship":"python","ShipID":42}),
                Some("Wayfarer"),
            ),
            (
                "SetUserShipName",
                json!({"ShipID":43,"UserShipName":"Stored Ship"}),
                Some("Wayfarer"),
            ),
            (
                "SetUserShipName",
                json!({"ShipID":42,"UserShipName":"Étoile du Nord"}),
                Some("Étoile du Nord"),
            ),
            (
                "ShipyardSwap",
                json!({"ShipType":"python","ShipID":43,"StoreShipID":42}),
                None,
            ),
            (
                "Loadout",
                json!({"Ship":"python","ShipID":43,"ShipName":"Stored Ship"}),
                Some("Stored Ship"),
            ),
            (
                "Loadout",
                json!({"Ship":"python","ShipID":43,"ShipName":" "}),
                None,
            ),
            (
                "ShipyardNew",
                json!({"ShipType":"python","NewShipID":44}),
                None,
            ),
            (
                "SetUserShipName",
                json!({"ShipID":44,"UserShipName":"Silver Wake"}),
                Some("Silver Wake"),
            ),
            ("Commander", json!({"Name":"Other Commander"}), None),
            (
                "SetUserShipName",
                json!({"ShipID":44,"UserShipName":"Previous Commander"}),
                None,
            ),
        ];
        for (index, (kind, raw, expected)) in events.into_iter().enumerate() {
            let at = now + index as i64;
            hud.apply_event(
                &event(kind, at, raw),
                index.to_string(),
                at,
                at,
                false,
                true,
            );
            assert_eq!(hud.text("session.shipName"), expected, "after {kind}");
        }
    }

    #[test]
    fn scheduled_archive_and_startup_rows_never_enqueue_hud_effects() {
        let now = 1_791_600_000_000;
        let temp = tempfile::tempdir().unwrap();
        let directory = temp.path().canonicalize().unwrap();
        let data = directory.join("engine.sqlite");
        let old = directory.join("Journal.001.log");
        let current = directory.join("Journal.002.log");
        let load = |at, fid| {
            event(
                "LoadGame",
                at,
                json!({"FID":fid,"Commander":fid,"Ship":"CobraMkIV"}),
            )
        };
        let shield = |at| event("ShieldState", at, json!({"ShieldsUp":false}));
        append(&old, &[load(now - 4_000, "ARCHIVE"), shield(now - 1_000)]);
        append(&current, &[load(now - 3_000, "LIVE"), shield(now - 1_000)]);
        let mut db = Database::open(&data)
            .unwrap()
            .with_read_time(DateTime::from_timestamp_millis(now).unwrap());
        let mut worker =
            crate::journal_scheduler::Scheduler::open(directory.clone(), data).unwrap();
        worker.lower_slice(&mut db, &|| false).unwrap();
        worker.live_slice(&mut db, 0, &|| false).unwrap();
        worker.lower_slice(&mut db, &|| false).unwrap();
        let mut hud = enabled();
        hud.prefs.voice = true;
        hud.prefs.categories.insert(
            "safety".into(),
            Category {
                voice: true,
                ..Category::default()
            },
        );
        let poll = |hud: &mut Production, db: &Database| {
            hud.advance(
                Poll {
                    db,
                    directory: &directory,
                    status: None,
                    session_ms: Production::session_boundary(db, &directory).unwrap(),
                    historical: false,
                    history_reconciled: false,
                    journal_changed: true,
                    clock_correction_ms: 0,
                },
                true,
                now,
            )
            .unwrap();
        };
        poll(&mut hud, &db);
        assert!(hud.engine.speech.is_empty() && hud.engine.active.is_empty());
        assert_eq!(hud.text("session.commander"), Some("LIVE"));
        append(
            &current,
            &[event(
                "HullDamage",
                now,
                json!({"Health":0.2,"PlayerPilot":true,"Fighter":false}),
            )],
        );
        assert_eq!(
            worker.live_slice(&mut db, 0, &|| false).unwrap().live_added,
            1
        );
        poll(&mut hud, &db);
        assert_eq!(hud.engine.speech.len(), 1);
        assert_eq!(hud.engine.active.len(), 1);
        worker.hint(&current);
        assert_eq!(
            worker.live_slice(&mut db, 0, &|| false).unwrap().live_added,
            0
        );
        poll(&mut hud, &db);
        assert_eq!(hud.engine.speech.len(), 1);
        assert_eq!(hud.engine.active.len(), 1);
    }

    #[test]
    fn replacement_history_is_silent_and_subsequent_live_events_are_delivered() {
        let now = 1_791_600_000_000;
        let temp = tempfile::tempdir().unwrap();
        let directory = temp.path();
        let file = directory.join("Journal.001.log");
        let load = event(
            "LoadGame",
            now - 60_000,
            json!({"FID":"TEST","Commander":"Fixture","Ship":"CobraMkIV"}),
        );
        append(&file, std::slice::from_ref(&load));
        let mut db = Database::memory().unwrap();
        let mut hud = enabled();
        hud.prefs.voice = true;
        hud.prefs.categories.insert(
            "safety".into(),
            Category {
                voice: true,
                ..Category::default()
            },
        );
        update(&mut hud, &mut db, directory, None, true, true, now);
        std::fs::rename(&file, directory.join("retained.log")).unwrap();
        append(
            &file,
            &[
                load,
                event("ShieldState", now - 1000, json!({"ShieldsUp":false})),
            ],
        );
        let changed = journal::scan_batch(&mut db, directory, false, &|| false).unwrap();
        assert!(changed.reconciled);
        hud.advance(
            Poll {
                db: &db,
                directory,
                status: None,
                session_ms: Production::session_boundary(&db, directory).unwrap(),
                historical: false,
                history_reconciled: true,
                journal_changed: true,
                clock_correction_ms: 0,
            },
            true,
            now,
        )
        .unwrap();
        assert!(hud.engine.speech.is_empty());
        assert!(hud.engine.active.is_empty());

        append(
            &file,
            &[event(
                "HullDamage",
                now + 1000,
                json!({"Health":0.2,"PlayerPilot":true,"Fighter":false}),
            )],
        );
        update(&mut hud, &mut db, directory, None, false, true, now + 1000);
        assert_eq!(hud.engine.speech.len(), 1);
    }

    #[test]
    fn corrected_game_time_keeps_status_and_live_voice_without_reviving_stale_history() {
        let game_now = 1_791_600_000_000;
        for offset in [-30_000, -3_600_000, 3_600_000] {
            let wall_now = game_now + offset;
            let dir = tempfile::tempdir().unwrap();
            let file = dir.path().join("Journal.001.log");
            append(
                &file,
                &[
                    event(
                        "LoadGame",
                        game_now - 240_000,
                        json!({"Commander":"Fixture","FID":"TEST","Ship":"CobraMkIV"}),
                    ),
                    event("Location", game_now - 239_000, json!({"StarSystem":"Sol"})),
                    event(
                        "ShieldState",
                        game_now - 121_000,
                        json!({"ShieldsUp":false}),
                    ),
                    event("ShieldState", game_now - 1_000, json!({"ShieldsUp":false})),
                ],
            );
            let mut db = Database::memory().unwrap();
            let added = journal::scan(&mut db, dir.path(), false).unwrap();
            let mut p = enabled();
            p.prefs.voice = true;
            p.prefs.categories.insert(
                "safety".into(),
                Category {
                    voice: true,
                    ..Category::default()
                },
            );
            let telemetry = status(game_now, 0, 0);
            p.advance(
                Poll {
                    db: &db,
                    directory: dir.path(),
                    status: Some(&telemetry),
                    session_ms: Production::session_boundary(&db, dir.path()).unwrap(),
                    historical: false,
                    history_reconciled: false,
                    journal_changed: added > 0,
                    clock_correction_ms: offset,
                },
                true,
                wall_now,
            )
            .unwrap();
            assert!(p.diagnostics.status_at.is_some());
            assert_eq!(p.engine.speech.len(), 1, "offset {offset}");
            assert!(p.engine.active[0].expires_at > wall_now);
        }
    }
    fn material(at: i64, count: u32) -> Value {
        event(
            "MaterialCollected",
            at,
            json!({"Name":"iron","Name_Localised":"Iron","Category":"Raw","Count":count}),
        )
    }
    #[test]
    fn reuses_checkpoints_and_ignores_history_but_aggregates_distinct_equal_time_records() {
        let at = now_ms();
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("Journal.001.log");
        append(
            &file,
            &[
                event(
                    "LoadGame",
                    at - 1000,
                    json!({"Commander":"Fixture","FID":"TEST","Ship":"CobraMkIV"}),
                ),
                event("Location", at - 950, json!({"StarSystem":"Sol"})),
                material(at - 500, 4),
            ],
        );
        let mut db = Database::memory().unwrap();
        let mut p = enabled();
        let live = status(at, 0, 0);
        update(&mut p, &mut db, dir.path(), Some(&live), true, true, at);
        assert_eq!(p.lifecycle, Lifecycle::Live);
        assert_eq!(p.text("nav.system"), Some("Sol"));
        assert_eq!(p.diagnostics.replayed, 3);
        assert!(p.engine.history.is_empty());
        append(&file, &[material(at + 100, 2), material(at + 100, 2)]);
        update(
            &mut p,
            &mut db,
            dir.path(),
            Some(&live),
            false,
            true,
            at + 100,
        );
        assert_eq!(p.engine.active[0].message, "Iron +4");
        assert_eq!(p.engine.history.len(), 1);
        assert_eq!(p.engine.counts.aggregated, 1);
        let offset = p.diagnostics.checkpoint;
        update(
            &mut p,
            &mut db,
            dir.path(),
            Some(&live),
            false,
            true,
            at + 200,
        );
        assert_eq!(p.diagnostics.checkpoint, offset);
        assert_eq!(p.engine.active[0].message, "Iron +4");
        let mut reopened = enabled();
        update(
            &mut reopened,
            &mut db,
            dir.path(),
            Some(&live),
            true,
            true,
            at + 300,
        );
        assert!(reopened.engine.active.is_empty() && reopened.engine.history.is_empty());
    }
    #[test]
    fn rotation_boundaries_and_shutdown_never_reuse_old_status_or_target() {
        let at = now_ms();
        let dir = tempfile::tempdir().unwrap();
        let mut db = Database::memory().unwrap();
        let mut p = enabled();
        let old = dir.path().join("Journal.001.log");
        append(
            &old,
            &[
                event(
                    "LoadGame",
                    at - 800,
                    json!({"Commander":"Fixture One","FID":"ONE"}),
                ),
                event(
                    "ShipTargeted",
                    at - 700,
                    json!({"TargetLocked":true,"ScanStage":3,"Ship":"anaconda","ShieldHealth":26.}),
                ),
            ],
        );
        let live = status(at, 0, 0);
        update(&mut p, &mut db, dir.path(), Some(&live), true, true, at);
        let first = p.session.clone();
        assert_eq!(p.facts["combat.target"].value["shieldPercent"], json!(26.));
        let rotated = dir.path().join("Journal.002.log");
        append(
            &rotated,
            &[
                event("FileHeader", at + 400, json!({"gameversion":"4.3"})),
                event(
                    "LoadGame",
                    at + 410,
                    json!({"Commander":"Fixture Two","FID":"TWO"}),
                ),
                event("Location", at + 420, json!({"StarSystem":"Achenar"})),
            ],
        );
        update(
            &mut p,
            &mut db,
            dir.path(),
            Some(&live),
            false,
            false,
            at + 500,
        );
        assert_ne!(p.session, first);
        assert_eq!(p.text("session.commander"), Some("Fixture Two"));
        assert_eq!(p.text("session.version"), Some("4.3"));
        assert!(!p.facts.contains_key("combat.target"));
        assert_eq!(p.lifecycle, Lifecycle::Degraded);
        let new = status(at + 500, 0, 0);
        update(
            &mut p,
            &mut db,
            dir.path(),
            Some(&new),
            false,
            true,
            at + 600,
        );
        assert_eq!(p.lifecycle, Lifecycle::Live);
        append(&rotated, &[event("ShutDown", at + 710, json!({}))]);
        update(
            &mut p,
            &mut db,
            dir.path(),
            Some(&new),
            false,
            false,
            at + 720,
        );
        assert_eq!(p.session_ms, 0);
        assert!(p.facts.is_empty());
    }
    #[test]
    fn status_edges_write_once_and_menus_create_history_without_a_backlog() {
        let at = now_ms();
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Journal.001.log");
        append(
            &path,
            &[event(
                "LoadGame",
                at - 100,
                json!({"Commander":"Fixture","FID":"ONE"}),
            )],
        );
        let mut db = Database::memory().unwrap();
        let mut p = enabled();
        let baseline = status(at, 0, 0);
        update(&mut p, &mut db, dir.path(), Some(&baseline), true, true, at);
        let low_fuel = status(at + 100, 1 << 19, 6);
        append(&path, &[material(at + 110, 1)]);
        update(
            &mut p,
            &mut db,
            dir.path(),
            Some(&low_fuel),
            false,
            false,
            at + 125,
        );
        assert_eq!(p.engine.history.len(), 2);
        assert!(p.engine.history.iter().all(|n| n.suppressed));
        let restored = status(at + 200, 1 << 19, 0);
        update(
            &mut p,
            &mut db,
            dir.path(),
            Some(&restored),
            false,
            true,
            at + 300,
        );
        assert!(p.engine.active.is_empty());
        assert_eq!(p.engine.history.len(), 2);
        update(
            &mut p,
            &mut db,
            dir.path(),
            Some(&restored),
            false,
            true,
            at + 300_000,
        );
        assert_eq!(p.lifecycle, Lifecycle::Live);
    }
    #[test]
    fn critical_preempts_privacy_redacts_and_voice_requires_both_opt_ins() {
        let at = now_ms();
        let mut p = enabled();
        p.prefs.max_visible = 1;
        p.prefs.voice = true;
        p.prefs.categories.insert(
            "safety".into(),
            Category {
                voice: true,
                ..Category::default()
            },
        );
        p.apply_event(
            &event(
                "ReceiveText",
                at,
                json!({"Channel":"wing","From":"Private pilot","Message":"Private chat"}),
            ),
            "chat".into(),
            at,
            at,
            false,
            true,
        );
        assert_eq!(p.engine.active[0].message, "Details hidden");
        let report = p.diagnostics_export();
        let exported = report.to_string();
        assert!(!exported.contains("Private pilot") && !exported.contains("Private chat"));
        assert_eq!(
            report["events"][0],
            json!({"kind":"ReceiveText","source":"Player Journal","quality":"DIRECT","replay":false,"simulated":false})
        );
        assert!(p.engine.speech.is_empty());
        p.apply_event(
            &event("ShieldState", at, json!({"ShieldsUp":false})),
            "shield".into(),
            at,
            at,
            false,
            true,
        );
        assert_eq!(p.engine.active[0].priority, Priority::Critical);
        assert_eq!(p.engine.speech.len(), 1);
        let notice = p.engine.active[0].id.clone();
        p.history_action("dismiss", &notice).unwrap();
        assert!(p.engine.active.is_empty());
        assert!(p.engine.history[0].acknowledged);
        p.preferences(
            Preferences {
                history: false,
                ..Preferences::default()
            },
            at,
        );
        assert!(p.engine.history.is_empty());
    }

    #[test]
    fn replay_recovers_without_announcing_duplicates_delayed_events_or_old_sessions() {
        let frame = replay("Recovery and rotation", usize::MAX).unwrap();
        assert_eq!(frame.view.lifecycle, Lifecycle::SimulatedReplay);
        assert_eq!(frame.cursor, frame.total);
        assert!(frame.next_delay_ms.is_none());
        assert_eq!(frame.view.diagnostics.invalid, 1);
        assert_eq!(frame.view.diagnostics.out_of_order, 1);
        assert_eq!(frame.view.facts["nav.system"].value, json!("Achenar"));
        assert_eq!(frame.view.history.len(), 1);
        assert!(frame.view.active.is_empty());
        assert_eq!(frame.view.notifications.voice_requested, 0);
    }

    #[test]
    fn target_release_and_expired_signal_records_do_not_leave_active_artwork() {
        let at = now_ms();
        let mut p = enabled();
        p.apply_event(
            &event(
                "ShipTargeted",
                at,
                json!({"TargetLocked":true,"ShieldHealth":42.0}),
            ),
            "locked".into(),
            at,
            at,
            false,
            true,
        );
        assert!(p.facts.contains_key("combat.target"));
        p.apply_event(
            &event("ShipTargeted", at + 20, json!({"TargetLocked":false})),
            "lost".into(),
            at + 20,
            at + 20,
            false,
            true,
        );
        assert!(!p.facts.contains_key("combat.target"));
        p.apply_event(
            &event(
                "FSSSignalDiscovered",
                at,
                json!({"SignalName":"$USS_Type_VeryValuableSalvage;","TimeRemaining":1.5}),
            ),
            "expired".into(),
            at,
            at + 2_000,
            false,
            true,
        );
        assert!(p.engine.history.is_empty());
    }

    #[test]
    fn combat_replay_runs_the_same_projection_without_adding_target_bounty_to_rewards() {
        let scan = replay("Combat intelligence", 8).unwrap();
        assert_eq!(
            scan.view.facts["combat.target"].value["legalStatus"],
            "Wanted"
        );
        assert_eq!(scan.view.facts["ship.pips"].value, json!([2., 1., 3.]));
        assert_eq!(scan.combat_detail.unwrap().totals.bounties_earned, 0);
        let switched = replay("Combat intelligence", 16).unwrap();
        assert!(switched.view.facts["combat.target"].value["legalStatus"].is_null());
        let end = replay("Combat intelligence", usize::MAX).unwrap();
        assert!(!end.view.facts.contains_key("combat.target"));
        let detail = end.combat_detail.unwrap();
        assert_eq!(detail.totals.bounties_earned, 4100);
        assert_eq!(detail.totals.bounties_redeemed, 4100);
        assert_eq!(detail.totals.uncertain_after_loss, 2500);
    }

    #[test]
    fn adaptive_replays_keep_activity_through_menus_and_vehicle_switches() {
        use crate::hud_adaptive::{HudActivity as A, HudMode as M};
        let get = |scenario, cursor| replay(scenario, cursor).unwrap().view.adaptive;
        assert_eq!(get("Adaptive mining", 4).activity, A::Idle);
        assert_eq!(get("Adaptive mining", 5).layout, M::Mining);
        let interrupted = get("Adaptive mining", 8);
        assert!(interrupted.hybrid);
        assert_eq!(interrupted.context.gui_focus, Some(6));
        assert_eq!(interrupted.previous_activity, Some(A::Mining));
        let returned = get("Adaptive mining", 10);
        assert_eq!(returned.layout, M::Mining);
        assert!(!returned.hybrid);
        assert_eq!(get("Adaptive mining", 12).layout, M::Minimal);
        assert_eq!(get("Adaptive mining", 15).activity, A::Trading);
        assert_eq!(get("Adaptive exobiology", 4).activity, A::StationActivity);
        for cursor in [7, 8, 9, 10, 11] {
            assert_eq!(get("Adaptive exobiology", cursor).layout, M::Exobiology);
        }
        assert_eq!(get("Adaptive exobiology", 12).layout, M::Notifications);
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReplayFrame {
    cursor: usize,
    total: usize,
    next_delay_ms: Option<i64>,
    last: String,
    view: View,
    combat_detail: Option<crate::combat_intel::CombatIntelligenceView>,
    simulated_at: i64,
}

pub fn replay(scenario: &str, cursor: usize) -> Result<ReplayFrame> {
    replay_with_adaptive(
        scenario,
        cursor,
        HudMode::Automatic,
        AdaptiveHudSettings::default(),
    )
}

pub fn replay_with_adaptive(
    scenario: &str,
    cursor: usize,
    mode: HudMode,
    settings: AdaptiveHudSettings,
) -> Result<ReplayFrame> {
    let scenarios: Value =
        serde_json::from_str(include_str!("../../fixtures/tactical-hud-replay.json"))
            .map_err(|e| e.to_string())?;
    let events = scenarios
        .get(scenario)
        .and_then(Value::as_array)
        .ok_or("Unknown HUD replay scenario")?;
    let cursor = cursor.min(events.len());
    let mut state = Production::default();
    state.adaptive.configure(mode, settings);
    state.adaptive_scope = "demo".into();
    state.prefs.enabled = true;
    state.prefs.categories.insert(
        "navigation".into(),
        crate::hud_notifications::Category::default(),
    );
    let origin = 1_800_000_000_000i64;
    let mut now = origin;
    let mut visible = true;
    let mut last = String::new();
    let mut last_status = None;
    let mut seen = std::collections::BTreeSet::new();
    let mut combat_replay = (scenario == "Combat intelligence"
        || scenario.starts_with("Adaptive "))
    .then(crate::state::GalaxyState::default);
    state.phase(Lifecycle::SimulatedReplay);
    for (index, entry) in events.iter().take(cursor).enumerate() {
        now = origin + entry["offset"].as_i64().unwrap_or_default();
        state.adaptive_tick = u64::try_from(now - origin).unwrap_or(0);
        let id = entry["id"]
            .as_str()
            .map(str::to_owned)
            .unwrap_or_else(|| format!("replay-{index}"));
        if !seen.insert(id.clone()) {
            state.diagnostics.out_of_order += 1;
            last = "Duplicate source event".into();
            continue;
        }
        let Some(mut event) = entry["data"].as_object().map(|value| json!(value)) else {
            state.diagnostics.invalid += 1;
            last = "Malformed record rejected".into();
            continue;
        };
        let event_time = now - entry["delay"].as_i64().unwrap_or_default();
        event["timestamp"] = json!(DateTime::<Utc>::from_timestamp_millis(event_time)
            .unwrap()
            .to_rfc3339());
        let kind = name(&event, &["event"]).unwrap_or_default();
        last = kind.clone();
        if let Some(replay) = &mut combat_replay {
            replay.apply(&event, &id, true);
        }
        match kind.as_str() {
            "LoadGame" => {
                state.reset();
                last_status = None;
                state.session = format!("replay-session-{index}");
                state.session_ms = event_time;
            }
            "Shutdown" | "ShutDown" | "Died" => {
                state.reset();
                last_status = None;
                continue;
            }
            "Status" => {
                visible = event["GuiFocus"] == 0;
                if !visible {
                    state.clear_active();
                }
                state.read_status(Some(&event), false, visible, now);
                state.refresh_adaptive(Some(&event), now, true, visible);
                last_status = Some(event);
                continue;
            }
            _ => {}
        }
        if state.session_ms > 0 {
            state.apply_event(
                &event,
                id,
                event_time,
                now,
                !timely(now, event_time),
                visible,
            );
        }
        if let Some(receipt) = state.recent.back_mut() {
            receipt.simulated = true;
            receipt.replay = true;
        }
        state.refresh_adaptive(last_status.as_ref(), now, true, visible);
    }
    let next_delay_ms = events
        .get(cursor)
        .map(|v| (origin + v["offset"].as_i64().unwrap_or_default() - now).max(0));
    let commander = combat_replay.as_ref().and_then(|replay| {
        replay
            .active
            .as_ref()
            .and_then(|id| replay.commanders.get(id))
    });
    let combat_detail = commander.map(|commander| crate::combat_intel::view(commander, now));
    if scenario.starts_with("Adaptive ") && state.session_ms > 0 {
        state.mining = commander.map(|c| crate::mining_intel::view_data(c, now, false));
        state.exobiology = commander.map(|c| crate::hud_exobiology::view_data(c, now, false));
    }
    if state.session_ms > 0 {
        state.combat = combat_detail.as_ref().map(|detail| detail.summary.clone());
    }
    Ok(ReplayFrame {
        cursor,
        total: events.len(),
        next_delay_ms,
        last,
        view: state.latest(now),
        combat_detail,
        simulated_at: now,
    })
}
