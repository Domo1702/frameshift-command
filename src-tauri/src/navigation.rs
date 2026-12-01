//! Navigation plans and journal evidence. Guidance only; never game-control commands.
use crate::journal_fields::{id, text, timestamp_ms};
use crate::state::{Commander, GalaxyState};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
pub type Result<T> = std::result::Result<T, String>;

/// Declares a closed set stored and sent as lowercase strings. `Unknown` catches any other stored value, so a route
/// saved by a newer or older version still loads instead of failing the whole commander record.
macro_rules! string_enum {
    ($(#[$doc:meta])* $name:ident { $($variant:ident),+ $(,)? }) => {
        $(#[$doc])*
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, ts_rs::TS)]
        #[serde(rename_all = "lowercase")]
        #[ts(export)]
        pub enum $name {
            $($variant,)+
            #[default]
            #[serde(other)]
            Unknown,
        }
    };
}
string_enum!(
    /// What a route is planned for.
    RouteKind {
        Carrier,
        Neutron,
        Galaxy
    }
);
string_enum!(
    /// Where a route is in its life.
    RouteStatus {
        Draft,
        Saved,
        Active,
        Paused,
        Scheduled,
        Deviated,
        Cancelled,
        Completed
    }
);
string_enum!(
    /// Whether a route lists every jump or only the waypoints between plotted legs.
    Granularity { Jumps, Waypoints }
);
string_enum!(
    /// How a waypoint was marked done: confirmed by a journal arrival or marked by hand.
    CompletionMethod { Confirmed, Manual }
);
#[derive(Debug, Clone, Serialize, Deserialize, Default, ts_rs::TS)]
#[serde(default)]
#[ts(export)]
pub struct Waypoint {
    pub system: String,
    #[ts(optional = nullable)]
    pub address: Option<String>,
    #[ts(optional = nullable)]
    pub coords: Option<[f64; 3]>,
    #[ts(optional = nullable)]
    pub distance: Option<f64>,
    #[ts(optional = nullable)]
    pub fuel: Option<f64>,
    pub neutron: bool,
    pub refuel: bool,
    #[ts(optional = nullable)]
    pub jumps: Option<u32>,
    /// Spansh's `has_icy_ring` / "Icy Ring", for carrier routes: where tritium can be mined. `None` is unknown
    /// (a route saved before the field, or a file without the column), never "no".
    #[ts(optional = nullable)]
    pub icy_ring: Option<bool>,
    /// Spansh's `is_system_pristine` / "Pristine", for carrier routes. `None` is unknown.
    #[ts(optional = nullable)]
    pub pristine: Option<bool>,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default, ts_rs::TS)]
#[serde(default)]
#[ts(export)]
pub struct Completion {
    pub index: usize,
    pub method: CompletionMethod,
    pub at: String,
    pub source: String,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default, ts_rs::TS)]
#[serde(default)]
#[ts(export)]
pub struct Route {
    pub id: String,
    pub name: String,
    pub kind: RouteKind,
    pub source: String,
    pub source_at: String,
    pub waypoints: Vec<Waypoint>,
    pub granularity: Granularity,
    #[ts(optional = nullable)]
    pub range: Option<f64>,
    #[ts(optional = nullable)]
    pub ship_id: Option<String>,
    #[ts(optional = nullable)]
    pub carrier_id: Option<String>,
    pub next: usize,
    pub completed: Vec<Completion>,
    pub status: RouteStatus,
    pub activated: String,
    pub fuel_basis: String,
    pub reviewed: bool,
    pub observed_jumps: u32,
}
#[derive(Debug, Clone, Serialize, Deserialize, ts_rs::TS)]
#[serde(default)]
#[ts(export, rename = "NavigationSettings")]
pub struct Settings {
    pub network: bool,
    pub carrier_range: f64,
    #[ts(optional = nullable)]
    pub ship_range: Option<f64>,
    #[ts(optional = nullable)]
    pub ship_reserve: Option<f64>,
    #[ts(optional = nullable)]
    pub tank: Option<f64>,
    #[ts(optional = nullable)]
    pub cargo_tritium: Option<f64>,
    #[ts(optional = nullable)]
    pub cargo_load: Option<f64>,
    pub reserve: f64,
    pub manual_carrier_location: String,
    pub manual_ship_location: String,
    pub values_at: String,
    pub preparation_minutes: f64,
    pub transit_minutes: f64,
    pub cooldown_minutes: f64,
    pub ship_seconds: f64,
    pub notifications: BTreeMap<String, bool>,
    pub voice: BTreeMap<String, bool>,
    pub game: BTreeMap<String, bool>,
    pub fsd_threshold: f64,
    pub reminders: bool,
}
impl Default for Settings {
    fn default() -> Self {
        Self {
            network: false,
            carrier_range: 500.,
            ship_range: None,
            ship_reserve: None,
            tank: None,
            cargo_tritium: None,
            cargo_load: None,
            reserve: 100.,
            manual_carrier_location: String::new(),
            manual_ship_location: String::new(),
            values_at: String::new(),
            preparation_minutes: 15.,
            transit_minutes: 1.,
            cooldown_minutes: 5.,
            ship_seconds: 60.,
            notifications: BTreeMap::new(),
            voice: BTreeMap::new(),
            game: BTreeMap::new(),
            fsd_threshold: 0.8,
            reminders: false,
        }
    }
}
/// Declares a navigation reading: its fields, and when it was taken (`timestamp`).
macro_rules! reading {
    ($(#[$doc:meta])* $name:ident { $($(#[$fdoc:meta])* $field:ident: $ty:ty $(as $ts:literal)?),* $(,)? }) => {
        $(#[$doc])*
        #[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
        #[ts(export)]
        pub struct $name {
            $($(#[$fdoc])* $(#[ts(type = $ts)])? pub $field: $ty,)*
            pub timestamp: String,
        }
    };
}
reading!(
    /// The FSD's recorded health, 0 to 1; null when damage or a repair was reported without a figure.
    FsdReading {
        health: Option<f64>,
        ship: Option<String>,
        /// The event that reported it.
        source: String,
    }
);
reading!(
    /// The system targeted in the galaxy map (FSDTarget).
    FsdTargetReading { system: Option<String>, remaining: Option<u64> as "number | null", }
);
reading!(
    /// The last neutron or white dwarf supercharge (JetConeBoost): the jump range multiplier.
    BoostReading { value: f64, ship: Option<String>, }
);
reading!(
    /// Where the commander last arrived by jump.
    PositionReading { system: Option<String>, ship: Option<String>, }
);
reading!(
    /// A warning shown until dismissed or resolved.
    NavigationWarning { text: String }
);
reading!(
    /// The plotted in-game route: "observed" (with its stop count) or "cleared".
    GameRouteReading { state: String, #[serde(default, skip_serializing_if = "Option::is_none")] count: Option<usize> as "number", }
);
reading!(
    /// The owned carrier's tritium, in tonnes.
    CarrierFuelReading { tank: Option<u64> as "number | null", carrier: Option<String>, }
);
reading!(
    /// The owned carrier's scheduled jump.
    CarrierScheduleReading { destination: Option<String>, departure: Option<String>, carrier: Option<String>, }
);

/// What the journal reported that the route views and overlay show. A reading cleared by a later event is null.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct NavigationTelemetry {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub fsd: Option<FsdReading>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub target: Option<FsdTargetReading>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub boost: Option<BoostReading>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub position: Option<PositionReading>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub warning: Option<NavigationWarning>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub game_route: Option<GameRouteReading>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub carrier_fuel: Option<CarrierFuelReading>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub schedule: Option<CarrierScheduleReading>,
}

/// What a navigation history entry refers to; which fields are set depends on its kind.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct NavigationLogDetail {
    /// The route paused or resumed.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub id: Option<String>,
    /// The manual correction made.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub action: Option<String>,
    /// An arrival: the system, whether the route is a carrier route, and the event's source.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub system: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub carrier: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub source: Option<String>,
}

/// One change to the route, newest first.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct NavigationLogEntry {
    pub kind: String,
    pub timestamp: String,
    pub detail: NavigationLogDetail,
}

/// A navigation notice for the screens and voice.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct NavigationNotice {
    pub id: String,
    pub kind: String,
    pub timestamp: String,
    pub title: String,
    pub description: String,
    /// "unknown" when the notice reports a manual change the journal cannot confirm.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub verification: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Navigation {
    pub routes: Vec<Route>,
    pub active: Option<String>,
    pub settings: Settings,
    #[serde(deserialize_with = "stored_telemetry")]
    pub telemetry: NavigationTelemetry,
    #[serde(deserialize_with = "crate::state::lenient_vec")]
    pub history: Vec<NavigationLogEntry>,
    #[serde(deserialize_with = "crate::state::lenient_vec")]
    pub notices: Vec<NavigationNotice>,
    pub clocks: BTreeMap<String, i64>,
    pub seen: Vec<String>,
}
pub const EVENTS: [&str; 10] = [
    "calculated",
    "waypoint",
    "boost",
    "refuel",
    "fsd",
    "scheduled",
    "approaching",
    "arrival",
    "fuel",
    "completed",
];
fn clean(s: &str, max: usize) -> bool {
    !s.trim().is_empty() && s.chars().count() <= max && !s.chars().any(char::is_control)
}
pub fn validate_settings(s: &Settings) -> Result<()> {
    for (v, lo, hi) in [
        (s.carrier_range, 1., 500.),
        (s.reserve, 0., 25000.),
        (s.preparation_minutes, 0., 120.),
        (s.transit_minutes, 0., 60.),
        (s.cooldown_minutes, 0., 120.),
        (s.ship_seconds, 1., 3600.),
        (s.fsd_threshold, 0., 1.),
    ] {
        if !v.is_finite() || v < lo || v > hi {
            return Err("Navigation value is outside its supported range".into());
        }
    }
    for v in [
        s.tank,
        s.cargo_tritium,
        s.cargo_load,
        s.ship_range,
        s.ship_reserve,
    ]
    .into_iter()
    .flatten()
    {
        if !v.is_finite() || !(0. ..=100000.).contains(&v) {
            return Err("Fuel, cargo or range value is invalid".into());
        }
    }
    if s.manual_carrier_location.len() > 200
        || s.manual_ship_location.len() > 200
        || s.values_at.len() > 60
    {
        return Err("Navigation input exceeds limit".into());
    }
    for m in [&s.notifications, &s.voice, &s.game] {
        if m.len() > EVENTS.len() + 1
            || m.keys()
                .any(|k| !EVENTS.contains(&k.as_str()) && k != "deviated")
        {
            return Err("Unknown navigation notification type".into());
        }
    }
    Ok(())
}
pub fn validate_route(r: &Route) -> Result<()> {
    if !clean(&r.id, 100)
        || !clean(&r.name, 120)
        || r.kind == RouteKind::Unknown
        || r.granularity == Granularity::Unknown
        || !clean(&r.source, 160)
    {
        return Err("Invalid route identity, kind, source or detail level".into());
    }
    if r.waypoints.len() < 2 || r.waypoints.len() > 2000 {
        return Err("Routes need 2–2,000 systems including the origin".into());
    }
    if r.kind == RouteKind::Carrier && r.granularity != Granularity::Jumps {
        return Err("Carrier plans must list every planned jump".into());
    }
    if r.source_at.len() > 60 || r.fuel_basis.len() > 300 {
        return Err("Route evidence exceeds limit".into());
    }
    if r.kind == RouteKind::Carrier
        && r.range
            .is_some_and(|n| !n.is_finite() || n <= 0. || n > 500.)
    {
        return Err("Carrier range must be at most 500 LY; actual feasibility still needs fuel/load/permit checks".into());
    }
    if r.range
        .is_some_and(|n| !n.is_finite() || n <= 0. || n > 10000.)
    {
        return Err("Invalid jump range".into());
    }
    for w in &r.waypoints {
        if !clean(&w.system, 200)
            || w.address.as_ref().is_some_and(|s| {
                s.is_empty() || s.len() > 20 || !s.bytes().all(|c| c.is_ascii_digit())
            })
        {
            return Err("Invalid waypoint system or numeric address".into());
        }
        if w.coords
            .is_some_and(|v| v.iter().any(|n| !n.is_finite() || n.abs() > 200000.))
        {
            return Err("Invalid galaxy coordinates".into());
        }
        for n in [w.distance, w.fuel].into_iter().flatten() {
            if !n.is_finite() || !(0. ..=200000.).contains(&n) {
                return Err("Invalid leg distance or supplied fuel estimate".into());
            }
        }
        if w.jumps.is_some_and(|n| n == 0 || n > 100000) {
            return Err("Invalid supplied jump count".into());
        }
    }
    if r.waypoints.iter().skip(1).any(|w| w.fuel.is_some())
        && (r.fuel_basis.trim().is_empty() || timestamp_ms(&r.source_at).is_none())
    {
        return Err("Fuel estimates require a named source/basis and timestamp".into());
    }
    Ok(())
}
pub fn leg_distance(r: &Route, i: usize) -> Option<f64> {
    if i == 0 || i >= r.waypoints.len() {
        return Some(0.);
    }
    let w = &r.waypoints[i];
    if let (Some(a), Some(b)) = (r.waypoints[i - 1].coords, w.coords) {
        return Some(
            a.iter()
                .zip(b)
                .map(|(a, b)| (a - b).powi(2))
                .sum::<f64>()
                .sqrt(),
        );
    }
    w.distance
}
pub fn range_errors(r: &Route) -> Vec<usize> {
    if r.kind != RouteKind::Carrier {
        return vec![];
    }
    let limit = r.range.unwrap_or(500.).min(500.);
    (1..r.waypoints.len())
        .filter(|i| leg_distance(r, *i).is_some_and(|d| d > limit + 0.001))
        .collect()
}
/// Telemetry as stored: null before the first navigation event, which reads as empty.
fn stored_telemetry<'de, D: serde::Deserializer<'de>>(
    d: D,
) -> std::result::Result<NavigationTelemetry, D::Error> {
    Ok(crate::state::lenient(d)?.unwrap_or_default())
}
fn log(n: &mut Navigation, kind: &str, at: &str, detail: NavigationLogDetail) {
    n.history.insert(
        0,
        NavigationLogEntry {
            kind: kind.into(),
            timestamp: at.into(),
            detail,
        },
    );
    n.history.truncate(100);
}
fn notice(
    n: &mut Navigation,
    kind: &str,
    at: &str,
    source: &str,
    title: &str,
    description: &str,
    historical: bool,
) {
    if historical {
        return;
    }
    n.notices.insert(
        0,
        NavigationNotice {
            id: format!("{source}:{kind}"),
            kind: kind.into(),
            timestamp: at.into(),
            title: title.into(),
            description: description.into(),
            verification: None,
        },
    );
    n.notices.truncate(30);
}
/// One change to a commander's navigation, as the front end and Elite Intel send it: `{ action, value }`.
/// A misspelt action or a payload of the wrong shape is refused when the request arrives.
#[derive(Debug, Clone, Serialize, Deserialize, ts_rs::TS)]
#[serde(tag = "action", content = "value", rename_all = "snake_case")]
#[ts(export)]
pub enum NavigationAction {
    Settings(Settings),
    Save(Route),
    /// Make a saved route the active one (route ID).
    Activate(String),
    /// Follow a route, starting a finished one over (route ID).
    Track(String),
    Pause,
    Cancel,
    Rename {
        id: String,
        name: String,
    },
    /// Route ID.
    Delete(String),
    Duplicate {
        id: String,
        new_id: String,
    },
    Reverse {
        id: String,
        new_id: String,
    },
    /// Mark the next waypoint reached by hand.
    Confirm,
    Previous,
    /// Waypoint index to continue from.
    SetNext(usize),
    DismissWarning,
}

/// Applies a typed navigation request.
pub fn apply_action(c: &mut Commander, request: &NavigationAction, at: &str) -> Result<()> {
    // WHY: the dispatcher below predates the typed request; converting back to its `{ action, value }` form keeps
    // its behaviour exactly while the boundary is typed.
    let parts = serde_json::to_value(request).map_err(|e| e.to_string())?;
    let name = parts["action"]
        .as_str()
        .ok_or("Navigation action missing")?;
    action(c, name, parts["value"].clone(), at)
}

pub fn action(c: &mut Commander, action: &str, value: Value, at: &str) -> Result<()> {
    let n = &mut c.navigation;
    match action {
        "settings" => {
            let s: Settings =
                serde_json::from_value(value).map_err(|_| "Invalid navigation settings")?;
            validate_settings(&s)?;
            n.settings = s;
        }
        "save" => {
            let mut r: Route = serde_json::from_value(value).map_err(|_| "Invalid route JSON")?;
            validate_route(&r)?;
            if n.routes.len() >= 20 && !n.routes.iter().any(|x| x.id == r.id) {
                return Err("Keep at most 20 saved routes; export or delete an older route".into());
            }
            if n.routes
                .iter()
                .filter(|x| x.id != r.id)
                .map(|x| x.waypoints.len())
                .sum::<usize>()
                + r.waypoints.len()
                > 10000
            {
                return Err(
                    "Keep at most 10,000 waypoints across saved routes; export older plans first"
                        .into(),
                );
            }
            if n.active.as_deref() == Some(&r.id) {
                return Err("Pause the active route before replacing it".into());
            }
            r.next = 1;
            r.completed.clear();
            r.activated = String::new();
            r.status = RouteStatus::Draft;
            r.observed_jumps = 0;
            n.routes.retain(|x| x.id != r.id);
            n.routes.insert(0, r);
            log(n, "saved", at, NavigationLogDetail::default());
            notice(
                n,
                "calculated",
                at,
                at,
                "Route plan saved",
                "Review and activate it when ready",
                false,
            );
        }
        "activate" | "track" => {
            let id = value.as_str().ok_or("Route ID required")?;
            let r = n
                .routes
                .iter_mut()
                .find(|r| r.id == id)
                .ok_or("Route not found")?;
            if !range_errors(r).is_empty() {
                return Err(
                    "A carrier leg exceeds its configured range. Correct the plan first".into(),
                );
            }
            // Track is the explicit action on the displayed imported itinerary.
            // Existing activate callers retain their separate review requirement.
            if !r.reviewed && action != "track" {
                return Err("Review the imported plan's range, fuel, permits and escape feasibility before activating it".into());
            }
            if r.kind == RouteKind::Carrier {
                let owned = crate::carrier::owned(&c.carrier);
                if let (Some(expected), Some(observed)) = (&r.carrier_id, owned) {
                    if expected != &observed.id {
                        return Err("This plan belongs to another carrier".into());
                    }
                }
                if r.carrier_id.is_none() {
                    r.carrier_id = owned.map(|x| x.id.clone());
                }
            } else {
                if let Some(id) = &r.ship_id {
                    if Some(id) != c.current_ship.as_ref() {
                        return Err(
                            "Switch to the plan's ship or duplicate it for the current ship".into(),
                        );
                    }
                }
                r.ship_id = c.current_ship.clone();
            }
            // A saved route is used again and again: tracking a finished one starts it over, as save does.
            if r.next >= r.waypoints.len() {
                r.next = 1;
                r.completed.clear();
                r.observed_jumps = 0;
            }
            r.reviewed = true;
            r.activated = at.into();
            // validate_route keeps at least two waypoints, so after the restart above the route has a next stop.
            r.status = RouteStatus::Active;
            // The route tracked before this one is paused, keeping its progress, so only one reads "active".
            if let Some(old) = n.active.clone().filter(|old| old != id) {
                if let Some(o) = n.routes.iter_mut().find(|r| {
                    r.id == old
                        && (r.status == RouteStatus::Active || r.status == RouteStatus::Scheduled)
                }) {
                    o.status = RouteStatus::Paused;
                    log(
                        n,
                        "pause",
                        at,
                        NavigationLogDetail {
                            id: Some(old),
                            ..Default::default()
                        },
                    );
                }
            }
            n.active = Some(id.into());
            log(
                n,
                "resumed",
                at,
                NavigationLogDetail {
                    id: Some(id.into()),
                    ..Default::default()
                },
            );
            notice(
                n,
                "waypoint",
                at,
                at,
                "Route guidance ready",
                "Copy the next waypoint when ready",
                false,
            );
            if let Some(event) = n.notices.first_mut() {
                event.verification = Some("unknown".into());
            }
        }
        "pause" | "cancel" => {
            if let Some(r) = n
                .active
                .as_ref()
                .and_then(|id| n.routes.iter_mut().find(|r| &r.id == id))
            {
                r.status = if action == "pause" {
                    RouteStatus::Paused
                } else {
                    RouteStatus::Cancelled
                };
            }
            n.active = None;
            log(n, action, at, NavigationLogDetail::default());
        }
        "rename" => {
            let id = text(&value, "id");
            let name = text(&value, "name");
            if !clean(&name, 120) {
                return Err("Enter a route name up to 120 characters".into());
            }
            n.routes
                .iter_mut()
                .find(|r| r.id == id)
                .ok_or("Route not found")?
                .name = name;
        }
        "delete" => {
            let id = value.as_str().ok_or("Route ID required")?;
            if n.active.as_deref() == Some(id) {
                return Err("Cancel or pause this route first".into());
            }
            n.routes.retain(|r| r.id != id);
        }
        "duplicate" | "reverse" => {
            let id = text(&value, "id");
            let new_id = text(&value, "new_id");
            let mut r = n
                .routes
                .iter()
                .find(|r| r.id == id)
                .ok_or("Route not found")?
                .clone();
            if action == "reverse" {
                if r.kind != RouteKind::Carrier && r.granularity != Granularity::Jumps {
                    return Err(
                        "Sparse neutron waypoints cannot be safely reversed. Replot externally"
                            .into(),
                    );
                }
                r.waypoints.reverse();
                for w in &mut r.waypoints {
                    w.fuel = None;
                    w.distance = None;
                    w.jumps = None;
                    w.refuel = false;
                    w.neutron = false;
                }
                r.fuel_basis = String::new();
            }
            r.id = new_id;
            // A reviewed copy can be rebound to the current vehicle at activation.
            // Never retain a hidden ownership constraint from the original plan.
            r.ship_id = None;
            r.carrier_id = None;
            r.name = format!(
                "{} {}",
                r.name.chars().take(105).collect::<String>(),
                if action == "reverse" {
                    "(reverse)"
                } else {
                    "(copy)"
                }
            );
            r.reviewed = false;
            return self::action(
                c,
                "save",
                serde_json::to_value(r).map_err(|e| e.to_string())?,
                at,
            );
        }
        "confirm" | "previous" | "set_next" => {
            let r = n
                .active
                .as_ref()
                .and_then(|id| n.routes.iter_mut().find(|r| &r.id == id))
                .ok_or("Activate a route first")?;
            if action == "confirm" {
                if r.next < r.waypoints.len() {
                    r.completed.push(Completion {
                        index: r.next,
                        method: CompletionMethod::Manual,
                        at: at.into(),
                        source: "User confirmation".into(),
                    });
                    r.next += 1;
                }
            } else {
                let i = if action == "previous" {
                    r.next.saturating_sub(1).max(1)
                } else {
                    value.as_u64().ok_or("Waypoint index required")? as usize
                };
                if i == 0 || i >= r.waypoints.len() {
                    return Err("Waypoint index is outside the route".into());
                }
                r.next = i;
                r.completed.retain(|x| x.index < i);
            }
            r.status = if r.next >= r.waypoints.len() {
                RouteStatus::Completed
            } else {
                RouteStatus::Active
            };
            let completed = r.status == RouteStatus::Completed;
            log(
                n,
                "manual correction",
                at,
                NavigationLogDetail {
                    action: Some(action.into()),
                    ..Default::default()
                },
            );
            if completed && action == "confirm" {
                notice(
                    n,
                    "completed",
                    at,
                    at,
                    "Route manually completed",
                    "All remaining progress has been manually confirmed",
                    false,
                );
                if let Some(event) = n.notices.first_mut() {
                    event.verification = Some("unknown".into());
                }
            }
        }
        "dismiss_warning" => {
            n.telemetry.warning = None;
        }
        _ => return Err("Unknown navigation action".into()),
    }
    Ok(())
}
fn matches(w: &Waypoint, v: &Value) -> bool {
    if let (Some(a), Some(b)) = (&w.address, id(v, "SystemAddress")) {
        return a == &b;
    }
    w.system
        .eq_ignore_ascii_case(v["StarSystem"].as_str().unwrap_or_default())
}
fn fsd(s: &str) -> bool {
    let k = s.to_lowercase();
    k == "frameshiftdrive" || k.contains("hyperdrive") || k.contains("frameshiftdrive")
}
pub fn seed(previous: &GalaxyState, next: &mut GalaxyState) {
    for (id, c) in &previous.commanders {
        next.commanders
            .entry(id.clone())
            .or_insert_with(|| Commander::new(id.clone(), c.name.clone(), c.mode))
            .navigation = c.navigation.clone();
    }
}
pub fn apply(c: &mut Commander, v: &Value, source: &str, historical: bool) {
    let e = v["event"].as_str().unwrap_or_default();
    if ![
        "LoadGame",
        "Loadout",
        "Location",
        "FSDJump",
        "FSDTarget",
        "JetConeBoost",
        "JetConeDamage",
        "AfmuRepairs",
        "Repair",
        "RepairAll",
        "RebootRepair",
        "ShipyardSwap",
        "ShipyardNew",
        "CarrierJumpRequest",
        "CarrierJumpCancelled",
        "CarrierJump",
        "CarrierStats",
        "CarrierDepositFuel",
        "Docked",
        "NavRoute",
        "NavRouteClear",
        "FuelScoop",
    ]
    .contains(&e)
    {
        return;
    }
    if v["Taxi"] == true || v["Multicrew"] == true {
        return;
    }
    let at = text(v, "timestamp");
    let Some(time) = timestamp_ms(&at) else {
        return;
    };
    let ship = c.current_ship.clone();
    let owned = crate::carrier::owned(&c.carrier).map(|x| x.id.clone());
    let n = &mut c.navigation;
    if n.seen.iter().any(|s| s == source) {
        return;
    }
    let family = if matches!(
        e,
        "CarrierJumpRequest" | "CarrierJumpCancelled" | "CarrierJump"
    ) {
        "CarrierTravel"
    } else if matches!(
        e,
        "Loadout" | "JetConeDamage" | "AfmuRepairs" | "Repair" | "RepairAll" | "RebootRepair"
    ) {
        "FsdHealth"
    } else {
        e
    };
    let key = if e.starts_with("Carrier") {
        format!(
            "{family}:{}",
            id(v, "CarrierID")
                .or_else(|| id(v, "MarketID"))
                .unwrap_or_default()
        )
    } else {
        format!("{family}:{}", ship.as_deref().unwrap_or_default())
    };
    if n.clocks.get(&key).is_some_and(|old| {
        *old > time || (*old == time && e != "CarrierJumpCancelled" && e != "CarrierJump")
    }) {
        return;
    }
    n.clocks.insert(key, time);
    if n.clocks.len() > 150 {
        if let Some(oldest) = n
            .clocks
            .iter()
            .min_by_key(|(_, t)| **t)
            .map(|(k, _)| k.clone())
        {
            n.clocks.remove(&oldest);
        }
    }
    n.seen.insert(0, source.into());
    n.seen.truncate(256);
    if matches!(e, "LoadGame" | "ShipyardSwap" | "ShipyardNew") {
        n.telemetry.boost = None;
        n.telemetry.fsd = None;
        n.telemetry.warning = None;
    }
    if e == "Loadout" {
        if let Some(m) = v["Modules"].as_array().and_then(|a| {
            a.iter()
                .find(|m| fsd(m["Slot"].as_str().unwrap_or_default()))
        }) {
            if let Some(health) = m["Health"].as_f64().filter(|h| (0. ..=1.).contains(h)) {
                n.telemetry.fsd = Some(FsdReading {
                    health: Some(health),
                    ship: ship.clone(),
                    source: "Loadout".into(),
                    timestamp: at.clone(),
                });
            }
        }
    }
    if e == "FSDTarget" {
        n.telemetry.target = Some(FsdTargetReading {
            system: v["Name"].as_str().map(str::to_owned),
            remaining: v["RemainingJumpsInRoute"].as_u64(),
            timestamp: at.clone(),
        });
    }
    if let Some(value) = v["BoostValue"]
        .as_f64()
        .filter(|x| e == "JetConeBoost" && *x > 1. && *x < 100.)
    {
        n.telemetry.boost = Some(BoostReading {
            value,
            ship: ship.clone(),
            timestamp: at.clone(),
        });
        notice(
            n,
            "boost",
            &at,
            source,
            "Supercharge confirmed",
            "The journal reports a boost; check the next jump and escape range",
            historical,
        );
    }
    if e == "FSDJump" {
        n.telemetry.boost = None;
        n.telemetry.position = Some(PositionReading {
            system: v["StarSystem"].as_str().map(str::to_owned),
            ship: ship.clone(),
            timestamp: at.clone(),
        });
    }
    if e == "JetConeDamage" && fsd(v["Module"].as_str().unwrap_or_default()) {
        n.telemetry.fsd = Some(FsdReading {
            health: None,
            ship: ship.clone(),
            source: "JetConeDamage".into(),
            timestamp: at.clone(),
        });
        n.telemetry.warning = Some(NavigationWarning {
            text: "FSD damage reported · inspect module health before another boost".into(),
            timestamp: at.clone(),
        });
        notice(
            n,
            "fsd",
            &at,
            source,
            "FSD damage reported",
            "Inspect or repair the FSD; exact remaining health was not supplied",
            historical,
        );
    }
    if e == "AfmuRepairs"
        && fsd(v["Module"].as_str().unwrap_or_default())
        && v["Health"]
            .as_f64()
            .is_some_and(|h| (0. ..=1.).contains(&h))
    {
        n.telemetry.fsd = Some(FsdReading {
            health: v["Health"].as_f64(),
            ship: ship.clone(),
            source: "AfmuRepairs".into(),
            timestamp: at.clone(),
        });
        if v["Health"].as_f64().unwrap_or(0.) >= n.settings.fsd_threshold {
            n.telemetry.warning = None;
        }
    }
    if matches!(e, "Repair" | "RepairAll" | "RebootRepair")
        && (e != "Repair"
            || v["Item"] == "all"
            || fsd(v["Item"].as_str().unwrap_or_default())
            || v["Items"]
                .as_array()
                .is_some_and(|a| a.iter().any(|v| v.as_str().is_some_and(fsd))))
    {
        n.telemetry.fsd = Some(FsdReading {
            health: None,
            ship: ship.clone(),
            source: e.into(),
            timestamp: at.clone(),
        });
    }
    if e == "NavRouteClear" {
        n.telemetry.game_route = Some(GameRouteReading {
            state: "cleared".into(),
            count: None,
            timestamp: at.clone(),
        });
    }
    if matches!(e, "Loadout" | "AfmuRepairs")
        && n.telemetry
            .fsd
            .as_ref()
            .and_then(|f| f.health)
            .is_some_and(|h| h < n.settings.fsd_threshold)
    {
        n.telemetry.warning = Some(NavigationWarning {
            text: "Recorded FSD health is below your warning threshold".into(),
            timestamp: at.clone(),
        });
        notice(
            n,
            "fsd",
            &at,
            source,
            "FSD health warning",
            "Inspect the FSD before using another boost",
            historical,
        );
    }
    if e == "NavRoute" && v["Route"].is_array() {
        n.telemetry.game_route = Some(GameRouteReading {
            state: "observed".into(),
            count: v["Route"].as_array().map(Vec::len),
            timestamp: at.clone(),
        });
    }
    if matches!(e, "CarrierStats" | "CarrierDepositFuel")
        && owned.is_some()
        && id(v, "CarrierID") == owned
    {
        n.telemetry.carrier_fuel = Some(CarrierFuelReading {
            tank: v[if e == "CarrierStats" {
                "FuelLevel"
            } else {
                "Total"
            }]
            .as_u64(),
            carrier: owned.clone(),
            timestamp: at.clone(),
        });
    }
    let Some(index) = n
        .active
        .as_ref()
        .and_then(|id| n.routes.iter().position(|r| &r.id == id))
    else {
        return;
    };
    if timestamp_ms(&n.routes[index].activated).is_none_or(|floor| time < floor) {
        return;
    }
    if n.routes[index].kind != RouteKind::Carrier && ship != n.routes[index].ship_id {
        return;
    }
    let carrier = n.routes[index].kind == RouteKind::Carrier;
    if carrier
        && matches!(e, "CarrierJumpRequest" | "CarrierJumpCancelled")
        && n.routes[index].status == RouteStatus::Completed
    {
        return;
    }
    if e.starts_with("Carrier") && carrier {
        let event_id = id(v, "CarrierID").or_else(|| id(v, "MarketID"));
        if event_id.is_none() || event_id != n.routes[index].carrier_id || event_id != owned {
            return;
        }
        if e == "CarrierJumpRequest" {
            let r = &mut n.routes[index];
            r.status = RouteStatus::Scheduled;
            if r.waypoints.get(r.next).is_some_and(|w| {
                !w.system
                    .eq_ignore_ascii_case(v["SystemName"].as_str().unwrap_or_default())
            }) {
                n.telemetry.warning = Some(NavigationWarning {
                    text: "Scheduled carrier destination differs from the next waypoint. Review the route."
                        .into(),
                    timestamp: at.clone(),
                });
            }
            n.telemetry.schedule = Some(CarrierScheduleReading {
                destination: v["SystemName"].as_str().map(str::to_owned),
                departure: v["DepartureTime"].as_str().map(str::to_owned),
                carrier: event_id.clone(),
                timestamp: at.clone(),
            });
            notice(
                n,
                "scheduled",
                &at,
                source,
                "Carrier jump scheduled",
                "Completion awaits a matching arrival observation",
                historical,
            );
            return;
        }
        if e == "CarrierJumpCancelled" {
            n.routes[index].status = RouteStatus::Active;
            n.telemetry.schedule = None;
            return;
        }
    }
    let arrival = if carrier {
        n.routes[index].carrier_id.is_some()
            && matches!(e, "CarrierJump" | "Location" | "Docked")
            && id(v, "MarketID").or_else(|| id(v, "CarrierID")) == n.routes[index].carrier_id
            && n.routes[index].carrier_id == owned
    } else {
        e == "FSDJump"
    };
    if !arrival {
        return;
    }
    if v["StarSystem"].as_str().is_none_or(|s| s.is_empty()) && id(v, "SystemAddress").is_none() {
        return;
    }
    let position_key = format!("RouteArrival:{}", n.routes[index].id);
    if n.clocks
        .get(&position_key)
        .is_some_and(|previous| *previous >= time)
    {
        return;
    }
    n.clocks.insert(position_key, time);
    let r = &mut n.routes[index];
    if r.status == RouteStatus::Cancelled || r.status == RouteStatus::Paused {
        return;
    }
    if r.status == RouteStatus::Completed
        && !r
            .completed
            .iter()
            .any(|d| d.method == CompletionMethod::Manual && matches(&r.waypoints[d.index], v))
    {
        return;
    }
    if !carrier {
        r.observed_jumps = r.observed_jumps.saturating_add(1);
    }
    let mut event_notice = None;
    if r.next < r.waypoints.len() && matches(&r.waypoints[r.next], v) {
        let i = r.next;
        let reached = r.waypoints[i].system.clone();
        let refuel = r.waypoints[i].refuel;
        r.completed.push(Completion {
            index: i,
            method: CompletionMethod::Confirmed,
            at: at.clone(),
            source: source.into(),
        });
        r.next += 1;
        r.status = if r.next >= r.waypoints.len() {
            RouteStatus::Completed
        } else {
            RouteStatus::Active
        };
        event_notice = Some((
            if r.status == RouteStatus::Completed {
                "completed"
            } else if refuel {
                "refuel"
            } else if carrier {
                "arrival"
            } else {
                "waypoint"
            },
            format!("Arrived at {reached}"),
        ));
        if carrier {
            n.telemetry.schedule = None;
        }
    } else if let Some(done) = r
        .completed
        .iter_mut()
        .rev()
        .find(|d| matches(&r.waypoints[d.index], v))
    {
        if done.method != CompletionMethod::Confirmed {
            done.method = CompletionMethod::Confirmed;
            done.source = source.into();
            done.at = at.clone();
        }
    } else if !carrier && r.granularity == Granularity::Waypoints {
        r.status = RouteStatus::Active;
    } else if r.waypoints.first().is_none_or(|w| !matches(w, v)) {
        r.status = RouteStatus::Deviated;
        event_notice = Some((
            "deviated",
            format!(
                "Observed {} · review the next waypoint",
                text(v, "StarSystem")
            ),
        ));
    }
    log(
        n,
        "arrival observation",
        &at,
        NavigationLogDetail {
            system: v["StarSystem"].as_str().map(str::to_owned),
            carrier: Some(carrier),
            source: Some(source.into()),
            ..Default::default()
        },
    );
    if let Some((kind, description)) = event_notice {
        notice(
            n,
            kind,
            &at,
            source,
            "Navigation update",
            &description,
            historical,
        );
    }
}
