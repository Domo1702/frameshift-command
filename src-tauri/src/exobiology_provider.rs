use crate::{db::Result, providers::ProviderResult};
use chrono::{Duration, Utc};
use serde_json::{json, Value};

pub const ENDPOINT: &str =
    "https://us-central1-canonn-api-236217.cloudfunctions.net/query/codex/biostats";
pub fn source(system: &str, address: &str) -> Result<String> {
    if system.trim().is_empty() || system.len() > 200 || system.chars().any(char::is_control) {
        return Err("Invalid exobiology system name".into());
    }
    let mut url = reqwest::Url::parse(ENDPOINT).map_err(|e| e.to_string())?;
    if address.is_empty() {
        url.query_pairs_mut().append_pair("system", system.trim());
    } else {
        if address.parse::<u64>().ok().filter(|n| *n > 0).is_none() {
            return Err("Invalid exobiology system address".into());
        }
        url.query_pairs_mut().append_pair("id", address);
    }
    Ok(url.to_string())
}
pub fn normalize(data: &Value, system: &str, address: &str) -> Result<Value> {
    if data.get("error").is_some() {
        return Err("Canonn has no body catalogue for this system".into());
    }
    let s = &data["system"];
    let name = s["name"].as_str().ok_or("Unknown Canonn response schema")?;
    if !address.is_empty() {
        if s["id64"].as_u64().map(|v| v.to_string()).as_deref() != Some(address) {
            return Err("Canonn returned a different system address".into());
        }
    } else if !name.trim().eq_ignore_ascii_case(system.trim()) {
        return Err("Canonn returned a different system".into());
    }
    let bodies = s["bodies"]
        .as_array()
        .filter(|b| b.len() <= 2000)
        .ok_or("Unknown Canonn body schema")?;
    let result: Vec<Value> = bodies
        .iter()
        .filter_map(|b| {
            let id = b["bodyId"].as_u64()?;
            let name = b["name"].as_str()?;
            if name.len() > 240 {
                return None;
            }
            // The API also returns "guesses". Those are never imported as discoveries.
            let organisms: Vec<_> = b["signals"]["biology"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|v| v.as_str().filter(|s| !s.is_empty() && s.len() <= 200))
                .map(str::to_string)
                .take(100)
                .collect();
            let signals = b["signals"]["signals"]
                .as_object()
                .and_then(|m| {
                    m.iter()
                        .find(|(k, _)| k.to_ascii_lowercase().contains("biological"))
                })
                .and_then(|(_, v)| v.as_u64());
            Some(json!({"BodyID":id,"body":name,"PlanetClass":b["subType"],
            "Landable":b["isLandable"],"Atmosphere":b["atmosphereType"],
            "AtmosphereType":b["atmosphereType"],"SurfaceTemperature":b["surfaceTemperature"],
            "SurfaceGravity":b["gravity"].as_f64().map(|n|n*9.80665),
            "SurfacePressure":b["surfacePressure"].as_f64().map(|n|n*101325.0),
            "DistanceFromArrivalLS":b["distanceToArrival"],"Volcanism":b["volcanismType"],
            "reported_species":organisms,"reported_signals":signals,"updated_at":b["updateTime"]}))
        })
        .collect();
    Ok(
        json!({"system":name,"address":s["id64"].as_u64().map(|v|v.to_string()),"bodies":result,
        "physical_source":"Spansh via Canonn","biology_source":"Canonn Codex/organic reports"}),
    )
}

pub struct FetchError {
    pub message: String,
    pub retry_after: Option<i64>,
}
pub fn retry_delay(header: &str, now: i64) -> i64 {
    header
        .parse::<i64>()
        .ok()
        .or_else(|| {
            chrono::DateTime::parse_from_rfc2822(header)
                .ok()
                .map(|date| date.timestamp().saturating_sub(now))
        })
        .unwrap_or(60)
        .clamp(5, 604800)
}
pub async fn fetch(system: &str, address: &str) -> std::result::Result<ProviderResult, FetchError> {
    let failure = |message: String| FetchError {
        message,
        retry_after: None,
    };
    let url = source(system, address).map_err(failure)?;
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(18))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent("FrameShiftCommand (read-only exobiology lookup)")
        .build()
        .map_err(|e| failure(e.to_string()))?;
    let mut response = client.get(&url).send().await.map_err(|_| {
        failure("Canonn lookup timed out or is offline; journal data remains available".into())
    })?;
    if response.status().as_u16() == 429 {
        let seconds = retry_delay(
            response
                .headers()
                .get("retry-after")
                .and_then(|s| s.to_str().ok())
                .unwrap_or(""),
            Utc::now().timestamp(),
        );
        return Err(FetchError {
            message: format!("Canonn rate limit; retry after {seconds} seconds"),
            retry_after: Some(seconds),
        });
    }
    if !response.status().is_success() {
        return Err(failure(format!(
            "Canonn unavailable ({})",
            response.status()
        )));
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|_| failure("Incomplete Canonn response".into()))?
    {
        if bytes.len() + chunk.len() > 5_000_000 {
            return Err(failure("Canonn response exceeds limit".into()));
        }
        bytes.extend_from_slice(&chunk);
    }
    let raw: Value =
        serde_json::from_slice(&bytes).map_err(|_| failure("Invalid Canonn JSON".into()))?;
    let data = normalize(&raw, system, address).map_err(failure)?;
    Ok(ProviderResult { provider:"Canonn".into(), retrieved_at:Utc::now().to_rfc3339(),
        expires_at:(Utc::now()+Duration::hours(6)).to_rfc3339(), classification:"COMMUNITY_REPORTED".into(),
        source_id:url, data, warning:Some("Canonn sightings and Spansh physical data may be incomplete. Retrieval time is not discovery time. No first-footfall inference.".into()) })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rate_limits_respect_seconds_and_http_dates() {
        assert_eq!(retry_delay("120", 0), 120);
        assert_eq!(retry_delay("Thu, 01 Jan 1970 00:02:00 GMT", 0), 120);
        assert_eq!(retry_delay("invalid", 0), 60);
    }
    #[test]
    fn only_recorded_biology_is_imported_and_system_identity_is_exact() {
        let raw = json!({"system":{"name":"Public example","id64":72057594037927935u64,"bodies":[
            {"bodyId":2,"name":"Public example A 1","gravity":0.2,"surfacePressure":0.01,
            "signals":{"biology":["Stratum Tectonicas - Lime"],"guesses":["Invented species"],
            "signals":{"$SAA_SignalType_Biological;":3}}}]}});
        let result = normalize(&raw, "Public example", "72057594037927935").unwrap();
        assert_eq!(
            result["bodies"][0]["reported_species"],
            json!(["Stratum Tectonicas - Lime"])
        );
        assert_eq!(result["bodies"][0]["reported_signals"], 3);
        assert_eq!(result["bodies"][0]["SurfacePressure"], 1013.25);
        assert!(normalize(&raw, "Public example", "123").is_err());
        assert!(normalize(&json!({"error":"no spansh data"}), "Unknown", "").is_err());
        assert!(source("x", "https://example.com").is_err());
        assert!(!source("A & B", "").unwrap().contains("cmdr"));
    }
}
