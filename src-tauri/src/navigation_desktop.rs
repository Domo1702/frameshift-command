use crate::flight_recorder::trace::{Operation, Outcome, Span};
use crate::{desktop::Runtime, localization::LocalizedMessage as Message, navigation};
use serde_json::{json, Value};
use std::{
    collections::BTreeMap,
    sync::{atomic::Ordering, Mutex},
};
use tauri::Manager;
#[derive(Default)]
pub struct Lookups(pub Mutex<BTreeMap<String, tokio::task::AbortHandle>>);
#[tauri::command]
pub fn navigation_action(
    app: tauri::AppHandle,
    commander_id: String,
    demo: bool,
    request: navigation::NavigationAction,
) -> crate::error::CommandResult<()> {
    use navigation::NavigationAction as A;
    let kind = match &request {
        A::Settings(_) => Operation::RouteSettings,
        A::Save(_) => Operation::RouteSave,
        A::Activate(_) | A::Track(_) | A::Pause | A::Cancel => Operation::RouteTrack,
        A::Confirm | A::Previous | A::SetNext(_) | A::DismissWarning => Operation::RouteProgress,
        A::Rename { .. } | A::Delete(_) | A::Duplicate { .. } | A::Reverse { .. } => {
            Operation::RouteEdit
        }
    };
    let mut span = Span::start(&app, kind);
    let result = apply_route(app, commander_id, demo, request);
    span.finish(if result.is_ok() {
        Outcome::Succeeded
    } else {
        Outcome::Failed
    });
    result
}

fn apply_route(
    app: tauri::AppHandle,
    commander_id: String,
    demo: bool,
    request: navigation::NavigationAction,
) -> crate::error::CommandResult<()> {
    use crate::error::{AppError, Classify, ErrorCode};
    if serde_json::to_string(&request).map_or(0, |s| s.len()) > 2_000_000 {
        return Err(AppError::new(
            ErrorCode::InvalidInput,
            "Navigation input exceeds 2 MB",
        ));
    }
    let runtime = app.state::<Runtime>();
    if demo != runtime.simulated.load(Ordering::SeqCst) {
        return Err(AppError::localized(
            ErrorCode::StateChanged,
            Message::ProfileChangedRetry,
        ));
    }
    let db = runtime.state_db();
    let mut db = db
        .lock()
        .map_err(|_| "Database unavailable")
        .code(ErrorCode::Storage)?;
    let mut next = db.state.clone();
    let commander = next
        .commanders
        .get_mut(&commander_id)
        .ok_or(Message::CommanderSelectImported)
        .code(ErrorCode::NotFound)?;
    // WHY: everything the route rules reject is a refusal of a well-formed request (the plan belongs to another
    // ship, the route is finished, ...); Elite Intel reports these to the commander as "refused".
    navigation::apply_action(commander, &request, &chrono::Utc::now().to_rfc3339())
        .code(ErrorCode::Refused)?;
    db.save_state(next).code(ErrorCode::Storage)?;
    drop(db);
    crate::desktop::publish(&app);
    Ok(())
}
#[tauri::command]
pub fn navigation_open_planner(kind: String) -> crate::error::CommandResult<()> {
    let url = match kind.as_str() {
        "carrier" => "https://spansh.co.uk/fleet-carrier",
        "neutron" => "https://spansh.co.uk/plotter",
        "galaxy" => "https://spansh.co.uk/exact-plotter",
        _ => {
            return Err(crate::error::AppError::new(
                crate::error::ErrorCode::InvalidInput,
                "Unknown planner",
            ))
        }
    };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        use windows_sys::Win32::System::Threading::CREATE_NO_WINDOW;
        std::process::Command::new("rundll32.exe")
            .args(["url.dll,FileProtocolHandler", url])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let mut child = std::process::Command::new("xdg-open")
            .arg(url)
            .spawn()
            .map_err(|e| format!("Could not open browser with xdg-open: {e}"))?;
        std::thread::spawn(move || child.wait());
        Ok(())
    }
}
pub fn normalize_system(v: &Value, id: &str) -> navigation::Result<Value> {
    let r = &v["record"];
    let name = r["name"]
        .as_str()
        .filter(|s| !s.trim().is_empty() && s.len() <= 200 && !s.chars().any(char::is_control))
        .ok_or("Invalid system name")?;
    if r["id64"].as_u64().map(|n| n.to_string()).as_deref() != Some(id) {
        return Err("System address does not match the request".into());
    }
    let mut coords = Vec::new();
    for key in ["x", "y", "z"] {
        coords.push(
            r[key]
                .as_f64()
                .filter(|x| x.is_finite() && x.abs() <= 200000.)
                .ok_or("Invalid system coordinates")?,
        );
    }
    Ok(
        json!({"address":id,"system":name,"coords":coords,"needs_permit":r["needs_permit"],"updated_at":r["updated_at"],"retrieved_at":chrono::Utc::now().to_rfc3339(),"source":"Spansh documented system lookup","cached":false}),
    )
}
fn access(runtime: &Runtime, commander_id: &str, demo: bool) -> navigation::Result<()> {
    if demo || runtime.simulated.load(Ordering::SeqCst) {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::ReplayActive,
            Message::NavigationNetworkReplay,
        ));
    }
    let db = runtime.state_db();
    let db = db.lock().map_err(|_| "Database unavailable")?;
    if !db
        .state
        .commanders
        .get(commander_id)
        .is_some_and(|c| c.navigation.settings.network)
        || db.get_pref("spansh_opt_in")? != Some(json!(true))
    {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::ConsentRequired,
            Message::NavigationNetworkConsent,
        ));
    }
    Ok(())
}
#[tauri::command]
pub async fn navigation_lookup(
    app: tauri::AppHandle,
    commander_id: String,
    demo: bool,
    address: String,
    request_id: String,
) -> crate::error::CommandResult<Value> {
    if address.parse::<u64>().ok().filter(|n| *n > 0).is_none()
        || request_id.is_empty()
        || request_id.len() > 100
    {
        return Err("A valid numeric system address and request ID are required".into());
    }
    let runtime = app.state::<Runtime>();
    access(&runtime, &commander_id, demo)?;
    let cache_key = format!("Navigation:Spansh:system:{address}");
    // Provider caches live on disk whatever the mode (see `Runtime`); `access` already refuses the replay.
    {
        use rusqlite::OptionalExtension;
        let db = runtime.disk.lock().map_err(|_| "Database unavailable")?;
        let cached: Option<String> = db
            .connection
            .query_row(
                "SELECT data FROM external_cache WHERE key=?1 AND expires>?2",
                rusqlite::params![cache_key, chrono::Utc::now().to_rfc3339()],
                |r| r.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())?;
        if let Some(raw) = cached {
            // WHY: an unreadable cache entry is treated as a miss; the fresh lookup below overwrites it.
            if let Ok(mut v) = serde_json::from_str::<Value>(&raw) {
                Span::start(&app, Operation::RouteLookup).finish(Outcome::Cached);
                v["cached"] = json!(true);
                return Ok(v);
            }
        }
    }
    let key = format!("{commander_id}:{request_id}");
    let lookup_key = key.clone();
    let registry = app.state::<Lookups>();
    let mut span = Span::start(&app, Operation::RouteLookup);
    let job = {
        let mut pending = registry
            .0
            .lock()
            .map_err(|_| "Lookup registry unavailable")?;
        if pending.len() >= 4 || pending.contains_key(&key) {
            span.finish(Outcome::Suppressed);
            return Err(crate::error::AppError::localized(
                crate::error::ErrorCode::Refused,
                Message::NavigationLookupBusy,
            ));
        }
        let job = tauri::async_runtime::spawn(async move {
            let client =
                crate::http::client("navigation lookup", std::time::Duration::from_secs(15))
                    .connect_timeout(std::time::Duration::from_secs(5))
                    .redirect(reqwest::redirect::Policy::none())
                    .build()
                    .map_err(|e| e.to_string())?;
            fetch_system(
                &client,
                &format!("https://spansh.co.uk/api/system/{address}"),
                &address,
            )
            .await
        });
        // Tauri's join handle exposes abort without a game-process hook.
        pending.insert(key, job.inner().abort_handle());
        job
    };
    let result = job.await;
    span.finish(match &result {
        Ok(Ok(_)) => Outcome::Succeeded,
        Ok(Err(_)) => Outcome::Failed,
        Err(_) => Outcome::Cancelled,
    });
    registry
        .0
        .lock()
        .map_err(|_| "Lookup registry unavailable")?
        .remove(&lookup_key);
    let value = result.map_err(|_| "Lookup cancelled")??;
    access(&runtime, &commander_id, demo)?;
    let db = runtime.disk.lock().map_err(|_| "Database unavailable")?;
    let now = chrono::Utc::now();
    db.connection.execute("INSERT OR REPLACE INTO external_cache(key,provider,retrieved,expires,data) VALUES(?1,'Spansh',?2,?3,?4)",rusqlite::params![cache_key,now.to_rfc3339(),(now+chrono::Duration::hours(24)).to_rfc3339(),value.to_string()]).map_err(|e|e.to_string())?;
    db.connection.execute("DELETE FROM external_cache WHERE key LIKE 'Navigation:Spansh:system:%' AND key NOT IN (SELECT key FROM external_cache WHERE key LIKE 'Navigation:Spansh:system:%' ORDER BY retrieved DESC LIMIT 200)",[]).map_err(|e|e.to_string())?;
    Ok(value)
}
#[tauri::command]
pub fn navigation_cancel_lookup(
    app: tauri::AppHandle,
    commander_id: String,
    request_id: String,
) -> crate::error::CommandResult<()> {
    if let Some(handle) = app
        .state::<Lookups>()
        .0
        .lock()
        .map_err(|_| "Lookup registry unavailable")?
        .remove(&format!("{commander_id}:{request_id}"))
    {
        handle.abort();
    }
    Ok(())
}

async fn fetch_system(
    client: &reqwest::Client,
    url: &str,
    address: &str,
) -> navigation::Result<Value> {
    let mut response = crate::spansh_gate::send(|| client.get(url))
        .await
        .map_err(|e| match e {
            crate::spansh_gate::GateError::Network(e) => crate::error::AppError::new(
                crate::error::ErrorCode::Unavailable,
                format!("System lookup failed: {e}"),
            ),
            crate::spansh_gate::GateError::Paused(delay) => crate::error::AppError::localized(
                crate::error::ErrorCode::Throttled,
                Message::SpanshPaused {
                    seconds: u32::try_from(delay.as_secs().max(1)).unwrap_or(u32::MAX),
                },
            ),
            crate::spansh_gate::GateError::Cancelled => crate::error::AppError::new(
                crate::error::ErrorCode::StateChanged,
                "System lookup permission or runtime state changed",
            ),
        })?;
    let status = response.status().as_u16();
    if !response.status().is_success() {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::Unavailable,
            Message::ProviderHttp {
                provider: "Spansh".into(),
                status,
            },
        ));
    }
    let bytes = crate::http::read_capped(&mut response, 8_000_000)
        .await
        .map_err(|e| match e {
            crate::http::BodyError::Incomplete => "Incomplete system response",
            crate::http::BodyError::TooLarge => "System response exceeds limit",
        })?;
    normalize_system(
        &serde_json::from_slice::<Value>(&bytes).map_err(|_| "Invalid system JSON")?,
        address,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::{Read, Write},
        net::TcpListener,
        time::Duration,
    };
    fn runtime() -> tokio::runtime::Runtime {
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap()
    }
    fn server(replies: Vec<(u64, String)>) -> (String, std::thread::JoinHandle<()>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let thread = std::thread::spawn(move || {
            for (delay, response) in replies {
                let (mut stream, _) = listener.accept().unwrap();
                let mut buf = [0; 2048];
                let _ = stream.read(&mut buf);
                std::thread::sleep(Duration::from_millis(delay));
                let _ = stream.write_all(response.as_bytes());
            }
        });
        (url, thread)
    }
    fn response(status: &str, body: &str) -> String {
        format!(
            "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        )
    }
    fn valid() -> String {
        json!({"record":{"id64":42,"name":"Synthetic","x":0,"y":1,"z":2}}).to_string()
    }
    #[test]
    fn schema_requires_matching_address_and_finite_coordinates() {
        assert!(normalize_system(
            &json!({"record":{"id64":43,"name":"Other","x":0,"y":0,"z":0}}),
            "42"
        )
        .is_err());
        assert!(normalize_system(
            &json!({"record":{"id64":42,"name":"Synthetic","x":0,"y":null,"z":0}}),
            "42"
        )
        .is_err());
        assert_eq!(
            normalize_system(&serde_json::from_str::<Value>(&valid()).unwrap(), "42").unwrap()
                ["system"],
            "Synthetic"
        );
    }
    #[test]
    fn lookup_errors_timeouts_and_cancellation() {
        runtime().block_on(async {
            let client = reqwest::Client::builder()
                .timeout(Duration::from_millis(50))
                .redirect(reqwest::redirect::Policy::none())
                .build()
                .unwrap();
            for body in [
                response("400 Bad Request", "bad"),
                response("200 OK", "not JSON"),
                "HTTP/1.1 200 OK\r\nContent-Length: 9000000\r\n\r\n".into(),
            ] {
                let (url, thread) = server(vec![(0, body)]);
                assert!(fetch_system(&client, &url, "42").await.is_err());
                thread.join().unwrap();
            }
            let (url, thread) = server(vec![(150, response("200 OK", &valid()))]);
            assert!(fetch_system(&client, &url, "42")
                .await
                .unwrap_err()
                .message
                .contains("failed"));
            thread.join().unwrap();
            let (url, thread) = server(vec![(150, response("200 OK", &valid()))]);
            let client = reqwest::Client::new();
            let task = tokio::spawn(async move { fetch_system(&client, &url, "42").await });
            tokio::time::sleep(Duration::from_millis(20)).await;
            task.abort();
            assert!(task.await.unwrap_err().is_cancelled());
            thread.join().unwrap();
        });
    }
    #[test]
    fn bounded_http_retry_and_valid_response() {
        runtime().block_on(async {
            let (url, thread) = server(vec![
                (0, response("429 Too Many Requests", "")),
                (0, response("200 OK", &valid())),
            ]);
            let result = fetch_system(&reqwest::Client::new(), &url, "42")
                .await
                .unwrap();
            assert_eq!(result["coords"], json!([0., 1., 2.]));
            thread.join().unwrap();
        });
    }
}
