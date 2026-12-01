use crate::{
    ai,
    db::{Database, Result},
    journal,
    providers::{self, ProviderResult},
    state::GalaxyState,
};
use chrono::Utc;
use notify::{RecursiveMode, Watcher};
use rusqlite::{params, OptionalExtension};
use serde_json::{json, Value};
use std::{
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    time::Duration,
};
use tauri::{Emitter, Manager, State};

/// Which database a command uses:
/// - `state_db()`: the game state the screens show. It follows the mode: the in-memory replay database while the
///   simulated replay runs, otherwise the on-disk database. Saved builds and the selected commander follow it too, so
///   nothing done during a replay leaks into real data.
/// - `disk`: the on-disk database, always. Preferences, consents, provider caches and throttles, window positions,
///   and the live journal state the watcher writes live here, whatever the mode.
pub struct Runtime {
    pub disk: Arc<Mutex<Database>>,
    pub replay: Arc<Mutex<Database>>,
    pub simulated: AtomicBool,
    pub stop: Mutex<Option<Arc<AtomicBool>>>,
    pub status: Mutex<Value>,
    pub database_path: PathBuf,
    pub publication: Mutex<crate::snapshot_stream::SnapshotStream>,
}
impl Runtime {
    pub(crate) fn state_db(&self) -> Arc<Mutex<Database>> {
        if self.simulated.load(Ordering::SeqCst) {
            self.replay.clone()
        } else {
            self.disk.clone()
        }
    }
    pub(crate) fn snapshot(&self) -> Result<Value> {
        let db = self.state_db();
        let db = db.lock().map_err(|_| "Database lock failed")?;
        Ok(
            json!({"state":db.state,"demo":self.simulated.load(Ordering::SeqCst),"connection":self.status.lock().map_err(|_|"Status lock failed")?.clone()}),
        )
    }
    fn stop(&self) {
        if let Ok(mut stop) = self.stop.lock() {
            if let Some(flag) = stop.take() {
                flag.store(true, Ordering::SeqCst);
            }
        }
    }
}
fn publish_main(app: &tauri::AppHandle) {
    let runtime = app.state::<Runtime>();
    // Serialize comparison and dispatch so concurrent commands cannot reorder deltas.
    let Ok(mut stream) = runtime.publication.lock() else {
        tracing::error!("Snapshot publication lock is poisoned; the main window will not update");
        return;
    };
    // WHY: the snapshot also carries the connection status, so a failure here cannot be shown on screen; the log
    // is the only place it can surface.
    let snapshot = match runtime.snapshot() {
        Ok(snapshot) => snapshot,
        Err(error) => {
            tracing::error!(%error, "Could not build the commander snapshot");
            return;
        }
    };
    if let Some(frame) = stream.update(snapshot) {
        if let Err(error) = app.emit_to("main", "commander-state", frame) {
            tracing::warn!(%error, "Could not send the commander snapshot to the main window");
        }
    }
}
pub(crate) fn publish(app: &tauri::AppHandle) {
    crate::voice::sync_context(app);
    publish_main(app);
    crate::surface::publish(app);
    crate::explorer_overlay::publish(app);
    crate::carrier_overlay::publish(app);
    crate::navigation_overlay::publish(app);
}
fn connection(app: &tauri::AppHandle, value: Value) {
    let runtime = app.state::<Runtime>();
    if value["status"] == "Error" {
        tracing::error!(message = %value["message"], "Journal connection error");
    }
    if value["status"] != "Watching" {
        let phase = match value["status"].as_str() {
            Some("Importing") => "Initialising",
            Some("Simulated") => "Replaying",
            Some("Error") => "Degraded",
            _ => "Disconnected",
        };
        app.state::<crate::tactical_hud_desktop::HudRuntime>()
            .source_lifecycle(app, phase);
    }
    if let Ok(mut status) = runtime.status.lock() {
        *status = value;
    }
    publish(app);
}
fn connect(app: &tauri::AppHandle, directory: PathBuf) -> Result<()> {
    let directory = directory
        .canonicalize()
        .map_err(|_| "Choose an existing journal directory")?;
    journal::journal_files(&directory)?;
    let runtime = app.state::<Runtime>();
    runtime.stop();
    runtime.simulated.store(false, Ordering::SeqCst);
    let flag = Arc::new(AtomicBool::new(false));
    *runtime.stop.lock().map_err(|_| "Watcher lock failed")? = Some(flag.clone());
    let live = runtime.disk.clone();
    let app = app.clone();
    live.lock()
        .map_err(|_| "Database lock failed")?
        .set_pref("journal_directory", &json!(directory.to_string_lossy()))?;
    connection(
        &app,
        json!({"status":"Importing","directory":directory.to_string_lossy()}),
    );
    std::thread::spawn(move || {
        let (sender, receiver) = std::sync::mpsc::sync_channel(128);
        let overflow = Arc::new(AtomicBool::new(false));
        let missed = overflow.clone();
        let mut watcher = match notify::recommended_watcher(move |event| {
            if sender.try_send(event).is_err() {
                missed.store(true, Ordering::Relaxed);
            }
        }) {
            Ok(w) => w,
            Err(e) => {
                connection(&app, json!({"status":"Error","message":e.to_string()}));
                return;
            }
        };
        if let Err(e) = watcher.watch(&directory, RecursiveMode::NonRecursive) {
            connection(&app, json!({"status":"Error","message":e.to_string()}));
            return;
        }
        let mut hud_session = 0;
        let mut scan_once = |historical, changed: Option<&[PathBuf]>| -> Result<bool> {
            if flag.load(Ordering::SeqCst) {
                return Ok(false);
            }
            let mut db = live.lock().map_err(|_| "Database lock failed")?;
            if flag.load(Ordering::SeqCst) {
                return Ok(false);
            }
            let added = match changed {
                Some(paths) => journal::scan_changed(&mut db, &directory, paths)?,
                None => journal::scan(&mut db, &directory, historical)?,
            };
            if changed.is_none() || added > 0 {
                hud_session = crate::hud_telemetry::Production::session_boundary(&db, &directory)?;
            }
            let (snapshots, status) =
                journal::reconcile_companions_with_status(&mut db, &directory)?;
            let hud = app.state::<crate::tactical_hud_desktop::HudRuntime>();
            if !flag.load(Ordering::SeqCst) {
                let speech = hud.observe(
                    &app,
                    crate::hud_telemetry::Poll {
                        db: &db,
                        directory: &directory,
                        status: status.as_ref(),
                        session_ms: hud_session,
                        historical,
                        journal_changed: added > 0 || changed.is_none(),
                    },
                );
                drop(db);
                if !speech.is_empty() && !flag.load(Ordering::SeqCst) {
                    crate::voice::hud_announcements(&app, speech);
                }
            }
            Ok(added > 0 || snapshots)
        };
        if let Err(e) = scan_once(true, None) {
            connection(&app, json!({"status":"Error","message":e}));
            return;
        }
        if flag.load(Ordering::SeqCst) {
            return;
        }
        connection(
            &app,
            json!({"status":"Watching","directory":directory.to_string_lossy(),"last_sync":Utc::now().to_rfc3339()}),
        );
        let mut recovery = std::time::Instant::now();
        while !flag.load(Ordering::SeqCst) {
            let event = receiver.recv_timeout(Duration::from_secs(1));
            let mut paths = match event {
                Ok(Ok(event)) if !matches!(event.kind, notify::EventKind::Access(_)) => event.paths,
                Ok(Ok(_)) => continue,
                Ok(Err(_)) => vec![],
                Err(_) if recovery.elapsed() > Duration::from_secs(30) => vec![],
                Err(_) => continue,
            };
            let mut full_scan = paths.is_empty()
                || overflow.swap(false, Ordering::Relaxed)
                || recovery.elapsed() > Duration::from_secs(30);
            // Coalesce notifications generated by the same file append.
            std::thread::sleep(Duration::from_millis(20));
            while let Ok(event) = receiver.try_recv() {
                match event {
                    Ok(event) if !matches!(event.kind, notify::EventKind::Access(_)) => {
                        full_scan |= event.paths.is_empty();
                        paths.extend(event.paths);
                    }
                    Err(_) => full_scan = true,
                    _ => {}
                }
            }
            match scan_once(false, if full_scan { None } else { Some(&paths) }) {
                Ok(true) => connection(
                    &app,
                    json!({"status":"Watching","directory":directory.to_string_lossy(),"last_sync":Utc::now().to_rfc3339()}),
                ),
                Ok(false) => {}
                Err(e) => connection(
                    &app,
                    json!({"status":"Error","message":e,"directory":directory.to_string_lossy()}),
                ),
            }
            if full_scan {
                recovery = std::time::Instant::now();
            }
        }
    });
    Ok(())
}
#[tauri::command]
fn get_snapshot(app: tauri::AppHandle) -> Result<Value> {
    publish_main(&app);
    app.state::<Runtime>()
        .publication
        .lock()
        .map_err(|_| "Snapshot lock failed")?
        .snapshot()
        .ok_or_else(|| "Snapshot unavailable".into())
}
#[tauri::command]
fn detect_directory() -> Option<String> {
    journal::default_directory()
        .filter(|p| p.is_dir())
        .map(|p| p.to_string_lossy().into_owned())
}
#[tauri::command]
fn connect_journal(app: tauri::AppHandle, directory: String) -> Result<()> {
    connect(&app, PathBuf::from(directory))
}
#[tauri::command]
fn disconnect_journal(app: tauri::AppHandle) {
    let r = app.state::<Runtime>();
    r.stop();
    connection(&app, json!({"status":"Disconnected"}));
}
#[tauri::command]
fn select_commander(app: tauri::AppHandle, id: String) -> Result<()> {
    let runtime = app.state::<Runtime>();
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    if !db.state.commanders.contains_key(&id) {
        return Err("Commander not found".into());
    }
    // Selected display profile is separate from ingestion attribution.
    db.set_pref("selected_commander", &json!(id))?;
    drop(db);
    runtime
        .disk
        .lock()
        .map_err(|_| "Preferences lock failed")?
        .set_pref("surface_selected", &json!(id))?;
    crate::voice::sync_context(&app);
    crate::surface::publish(&app);
    crate::explorer_overlay::publish(&app);
    crate::carrier_overlay::publish(&app);
    crate::navigation_overlay::publish(&app);
    Ok(())
}
#[tauri::command]
fn get_preference(runtime: State<Runtime>, key: String) -> Result<Option<Value>> {
    runtime
        .disk
        .lock()
        .map_err(|_| "Database lock failed")?
        .get_pref(&key)
}
#[tauri::command]
fn set_preference(
    app: tauri::AppHandle,
    runtime: State<Runtime>,
    key: String,
    value: Value,
) -> Result<()> {
    if key.len() > 100 || value.to_string().len() > 1_000_000 {
        return Err("Preference exceeds size limit".into());
    }
    if crate::db::is_backend_preference(&key) {
        return Err("This setting is managed by the app and cannot be changed here".into());
    }
    let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
    db.set_pref(&key, &value)?;
    if key == "tactical_hud_v1" {
        crate::tactical_hud_desktop::update_preferences(&app, &db, &value);
    }
    Ok(())
}
#[tauri::command]
fn set_explorer_workspace(
    app: tauri::AppHandle,
    runtime: State<Runtime>,
    scope: String,
    value: Value,
) -> Result<()> {
    let (mode, id) = scope.split_once(':').ok_or("Invalid Explorer scope")?;
    if !["live", "replay"].contains(&mode)
        || scope.len() > 150
        || value.to_string().len() > 5_000_000
    {
        return Err("Invalid Explorer preferences or size limit exceeded".into());
    }
    if (mode == "replay") != runtime.simulated.load(Ordering::SeqCst) {
        return Err("Commander mode changed; save the plan again".into());
    }
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    if !db.state.commanders.contains_key(id) && id != "unassigned" {
        return Err("Unknown Explorer Commander".into());
    }
    drop(db);
    runtime
        .disk
        .lock()
        .map_err(|_| "Preferences lock failed")?
        .set_pref(&format!("explorer_workspace:{scope}"), &value)?;
    crate::explorer_overlay::publish(&app);
    Ok(())
}
#[tauri::command]
fn diagnostics(runtime: State<Runtime>) -> Result<Value> {
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    Ok(
        json!({"database_path":runtime.database_path,"events_processed":db.state.events_processed,"errors":db.diagnostics()?,"mode":if runtime.simulated.load(Ordering::SeqCst){"Simulated"}else{"Local journals"}}),
    )
}
#[tauri::command]
fn export_backup(runtime: State<Runtime>, path: String) -> Result<()> {
    let target = PathBuf::from(path);
    if target.extension().and_then(|x| x.to_str()) != Some("sqlite") {
        return Err("Use a .sqlite backup file".into());
    }
    // Compare real locations, so `..` segments and links cannot slip a backup into a journal folder.
    if target.file_name().is_none() {
        return Err("Choose a backup file name".into());
    }
    let folder = match target.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent,
        _ => return Err("Choose a folder for the backup".into()),
    };
    let folder = folder
        .canonicalize()
        .map_err(|_| "The backup folder does not exist")?;
    let connected = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        db.get_pref("journal_directory")?
            .and_then(|v| v.as_str().map(PathBuf::from))
    };
    let journal_folders = [journal::default_directory(), connected]
        .into_iter()
        .flatten()
        .filter_map(|dir| dir.canonicalize().ok());
    for journals in journal_folders {
        if folder.starts_with(&journals) {
            return Err("Backups cannot be written into the game journal directory".into());
        }
    }
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    db.backup(&target)
}
#[tauri::command]
fn start_demo(app: tauri::AppHandle) -> Result<()> {
    let r = app.state::<Runtime>();
    r.stop();
    r.simulated.store(true, Ordering::SeqCst);
    let mut db = r.replay.lock().map_err(|_| "Database lock failed")?;
    *db = Database::memory()?;
    let events: Vec<Value> = include_str!("../../fixtures/demo.jsonl")
        .lines()
        .map(|line| serde_json::from_str(line).map_err(|e| e.to_string()))
        .collect::<Result<_>>()?;
    let mut state = GalaxyState::default();
    for event in events {
        state.apply(&event, "Simulated replay fixture", true);
    }
    db.save_state(state)?;
    drop(db);
    connection(
        &app,
        json!({"status":"Simulated","last_sync":Utc::now().to_rfc3339()}),
    );
    Ok(())
}
#[tauri::command]
fn advance_demo(app: tauri::AppHandle) -> Result<()> {
    let r = app.state::<Runtime>();
    if !r.simulated.load(Ordering::SeqCst) {
        return Err("Replay controls are available only in simulated mode".into());
    }
    let mut db = r.replay.lock().map_err(|_| "Database lock failed")?;
    let mut next = db.state.clone();
    let stamp = Utc::now().to_rfc3339();
    next.apply(&json!({"event":"MaterialCollected","timestamp":stamp,"Name":"iron","Category":"Raw","Count":3}),"Simulated replay step",false);
    next.apply(&json!({"event":"FSDJump","timestamp":stamp,"StarSystem":if next.commanders["DEMO:Live"].system["StarSystem"]=="Sol" {"Shinrarta Dezhra"} else {"Sol"},"StarPos":[0,0,0],"SystemSecurity":"$SYSTEM_SECURITY_high;","SystemAllegiance":"Independent"}),"Simulated replay step",false);
    next.apply(&json!({"event":"FSSSignalDiscovered","timestamp":stamp,"SignalName":"High Grade Emissions","USSType":"$USS_Type_VeryValuableSalvage;","TimeRemaining":900,"ThreatLevel":0}),"Simulated replay step",false);
    db.save_state(next)?;
    drop(db);
    publish(&app);
    Ok(())
}
fn exobiology_access(
    runtime: &Runtime,
    db: &Database,
    scope: &str,
    system: &str,
    address: &str,
) -> Result<()> {
    if runtime.simulated.load(Ordering::SeqCst) || !scope.starts_with("live:") {
        return Err("Community exobiology lookups are disabled during replay".into());
    }
    if db.get_pref("exobiology_canonn_opt_in")? != Some(json!(true)) {
        return Err("Enable Canonn read-only lookups in Exobiology settings first".into());
    }
    let c = db
        .state
        .commanders
        .get(scope.trim_start_matches("live:"))
        .ok_or("Unknown Commander")?;
    if c.system["StarSystem"]
        .as_str()
        .is_none_or(|s| !s.eq_ignore_ascii_case(system))
        || (!address.is_empty() && c.explorer.current_system != address)
    {
        return Err("Exobiology system changed; use the current location".into());
    }
    let prefs = db
        .get_pref(&format!("explorer_workspace:{scope}"))?
        .unwrap_or(json!({}));
    if prefs["intelligence"]["enabled"] == false || prefs["intelligence"]["community"] == false {
        return Err("Community exobiology intelligence is disabled".into());
    }
    Ok(())
}
#[tauri::command]
async fn query_exobiology(
    runtime: State<'_, Runtime>,
    scope: String,
    system: String,
    address: String,
    refresh: bool,
    cache_only: bool,
) -> Result<ProviderResult> {
    crate::exobiology_provider::source(&system, &address)?;
    let key = format!(
        "Canonn:exobiology:{}:{address}",
        system.trim().to_lowercase()
    );
    let cached = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        exobiology_access(&runtime, &db, &scope, &system, &address)?;
        let raw: Option<String> = db
            .connection
            .query_row("SELECT data FROM external_cache WHERE key=?", [&key], |r| {
                r.get(0)
            })
            .optional()
            .map_err(|e| e.to_string())?;
        raw.and_then(|s| serde_json::from_str::<ProviderResult>(&s).ok())
    };
    if cache_only
        || (!refresh
            && cached
                .as_ref()
                .is_some_and(|c| c.expires_at > Utc::now().to_rfc3339()))
    {
        return cached
            .map(|mut c| {
                c.classification = "CACHED".into();
                if c.expires_at < Utc::now().to_rfc3339() {
                    c.warning =
                        Some("Offline/automatic refresh disabled; stale Canonn cache".into());
                }
                c
            })
            .ok_or("No cached Canonn data; journal evidence remains available".into());
    }
    {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        let now = Utc::now().timestamp();
        let retry = db
            .get_pref("exobiology_canonn_retry_after")?
            .and_then(|v| v.as_i64())
            .unwrap_or(0);
        if now < retry {
            return cached
                .map(|mut c| {
                    c.classification = "CACHED".into();
                    c.warning = Some(format!(
                        "Canonn refresh throttled until {retry}; showing cached data"
                    ));
                    c
                })
                .ok_or("Canonn refresh throttled; retry shortly".into());
        }
        db.set_pref("exobiology_canonn_retry_after", &json!(now + 5))?;
    }
    let response = crate::exobiology_provider::fetch(&system, &address).await;
    let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
    exobiology_access(&runtime, &db, &scope, &system, &address)?;
    match response {
        Ok(result) => {
            db.connection.execute("INSERT INTO external_cache(key,provider,retrieved,expires,data) VALUES(?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET retrieved=excluded.retrieved,expires=excluded.expires,data=excluded.data",params![key,result.provider,result.retrieved_at,result.expires_at,serde_json::to_string(&result).map_err(|e|e.to_string())?]).map_err(|e|e.to_string())?;
            Ok(result)
        }
        Err(error) => {
            if let Some(seconds) = error.retry_after {
                db.set_pref(
                    "exobiology_canonn_retry_after",
                    &json!(Utc::now().timestamp() + seconds),
                )?;
            }
            cached
                .map(|mut c| {
                    c.classification = "CACHED".into();
                    c.warning = Some(format!("{}; showing stale community cache", error.message));
                    c
                })
                .ok_or(error.message)
        }
    }
}
#[tauri::command]
fn clear_exobiology_cache(runtime: State<Runtime>) -> Result<()> {
    runtime
        .disk
        .lock()
        .map_err(|_| "Database lock failed")?
        .connection
        .execute(
            "DELETE FROM external_cache WHERE provider='Canonn' AND key LIKE 'Canonn:exobiology:%'",
            [],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}
#[tauri::command]
async fn query_route_systems(
    runtime: State<'_, Runtime>,
    systems: Vec<String>,
    cache_only: bool,
) -> Result<ProviderResult> {
    let systems = crate::route_knowledge::names(&systems)?;
    let key = format!(
        "EDSM:route:{}",
        serde_json::to_string(&systems).map_err(|e| e.to_string())?
    );
    let allowed = |db: &Database| -> Result<()> {
        if runtime.simulated.load(Ordering::SeqCst) {
            return Err("Route lookups are disabled during replay".into());
        }
        if db.get_pref("external_opt_in")? != Some(json!(true)) {
            return Err("Enable EDSM system lookups in Settings".into());
        }
        Ok(())
    };
    {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        allowed(&db)?;
        let cached: Option<String> = db
            .connection
            .query_row("SELECT data FROM external_cache WHERE key=?", [&key], |r| {
                r.get(0)
            })
            .optional()
            .map_err(|e| e.to_string())?;
        if let Some(mut report) =
            cached.and_then(|s| serde_json::from_str::<ProviderResult>(&s).ok())
        {
            if report.expires_at > Utc::now().to_rfc3339() {
                report.classification = "CACHED".into();
                return Ok(report);
            }
        }
        if cache_only {
            return Err(
                "No current cached EDSM route report; connect the journal watcher to refresh"
                    .into(),
            );
        }
        let previous = db
            .get_pref("route_edsm_last_request")?
            .and_then(|v| v.as_i64())
            .unwrap_or(0);
        let now = Utc::now().timestamp_millis();
        if now - previous < 2000 {
            return Err("EDSM route checks are throttled; retry shortly".into());
        }
        db.set_pref("route_edsm_last_request", &json!(now))?;
    }
    let result = crate::route_knowledge::fetch(&systems).await?;
    let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
    allowed(&db)?;
    db.connection.execute("INSERT INTO external_cache(key,provider,retrieved,expires,data) VALUES(?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET retrieved=excluded.retrieved,expires=excluded.expires,data=excluded.data",params![key,result.provider,result.retrieved_at,result.expires_at,serde_json::to_string(&result).map_err(|e|e.to_string())?]).map_err(|e|e.to_string())?;
    Ok(result)
}
#[tauri::command]
async fn query_galaxy(
    runtime: State<'_, Runtime>,
    kind: String,
    system: String,
    refresh: bool,
    radius: Option<u32>,
) -> Result<ProviderResult> {
    providers::endpoint(&kind)?;
    if runtime.simulated.load(Ordering::SeqCst) {
        return Err("External galaxy lookups are disabled during replay".into());
    }
    let radius = providers::radius(radius)?;
    let system = system.trim().to_string();
    let key = format!("EDSM:{kind}:{system}:{radius}");
    let cached = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        if db.get_pref("external_opt_in")? != Some(json!(true)) {
            return Err("Enable EDSM system lookups in Settings. This sends the queried system name to EDSM.".into());
        }
        let raw: Option<String> = db
            .connection
            .query_row("SELECT data FROM external_cache WHERE key=?", [&key], |r| {
                r.get(0)
            })
            .optional()
            .map_err(|e| e.to_string())?;
        raw.and_then(|s| serde_json::from_str::<ProviderResult>(&s).ok())
    };
    if !refresh {
        if let Some(c) = &cached {
            if c.expires_at > Utc::now().to_rfc3339() {
                let mut c = c.clone();
                c.classification = "CACHED".into();
                return Ok(c);
            }
        }
    }
    {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        let throttle_key = format!("provider_last_request:{kind}:{system}");
        let previous = db
            .get_pref(&throttle_key)?
            .and_then(|v| v.as_i64())
            .unwrap_or(0);
        let now = Utc::now().timestamp();
        if now - previous < 2 {
            if let Some(mut c) = cached {
                c.classification = "CACHED".into();
                c.warning = Some("Refresh throttled; showing cached community data.".into());
                return Ok(c);
            }
            return Err("EDSM requests are throttled. Wait two seconds before retrying.".into());
        }
        db.set_pref(&throttle_key, &json!(now))?;
    }
    match providers::edsm(&kind, &system, radius).await {
        Ok(result) => {
            let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
            if runtime.simulated.load(Ordering::SeqCst)
                || db.get_pref("external_opt_in")? != Some(json!(true))
            {
                return Err("Galaxy consent or replay state changed".into());
            }
            db.connection.execute("INSERT INTO external_cache(key,provider,retrieved,expires,data) VALUES(?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET retrieved=excluded.retrieved,expires=excluded.expires,data=excluded.data",params![key,result.provider,result.retrieved_at,result.expires_at,serde_json::to_string(&result).map_err(|e|e.to_string())?]).map_err(|e|e.to_string())?;
            Ok(result)
        }
        Err(e) => {
            let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
            if runtime.simulated.load(Ordering::SeqCst)
                || db.get_pref("external_opt_in")? != Some(json!(true))
            {
                return Err("Galaxy consent or replay state changed".into());
            }
            if let Some(mut c) = cached {
                c.classification = "CACHED".into();
                c.warning = Some(format!(
                    "{e} Showing stale cache; retrieved {}",
                    c.retrieved_at
                ));
                Ok(c)
            } else {
                Err(e)
            }
        }
    }
}
#[tauri::command]
async fn query_markets(
    runtime: State<'_, Runtime>,
    search: crate::markets::MarketSearch,
    refresh: bool,
) -> Result<ProviderResult> {
    crate::markets::validate(&search)?;
    if runtime.simulated.load(Ordering::SeqCst) {
        return Err("External market searches are disabled during replay".into());
    }
    let key = format!(
        "Markets:{}",
        serde_json::to_string(&search).map_err(|e| e.to_string())?
    );
    let (cached, spansh, eddata) = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        let spansh = db.get_pref("spansh_opt_in")? == Some(json!(true));
        let eddata = db.get_pref("eddata_opt_in")? == Some(json!(true));
        let raw: Option<String> = db
            .connection
            .query_row("SELECT data FROM external_cache WHERE key=?", [&key], |r| {
                r.get(0)
            })
            .optional()
            .map_err(|e| e.to_string())?;
        (
            raw.and_then(|s| serde_json::from_str::<ProviderResult>(&s).ok()),
            spansh,
            eddata,
        )
    };
    let allowed = |p: &str| if p == "Spansh" { spansh } else { eddata };
    let cached = cached.filter(|c| allowed(&c.provider));
    if !refresh {
        if let Some(mut c) = cached
            .clone()
            .filter(|c| c.expires_at > Utc::now().to_rfc3339())
        {
            c.classification = "CACHED".into();
            return Ok(c);
        }
    }
    let providers: Vec<&str> = if search.provider == "Spansh" || search.provider == "EDData" {
        vec![search.provider.as_str()]
    } else {
        vec!["Spansh", "EDData"]
    }
    .into_iter()
    .filter(|p| allowed(p))
    .collect();
    if providers.is_empty() {
        return Err("Enable Spansh in Settings or grant EDData consent in Commodities. Only search filters are sent.".into());
    }
    {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        let now = Utc::now().timestamp_millis();
        let previous = db
            .get_pref("market_last_request")?
            .and_then(|v| v.as_i64())
            .unwrap_or(0);
        if now - previous < 2000 {
            if let Some(mut c) = cached.clone() {
                c.classification = "CACHED".into();
                c.warning = Some("Market refresh throttled; cached observations shown".into());
                return Ok(c);
            }
            return Err("Market searches are throttled. Wait two seconds.".into());
        }
        db.set_pref("market_last_request", &json!(now))?;
    }
    let mut errors = Vec::new();
    for provider in providers {
        {
            let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
            if runtime.simulated.load(Ordering::SeqCst)
                || db.get_pref(if provider == "Spansh" {
                    "spansh_opt_in"
                } else {
                    "eddata_opt_in"
                })? != Some(json!(true))
            {
                return Err(
                    "Market consent or replay state changed before provider fallback".into(),
                );
            }
        }
        match crate::markets::fetch(&search, provider).await {
            Ok(mut result) => {
                if !errors.is_empty() {
                    result.warning = Some(format!(
                        "{}; fallback to {provider}. {}",
                        errors.join("; "),
                        result.warning.unwrap_or_default()
                    ));
                }
                let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
                if db.get_pref(if provider == "Spansh" {
                    "spansh_opt_in"
                } else {
                    "eddata_opt_in"
                })? != Some(json!(true))
                    || runtime.simulated.load(Ordering::SeqCst)
                {
                    return Err("Market consent or replay state changed".into());
                }
                db.connection.execute("INSERT INTO external_cache(key,provider,retrieved,expires,data) VALUES(?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET provider=excluded.provider,retrieved=excluded.retrieved,expires=excluded.expires,data=excluded.data",params![key,result.provider,result.retrieved_at,result.expires_at,serde_json::to_string(&result).map_err(|e|e.to_string())?]).map_err(|e|e.to_string())?;
                return Ok(result);
            }
            Err(e) => errors.push(e),
        }
    }
    if let Some(mut c) = cached {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        if runtime.simulated.load(Ordering::SeqCst)
            || db.get_pref(if c.provider == "Spansh" {
                "spansh_opt_in"
            } else {
                "eddata_opt_in"
            })? != Some(json!(true))
        {
            return Err("Market consent or replay state changed".into());
        }
        c.classification = "CACHED".into();
        c.warning = Some(format!(
            "{}; stale cache shown. Observation times are unchanged.",
            errors.join("; ")
        ));
        return Ok(c);
    }
    Err(errors.join("; "))
}
#[tauri::command]
async fn query_spansh(
    runtime: State<'_, Runtime>,
    search: providers::NearbySearch,
    refresh: bool,
) -> Result<ProviderResult> {
    providers::spansh_payload(&search)?;
    if runtime.simulated.load(Ordering::SeqCst) {
        return Err("External searches are disabled during simulated replay".into());
    }
    let key = format!(
        "Spansh:{}",
        serde_json::to_string(&search).map_err(|e| e.to_string())?
    );
    let cached = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        if db.get_pref("spansh_opt_in")? != Some(json!(true)) {
            return Err("Enable Spansh nearby searches in Settings. Only reference system and search filters are shared.".into());
        }
        let raw: Option<String> = db
            .connection
            .query_row("SELECT data FROM external_cache WHERE key=?", [&key], |r| {
                r.get(0)
            })
            .optional()
            .map_err(|e| e.to_string())?;
        raw.and_then(|s| serde_json::from_str::<ProviderResult>(&s).ok())
    };
    if !refresh {
        if let Some(c) = &cached {
            if c.expires_at > Utc::now().to_rfc3339() {
                let mut c = c.clone();
                c.classification = "CACHED".into();
                return Ok(c);
            }
        }
    }
    // Pacing and backoff are shared with every other Spansh request in spansh_gate.
    match providers::spansh(&search).await {
        Ok(result) => {
            let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
            if runtime.simulated.load(Ordering::SeqCst)
                || db.get_pref("spansh_opt_in")? != Some(json!(true))
            {
                return Err("Search consent or replay state changed".into());
            }
            db.connection.execute("INSERT INTO external_cache(key,provider,retrieved,expires,data) VALUES(?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET retrieved=excluded.retrieved,expires=excluded.expires,data=excluded.data", params![key,result.provider,result.retrieved_at,result.expires_at,serde_json::to_string(&result).map_err(|e|e.to_string())?]).map_err(|e|e.to_string())?;
            Ok(result)
        }
        Err(e) => {
            let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
            if runtime.simulated.load(Ordering::SeqCst)
                || db.get_pref("spansh_opt_in")? != Some(json!(true))
            {
                return Err("Search consent or replay state changed".into());
            }
            if let Some(mut c) = cached {
                c.classification = "CACHED".into();
                c.warning = Some(format!(
                    "{e}. Stale cache shown; retrieved {}",
                    c.retrieved_at
                ));
                Ok(c)
            } else {
                Err(e)
            }
        }
    }
}
#[tauri::command]
fn save_build(runtime: State<Runtime>, build: Value) -> Result<()> {
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    let owner = build["commanderId"]
        .as_str()
        .unwrap_or(db.state.active.as_deref().unwrap_or("local"));
    db.save_build(&build, owner)
}
#[tauri::command]
fn delete_build(runtime: State<Runtime>, id: String, commander_id: String) -> Result<()> {
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    db.delete_build(&id, &commander_id)
}
#[tauri::command]
fn list_builds(runtime: State<Runtime>, commander_id: Option<String>) -> Result<Vec<Value>> {
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database lock failed")?;
    let mut stmt = db
        .connection
        .prepare("SELECT data FROM saved_builds WHERE commander=? OR commander='local' ORDER BY updated DESC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(
            [commander_id
                .as_deref()
                .or(db.state.active.as_deref())
                .unwrap_or("local")],
            |r| r.get::<_, String>(0),
        )
        .map_err(|e| e.to_string())?;
    rows.map(|s| {
        s.map_err(|e| e.to_string())
            .and_then(|s| serde_json::from_str(&s).map_err(|e| e.to_string()))
    })
    .collect()
}
#[tauri::command]
fn set_api_key(key: String) -> Result<()> {
    ai::save_key(&key)
}
#[tauri::command]
fn api_key_configured() -> bool {
    ai::configured()
}
#[tauri::command]
async fn ask_ai(
    runtime: State<'_, Runtime>,
    question: String,
    model: String,
    commander_id: String,
) -> Result<Value> {
    let commander = {
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        if db.get_pref("ai_opt_in")? != Some(json!(true)) {
            return Err("Enable on-demand AI sharing consent in Settings first".into());
        }
        drop(db);
        let active = runtime.state_db();
        let db = active.lock().map_err(|_| "Database lock failed")?;
        db.state
            .commanders
            .get(&commander_id)
            .cloned()
            .ok_or("Select an imported commander first")?
    };
    let (builds, reports) = {
        let active = runtime.state_db();
        let db = active.lock().map_err(|_| "Database lock failed")?;
        let mut statement=db.connection.prepare("SELECT data FROM saved_builds WHERE commander=? OR commander='local' ORDER BY updated DESC LIMIT 10").map_err(|e|e.to_string())?;
        let rows = statement
            .query_map([&commander_id], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())?;
        let builds: Vec<Value> = rows
            .filter_map(|r| r.ok().and_then(|s| serde_json::from_str(&s).ok()))
            .collect();
        drop(statement);
        drop(db);
        let db = runtime.disk.lock().map_err(|_| "Database lock failed")?;
        let edsm = db.get_pref("external_opt_in")? == Some(json!(true));
        let spansh = db.get_pref("spansh_opt_in")? == Some(json!(true));
        let eddata = db.get_pref("eddata_opt_in")? == Some(json!(true));
        let mut statement = db
            .connection
            .prepare("SELECT provider,data FROM external_cache ORDER BY retrieved DESC LIMIT 30")
            .map_err(|e| e.to_string())?;
        let rows = statement
            .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
            .map_err(|e| e.to_string())?;
        let reports: Vec<Value> = rows
            .filter_map(|r| r.ok())
            .filter(|(p, _)| {
                !runtime.simulated.load(Ordering::SeqCst)
                    && ((p == "EDSM" && edsm)
                        || (p == "Spansh" && spansh)
                        || (p == "EDData" && eddata))
            })
            .filter_map(|(_, s)| serde_json::from_str::<ProviderResult>(&s).ok())
            .take(6)
            .map(|mut r| {
                r.classification = "CACHED".into();
                if let Some(rows) = r.data["results"].as_array_mut() {
                    rows.truncate(10);
                }
                json!(r)
            })
            .collect();
        (builds, reports)
    };
    ai::ask(question, model, commander, builds, reports).await
}
#[tauri::command]
fn get_build_info(app: tauri::AppHandle) -> Value {
    json!({
        "version": app.package_info().version.to_string(),
        "identifier": app.config().identifier,
        "preview": cfg!(feature = "preview"),
        "updatesEnabled": !cfg!(feature = "preview"),
        "defaultDataDirectory": app.path().app_data_dir().ok(),
        "webviewDataDirectory": app.path().app_local_data_dir().ok()
    })
}

pub fn run() {
    let builder = tauri::Builder::default()
        .manage(crate::navigation_desktop::Lookups::default())
        .plugin(tauri_plugin_dialog::init());
    #[cfg(not(feature = "preview"))]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    builder
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    // Hidden companion windows would otherwise keep the process alive.
                    api.prevent_close();
                    window.app_handle().exit(0);
                }
            }
        })
        .setup(|app| {
            if let Ok(directory) = app.path().app_log_dir() {
                if let Some(guard) = crate::logging::init(&directory) {
                    app.manage(guard);
                }
            }
            if cfg!(feature = "preview")
                && ![
                    "com.frameshift.command.engineering-preview",
                    "com.frameshift.command.materials-preview",
                    "com.frameshift.command.console-preview",
                    "com.frameshift.command.trading-preview",
                    "com.frameshift.command.mining-preview",
                    "com.frameshift.command.ships-preview",
                    "com.frameshift.command.system-preview",
                    "com.frameshift.command.powerplay-preview",
                    "com.frameshift.command.explorer-preview",
                    "com.frameshift.command.preview",
                ]
                .contains(&app.config().identifier.as_str())
            {
                return Err(std::io::Error::other(
                    "Preview requires its isolated application identifier",
                )
                .into());
            }
            let override_key = if cfg!(feature = "preview") {
                "FRAMESHIFT_PREVIEW_DATA_DIR"
            } else {
                "FRAMESHIFT_DATA_DIR"
            };
            let dir = std::env::var_os(override_key)
                .map(PathBuf::from)
                .unwrap_or(app.path().app_data_dir()?);
            // Window config uses client dimensions. Start the preview at a 1080×960 outer
            // window, including the native title bar, for the primary half-monitor layout.
            #[cfg(feature = "preview")]
            if let Some(window) = app.get_webview_window("main") {
                if let (Ok(outer), Ok(inner)) = (window.outer_size(), window.inner_size()) {
                    let target_width = 1080_u32;
                    let width =
                        target_width.saturating_sub(outer.width.saturating_sub(inner.width));
                    let height = 960_u32.saturating_sub(outer.height.saturating_sub(inner.height));
                    window.set_size(tauri::PhysicalSize::new(width, height))?;
                }
            }
            std::fs::create_dir_all(&dir)?;
            let database_path = dir.join("frameshift.sqlite");
            let database = Database::open(&database_path).map_err(std::io::Error::other)?;
            let saved = database
                .get_pref("journal_directory")
                .map_err(std::io::Error::other)?
                .and_then(|v| v.as_str().map(PathBuf::from));
            app.manage(Runtime {
                disk: Arc::new(Mutex::new(database)),
                replay: Arc::new(Mutex::new(
                    Database::memory().map_err(std::io::Error::other)?,
                )),
                simulated: AtomicBool::new(false),
                stop: Mutex::new(None),
                status: Mutex::new(json!({"status":"Disconnected"})),
                database_path,
                publication: Mutex::new(Default::default()),
            });
            #[cfg(windows)]
            if let Some(window) = app.get_webview_window("main") {
                crate::renderer_recovery::install(&window).map_err(std::io::Error::other)?;
            }
            crate::tactical_hud_desktop::initialize(app.handle());
            crate::explorer_overlay::initialize(app.handle()).map_err(std::io::Error::other)?;
            crate::carrier_overlay::initialize(app.handle()).map_err(std::io::Error::other)?;
            crate::navigation_overlay::initialize(app.handle()).map_err(std::io::Error::other)?;
            crate::voice::initialize(app.handle()).map_err(std::io::Error::other)?;
            if let Some(path) = saved.filter(|p| p.is_dir()) {
                if let Err(e) = connect(app.handle(), path) {
                    connection(app.handle(), json!({"status":"Error","message":e}));
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            crate::tactical_hud_desktop::tactical_hud_sync,
            crate::tactical_hud_desktop::tactical_hud_status,
            crate::tactical_hud_desktop::tactical_hud_action,
            crate::tactical_hud_desktop::tactical_hud_production,
            crate::tactical_hud_desktop::tactical_hud_mining,
            crate::tactical_hud_desktop::tactical_hud_mining_replay,
            crate::tactical_hud_desktop::tactical_hud_mining_control,
            crate::tactical_hud_desktop::tactical_hud_exobiology,
            crate::tactical_hud_desktop::tactical_hud_exobiology_control,
            crate::tactical_hud_desktop::tactical_hud_exobiology_replay,
            crate::tactical_hud_desktop::tactical_hud_capabilities,
            crate::tactical_hud_desktop::tactical_hud_export,
            crate::tactical_hud_desktop::tactical_hud_notice,
            crate::tactical_hud_desktop::tactical_hud_replay,
            crate::operations_desktop::operations_control,
            crate::navigation_desktop::navigation_action,
            crate::navigation_desktop::navigation_open_planner,
            crate::navigation_desktop::navigation_lookup,
            crate::navigation_desktop::navigation_cancel_lookup,
            crate::navigation_overlay::get_navigation_overlay,
            crate::navigation_overlay::configure_navigation_overlay,
            crate::navigation_overlay::navigation_overlay_action,
            crate::carrier_overlay::get_carrier_state,
            crate::carrier_overlay::configure_carrier_overlay,
            crate::carrier_overlay::carrier_overlay_action,
            crate::voice::voice_status,
            crate::voice::voice_configure,
            crate::voice::voice_enqueue,
            crate::voice::voice_stop,
            crate::voice::voice_refresh,
            crate::voice::voice_test,
            crate::voice::voice_sample,
            crate::voice_library_desktop::voice_library_status,
            crate::voice_library_desktop::voice_library_install,
            crate::voice_library_desktop::voice_library_cancel,
            crate::voice_library_desktop::voice_library_configure,
            crate::voice_library_desktop::voice_library_maintain,
            crate::powerplay_intelligence_desktop::query_powerplay_intelligence,
            crate::powerplay_intelligence_desktop::powerplay_key_configured,
            crate::powerplay_intelligence_desktop::set_powerplay_key,
            crate::powerplay_intelligence_desktop::clear_powerplay_cache,
            crate::powerplay_desktop::powerplay_history,
            crate::powerplay_desktop::set_powerplay_workspace,
            crate::explorer_overlay::notification_overlay_status,
            crate::explorer_overlay::notification_overlay_present,
            crate::explorer_overlay::notification_overlay_ready,
            crate::explorer_overlay::notification_sound,
            crate::surface::get_surface_state,
            crate::surface::set_exobiology_target,
            crate::surface::set_surface_target,
            crate::surface::surface_window,
            crate::surface::set_surface_settings,
            get_build_info,
            get_snapshot,
            detect_directory,
            connect_journal,
            disconnect_journal,
            select_commander,
            get_preference,
            set_preference,
            set_explorer_workspace,
            diagnostics,
            export_backup,
            start_demo,
            advance_demo,
            query_galaxy,
            query_route_systems,
            query_exobiology,
            clear_exobiology_cache,
            query_spansh,
            query_markets,
            save_build,
            delete_build,
            list_builds,
            set_api_key,
            api_key_configured,
            ask_ai
        ])
        .build(tauri::generate_context!())
        .expect(
            "FrameShift Command failed to initialize. See database recovery guidance in README.",
        )
        .run(|app, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                if let Some(runtime) = app.try_state::<Runtime>() {
                    runtime.stop();
                }
                crate::tactical_hud_desktop::shutdown(app);
                crate::voice::shutdown(app);
            }
        });
}
