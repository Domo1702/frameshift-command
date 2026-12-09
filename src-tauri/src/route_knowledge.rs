use crate::{
    error::{AppError, CommandResult as Result, ErrorCode},
    localization::LocalizedMessage as Message,
    providers::ProviderResult,
};
use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeSet;

/// Whether EDSM knows a system on the route.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct RouteSystem {
    /// The name as the route gives it.
    pub name: String,
    pub known: bool,
    /// EDSM's system address, when it knows the system.
    pub address: Option<String>,
}

/// The data of an EDSM route lookup.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct RouteSystems {
    pub systems: Vec<RouteSystem>,
}

pub fn names(systems: &[String]) -> Result<Vec<String>> {
    if systems.is_empty()
        || systems.len() > 50
        || systems
            .iter()
            .any(|s| s.trim().is_empty() || s.len() > 200 || s.chars().any(char::is_control))
    {
        return Err("Choose between one and 50 valid route system names".into());
    }
    let mut names: Vec<_> = systems.iter().map(|s| s.trim().to_owned()).collect();
    names.sort_by_key(|s| s.to_lowercase());
    names.dedup_by(|a, b| a.eq_ignore_ascii_case(b));
    Ok(names)
}
pub fn url(systems: &[String]) -> Result<reqwest::Url> {
    let mut url =
        reqwest::Url::parse("https://www.edsm.net/api-v1/systems").map_err(|e| e.to_string())?;
    for name in names(systems)? {
        url.query_pairs_mut().append_pair("systemName[]", &name);
    }
    url.query_pairs_mut().append_pair("showId", "1");
    Ok(url)
}
pub fn normalize(systems: &[String], data: Value) -> Result<Value> {
    let names = names(systems)?;
    let rows = data.as_array().ok_or("Unrecognized EDSM route response")?;
    let mut seen = BTreeSet::new();
    for row in rows {
        let name = row["name"].as_str().ok_or("Invalid EDSM system name")?;
        if !names.iter().any(|n| n.eq_ignore_ascii_case(name))
            || !seen.insert(name.to_lowercase())
            || row["id"].as_u64().unwrap_or(0) == 0
        {
            return Err("Unrecognized EDSM route response".into());
        }
    }
    let systems = names
        .iter()
        .map(|name| {
            let row = rows.iter().find(|r| {
                r["name"]
                    .as_str()
                    .is_some_and(|n| n.eq_ignore_ascii_case(name))
            });
            RouteSystem {
                name: name.clone(),
                known: row.is_some(),
                address: row.and_then(|r| r["id64"].as_u64()).map(|n| n.to_string()),
            }
        })
        .collect();
    Ok(json!(RouteSystems { systems }))
}
pub async fn fetch(systems: &[String]) -> Result<ProviderResult> {
    let source = url(systems)?;
    let mut response = crate::http::client("route lookup", std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?
        .get(source.clone())
        .send()
        .await
        .map_err(|_| AppError::localized(ErrorCode::Unavailable, Message::EdsmRouteUnreachable))?
        .error_for_status()
        .map_err(|_| AppError::localized(ErrorCode::Unavailable, Message::EdsmRouteUnavailable))?;
    let bytes = crate::http::read_capped(&mut response, 8_000_000)
        .await
        .map_err(|e| match e {
            crate::http::BodyError::Incomplete => "Incomplete EDSM route response",
            crate::http::BodyError::TooLarge => "EDSM route response exceeds size limit",
        })?;
    let data = normalize(
        systems,
        serde_json::from_slice::<Value>(&bytes).map_err(|_| "Invalid EDSM route response")?,
    )?;
    Ok(ProviderResult {
        provider: "EDSM".into(),
        retrieved_at: Utc::now().to_rfc3339(),
        expires_at: (Utc::now() + Duration::hours(6)).to_rfc3339(),
        classification: crate::state::Classification::CommunityReported,
        source_id: source.to_string(),
        data,
        warning: Some(
            "EDSM coverage is incomplete. No record does not prove a system was never visited."
                .into(),
        ),
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn bounded_names_and_url_encoding() {
        assert!(names(&[]).is_err());
        assert!(names(&vec!["Sol".into(); 51]).is_err());
        assert!(names(&["bad\nname".into()]).is_err());
        assert_eq!(names(&[" Sol ".into(), "sol".into()]).unwrap().len(), 1);
        let url = url(&["A & B".into(), "Sol".into()]).unwrap();
        assert_eq!(
            url.query_pairs()
                .filter(|(k, _)| k == "systemName[]")
                .count(),
            2
        );
        assert!(url.as_str().contains("A+%26+B"));
    }
    #[test]
    fn only_successful_exact_array_reports_can_mark_absence() {
        let systems = vec!["Sol".into(), "Synthetic Missing".into()];
        let data = normalize(
            &systems,
            json!([{"name":"Sol","id":27,"id64":10477373803u64}]),
        )
        .unwrap();
        assert_eq!(data["systems"][0]["known"], true);
        assert_eq!(data["systems"][0]["address"], "10477373803");
        assert_eq!(data["systems"][1]["known"], false);
        assert!(normalize(&systems, json!({"error":"rate limited"})).is_err());
        assert!(normalize(&systems, json!([{"name":"Wrong","id":1}])).is_err());
        assert!(normalize(&systems, json!([{"name":"Sol"}])).is_err());
        assert_eq!(
            normalize(&systems, json!([])).unwrap()["systems"][0]["known"],
            false
        );
    }
}
