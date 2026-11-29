use crate::{
    db::{Database, Result},
    tactical_hud::{decision, Game, Presentation, Telemetry, PROTOCOL},
};
use rusqlite::OptionalExtension;
use serde::Serialize;
use serde_json::Value;
use std::{
    io::{BufRead, BufReader, Read, Write},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{mpsc::{self, Receiver, SyncSender}, Arc, Condvar, Mutex},
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};
use tauri::{Manager, State};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HudStatus {
    process: &'static str,
    backend: String,
    connection: &'static str,
    game_detected: bool,
    focused: bool,
    minimized: bool,
    visible: bool,
    reason: String,
    gui_focus: Option<u8>,
    telemetry_status: &'static str,
    frame_ms: f64,
    fps: u32,
    memory_mib: u32,
    ack: String,
    ack_ms: Option<f64>,
    error: Option<String>,
    emergency: bool,
    hotkey_ready: bool,
    test: bool,
}
impl Default for HudStatus {
    fn default() -> Self {
        Self {
            process: "Stopped", backend: "Pending".into(), connection: "Disconnected",
            game_detected: false, focused: false, minimized: false, visible: false,
            reason: "Runtime stopped".into(), gui_focus: None, telemetry_status: "Status unavailable", frame_ms: 0.0, fps: 0, memory_mib: 0,
            ack: "None".into(), ack_ms: None, error: None, emergency: false, hotkey_ready: false, test: false,
        }
    }
}

#[derive(Clone, Copy)]
enum Run { Game, Test }
impl Run {
    fn test(self) -> bool { matches!(self, Self::Test) }
}

#[derive(Default)]
struct Inner {
    desired: Option<Run>,
    epoch: u64,
    closing: bool,
    frame: Option<Presentation>,
    frame_revision: u64,
    telemetry: Telemetry,
    game: Game,
    status: HudStatus,
    retries: u8,
}
#[derive(Default)]
struct Shared {
    state: Mutex<Inner>,
    wake: Condvar,
}
pub struct HudRuntime {
    shared: Arc<Shared>,
    worker: Mutex<Option<JoinHandle<()>>>,
}
impl HudRuntime {
    fn with<T>(&self, f: impl FnOnce(&mut Inner) -> T) -> Result<T> {
        let mut state = self.shared.state.lock().map_err(|_| "Tactical HUD state unavailable")?;
        let result = f(&mut state);
        self.shared.wake.notify_one();
        Ok(result)
    }
    pub fn update_telemetry(&self, telemetry: Telemetry) {
        if let Ok(mut state) = self.shared.state.lock() {
            if state.telemetry != telemetry {
                state.telemetry = telemetry;
                state.status.gui_focus = telemetry.gui_focus;
                state.status.telemetry_status = telemetry_label(telemetry);
                self.shared.wake.notify_one();
            }
        }
    }
}

/// Resolve the latest normal-play boundary for the watched journal directory.
pub fn journal_session(db: &Database, directory: &Path) -> i64 {
    let joined = directory.join("Journal.");
    let lower = joined.to_string_lossy().into_owned();
    if !lower.ends_with("Journal.") { return 0; }
    let mut upper = lower.clone();
    upper.pop();
    upper.push('/');
    let lifecycle = db.connection.query_row(
        "SELECT event,timestamp FROM journal_events
         WHERE source >= ?1 AND source < ?2 AND event IN ('LoadGame','Shutdown','Died','Resurrect')
         ORDER BY source DESC, position DESC LIMIT 1",
        [lower.as_str(), upper.as_str()],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)),
    ).optional();
    if let Ok(Some((event, stamp))) = lifecycle {
        if matches!(event.as_str(), "LoadGame" | "Resurrect") {
            return chrono::DateTime::parse_from_rfc3339(&stamp).map_or(0, |session| session.timestamp_millis());
        }
    }
    0
}

pub fn observe(status: Option<&Value>, session_ms: i64) -> Telemetry {
    status.map_or_else(Telemetry::default, |value| Telemetry::from_status(value, session_ms))
}

struct Running {
    child: Child,
    tx: SyncSender<String>,
    rx: Receiver<String>,
    created: Instant,
    last_message: Instant,
    last_sent: Instant,
    last_scene: Option<u64>,
    last_gate: (bool, i64),
    pending: Option<(u64, Instant)>,
    id: u64,
    ready: bool,
}

fn channel(program: &mut Command) -> std::io::Result<(Child, Box<dyn Write + Send>, Box<dyn Read + Send>)> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let mut child = program.creation_flags(0x08000000).stdin(Stdio::piped()).stdout(Stdio::piped()).spawn()?;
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
        let process = program.stdin(Stdio::from(child_in)).stdout(Stdio::from(child_out)).spawn()?;
        Ok((process, Box::new(parent), Box::new(reader)))
    }
    #[cfg(not(any(windows, target_os = "linux")))]
    {
        let _ = program;
        Err(std::io::Error::new(std::io::ErrorKind::Unsupported, "Unsupported desktop"))
    }
}

impl Running {
    fn open(path: &Path) -> Result<Self> {
        let (child, mut writer, reader) = channel(Command::new(path).arg("--managed").stderr(Stdio::null()))
            .map_err(|_| "Could not start the Tactical HUD runtime. Check the bundled binary and platform dependencies.")?;
        let (tx, out) = mpsc::sync_channel::<String>(2);
        let (incoming, rx) = mpsc::sync_channel(64);
        thread::spawn(move || {
            while let Ok(record) = out.recv() {
                if writer.write_all(record.as_bytes()).and_then(|()| writer.flush()).is_err() { break; }
            }
        });
        thread::spawn(move || {
            let mut watcher = BufReader::new(reader);
            loop {
                let mut bytes = Vec::new();
                let got = Read::by_ref(&mut watcher).take(513).read_until(b'\n', &mut bytes);
                if !got.is_ok_and(|n| (1..=512).contains(&n)) || bytes.pop() != Some(b'\n') { break; }
                let Ok(mut line) = String::from_utf8(bytes) else { break };
                if line.ends_with('\r') { line.pop(); }
                if incoming.send(line).is_err() { break; }
            }
        });
        let now = Instant::now();
        Ok(Self { child, tx, rx, created: now, last_message: now, last_sent: now,
            last_scene: None, last_gate: (false, 0), pending: None, id: 0, ready: false })
    }
    fn stop(mut self) {
        let _ = self.tx.try_send(format!("HUD\t{PROTOCOL}\t{}\tStop\n", self.id + 1));
        let deadline = Instant::now() + Duration::from_millis(250);
        while Instant::now() < deadline {
            if self.child.try_wait().ok().flatten().is_some() { return; }
            thread::sleep(Duration::from_millis(10));
        }
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
    fn read(&mut self, state: &mut Inner) -> Result<()> {
        loop {
            let line = match self.rx.try_recv() {
                Ok(line) => line,
                Err(mpsc::TryRecvError::Empty) => break,
                Err(mpsc::TryRecvError::Disconnected) => return Err("Renderer IPC disconnected".into()),
            };
            let fields: Vec<_> = line.split('\t').collect();
            if fields.get(1) != Some(&PROTOCOL) { return Err("Incompatible renderer IPC version".into()); }
            self.last_message = Instant::now();
            match fields.as_slice() {
                ["READY", _, backend] if ["D3D11/DirectComposition", "OpenGL/GLX/X11"].contains(backend) && !self.ready => {
                    self.ready = true;
                    state.status.process = "Running";
                    state.status.connection = "Connected";
                    state.status.backend = (*backend).into();
                }
                ["ERROR", _, message] if message.len() <= 160 && !message.chars().any(char::is_control) =>
                    return Err((*message).into()),
                ["EMERGENCY", _] if self.ready => {
                    state.status.emergency = true;
                    state.status.visible = false;
                    state.status.reason = "Emergency hide is active".into();
                }
                ["ACK", _, id, response] if self.ready => {
                    let parsed = id.parse::<u64>().ok();
                    let Some((expected, sent)) = self.pending else { return Err("Unexpected IPC acknowledgement".into()); };
                    if parsed != Some(expected) || *response != "ok" {
                        return Err("Renderer rejected a frame or returned an invalid acknowledgement".into());
                    }
                    state.status.ack = format!("HUD update {id} acknowledged");
                    state.status.ack_ms = Some(sent.elapsed().as_secs_f64() * 1000.0);
                    self.pending = None;
                }
                ["STATUS", _, found, focused, minimized, visible, instance, start, ms, fps, memory, reason, key] if self.ready => {
                    let flag = |s: &str| match s { "0" => Ok(false), "1" => Ok(true), _ => Err("Invalid renderer status") };
                    let _: u64 = instance.parse().map_err(|_| "Invalid renderer window state")?;
                    state.game = Game { detected: flag(found)?, focused: flag(focused)?, minimized: flag(minimized)?,
                        started_ms: start.parse().map_err(|_| "Invalid renderer game session")? };
                    state.status.game_detected = state.game.detected;
                    state.status.focused = state.game.focused;
                    state.status.minimized = state.game.minimized;
                    state.status.visible = flag(visible)? && !state.status.emergency;
                    state.status.frame_ms = ms.parse::<f64>().ok().filter(|v| v.is_finite() && *v >= 0.0).ok_or("Invalid frame time")?;
                    state.status.fps = fps.parse().map_err(|_| "Invalid present count")?;
                    state.status.memory_mib = memory.parse().map_err(|_| "Invalid renderer memory")?;
                    state.status.hotkey_ready = flag(key)?;
                    if *reason == "empty-scene" && state.status.reason == "Eligible to render" {
                        state.status.reason = "No visible cards".into();
                    }
                }
                _ => return Err("Invalid renderer IPC message".into()),
            }
        }
        if (!self.ready && self.created.elapsed() > Duration::from_millis(1450))
            || self.last_message.elapsed() > Duration::from_millis(1400)
            || self.pending.is_some_and(|(_, at)| at.elapsed() > Duration::from_millis(900)) {
            return Err("Renderer heartbeat or frame acknowledgement timed out".into());
        }
        if self.child.try_wait().map_err(|_| "Could not monitor Tactical HUD renderer")?.is_some() {
            return Err("Renderer exited unexpectedly".into());
        }
        Ok(())
    }

    fn send(&mut self, state: &mut Inner, mode: Run) -> Result<()> {
        if !self.ready || self.pending.is_some() { return Ok(()); }
        let Some(frame) = &state.frame else { return Err("Tactical HUD settings are unavailable".into()); };
        let live = decision(frame.enabled, state.status.emergency, frame.mode == "disabled",
            frame.visibility, state.telemetry, state.game);
        let reason = if !mode.test() || !frame.enabled || state.status.emergency { live }
            else if frame.mode == "disabled" { "Display mode disabled" }
            else if frame.fixture_eligible { "Eligible to render" }
            else { &frame.fixture_reason };
        state.status.reason = reason.into();
        let visible = reason == "Eligible to render";
        let started = if mode.test() { 0 } else { state.game.started_ms.max(0) };
        let gate = (visible, started);
        let changed = self.last_scene != Some(state.frame_revision);
        if changed || gate != self.last_gate || self.last_sent.elapsed() >= Duration::from_millis(350) {
            self.id += 1;
            let line = if changed {
                frame.encode(self.id, mode.test(), visible, started)?
            } else {
                format!("HUD\t{PROTOCOL}\t{}\tGate\t{}\t{started}\n", self.id, u8::from(visible))
            };
            self.tx.try_send(line).map_err(|_| "Renderer IPC is blocked")?;
            self.last_sent = Instant::now();
            self.pending = Some((self.id, self.last_sent));
            self.last_scene = Some(state.frame_revision);
            self.last_gate = gate;
        }
        Ok(())
    }
}

fn supervisor(shared: Arc<Shared>, executable: Option<PathBuf>) {
    let mut process: Option<Running> = None;
    let mut active_epoch = 0;
    let mut retry_at = Instant::now();
    loop {
        let Ok(mut state) = shared.state.lock() else { break };
        if state.closing { break; }
        if state.desired.is_none() || active_epoch != state.epoch {
            active_epoch = state.epoch;
            if let Some(old) = process.take() {
                drop(state);
                old.stop();
                continue;
            }
        }
        if let Some(mode) = state.desired {
            if process.is_none() && Instant::now() >= retry_at {
                let opened = executable.as_deref().ok_or_else(|| "Tactical HUD runtime binary is missing from this FrameShift build".to_string())
                    .and_then(Running::open);
                match opened {
                    Ok(runtime) => {
                        state.game = Game::default();
                        state.status = HudStatus { process: "Starting", connection: "Handshaking",
                            reason: "Starting renderer".into(), test: mode.test(), emergency: state.status.emergency,
                            gui_focus: state.telemetry.gui_focus, telemetry_status: telemetry_label(state.telemetry), ..HudStatus::default() };
                        process = Some(runtime);
                    }
                    Err(error) => {
                        state.desired = None;
                        state.status.process = "Unavailable";
                        state.status.connection = "Disconnected";
                        state.status.error = Some(error);
                        state.status.reason = "Renderer unavailable".into();
                        state.status.visible = false;
                    }
                }
            }
            if let Some(running) = process.as_mut() {
                match running.read(&mut state).and_then(|()| running.send(&mut state, mode)) {
                    Ok(()) => {}
                    Err(error) => {
                        state.status.error = Some(error);
                        state.status.connection = "Disconnected";
                        state.status.visible = false;
                        let retry = running.ready && state.retries < 2;
                        if retry {
                            state.retries += 1;
                            state.status.process = "Recovering";
                            retry_at = Instant::now() + Duration::from_millis(400 * state.retries as u64);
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
        let timeout = if state.desired.is_some() { Duration::from_millis(22) } else { Duration::from_secs(3) };
        if shared.wake.wait_timeout(state, timeout).is_err() { break; }
    }
    if let Some(old) = process { old.stop(); }
}

fn telemetry_label(telemetry: Telemetry) -> &'static str {
    if telemetry.gui_focus.is_some() { "Status.json reconciled" } else { "Status unavailable" }
}

fn executable(app: &tauri::AppHandle) -> Option<PathBuf> {
    let name = if cfg!(windows) { "frameshift-tactical-hud.exe" } else { "frameshift-tactical-hud" };
    let bundle = app.path().resource_dir().ok().map(|p| p.join("tactical-hud").join(name));
    if let Some(path) = bundle.filter(|p| p.is_file()) { return Some(path); }
    if cfg!(any(debug_assertions, feature = "preview")) {
        let development = Path::new(env!("CARGO_MANIFEST_DIR")).join("../.tools/tactical-hud/bundle").join(name);
        if development.is_file() { return Some(development); }
    }
    None
}

pub fn initialize(app: &tauri::AppHandle) {
    let shared = Arc::new(Shared::default());
    let work = shared.clone();
    let path = executable(app);
    if let Ok(mut inner) = shared.state.lock() {
        inner.status.backend = if cfg!(windows) { "D3D11/DirectComposition" }
            else if cfg!(target_os = "linux") { "OpenGL/GLX/X11" } else { "Unsupported desktop" }.into();
        if path.is_none() { inner.status.process = "Runtime not bundled"; }
    }
    let worker = thread::Builder::new().name("tactical-hud-supervisor".into())
        .spawn(move || supervisor(work, path)).ok();
    app.manage(HudRuntime { shared, worker: Mutex::new(worker) });
}

pub fn shutdown(app: &tauri::AppHandle) {
    if let Some(runtime) = app.try_state::<HudRuntime>() {
        let _ = runtime.with(|inner| inner.closing = true);
        if let Ok(mut worker) = runtime.worker.lock() {
            if let Some(thread) = worker.take() { let _ = thread.join(); }
        }
    }
}

#[tauri::command]
pub fn tactical_hud_sync(runtime: State<'_, HudRuntime>, frame: Presentation) -> Result<HudStatus> {
    frame.validate()?;
    runtime.with(|inner| {
        if !frame.enabled {
            inner.desired = None;
            inner.status = HudStatus { reason: "Feature disabled".into(),
                emergency: inner.status.emergency, ..HudStatus::default() };
        }
        inner.frame = Some(frame);
        inner.frame_revision = inner.frame_revision.wrapping_add(1);
        inner.status.clone()
    })
}
#[tauri::command]
pub fn tactical_hud_status(runtime: State<'_, HudRuntime>) -> Result<HudStatus> {
    runtime.shared.state.lock().map(|inner| inner.status.clone()).map_err(|_| "Tactical HUD state unavailable".into())
}
#[tauri::command]
pub fn tactical_hud_action(runtime: State<'_, HudRuntime>, action: String) -> Result<HudStatus> {
    runtime.with(|inner| {
        match action.as_str() {
            "hide" => {
                inner.status.emergency = true;
                inner.status.visible = false;
                inner.status.reason = "Emergency hide is active".into();
            }
            "resume" => inner.status.emergency = false,
            "stop" => {
                inner.desired = None;
                inner.status = HudStatus { emergency: inner.status.emergency, ..HudStatus::default() };
            }
            "start" | "test" | "restart" => {
                if !inner.frame.as_ref().is_some_and(|frame| frame.enabled) {
                    return Err("Enable the experimental Tactical HUD before starting it".into());
                }
                let mode = match action.as_str() {
                    "test" => Run::Test,
                    "restart" => inner.desired.unwrap_or(Run::Game),
                    _ => Run::Game,
                };
                if action == "restart" || inner.desired.is_none_or(|active| active.test() != mode.test()) {
                    inner.epoch += 1;
                    inner.retries = 0;
                    inner.desired = Some(mode);
                    inner.status.process = "Starting";
                    inner.status.test = mode.test();
                    inner.status.error = None;
                    inner.status.visible = false;
                    inner.status.reason = "Starting renderer".into();
                }
            }
            _ => return Err("Unknown Tactical HUD action".into()),
        }
        Ok(inner.status.clone())
    })?
}
