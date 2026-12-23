use crate::error::{AppError, ErrorCode};
use crate::flight_recorder::{
    trace::{self, Fact, Helper, Link},
    Context, Recorder,
};
use crate::{
    db::{Database, Result},
    hud_notifications::{Announcement, Preferences},
    hud_telemetry::{now_ms, Poll, Production, View, HISTORY_PREF},
    tactical_hud::{decision, Decision, Game, Presentation, Telemetry, PROTOCOL},
    tactical_hud_vr::{Status as VrStatus, Target},
};
use serde::Serialize;
use serde_json::Value;
use std::{
    collections::VecDeque,
    io::{BufRead, BufReader, Read, Write},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{
        mpsc::{self, Receiver, SyncSender},
        Arc, Condvar, Mutex,
    },
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};
use tauri::{Emitter, Manager, State};

#[derive(Clone, Serialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct HudStatus {
    pub process: &'static str,
    pub backend: String,
    pub connection: &'static str,
    pub game_detected: bool,
    pub focused: bool,
    pub minimized: bool,
    pub visible: bool,
    pub reason: String,
    pub gui_focus: Option<u8>,
    pub telemetry_status: &'static str,
    pub frame_ms: f64,
    pub fps: u32,
    pub memory_mib: u32,
    pub ack: String,
    pub ack_ms: Option<f64>,
    pub error: Option<String>,
    pub emergency: bool,
    pub hotkey_ready: bool,
    pub test: bool,
    pub configuration: bool,
    #[ts(type = "number")]
    pub production_revision: u64,
    pub vr: VrStatus,
}
impl Default for HudStatus {
    fn default() -> Self {
        Self {
            process: "Stopped",
            backend: "Pending".into(),
            connection: "Disconnected",
            game_detected: false,
            focused: false,
            minimized: false,
            visible: false,
            reason: "Runtime stopped".into(),
            gui_focus: None,
            telemetry_status: "Status unavailable",
            frame_ms: 0.0,
            fps: 0,
            memory_mib: 0,
            ack: "None".into(),
            ack_ms: None,
            error: None,
            emergency: false,
            hotkey_ready: false,
            test: false,
            configuration: false,
            production_revision: 0,
            vr: VrStatus::default(),
        }
    }
}

#[derive(Clone, Copy)]
enum Run {
    Game,
    Test,
}
impl Run {
    fn test(self) -> bool {
        matches!(self, Self::Test)
    }
}

#[derive(Clone, Copy, Debug, Serialize)]
struct ConfigurationSummary {
    enabled: bool,
    target: Target,
}

impl From<&Presentation> for ConfigurationSummary {
    fn from(frame: &Presentation) -> Self {
        Self {
            enabled: frame.enabled,
            target: frame.target(),
        }
    }
}

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
struct Synchronisation {
    requested: Option<ConfigurationSummary>,
    last_attempt_at: Option<i64>,
    last_success_at: Option<i64>,
    last_error: Option<DiagnosticFailure>,
    validation: ValidationStatus,
}

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
enum ValidationStatus {
    #[default]
    NotAttempted,
    Accepted,
    Rejected,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct DiagnosticFailure {
    subsystem: &'static str,
    message: String,
    at: i64,
}

#[derive(Default)]
struct Inner {
    mirror_window: usize,
    mirror_command: u32,
    mirror_show: bool,
    mirror_replay: bool,
    desired: Option<Run>,
    configuration_started_renderer: bool,
    configuration_deadline: Option<Instant>,
    epoch: u64,
    frame: Option<Presentation>,
    frame_revision: u64,
    telemetry: Telemetry,
    game: Game,
    status: HudStatus,
    retries: u8,
    production: Production,
    minimum_notice_revision: u64,
    observation: Option<Link>,
    synchronisation: Synchronisation,
    last_renderer_error: Option<DiagnosticFailure>,
}
impl Inner {
    fn expire_configuration(&mut self) {
        if !self
            .configuration_deadline
            .is_some_and(|at| Instant::now() >= at)
        {
            return;
        }
        self.configuration_deadline = None;
        if let Some(frame) = &mut self.frame {
            frame.configuration = false;
            if self.configuration_started_renderer {
                self.desired = None;
                self.status = HudStatus {
                    emergency: self.status.emergency,
                    ..HudStatus::default()
                };
            }
        }
        self.configuration_started_renderer = false;
        self.frame_revision = self.frame_revision.wrapping_add(1);
    }

    fn status(&self) -> HudStatus {
        HudStatus {
            production_revision: self.production.revision(),
            test: self.status.test || self.frame.as_ref().is_some_and(|f| f.configuration),
            configuration: self.frame.as_ref().is_some_and(|f| f.configuration),
            ..self.status.clone()
        }
    }
    fn clear_notices(&mut self) {
        self.production.clear_active();
        self.minimum_notice_revision = self.production.revision();
        self.frame_revision = self.frame_revision.wrapping_add(1);
    }

    fn eligible_for_notices(&self) -> bool {
        !self.configuration_started_renderer
            && self.desired.is_some_and(|mode| !mode.test())
            && self.frame.as_ref().is_some_and(|f| {
                let desktop = decision(
                    f.enabled,
                    self.status.emergency,
                    f.mode == "disabled",
                    f.visibility,
                    self.telemetry,
                    self.game,
                ) == Decision::Eligible;
                let vr = self.status.vr.game_scene
                    && self.status.vr.tracking
                    && !self.status.vr.dashboard
                    && self.vr_decision(f) == Decision::Eligible;
                match f.target() {
                    Target::Desktop => desktop,
                    Target::Headset => vr,
                    Target::Automatic => {
                        if self.status.vr.game_scene {
                            vr
                        } else {
                            desktop
                        }
                    }
                    Target::Both => desktop || vr,
                    Target::Disabled => false,
                }
            })
    }

    fn vr_decision(&self, frame: &Presentation) -> Decision {
        // Odyssey exterior on-foot play can switch to a flat virtual screen while retaining the same scene PID.
        let allowed = decision(
            frame.enabled,
            self.status.emergency,
            frame.mode == "disabled" || frame.target() == Target::Disabled,
            frame.visibility,
            self.telemetry,
            Game {
                focused: true,
                ..self.game
            },
        );
        if allowed == Decision::Eligible && self.telemetry.surface {
            Decision::UnsupportedContext
        } else {
            allowed
        }
    }
}
#[derive(Default)]
struct Shared {
    state: Mutex<Inner>,
    wake: Condvar,
    closing: std::sync::atomic::AtomicBool,
}
pub struct HudRuntime {
    shared: Arc<Shared>,
    worker: Mutex<Option<JoinHandle<()>>>,
}
impl HudRuntime {
    fn with<T>(&self, f: impl FnOnce(&mut Inner) -> T) -> Result<T> {
        let mut state = self
            .shared
            .state
            .lock()
            .map_err(|_| "Tactical HUD state unavailable")?;
        let result = f(&mut state);
        self.shared.wake.notify_one();
        Ok(result)
    }
    pub fn source_lifecycle(
        &self,
        app: &tauri::AppHandle,
        lifecycle: crate::hud_telemetry::Lifecycle,
    ) {
        if let Ok(view) = self.with(|state| {
            state.telemetry = Telemetry::default();
            state.status.gui_focus = None;
            state.status.telemetry_status = "Status unavailable";
            state.production.lifecycle(lifecycle);
            state.clear_notices();
            state.production.latest(now_ms())
        }) {
            emit(app, view);
        }
    }

    pub fn maintain_adaptive(&self, db: &Database) -> Option<(View, Vec<Announcement>)> {
        self.with(|state| {
            let now = now_ms();
            let eligible = state.eligible_for_notices();
            if !state.production.maintain_adaptive(now, eligible) {
                return None;
            }
            persist_activity_history(db, &mut state.production);
            persist_history(db, &state.production);
            Some((
                state.production.latest(now),
                std::mem::take(&mut state.production.engine.speech),
            ))
        })
        .ok()
        .flatten()
    }

    pub fn observe(&self, poll: Poll) -> Option<(View, Vec<Announcement>)> {
        self.with(|state| {
            let parsed = poll.status.map_or_else(Telemetry::default, |v| {
                Telemetry::from_status(v, poll.session_ms)
            });
            state.mirror_replay = poll.historical;
            state.telemetry = parsed;
            state.status.gui_focus = parsed.gui_focus;
            state.status.telemetry_status = telemetry_label(parsed);
            let eligible = state.eligible_for_notices();
            let before = state.production.revision();
            let failed = state.production.advance(poll, eligible, now_ms()).is_err();
            if failed {
                state
                    .production
                    .lifecycle(crate::hud_telemetry::Lifecycle::Degraded);
                state.telemetry = Telemetry::default();
                state.status.gui_focus = None;
                state.status.telemetry_status = "Status unavailable";
                state.clear_notices();
            }
            let stamp = poll
                .status
                .filter(|_| trace::enabled())
                .and_then(|v| v["timestamp"].as_str())
                .and_then(crate::journal_fields::timestamp_ms);
            state.observation = trace::event(
                Fact::Production {
                    historical: poll.historical,
                    status_present: poll.status.is_some(),
                    status_before_session: stamp.is_some_and(|s| s < poll.session_ms),
                    valid: parsed.gui_focus.is_some(),
                    eligible,
                    failed,
                    changed: before != state.production.revision(),
                    activity: state.production.adaptive.view.activity,
                    reason: state.production.adaptive.view.reason,
                },
                Context {
                    revision: Some(state.production.revision()),
                    source_utc_ms: stamp,
                    ..Default::default()
                },
            );
            persist_activity_history(poll.db, &mut state.production);
            if before == state.production.revision() {
                return None;
            }
            persist_history(poll.db, &state.production);
            Some((
                state.production.latest(now_ms()),
                std::mem::take(&mut state.production.engine.speech),
            ))
        })
        .ok()
        .flatten()
    }
}

pub(crate) fn emit(app: &tauri::AppHandle, view: View) {
    if let Err(error) = app.emit_to("main", "tactical-hud-production", view) {
        tracing::warn!(%error, "Could not send the Tactical HUD view to the main window");
    }
}

/// Reads one stored setting; a missing value is the default, an unreadable one is logged and then defaulted.
fn stored<T: Default + serde::de::DeserializeOwned>(value: &Value, name: &str) -> T {
    if value.is_null() {
        return T::default();
    }
    serde_json::from_value(value.clone()).unwrap_or_else(|error| {
        tracing::warn!(setting = name, %error, "Stored Tactical HUD setting is unreadable; using the default");
        T::default()
    })
}

fn read_preferences(raw: &Value) -> Preferences {
    let mut prefs: Preferences = stored(&raw["notifications"], "notifications");
    prefs.enabled = raw["enabled"].as_bool().unwrap_or_default();
    prefs.mine_threshold = raw["mineThreshold"].as_f64().unwrap_or(30.).clamp(0., 100.);
    prefs.priorities = stored(&raw["priorities"], "priorities");
    prefs
}

fn read_adaptive(production: &mut Production, raw: &Value) {
    production.adaptive_preferences(
        stored(&raw["mode"], "mode"),
        stored(&raw["adaptive"], "adaptive"),
        now_ms(),
    );
}

fn persist_activity_history(db: &Database, production: &mut Production) {
    let hud = &mut production.adaptive;
    if !hud.history_dirty {
        return;
    }
    let saved = serde_json::to_value(&hud.history)
        .map_err(|error| error.to_string())
        .and_then(|value| db.set_pref(crate::hud_adaptive::HISTORY_PREF, &value));
    match saved {
        Ok(()) => hud.history_dirty = false,
        Err(error) => tracing::warn!(%error, "Could not save Tactical HUD activity history"),
    }
}

fn persist_history(db: &Database, production: &Production) {
    if !production.prefs.persist {
        return;
    }
    // The active delivery queue is always ephemeral.
    let data = match serde_json::to_value(&production.engine.history) {
        Ok(data) => data,
        Err(error) => {
            tracing::error!(%error, "Could not encode Tactical HUD notification history");
            return;
        }
    };
    let saved = db.get_pref(HISTORY_PREF).unwrap_or_else(|error| {
        tracing::warn!(%error, "Could not read saved Tactical HUD notification history");
        None
    });
    if saved.as_ref() != Some(&data) {
        if let Err(error) = db.set_pref(HISTORY_PREF, &data) {
            tracing::error!(%error, "Could not save Tactical HUD notification history");
        }
    }
}

pub fn update_preferences(app: &tauri::AppHandle, db: &Database, raw: &Value) {
    if raw["enabled"] != true || raw["notifications"]["voice"] != true {
        crate::voice::cancel_hud(app, None);
    }
    if let Ok(view) = app.state::<HudRuntime>().with(|state| {
        let prefs = read_preferences(raw);
        if !prefs.persist && state.production.prefs.persist {
            if let Err(error) = db.set_pref(HISTORY_PREF, &Value::Null) {
                tracing::error!(%error, "Could not clear Tactical HUD notification history");
            }
        }
        state.production.preferences(prefs, now_ms());
        read_adaptive(&mut state.production, raw);
        if !state.production.prefs.enabled {
            state.clear_notices();
        }
        persist_history(db, &state.production);
        state.production.latest(now_ms())
    }) {
        emit(app, view);
    }
}

// The protocol loop is also exercised with in-memory channels and no child process.
struct Running<C = Child> {
    child: C,
    tx: SyncSender<String>,
    rx: Receiver<String>,
    created: Instant,
    last_message: Instant,
    last_sent: Instant,
    last_scene: Option<u64>,
    last_gate: (bool, bool, i64, u8, u32, i64),
    pending: VecDeque<(u64, Instant, Option<Link>)>,
    last_sample: Option<Instant>,
    reported: Option<Fact>,
    emergency_sent: bool,
    id: u64,
    ready: bool,
}

/// A spawned HUD process with the pipe that writes to it and the pipe that reads from it.
type HudChannel = (Child, Box<dyn Write + Send>, Box<dyn Read + Send>);
fn channel(program: &mut Command) -> std::io::Result<HudChannel> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        use windows_sys::Win32::System::Threading::CREATE_NO_WINDOW;
        let mut child = program
            .creation_flags(CREATE_NO_WINDOW)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()?;
        let writer = child.stdin.take().expect("piped HUD stdin");
        let reader = child.stdout.take().expect("piped HUD stdout");
        Ok((child, Box::new(writer), Box::new(reader)))
    }
    #[cfg(target_os = "linux")]
    {
        use std::{os::fd::OwnedFd, os::unix::net::UnixStream};
        let (parent, child) = UnixStream::pair()?;
        let child_in: OwnedFd = child.try_clone()?.into();
        let child_out: OwnedFd = child.into();
        let reader = parent.try_clone()?;
        let process = program
            .stdin(Stdio::from(child_in))
            .stdout(Stdio::from(child_out))
            .spawn()?;
        Ok((process, Box::new(parent), Box::new(reader)))
    }
    #[cfg(not(any(windows, target_os = "linux")))]
    {
        let _ = program;
        Err(std::io::Error::new(
            std::io::ErrorKind::Unsupported,
            "Unsupported desktop",
        ))
    }
}

#[cfg(test)]
pub(crate) mod recorder_tests;

impl Running {
    fn open(path: &Path) -> Result<Self> {
        let (child, mut writer, reader) = channel(Command::new(path).arg("--managed").stderr(Stdio::null()))
            .map_err(|_| "Could not start the Tactical HUD runtime. Check the bundled binary and platform dependencies.")?;
        let (tx, out) = mpsc::sync_channel::<String>(2);
        let (incoming, rx) = mpsc::sync_channel(64);
        thread::spawn(move || {
            while let Ok(record) = out.recv() {
                if writer
                    .write_all(record.as_bytes())
                    .and_then(|()| writer.flush())
                    .is_err()
                {
                    break;
                }
            }
        });
        thread::spawn(move || {
            let mut watcher = BufReader::new(reader);
            loop {
                let mut bytes = Vec::new();
                let got = Read::by_ref(&mut watcher)
                    .take(513)
                    .read_until(b'\n', &mut bytes);
                if !got.is_ok_and(|n| (1..=512).contains(&n)) || bytes.pop() != Some(b'\n') {
                    break;
                }
                let Ok(mut line) = String::from_utf8(bytes) else {
                    break;
                };
                if line.ends_with('\r') {
                    line.pop();
                }
                if incoming.send(line).is_err() {
                    break;
                }
            }
        });
        let now = Instant::now();
        Ok(Self {
            child,
            tx,
            rx,
            created: now,
            last_message: now,
            last_sent: now,
            last_scene: None,
            last_gate: (false, false, 0, 0, 0, 0),
            pending: VecDeque::new(),
            last_sample: None,
            reported: None,
            emergency_sent: false,
            id: 0,
            ready: false,
        })
    }
    fn stop(mut self) {
        let _ = self
            .tx
            .try_send(format!("HUD\t{PROTOCOL}\t{}\tStop\n", self.id + 1));
        let deadline = Instant::now() + Duration::from_millis(250);
        while Instant::now() < deadline {
            if self.child.try_wait().ok().flatten().is_some() {
                return;
            }
            thread::sleep(Duration::from_millis(10));
        }
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
    fn read(&mut self, state: &mut Inner) -> Result<()> {
        self.read_messages(state)?;
        if self
            .child
            .try_wait()
            .map_err(|_| "Could not monitor Tactical HUD renderer")?
            .is_some()
        {
            return Err("Renderer exited unexpectedly".into());
        }
        Ok(())
    }
}
impl<C> Running<C> {
    fn read_messages(&mut self, state: &mut Inner) -> Result<()> {
        loop {
            let line = match self.rx.try_recv() {
                Ok(line) => line,
                Err(mpsc::TryRecvError::Empty) => break,
                Err(mpsc::TryRecvError::Disconnected) => {
                    return Err("Renderer IPC disconnected".into())
                }
            };
            let fields: Vec<_> = line.split('\t').collect();
            if fields.get(1) != Some(&PROTOCOL) {
                return Err("Incompatible renderer IPC version".into());
            }
            self.last_message = Instant::now();
            match fields.as_slice() {
                ["READY", _, backend]
                    if ["D3D11/DirectComposition", "OpenGL/GLX/X11"].contains(backend)
                        && !self.ready =>
                {
                    trace::record(Fact::Helper(Helper::Ready));
                    self.ready = true;
                    state.status.process = "Running";
                    state.status.connection = "Connected";
                    state.status.backend = (*backend).into();
                }
                ["ERROR", _, message]
                    if message.len() <= 160 && !message.chars().any(char::is_control) =>
                {
                    trace::record(Fact::Helper(Helper::Error));
                    return Err((*message).into());
                }
                ["EMERGENCY", _] if self.ready => {
                    // WHY: Reassert the latch if the helper reported its hotkey while a resume was in flight.
                    trace::record(Fact::Helper(Helper::Emergency));
                    self.emergency_sent = false;
                    state.clear_notices();
                    state.status.emergency = true;
                    state.status.visible = false;
                    state.status.vr.visible = false;
                    state.status.reason = "Emergency hide is active".into();
                }
                ["VRSTATUS", _, rest @ ..] if self.ready => {
                    let mut status = VrStatus::parse(rest).ok_or("Invalid VR renderer status")?;
                    status.visible &= !state.status.emergency;
                    if trace::enabled() && status.observation() != state.status.vr.observation() {
                        trace::record(status.observation());
                    }
                    state.status.vr = status;
                }
                ["ACK", _, id, response] if self.ready => {
                    let parsed = id.parse::<u64>().ok();
                    let pending = self.pending.pop_front();
                    let expected = pending.map(|p| p.0);
                    trace::parent(pending.and_then(|p| p.2));
                    trace::event(
                        Fact::Ack {
                            expected,
                            received: parsed,
                            ok: expected.is_some() && expected == parsed && *response == "ok",
                            elapsed_us: pending.map(|p| trace::micros(p.1.elapsed())),
                        },
                        Context {
                            request: expected,
                            ..Default::default()
                        },
                    );
                    trace::parent(None);
                    let Some((expected, sent, _)) = pending else {
                        return Err("Unexpected IPC acknowledgement".into());
                    };
                    if parsed != Some(expected) || *response != "ok" {
                        return Err(
                            "Renderer rejected a frame or returned an invalid acknowledgement"
                                .into(),
                        );
                    }
                    state.status.ack = format!("HUD update {id} acknowledged");
                    state.status.ack_ms = Some(sent.elapsed().as_secs_f64() * 1000.0);
                }
                ["STATUS", _, found, focused, minimized, visible, instance, start, ms, fps, memory, reason, key]
                    if self.ready =>
                {
                    let flag = |s: &str| match s {
                        "0" => Ok(false),
                        "1" => Ok(true),
                        _ => Err("Invalid renderer status"),
                    };
                    let _: u64 = instance
                        .parse()
                        .map_err(|_| "Invalid renderer window state")?;
                    state.game = Game {
                        detected: flag(found)?,
                        focused: flag(focused)?,
                        minimized: flag(minimized)?,
                        started_ms: start.parse().map_err(|_| "Invalid renderer game session")?,
                    };
                    state.status.game_detected = state.game.detected;
                    state.status.focused = state.game.focused;
                    state.status.minimized = state.game.minimized;
                    state.status.visible = flag(visible)? && !state.status.emergency;
                    state.status.frame_ms = ms
                        .parse::<f64>()
                        .ok()
                        .filter(|v| v.is_finite() && *v >= 0.0)
                        .ok_or("Invalid frame time")?;
                    state.status.fps = fps.parse().map_err(|_| "Invalid present count")?;
                    state.status.memory_mib =
                        memory.parse().map_err(|_| "Invalid renderer memory")?;
                    state.status.hotkey_ready = flag(key)?;
                    let status = Fact::Status {
                        detected: state.game.detected,
                        focused: state.game.focused,
                        minimized: state.game.minimized,
                        visible: state.status.visible,
                        empty: *reason == "empty-scene",
                        hotkey: state.status.hotkey_ready,
                    };
                    let sample = self
                        .last_sample
                        .is_none_or(|t| t.elapsed() >= Duration::from_secs(5));
                    if sample || self.reported != Some(status) {
                        trace::record(status);
                        self.reported = Some(status);
                    }
                    if sample {
                        self.last_sample = Some(Instant::now());
                        trace::record(Fact::Performance {
                            frame_us: (state.status.frame_ms * 1000.0) as u32,
                            fps: state.status.fps,
                            memory_mib: state.status.memory_mib,
                        });
                    }
                    if *reason == "empty-scene" && state.status.reason == Decision::Eligible.text()
                    {
                        state.status.reason = "No visible cards".into();
                    }
                }
                _ => return Err("Invalid renderer IPC message".into()),
            }
        }
        if (!self.ready && self.created.elapsed() > Duration::from_millis(1450))
            || self.last_message.elapsed() > Duration::from_millis(1400)
            || self
                .pending
                .front()
                .is_some_and(|(_, at, _)| at.elapsed() > Duration::from_millis(900))
        {
            trace::event(
                Fact::Helper(Helper::Watchdog),
                Context {
                    request: self.pending.front().map(|p| p.0),
                    ..Default::default()
                },
            );
            return Err("Renderer heartbeat or frame acknowledgement timed out".into());
        }
        Ok(())
    }

    fn send(&mut self, state: &mut Inner, mode: Run) -> Result<()> {
        if !self.ready {
            return Ok(());
        }
        let emergency = state.status.emergency;
        // WHY: One hide may follow an unacknowledged frame. Showing again always waits.
        if emergency != self.emergency_sent
            && (self.pending.is_empty() || (emergency && self.pending.len() == 1))
        {
            self.enqueue(
                format!(
                    "HUD\t{PROTOCOL}\t{}\tEmergency\t{}\n",
                    self.id + 1,
                    u8::from(emergency)
                ),
                if emergency {
                    Helper::Hide
                } else {
                    Helper::Resume
                },
                None,
            )?;
            self.emergency_sent = emergency;
            self.last_gate = (false, false, 0, 0, 0, 0);
            return Ok(());
        }
        if !self.pending.is_empty() {
            return Ok(());
        }
        let Some(frame) = &state.frame else {
            return Err("Tactical HUD settings are unavailable".into());
        };
        let live = decision(
            frame.enabled,
            state.status.emergency,
            frame.mode == "disabled" || frame.target() == Target::Disabled,
            frame.visibility,
            state.telemetry,
            state.game,
        );
        // Configuration uses a desktop demonstration scene while the live journal and announcement
        // pipeline keep running with the saved preferences.
        let test = mode.test() || frame.configuration;
        let stale_frame = !test
            && (frame.production_session_ms != state.telemetry.session_ms
                || frame.adaptive_revision != state.production.adaptive.view.presentation_revision
                || frame.mode != state.production.adaptive.view.layout.wire());
        let (visible, reason) = if frame.configuration && !emergency {
            (true, Decision::Eligible.to_string())
        } else if live == Decision::Eligible && stale_frame {
            (false, Decision::WaitingForProductionFrame.to_string())
        } else if !mode.test() || !frame.enabled || state.status.emergency {
            (live == Decision::Eligible, live.to_string())
        } else if frame.mode == "disabled" || frame.target() == Target::Disabled {
            (false, Decision::DisplayModeDisabled.to_string())
        } else if frame.fixture_eligible {
            (true, Decision::Eligible.to_string())
        } else {
            (false, frame.fixture_reason.clone())
        };
        let vr_visible = !frame.configuration
            && matches!(
                frame.target(),
                Target::Headset | Target::Automatic | Target::Both
            )
            && if mode.test() {
                visible
            } else {
                !stale_frame && state.vr_decision(frame) == Decision::Eligible
            };
        state.status.reason = reason;
        let started = if test {
            0
        } else {
            state.game.started_ms.max(0)
        };
        let mirror = frame.vr.as_ref().filter(|vr| {
            vr.mirror
                && !test
                && frame.enabled
                && state.mirror_window != 0
                && matches!(
                    vr.target,
                    Target::Automatic | Target::Both | Target::Headset
                )
        });
        let permission = if mirror.is_some()
            && !emergency
            && !state.mirror_replay
            && frame.mode != "disabled"
            && frame.production_session_ms == state.telemetry.session_ms
        {
            crate::tactical_hud::mirror_gate(frame.visibility, state.telemetry, state.game)
        } else {
            0
        };
        let session = state.telemetry.session_ms;
        let gate = (
            visible,
            vr_visible,
            started,
            permission,
            state.mirror_command,
            session,
        );
        let changed = self.last_scene != Some(state.frame_revision);
        if changed
            || gate != self.last_gate
            || self.last_sent.elapsed() >= Duration::from_millis(350)
        {
            let id = self.id + 1;
            let line = if changed {
                frame.encode_target(
                    id,
                    test,
                    visible,
                    started,
                    frame.production_revision >= state.minimum_notice_revision
                        && frame.production_session_ms == state.telemetry.session_ms,
                    vr_visible,
                )?
            } else if !frame.configuration && frame.target() != Target::Desktop {
                format!(
                    "HUD\t{PROTOCOL}\t{}\tVrGate\t{}\t{}\t{started}\n",
                    id,
                    u8::from(visible),
                    u8::from(vr_visible)
                )
            } else {
                format!(
                    "HUD\t{PROTOCOL}\t{}\tGate\t{}\t{started}\n",
                    id,
                    u8::from(visible)
                )
            };
            // Only the native parent can supply the capture target.
            let line = if let Some(vr) = mirror {
                let key = if frame.hotkey == format!("Ctrl+Shift+F{}", vr.mirror_key) {
                    0
                } else {
                    vr.mirror_key
                };
                let prefix = format!("HUD\t{PROTOCOL}\t{id}\t");
                let payload = line.strip_prefix(&prefix).ok_or("Invalid VR envelope")?;
                format!(
                    "{prefix}Mirror\t{}\t{}\t{session}\t{permission}\t{}\t{}\t{key}\t{}\t{}\t{payload}",
                    state.mirror_window,
                    std::process::id(),
                    state.mirror_command,
                    u8::from(state.mirror_show),
                    u8::from(vr.mirror_alongside),
                    vr.mirror_fields()
                )
            } else {
                line
            };
            trace::parent(state.observation);
            let gate_link = trace::event(
                Fact::Gate {
                    enabled: frame.enabled,
                    emergency,
                    disabled: frame.mode == "disabled" || frame.target() == Target::Disabled,
                    policy: frame.visibility,
                    gui: state.telemetry.gui_focus,
                    supported: state.telemetry.player_supported,
                    surface: state.telemetry.surface,
                    srv: state.telemetry.srv,
                    hyperspace: state.telemetry.hyperspace,
                    detected: state.game.detected,
                    focused: state.game.focused,
                    minimized: state.game.minimized,
                    process_known: state.game.started_ms > 0,
                    session_delta_ms: state
                        .telemetry
                        .session_ms
                        .saturating_sub(state.game.started_ms)
                        .clamp(-1001, 0),
                    stale: stale_frame,
                    test,
                    decision: live,
                    visible,
                    vr_permitted: vr_visible,
                    production_revision: frame.production_revision,
                    frame_revision: state.frame_revision,
                },
                Context {
                    revision: Some(state.production.revision()),
                    request: Some(id),
                    ..Default::default()
                },
            );
            trace::parent(None);
            self.enqueue(
                line,
                if changed { Helper::Frame } else { Helper::Gate },
                gate_link,
            )?;
            self.last_scene = Some(state.frame_revision);
            self.last_gate = gate;
        }
        Ok(())
    }

    fn enqueue(&mut self, line: String, kind: Helper, cause: Option<Link>) -> Result<()> {
        let queued = self.tx.try_send(line);
        trace::parent(cause);
        let link = trace::event(
            Fact::Helper(if queued.is_ok() {
                kind
            } else {
                Helper::Blocked
            }),
            Context {
                request: Some(self.id + 1),
                ..Default::default()
            },
        );
        trace::parent(None);
        queued.map_err(|_| "Renderer IPC is blocked")?;
        self.id += 1;
        self.last_sent = Instant::now();
        self.pending.push_back((self.id, self.last_sent, link));
        Ok(())
    }
}

fn supervisor(shared: Arc<Shared>, executable: Option<PathBuf>, app: tauri::AppHandle) {
    let mut process: Option<Running> = None;
    let mut active_epoch = 0;
    let mut launch = 0;
    let mut retry_at = Instant::now();
    loop {
        let Ok(mut state) = shared.state.lock() else {
            break;
        };
        if shared.closing.load(std::sync::atomic::Ordering::Acquire) {
            break;
        }
        state.expire_configuration();
        if state.desired.is_none() || active_epoch != state.epoch {
            active_epoch = state.epoch;
            if let Some(old) = process.take() {
                drop(state);
                old.stop();
                trace::record(Fact::Helper(Helper::Stopped));
                continue;
            }
        }
        if let Some(mode) = state.desired {
            if process.is_none() && Instant::now() >= retry_at {
                launch += 1;
                trace::helper_epoch(launch);
                let opened = executable
                    .as_deref()
                    .ok_or_else(|| {
                        "Tactical HUD runtime binary is missing from this FrameShift build"
                            .to_string()
                    })
                    .and_then(Running::open);
                match opened {
                    Ok(runtime) => {
                        trace::record(Fact::Helper(Helper::Open));
                        state.game = Game::default();
                        state.status = HudStatus {
                            process: "Starting",
                            connection: "Handshaking",
                            reason: "Starting renderer".into(),
                            test: mode.test(),
                            emergency: state.status.emergency,
                            gui_focus: state.telemetry.gui_focus,
                            telemetry_status: telemetry_label(state.telemetry),
                            ..HudStatus::default()
                        };
                        process = Some(runtime);
                    }
                    Err(error) => {
                        trace::record(Fact::Helper(Helper::Failed));
                        state.last_renderer_error = Some(DiagnosticFailure {
                            subsystem: "rendererStartup",
                            message: "Renderer could not start".into(),
                            at: now_ms(),
                        });
                        if state.retries < 2 {
                            state.retries += 1;
                            state.status.process = "Recovering";
                            retry_at = Instant::now()
                                + Duration::from_millis(400 * u64::from(state.retries));
                        } else {
                            state.desired = None;
                            state.status.process = "Unavailable";
                        }
                        state.status.connection = "Disconnected";
                        state.status.error = Some(error);
                        state.status.reason = "Renderer unavailable".into();
                        state.status.visible = false;
                        state.clear_notices();
                    }
                }
            }
            if let Some(running) = process.as_mut() {
                #[cfg(windows)]
                if state
                    .frame
                    .as_ref()
                    .is_some_and(|f| f.vr.as_ref().is_some_and(|vr| vr.mirror))
                {
                    state.mirror_replay |= app
                        .state::<crate::desktop::Runtime>()
                        .simulated
                        .load(std::sync::atomic::Ordering::SeqCst);
                }
                #[cfg(not(windows))]
                let _ = &app;
                match running
                    .read(&mut state)
                    .and_then(|()| running.send(&mut state, mode))
                {
                    Ok(()) => {}
                    Err(error) => {
                        state.last_renderer_error = Some(DiagnosticFailure {
                            subsystem: if running.ready {
                                "rendererIpc"
                            } else {
                                "rendererStartup"
                            },
                            message: if running.ready {
                                "Renderer connection or frame failed"
                            } else {
                                "Renderer handshake failed"
                            }
                            .into(),
                            at: now_ms(),
                        });
                        state.status.error = Some(error);
                        state.status.connection = "Disconnected";
                        state.status.visible = false;
                        state.status.vr = VrStatus::default();
                        state.clear_notices();
                        let retry = running.ready && state.retries < 2;
                        trace::record(Fact::Helper(if retry {
                            Helper::Restart
                        } else {
                            Helper::Failed
                        }));
                        if retry {
                            state.retries += 1;
                            state.status.process = "Recovering";
                            retry_at =
                                Instant::now() + Duration::from_millis(400 * state.retries as u64);
                        } else {
                            state.status.process = "Failed";
                            state.desired = None;
                        }
                        state.status.reason = "Renderer unavailable".into();
                        let failed = process.take().expect("running renderer");
                        drop(state);
                        failed.stop();
                        continue;
                    }
                }
            }
        }
        let timeout = if state.desired.is_some() {
            Duration::from_millis(22)
        } else {
            Duration::from_secs(3)
        };
        if shared.wake.wait_timeout(state, timeout).is_err() {
            break;
        }
    }
    if let Some(old) = process {
        old.stop();
        trace::record(Fact::Helper(Helper::Stopped));
    }
}

fn telemetry_label(telemetry: Telemetry) -> &'static str {
    if telemetry.gui_focus.is_some() {
        "Status.json reconciled"
    } else {
        "Status unavailable"
    }
}

pub(crate) fn executable(app: &tauri::AppHandle) -> Option<PathBuf> {
    let name = if cfg!(windows) {
        "frameshift-tactical-hud.exe"
    } else {
        "frameshift-tactical-hud"
    };
    let bundle = app
        .path()
        .resource_dir()
        .ok()
        .map(|p| p.join("tactical-hud").join(name));
    if let Some(path) = bundle.filter(|p| p.is_file()) {
        return Some(path);
    }
    if cfg!(any(debug_assertions, feature = "preview")) {
        let development = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../.tools/tactical-hud/bundle")
            .join(name);
        if development.is_file() {
            return Some(development);
        }
    }
    None
}

pub fn initialize(app: &tauri::AppHandle) {
    let shared = Arc::new(Shared::default());
    let work = shared.clone();
    let path = executable(app);
    if let Ok(mut inner) = shared.state.lock() {
        if let Ok(db) = app.state::<crate::desktop::Runtime>().disk.lock() {
            let raw = db
                .get_pref("tactical_hud_v1")
                .unwrap_or_else(|error| {
                    tracing::error!(%error, "Could not read Tactical HUD settings; using defaults");
                    None
                })
                .unwrap_or_default();
            let prefs = read_preferences(&raw);
            if prefs.persist {
                let saved = db.get_pref(HISTORY_PREF).unwrap_or_else(|error| {
                    tracing::error!(%error, "Could not read Tactical HUD notification history");
                    None
                });
                inner.production.engine.history = stored(&saved.unwrap_or_default(), "history");
            }
            inner.production.preferences(prefs, now_ms());
            read_adaptive(&mut inner.production, &raw);
            let history = db
                .get_pref(crate::hud_adaptive::HISTORY_PREF)
                .unwrap_or_else(|error| {
                    tracing::warn!(%error, "Could not read Tactical HUD activity history");
                    None
                });
            inner.production.adaptive.history =
                stored(&history.unwrap_or_default(), "activity history");
            inner
                .production
                .adaptive
                .history
                .truncate(crate::hud_adaptive::HISTORY_LIMIT);
        }
        inner.status.backend = if cfg!(windows) {
            "D3D11/DirectComposition"
        } else if cfg!(target_os = "linux") {
            "OpenGL/GLX/X11"
        } else {
            "Unsupported desktop"
        }
        .into();
        if path.is_none() {
            inner.status.process = "Runtime not bundled";
        }
    }
    let recorder = app.state::<Recorder>().producer();
    let handle = app.clone();
    let worker = thread::Builder::new()
        .name("tactical-hud-supervisor".into())
        .spawn(move || {
            trace::attach(recorder);
            supervisor(work, path, handle)
        })
        .ok();
    app.manage(HudRuntime {
        shared,
        worker: Mutex::new(worker),
    });
}

pub fn request_shutdown(app: &tauri::AppHandle) {
    if let Some(runtime) = app.try_state::<HudRuntime>() {
        runtime
            .shared
            .closing
            .store(true, std::sync::atomic::Ordering::Release);
        runtime.shared.wake.notify_one();
    }
}

pub fn join(app: &tauri::AppHandle, deadline: Instant) {
    if let Some(runtime) = app.try_state::<HudRuntime>() {
        crate::journal_worker::join_before(&runtime.worker, deadline, "Tactical HUD");
    }
}

#[tauri::command]
pub fn tactical_hud_sync(
    #[allow(unused_variables)] app: tauri::AppHandle,
    runtime: State<'_, HudRuntime>,
    frame: Presentation,
) -> crate::error::CommandResult<HudStatus> {
    let attempted_at = now_ms();
    let validation = frame.validate();
    #[cfg(windows)]
    let mirror_window = if frame.vr.as_ref().is_some_and(|v| v.mirror) {
        app.get_webview_window("main")
            .and_then(|w| w.hwnd().ok())
            .map_or(0, |h| h.0 as usize)
    } else {
        0
    };
    runtime.with(|inner| -> crate::error::CommandResult<HudStatus> {
        inner.synchronisation.requested = Some(ConfigurationSummary::from(&frame));
        inner.synchronisation.last_attempt_at = Some(attempted_at);
        if let Err(message) = validation {
            // WHY: validator failures use fixed messages and never include card contents.
            inner.synchronisation.validation = ValidationStatus::Rejected;
            inner.synchronisation.last_error = Some(DiagnosticFailure {
                subsystem: "presentationValidation",
                message: message.clone(),
                at: now_ms(),
            });
            return Err(AppError::new(ErrorCode::InvalidInput, message));
        }
        #[cfg(windows)]
        {
            inner.mirror_window = mirror_window;
        }
        inner.synchronisation.validation = ValidationStatus::Accepted;
        inner.synchronisation.last_success_at = Some(now_ms());
        let was_enabled = inner.frame.as_ref().is_some_and(|f| f.enabled);
        let was_configuring = inner.frame.as_ref().is_some_and(|f| f.configuration);
        inner.configuration_deadline = frame
            .configuration
            .then(|| Instant::now() + Duration::from_secs(5));
        if frame.configuration && !was_configuring {
            inner.configuration_started_renderer = inner.desired.is_none();
            if inner.configuration_started_renderer {
                inner.desired = Some(Run::Game);
                inner.retries = 0;
            }
        }
        if frame.enabled && !was_enabled {
            // WHY: Elite Intel can enable gameplay while a configuration-only renderer is running.
            // That renderer now belongs to gameplay and must survive the end of the draft.
            inner.configuration_started_renderer = false;
            inner.desired = Some(Run::Game);
            inner.retries = 0;
        }
        if !frame.configuration
            && (!frame.enabled
                || (was_configuring && was_enabled && inner.configuration_started_renderer))
        {
            inner.desired = None;
            inner.status = HudStatus {
                reason: if frame.enabled {
                    "Runtime stopped"
                } else {
                    "Feature disabled"
                }
                .into(),
                emergency: inner.status.emergency,
                ..HudStatus::default()
            };
        }
        if !frame.configuration {
            inner.configuration_started_renderer = false;
        }
        inner.frame = Some(frame);
        inner.frame_revision = inner.frame_revision.wrapping_add(1);
        Ok(inner.status())
    })?
}
#[tauri::command]
pub fn tactical_hud_status(
    runtime: State<'_, HudRuntime>,
) -> crate::error::CommandResult<HudStatus> {
    runtime
        .shared
        .state
        .lock()
        .map(|inner| inner.status())
        .map_err(|_| "Tactical HUD state unavailable".into())
}
#[tauri::command]
pub fn tactical_hud_production(
    runtime: State<'_, HudRuntime>,
) -> crate::error::CommandResult<View> {
    (runtime.with(|inner| inner.production.latest(now_ms()))).map_err(AppError::from)
}

#[tauri::command]
pub fn tactical_hud_adaptive_override(
    app: tauri::AppHandle,
    mode: Option<crate::hud_adaptive::HudMode>,
) -> crate::error::CommandResult<View> {
    let runtime = app.state::<HudRuntime>();
    let view = runtime.with(|inner| {
        inner.production.adaptive_override(mode, now_ms())?;
        Ok::<_, crate::error::AppError>(inner.production.latest(now_ms()))
    })??;
    emit(&app, view.clone());
    Ok(view)
}

#[tauri::command]
pub fn tactical_hud_adaptive_replay(
    scenario: String,
    cursor: usize,
    mode: crate::hud_adaptive::HudMode,
    settings: crate::hud_adaptive::AdaptiveHudSettings,
) -> crate::error::CommandResult<crate::hud_telemetry::ReplayFrame> {
    crate::hud_telemetry::replay_with_adaptive(&scenario, cursor, mode, settings)
        .map_err(AppError::from)
}

#[tauri::command]
pub fn tactical_hud_combat(
    app: tauri::AppHandle,
    scope: Option<String>,
) -> crate::error::CommandResult<Option<crate::combat_intel::CombatIntelligenceView>> {
    let runtime = app.state::<crate::desktop::Runtime>();
    let database = runtime.state_db();
    let db = database.lock().map_err(|_| "Database lock failed")?;
    Ok(scope
        .as_ref()
        .or(db.state.active.as_ref())
        .and_then(|id| db.state.commanders.get(id))
        .map(|commander| crate::combat_intel::view(commander, now_ms())))
}

#[tauri::command]
pub fn tactical_hud_combat_control(
    app: tauri::AppHandle,
    scope: String,
    demo: bool,
    change: crate::combat_intel::CombatChange,
) -> crate::error::CommandResult<crate::combat_intel::CombatIntelligenceView> {
    let runtime = app.state::<crate::desktop::Runtime>();
    if demo != runtime.simulated.load(std::sync::atomic::Ordering::SeqCst) {
        return Err(AppError::localized(
            ErrorCode::StateChanged,
            crate::localization::LocalizedMessage::ProfileChangedRetrySelected,
        ));
    }
    let database = if demo { &runtime.replay } else { &runtime.disk };
    let mut db = database.lock().map_err(|_| "Database lock failed")?;
    let mut next = db.state.clone();
    let selected = db
        .get_pref("selected_commander")?
        .and_then(|v| v.as_str().map(str::to_owned));
    if selected
        .as_ref()
        .filter(|id| next.commanders.contains_key(*id))
        .or(next.active.as_ref())
        != Some(&scope)
    {
        return Err(AppError::localized(
            ErrorCode::StateChanged,
            crate::localization::LocalizedMessage::CommanderChangedReloadCombat,
        ));
    }
    let commander = next
        .commanders
        .get_mut(&scope)
        .ok_or("Select an imported Commander")?;
    let now = now_ms();
    crate::combat_intel::apply_change(commander, change, now)?;
    let view = crate::combat_intel::view(commander, now);
    db.save_state(next)?;
    if !demo {
        let hud = app.state::<HudRuntime>();
        let snapshot = hud.with(|state| {
            state.production.refresh_combat(&db, now);
            state.production.latest(now)
        })?;
        drop(db);
        emit(&app, snapshot);
    }
    Ok(view)
}

#[tauri::command]
pub fn tactical_hud_mining(app: tauri::AppHandle) -> crate::error::CommandResult<Option<Value>> {
    let runtime = app.state::<crate::desktop::Runtime>();
    if runtime.simulated.load(std::sync::atomic::Ordering::SeqCst) {
        return Ok(None);
    }
    let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
    Ok(db
        .state
        .active
        .as_ref()
        .and_then(|id| db.state.commanders.get(id))
        .map(|commander| crate::mining_intel::view(commander, now_ms(), true)))
}

#[tauri::command]
pub fn tactical_hud_mining_replay(
    scenario: Option<String>,
    cursor: usize,
) -> crate::error::CommandResult<Value> {
    crate::mining_intel::replay(scenario.as_deref().unwrap_or("laser"), cursor)
}

#[tauri::command]
pub fn tactical_hud_mining_control(
    app: tauri::AppHandle,
    scope: String,
    action: String,
    payload: Value,
) -> crate::error::CommandResult<Value> {
    let runtime = app.state::<crate::desktop::Runtime>();
    if runtime.simulated.load(std::sync::atomic::Ordering::SeqCst) {
        return Err(AppError::localized(
            ErrorCode::Refused,
            crate::localization::LocalizedMessage::CommanderChooseLiveMining,
        ));
    }
    let mut db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
    let mut next = db.state.clone();
    let commander = next
        .active
        .as_ref()
        .and_then(|id| next.commanders.get_mut(id))
        .ok_or_else(|| {
            AppError::localized(
                ErrorCode::NotFound,
                crate::localization::LocalizedMessage::CommanderSelectImported,
            )
        })?;
    if crate::mining_intel::commander_scope(commander) != scope {
        return Err(AppError::localized(
            ErrorCode::StateChanged,
            crate::localization::LocalizedMessage::CommanderChangedRefreshMining,
        ));
    }
    let now = now_ms();
    crate::mining_intel::control(commander, &action, payload, now)?;
    let data = crate::mining_intel::view(commander, now, true);
    db.save_state(next)?;
    let runtime = app.state::<HudRuntime>();
    let (view, speech) = runtime.with(|state| {
        let eligible = !state.configuration_started_renderer
            && state.desired.is_some_and(|mode| !mode.test())
            && state.frame.as_ref().is_some_and(|f| {
                decision(
                    f.enabled,
                    state.status.emergency,
                    f.mode == "disabled",
                    f.visibility,
                    state.telemetry,
                    state.game,
                ) == Decision::Eligible
            });
        state.production.refresh_mining(&db, now, true, eligible);
        persist_history(&db, &state.production);
        (
            state.production.latest(now),
            std::mem::take(&mut state.production.engine.speech),
        )
    })?;
    drop(db);
    emit(&app, view);
    if !speech.is_empty() {
        crate::voice::hud_announcements(&app, speech);
    }
    crate::desktop::publish(&app);
    Ok(data)
}

#[tauri::command]
pub fn tactical_hud_exobiology(
    app: tauri::AppHandle,
) -> crate::error::CommandResult<Option<Value>> {
    let runtime = app.state::<crate::desktop::Runtime>();
    if runtime.simulated.load(std::sync::atomic::Ordering::SeqCst) {
        return Ok(None);
    }
    let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
    Ok(db
        .state
        .active
        .as_ref()
        .and_then(|id| db.state.commanders.get(id))
        .map(|c| crate::hud_exobiology::view(c, now_ms(), true)))
}

#[tauri::command]
pub fn tactical_hud_exobiology_replay(
    scenario: String,
    cursor: usize,
) -> crate::error::CommandResult<Value> {
    crate::hud_exobiology::replay(&scenario, cursor)
}

#[tauri::command]
pub fn tactical_hud_exobiology_control(
    app: tauri::AppHandle,
    scope: String,
    action: String,
    payload: Value,
) -> crate::error::CommandResult<Value> {
    let runtime = app.state::<crate::desktop::Runtime>();
    if runtime.simulated.load(std::sync::atomic::Ordering::SeqCst) {
        return Err(AppError::localized(
            ErrorCode::Refused,
            crate::localization::LocalizedMessage::CommanderChooseLive,
        ));
    }
    let mut db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
    let mut next = db.state.clone();
    let c = next
        .active
        .as_ref()
        .and_then(|id| next.commanders.get_mut(id))
        .ok_or_else(|| {
            AppError::localized(
                ErrorCode::NotFound,
                crate::localization::LocalizedMessage::CommanderSelectImported,
            )
        })?;
    if crate::hud_exobiology::scope(c) != scope {
        return Err(AppError::localized(
            ErrorCode::StateChanged,
            crate::localization::LocalizedMessage::CommanderChangedRefreshInspector,
        ));
    }
    let now = now_ms();
    crate::hud_exobiology::control(c, &action, payload, now)?;
    let data = crate::hud_exobiology::view(c, now, true);
    db.save_state(next)?;
    let runtime = app.state::<HudRuntime>();
    let (view, speech) = runtime.with(|state| {
        let eligible = !state.configuration_started_renderer
            && state.desired.is_some_and(|mode| !mode.test())
            && state.frame.as_ref().is_some_and(|f| {
                decision(
                    f.enabled,
                    state.status.emergency,
                    f.mode == "disabled",
                    f.visibility,
                    state.telemetry,
                    state.game,
                ) == Decision::Eligible
            });
        state
            .production
            .refresh_exobiology(&db, now, true, eligible);
        persist_history(&db, &state.production);
        (
            state.production.latest(now),
            std::mem::take(&mut state.production.engine.speech),
        )
    })?;
    drop(db);
    emit(&app, view);
    if !speech.is_empty() {
        crate::voice::hud_announcements(&app, speech);
    }
    crate::desktop::publish(&app);
    Ok(data)
}
#[tauri::command]
pub fn tactical_hud_capabilities() -> &'static [crate::hud_telemetry::Capability] {
    crate::hud_telemetry::CAPABILITIES
}
#[tauri::command]
pub fn tactical_hud_export(
    app: tauri::AppHandle,
    runtime: State<'_, HudRuntime>,
) -> crate::error::CommandResult<Value> {
    let saved = saved_configuration(&app);
    // WHY: the report remains useful even if the localization state itself is unavailable.
    let application_language = crate::localization_desktop::get_localization(
        app.state::<crate::localization_desktop::LocalizationRuntime>(),
    )
    .ok()
    .map(|locale| locale.application_locale);
    let display = match std::env::consts::OS {
        "windows" => "windows",
        "linux" if std::env::var_os("WAYLAND_DISPLAY").is_some() => "wayland",
        "linux" if std::env::var_os("DISPLAY").is_some() => "x11",
        _ => "unknown",
    };
    runtime
        .with(|inner| {
            let status = &inner.status;
            let configured = inner.frame.as_ref().map(ConfigurationSummary::from);
            serde_json::json!({
                "schemaVersion": 3,
                "applicationVersion": app.package_info().version.to_string(),
                "applicationLanguage":application_language,
                "platform": {"os":std::env::consts::OS,"arch":std::env::consts::ARCH,"display":display},
                "protocol":PROTOCOL,
                "configured":configured,
                "savedConfiguration":saved,
                "synchronisation":inner.synchronisation,
                "renderer":{
                    "process":status.process,"backend":status.backend,"connection":status.connection,
                    "gameDetected":status.game_detected,"focused":status.focused,"minimized":status.minimized,
                    "visible":status.visible,"telemetry":status.telemetry_status,
                    "guiFocus":status.gui_focus,"emergency":status.emergency,"hotkeyReady":status.hotkey_ready,
                    "frameMs":status.frame_ms,"presentsPerSecond":status.fps,"workingSetMiB":status.memory_mib,
                    "ackMs":status.ack_ms,"errorPresent":status.error.is_some(),"demo":status.test,"vr":status.vr,
                    "lastError":inner.last_renderer_error
                },
                "telemetry":inner.production.diagnostics_export()
            })
        })
        .map_err(AppError::from)
}

fn saved_configuration(app: &tauri::AppHandle) -> Value {
    let runtime = app.state::<crate::desktop::Runtime>();
    let saved = runtime
        .disk
        .lock()
        .map_err(|_| "Database unavailable".to_string())
        .and_then(|db| db.get_pref("tactical_hud_v1"));
    match saved {
        Ok(Some(raw)) => serde_json::json!({
            "state":"stored",
            "enabled":raw["enabled"].as_bool().unwrap_or(false),
            // WHY: legacy settings without a valid VR target use the desktop default.
            "target":serde_json::from_value::<Target>(raw["vr"]["target"].clone()).unwrap_or_default()
        }),
        Ok(None) => serde_json::json!({"state":"default","enabled":false,"target":Target::Desktop}),
        Err(_) => serde_json::json!({"state":"unavailable"}),
    }
}
#[tauri::command]
pub fn tactical_hud_replay(
    scenario: String,
    cursor: usize,
) -> crate::error::CommandResult<crate::hud_telemetry::ReplayFrame> {
    (crate::hud_telemetry::replay(&scenario, cursor)).map_err(AppError::from)
}
#[tauri::command]
pub fn tactical_hud_notice(
    app: tauri::AppHandle,
    action: String,
    id: String,
) -> crate::error::CommandResult<View> {
    if action == "dismiss" {
        crate::voice::cancel_hud(&app, Some(&id));
    }
    if action == "clear-active" {
        crate::voice::cancel_hud(&app, None);
    }
    let state = app.state::<crate::desktop::Runtime>();
    let db = state.disk.lock().map_err(|_| "Database lock failed")?;
    app.state::<HudRuntime>().with(|inner| {
        inner.production.history_action(&action, &id)?;
        persist_history(&db, &inner.production);
        Ok(inner.production.latest(now_ms()))
    })?
}

#[tauri::command]
pub fn tactical_hud_action(
    app: tauri::AppHandle,
    runtime: State<'_, HudRuntime>,
    action: String,
) -> crate::error::CommandResult<HudStatus> {
    if action == "configuration-heartbeat" {
        return runtime
            .with(|inner| {
                if inner.configuration_deadline.is_some() {
                    inner.configuration_deadline = Some(Instant::now() + Duration::from_secs(5));
                }
                inner.status()
            })
            .map_err(AppError::from);
    }
    if matches!(action.as_str(), "hide" | "stop" | "test" | "restart") {
        crate::voice::cancel_hud(&app, None);
    }
    let (status, view) = runtime.with(|inner| -> crate::error::CommandResult<_> {
        match action.as_str() {
            "mirror-show" | "mirror-hide" => {
                inner.mirror_show = action == "mirror-show" && !inner.status.emergency;
                inner.mirror_command = inner.mirror_command.wrapping_add(1);
            }
            "hide" => {
                inner.status.emergency = true;
                trace::direct(&app, Fact::Action { emergency: true }, None);
                inner.status.visible = false;
                inner.status.vr.visible = false;
                inner.status.reason = "Emergency hide is active".into();
                inner.clear_notices();
            }
            "resume" => {
                inner.status.emergency = false;
                trace::direct(&app, Fact::Action { emergency: false }, None);
            }
            "stop" => {
                inner.desired = None;
                inner.clear_notices();
                inner.status = HudStatus {
                    emergency: inner.status.emergency,
                    ..HudStatus::default()
                };
            }
            "start" | "test" | "restart" => {
                if !inner.frame.as_ref().is_some_and(|frame| frame.enabled) {
                    return Err(AppError::localized(
                        ErrorCode::Refused,
                        crate::localization::LocalizedMessage::HudEnableFirst,
                    ));
                }
                let mode = match action.as_str() {
                    "test" => Run::Test,
                    "restart" => inner.desired.unwrap_or(Run::Game),
                    _ => Run::Game,
                };
                if action == "restart"
                    || inner
                        .desired
                        .is_none_or(|active| active.test() != mode.test())
                {
                    inner.epoch += 1;
                    inner.clear_notices();
                    inner.retries = 0;
                    inner.desired = Some(mode);
                    inner.status.process = "Starting";
                    inner.status.test = mode.test();
                    inner.status.error = None;
                    inner.status.visible = false;
                    inner.status.vr = VrStatus::default();
                    inner.status.reason = "Starting renderer".into();
                }
            }
            _ => return Err("Unknown Tactical HUD action".into()),
        }
        Ok((inner.status(), inner.production.latest(now_ms())))
    })??;
    emit(&app, view);
    Ok(status)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn initial_diagnostics_distinguish_an_unconfigured_runtime_from_a_failure() {
        let inner = Inner::default();
        assert!(inner.frame.is_none());
        assert!(inner.desired.is_none());
        assert_eq!(inner.status.process, "Stopped");
        let report = serde_json::to_value(inner.synchronisation).unwrap();
        assert_eq!(report["validation"], "notAttempted");
        assert!(report["requested"].is_null());
        assert!(report["lastAttemptAt"].is_null());
        assert!(report["lastSuccessAt"].is_null());
        assert!(report["lastError"].is_null());
    }
}
