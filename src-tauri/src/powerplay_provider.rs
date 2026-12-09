//! Independent read-only adapter against the live EliteHub GraphQL schema.
use crate::db::Result;
use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use ts_rs::TS;
pub const ENDPOINT: &str = "https://vault.elitehub.eu/graphql";
const FIELDS: &str = "id name systemAddress x y z updatedAt controllingPower { name } powerplayState powerplayStateControlProgress powerplayStateReinforcement powerplayStateUndermining";

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(default, deny_unknown_fields)]
pub struct Search {
    pub reference: String,
    pub system: String,
    pub power: String,
    pub state: String,
    pub after: String,
    pub radius: u32,
}
impl Search {
    pub fn validate(&self) -> Result<()> {
        if self.reference.trim().is_empty()
            || [&self.reference, &self.system, &self.power]
                .iter()
                .any(|s| s.len() > 120 || s.chars().any(char::is_control))
            || self.after.len() > 512
            || ![100, 250, 500, 1000, 5000].contains(&self.radius)
            || !["", "Unoccupied", "Stronghold", "Fortified", "Exploited"]
                .contains(&self.state.as_str())
        {
            return Err("Invalid Powerplay search parameters".into());
        }
        Ok(())
    }
}
pub use crate::http::FetchError;
use crate::localization::LocalizedMessage as Message;

/// What the commander should know about where a Powerplay report came from. The screen puts it into words through
/// `powerplay:powerplayIntelligence.note.<code>`.
#[derive(Clone, Debug, PartialEq, Serialize, TS)]
#[serde(tag = "code", rename_all = "camelCase")]
#[ts(export, rename = "PowerplayReportNote")]
pub enum ReportNote {
    /// A fresh report: one page in the provider's distance order, with the provider's gaps and timestamps.
    ProviderPaging,
    /// Reports retrieved earlier, shown because they are still fresh or automatic refresh is off.
    Cached,
    /// Reports retrieved earlier, shown while the provider's rate limit or backoff holds refresh back.
    RefreshPaused,
    /// Reports retrieved earlier, shown because this refresh failed with `error`.
    RefreshFailed { error: crate::error::AppError },
}
fn error(message: &str) -> FetchError {
    FetchError::new(message, Some(30))
}
pub fn throttle_delay(retry: Option<&str>, reset: Option<&str>, now: i64) -> i64 {
    if let Some(retry) = retry {
        return crate::exobiology_provider::retry_delay(retry, now);
    }
    reset
        .and_then(|s| s.parse::<i64>().ok())
        .map(|n| n.saturating_sub(now))
        .unwrap_or(60)
        .clamp(5, 604800)
}
pub fn timestamp(v: &Value) -> String {
    v.as_str()
        .filter(|s| s.len() < 60)
        .map(|s| {
            if chrono::DateTime::parse_from_rfc3339(s).is_ok() {
                s.to_string()
            } else if chrono::NaiveDateTime::parse_from_str(s, "%Y-%m-%dT%H:%M:%S%.f").is_ok() {
                format!("{s}Z")
            } else {
                String::new()
            }
        })
        .unwrap_or_default()
}
use crate::journal_fields::non_negative;
pub fn normalize(raw: &Value, retrieved: &str) -> Result<Value> {
    let name = raw["name"]
        .as_str()
        .filter(|s| !s.is_empty() && s.len() <= 120)
        .ok_or("EliteHub system name missing; schema may have changed")?;
    let address = raw["systemAddress"]
        .as_str()
        .map(str::to_string)
        .or_else(|| raw["systemAddress"].as_u64().map(|v| v.to_string()))
        .filter(|s| s.bytes().all(|c| c.is_ascii_digit()))
        .ok_or("EliteHub system address missing")?;
    let id = raw["id"]
        .as_str()
        .filter(|s| s.len() == 36 && s.bytes().all(|c| c.is_ascii_hexdigit() || c == b'-'))
        .ok_or("EliteHub system identity missing")?;
    let coords: Option<Vec<f64>> = ["x", "y", "z"]
        .iter()
        .map(|k| {
            raw[k]
                .as_f64()
                .filter(|n| n.is_finite() && n.abs() < 200000.0)
        })
        .collect();
    let state = raw["powerplayState"]
        .as_str()
        .filter(|s| ["Unoccupied", "Stronghold", "Fortified", "Exploited"].contains(s));
    let power = raw["controllingPower"]["name"]
        .as_str()
        .filter(|s| s.len() <= 120);
    let mut conflicts = serde_json::Map::new();
    for row in raw["powerplayConflicts"]["nodes"]
        .as_array()
        .into_iter()
        .flatten()
        .take(20)
    {
        if let (Some(p), Some(n)) = (
            row["power"]["name"].as_str().filter(|s| s.len() <= 120),
            non_negative(&row["conflictProgress"]).filter(|n| *n <= 1.0),
        ) {
            conflicts.insert(p.into(), json!(n));
        }
    }
    let observed = timestamp(&raw["updatedAt"]);
    Ok(
        json!({"id":format!("vault:{id}"),"source_uuid":id,"name":name,"address":address,"coords":coords,
        "power":power,"powers":power.map(|p|vec![p]).unwrap_or_default(),"state":state,
        "control_progress":raw["powerplayStateControlProgress"].as_f64().filter(|n|n.is_finite()),
        "reinforcement":non_negative(&raw["powerplayStateReinforcement"]),"undermining":non_negative(&raw["powerplayStateUndermining"]),
        "conflicts":conflicts,"model":"powerplay-2","observed_at":observed,
        "evidence":{"provider":"EliteHub Vault","source_id":format!("{ENDPOINT}#system/{id}"),"observed_at":observed,"retrieved_at":retrieved,"classification":"COMMUNITY_REPORTED"},
        "timestamp_note":"Provider system updatedAt; Powerplay-specific observation time unavailable","vulnerability":null}),
    )
}
pub fn graphql_data(raw: Value) -> crate::error::CommandResult<Value> {
    if raw
        .get("errors")
        .is_some_and(|e| e.as_array().is_none_or(|a| !a.is_empty()))
    {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::Unavailable,
            Message::ElitehubRejected,
        ));
    }
    raw.get("data")
        .filter(|d| d.is_object())
        .cloned()
        .ok_or("EliteHub GraphQL schema changed or data unavailable".into())
}
async fn request(
    client: &reqwest::Client,
    query: String,
    variables: Value,
    key: Option<&str>,
) -> std::result::Result<Value, FetchError> {
    let mut req = client
        .post(ENDPOINT)
        .json(&json!({"query":query,"variables":variables}));
    if let Some(key) = key {
        req = req.header("X-API-Key", key);
    }
    let mut res = req
        .send()
        .await
        .map_err(|_| FetchError::localized(Message::ElitehubOffline, Some(30)))?;
    let status = res.status().as_u16();
    if status == 401 || status == 403 {
        return Err(FetchError::localized(
            Message::ElitehubKeyRejected,
            Some(300),
        ));
    }
    if status == 429 {
        return Err(FetchError::localized(
            Message::ElitehubUsageLimit,
            Some(throttle_delay(
                res.headers()
                    .get("retry-after")
                    .and_then(|v| v.to_str().ok()),
                res.headers()
                    .get("x-ratelimit-reset")
                    .and_then(|v| v.to_str().ok()),
                Utc::now().timestamp(),
            )),
        ));
    }
    if status == 400 {
        return Err(error(
            "EliteHub query was rejected; schema or complexity allowance may have changed",
        ));
    }
    if !res.status().is_success() {
        return Err(FetchError::localized(
            Message::ElitehubUnavailable,
            Some(30),
        ));
    }
    let bytes = crate::http::read_capped(&mut res, 2_000_000)
        .await
        .map_err(|e| {
            error(match e {
                crate::http::BodyError::Incomplete => "Incomplete EliteHub response",
                crate::http::BodyError::TooLarge => "EliteHub response exceeds safety limit",
            })
        })?;
    let raw =
        serde_json::from_slice(&bytes).map_err(|_| error("Invalid EliteHub JSON response"))?;
    graphql_data(raw).map_err(|e| FetchError::from_error(e, Some(300)))
}
pub async fn fetch(search: &Search, key: Option<&str>) -> std::result::Result<Value, FetchError> {
    search
        .validate()
        .map_err(|s| FetchError::new(s, Some(30)))?;
    let client = crate::http::client("Powerplay lookup", std::time::Duration::from_secs(15))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| error("HTTP client unavailable"))?;
    let retrieved = Utc::now().to_rfc3339();
    let base=request(&client,format!("query($name:String!){{powerplayPowers(first:20){{nodes{{id name}}}} systems(first:1,condition:{{name:$name}}){{nodes{{{FIELDS} powerplayConflicts(first:12){{nodes{{power{{name}} conflictProgress updatedAt}}}}}}}}}}"),json!({"name":search.reference.trim()}),key).await?;
    let powers = base["powerplayPowers"]["nodes"]
        .as_array()
        .filter(|p| p.len() <= 20)
        .ok_or_else(|| error("EliteHub Power list schema changed"))?;
    if powers
        .iter()
        .any(|p| p["name"].as_str().is_none() || p["id"].as_str().is_none())
    {
        return Err(error("EliteHub Power list schema changed"));
    }
    let exact = base["systems"]["nodes"]
        .as_array()
        .ok_or_else(|| error("EliteHub system schema changed"))?;
    let Some(reference) = exact.first() else {
        return Err(FetchError::localized(
            Message::ElitehubNoExactMatch,
            Some(30),
        ));
    };
    if !reference["name"]
        .as_str()
        .is_some_and(|s| s.eq_ignore_ascii_case(search.reference.trim()))
    {
        return Err(error(
            "EliteHub returned a different reference system; response discarded",
        ));
    }
    let (rows, page) = if !search.system.trim().is_empty() {
        let rows = if search
            .system
            .trim()
            .eq_ignore_ascii_case(search.reference.trim())
        {
            vec![reference.clone()]
        } else {
            let data=request(&client,format!("query($name:String!){{systems(first:1,condition:{{name:$name}}){{nodes{{{FIELDS} powerplayConflicts(first:12){{nodes{{power{{name}} conflictProgress updatedAt}}}}}}}}}}"),json!({"name":search.system.trim()}),key).await?;
            data["systems"]["nodes"]
                .as_array()
                .cloned()
                .ok_or_else(|| error("EliteHub exact-system schema changed"))?
        };
        if rows.iter().any(|r| {
            !r["name"]
                .as_str()
                .is_some_and(|s| s.eq_ignore_ascii_case(search.system.trim()))
        }) {
            return Err(error(
                "EliteHub returned a different exact system; response discarded",
            ));
        }
        (rows, json!({"hasNextPage":false,"endCursor":null}))
    } else {
        let mut condition = json!({});
        if !search.power.is_empty() {
            let requested = if search.power == "Arissa Lavigny-Duval" {
                "A. Lavigny-Duval"
            } else {
                search.power.as_str()
            };
            let p = powers
                .iter()
                .find(|p| p["name"].as_str() == Some(requested))
                .ok_or_else(|| error("Selected Power is not in EliteHub's current list"))?;
            condition["controllingPowerId"] = p["id"].clone();
        }
        if !search.state.is_empty() {
            condition["powerplayState"] = json!([search.state]);
        }
        let data=request(&client,format!("query($id:UUID!,$condition:SystemCondition,$after:Cursor){{systemsByDistance(referenceSystemId:$id,first:25,condition:$condition,after:$after){{nodes{{{FIELDS}}}pageInfo{{hasNextPage endCursor}}}}}}"),json!({"id":reference["id"],"condition":condition,"after":if search.after.is_empty(){Value::Null}else{json!(search.after)}}),key).await?;
        (
            data["systemsByDistance"]["nodes"]
                .as_array()
                .filter(|r| r.len() <= 25)
                .cloned()
                .ok_or_else(|| error("EliteHub proximity schema changed"))?,
            data["systemsByDistance"]["pageInfo"].clone(),
        )
    };
    let normalized: Result<Vec<_>> = rows.iter().map(|r| normalize(r, &retrieved)).collect();
    Ok(
        json!({"provider":"EliteHub Vault","source_id":ENDPOINT,"retrieved_at":retrieved,"expires_at":(Utc::now()+Duration::minutes(10)).to_rfc3339(),"classification":"COMMUNITY_REPORTED","powers":powers,"rows":normalized.map_err(|s|FetchError::new(s,Some(300)))?,"reference":normalize(reference,&retrieved).map_err(|s|FetchError::new(s,Some(300)))?,"page":page,"note":ReportNote::ProviderPaging}),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn queries_are_bounded_and_missing_fields_are_unknown() {
        assert_eq!(throttle_delay(None, Some("130"), 100), 30);
        assert_eq!(throttle_delay(Some("120"), Some("130"), 100), 120);
        assert_eq!(throttle_delay(None, Some("bad"), 100), 60);
        let mut s = Search {
            reference: "Cubeo".into(),
            radius: 100,
            ..Default::default()
        };
        assert!(s.validate().is_ok());
        s.radius = 0;
        assert!(s.validate().is_err());
        s.radius = 100;
        s.state = "Vulnerable".into();
        assert!(s.validate().is_err());
        let row=normalize(&json!({"id":"76fa537a-3ee5-46b7-a0ce-f3ae5914c48a","name":"Cubeo","systemAddress":"2415692581235","x":1,"y":2,"z":3,"powerplayState":"Stronghold","updatedAt":"2026-10-25T07:53:58.627000"}),"now").unwrap();
        assert!(row["power"].is_null());
        assert!(row["vulnerability"].is_null());
        assert_eq!(row["observed_at"], "2026-10-25T07:53:58.627000Z");
        assert_eq!(row["evidence"]["classification"], "COMMUNITY_REPORTED");
        assert!(graphql_data(json!({"data":{},"errors":[{"message":"changed"}]})).is_err());
        assert!(graphql_data(json!({})).is_err());
    }
}
