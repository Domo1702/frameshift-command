//! Read-only commodity providers. Prices use the commander's viewpoint.
use crate::reference_data::Commodity;
use crate::{db::Result, providers::ProviderResult};
use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MarketSearch {
    pub system: String,
    pub commodity: String,
    pub side: String,
    pub radius: u32,
    #[serde(default)]
    pub large_pad: bool,
    #[serde(default)]
    pub planetary: bool,
    #[serde(default = "default_age")]
    pub max_age: u32,
    #[serde(default)]
    pub min_volume: u32,
    #[serde(default)]
    pub page: u32,
    #[serde(default)]
    pub provider: String,
}
pub(crate) fn cache_key(search: &MarketSearch, owner: Option<&str>) -> Result<String> {
    serde_json::to_string(&(owner, search))
        .map(|key| format!("Markets:v4:{key}"))
        .map_err(|e| e.to_string())
}

pub(crate) fn compatible(search: &MarketSearch, r: &ProviderResult) -> bool {
    matches!(r.provider.as_str(), "Spansh" | "EDData")
        && (search.provider == "auto"
            || search.provider.is_empty()
            || r.provider == search.provider)
        && r.data["page"] == search.page
        && r.data["hasMore"].is_boolean()
        && r.data["results"].as_array().is_some_and(|rows| {
            rows.len() <= 2000
                && rows.iter().all(|row| {
                    row["source"] == r.provider
                        && row["system"].is_string()
                        && row["station"].is_string()
                        && row["commodity"]
                            .as_str()
                            .and_then(commodity)
                            .is_some_and(|c| {
                                Some(&c.symbol)
                                    == commodity(&search.commodity).map(|target| &target.symbol)
                            })
                })
        })
        && chrono::DateTime::parse_from_rfc3339(&r.expires_at).is_ok()
}
fn default_age() -> u32 {
    6
}
pub fn validate(q: &MarketSearch) -> crate::error::CommandResult<()> {
    if q.system.trim().is_empty()
        || q.system.len() > 200
        || ![25, 50, 100, 250, 500].contains(&q.radius)
        || !["buy", "sell"].contains(&q.side.as_str())
        || q.page > 19
        || (q.provider == "EDData" && q.page != 0)
        || ![1, 6, 24, 72, 168, 720].contains(&q.max_age)
        || !["", "auto", "Spansh", "EDData"].contains(&q.provider.as_str())
    {
        return Err("Invalid market filters".into());
    }
    if commodity(&q.commodity).is_none() {
        return Err(crate::error::AppError::localized(
            crate::error::ErrorCode::InvalidInput,
            crate::localization::LocalizedMessage::MarketsChooseCommodity,
        ));
    }
    Ok(())
}
/// `validate` again inside the provider steps, for callers that skipped it.
fn revalidate(q: &MarketSearch) -> Result<()> {
    // WHY: `query_markets` validates first and returns the localized error; a provider step's error only joins the
    // English provider diagnostics.
    validate(q).map_err(|error| error.message)
}
/// The bundled commodity (regular or rare) with this name or symbol, ignoring case.
pub fn commodity(name: &str) -> Option<&'static Commodity> {
    crate::reference_data::commodities()
        .iter()
        .chain(crate::reference_data::rare_commodities())
        .find(|r| r.name.eq_ignore_ascii_case(name) || r.symbol.eq_ignore_ascii_case(name))
}
pub fn payload(q: &MarketSearch) -> Result<Value> {
    revalidate(q)?;
    let mut filters = json!({"distance":{"min":0,"max":q.radius},"type":{"value":["Coriolis Starport","Ocellus Starport","Orbis Starport","Outpost","Planetary Port","Planetary Outpost","Asteroid Base","Mega ship"]}});
    let price = if q.side == "buy" {
        "buy_price"
    } else {
        "sell_price"
    };
    let volume = if q.side == "buy" { "supply" } else { "demand" };
    filters["marketplace"] = json!([{"commodity":{"value":[commodity(&q.commodity).ok_or("Choose a commodity from the catalog")?.name]},price:{"comparison":"<=>","value":[1,1_000_000_000]},volume:{"comparison":"<=>","value":[q.min_volume.max(1),1_000_000_000]}}]);
    if q.large_pad {
        filters["has_large_pad"] = json!({"value":true});
    }
    if !q.planetary {
        filters["is_planetary"] = json!({"value":false});
    }
    Ok(
        json!({"filters":filters,"reference_system":q.system.trim(),"sort":[{"distance":{"direction":"asc"}}],"size":100,"page":q.page}),
    )
}
fn num(r: &Value, k: &str) -> Value {
    crate::journal_fields::non_negative(&r[k]).map_or(Value::Null, |n| json!(n))
}
/// A system's 64-bit address as text, as Elite Intel takes it: a JavaScript number loses digits past 2^53.
fn address(v: &Value) -> Value {
    v.as_u64().map_or(Value::Null, |n| json!(n.to_string()))
}
fn stamp(v: &Value) -> Value {
    v.as_str()
        .and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok())
        .map_or(Value::Null, |t| json!(t.to_rfc3339()))
}
pub fn normalize(q: &MarketSearch, raw: Value, provider: &str) -> Result<Value> {
    revalidate(q)?;
    let rows = if provider == "Spansh" {
        raw["results"].as_array()
    } else {
        raw.as_array()
    }
    .ok_or("Unrecognized market response")?;
    let catalog = commodity(&q.commodity).ok_or("Choose a commodity from the catalog")?;
    let target = catalog.name.as_str();
    let symbol = catalog.symbol.as_str();
    let retrieved = Utc::now().to_rfc3339();
    let mut output = Vec::new();
    for r in rows.iter().take(2000) {
        let (station, system, market, observed, mut row) = if provider == "Spansh" {
            let Some(m) = r["market"].as_array().and_then(|a| {
                a.iter().find(|m| {
                    m["commodity"].as_str().is_some_and(|s| {
                        s.eq_ignore_ascii_case(target) || s.eq_ignore_ascii_case(symbol)
                    })
                })
            }) else {
                continue;
            };
            (
                &r["name"],
                &r["system_name"],
                &r["market_id"],
                stamp(&r["market_updated_at"]),
                json!({"buy":num(m,"buy_price"),"sell":num(m,"sell_price"),"supply":num(m,"supply"),"demand":num(m,"demand"),"distance":num(r,"distance"),"arrival":num(r,"distance_to_arrival"),"pad":if r["has_large_pad"]==true {"L"}else if r["medium_pads"].as_u64().unwrap_or(0)>0 {"M"}else{"Unknown"},"planetary":r["is_planetary"],"stationType":r["type"],"coordinates":[r["system_x"],r["system_y"],r["system_z"]],"permit":r["needs_permit"],"systemAddress":address(&r["system_id64"])}),
            )
        } else {
            if !r["commodityName"]
                .as_str()
                .is_some_and(|s| s.eq_ignore_ascii_case(symbol) || s.eq_ignore_ascii_case(target))
            {
                continue;
            }
            // EDData source sorts imports by sellPrice and exports by buyPrice:
            // both fields already use the commander's viewpoint, like Spansh.
            let planetary = r["isPlanetary"].as_bool().or_else(|| {
                r["stationType"].as_str().and_then(|t| {
                    if t.contains("Planetary") || t.contains("Settlement") {
                        Some(true)
                    } else if [
                        "Coriolis", "Orbis", "Ocellus", "Outpost", "Asteroid", "Mega",
                    ]
                    .iter()
                    .any(|k| t.contains(k))
                    {
                        Some(false)
                    } else {
                        None
                    }
                })
            });
            (
                &r["stationName"],
                &r["systemName"],
                &r["marketId"],
                stamp(&r["updatedAt"]),
                json!({"buy":num(r,"buyPrice"),"sell":num(r,"sellPrice"),"supply":num(r,"stock"),"demand":num(r,"demand"),"distance":num(r,"distance"),"arrival":num(r,"distanceToArrival"),"pad":r["maxLandingPadSize"],"planetary":planetary,"stationType":r["stationType"],"coordinates":[r["systemX"],r["systemY"],r["systemZ"]],"permit":r["needsPermit"],"systemAddress":address(&r["systemAddress"])}),
            )
        };
        if !station.as_str().is_some_and(|s| !s.is_empty())
            || !system.as_str().is_some_and(|s| !s.is_empty())
        {
            continue;
        }
        if row["stationType"]
            .as_str()
            .is_some_and(|s| s.to_lowercase().contains("carrier"))
        {
            continue;
        }
        // Keep unavailable observations until reconciliation, including explicit zeroes.
        if let Some(d) = row["distance"].as_f64() {
            if d > q.radius as f64 {
                continue;
            }
        }
        let market_id = market
            .as_u64()
            .or_else(|| market.as_str()?.parse().ok())
            .filter(|id| (1..=9_007_199_254_740_991).contains(id));
        let identity = market_id.map_or_else(|| format!("{system}:{station}"), |id| id.to_string());
        row["id"] = json!(format!("{provider}:{identity}:{symbol}"));
        row["station"] = station.clone();
        row["system"] = system.clone();
        row["marketId"] = json!(market_id);
        row["commodity"] = json!(target);
        row["observedAt"] = observed;
        row["retrievedAt"] = json!(retrieved);
        row["source"] = json!(provider);
        output.push(row);
    }
    let more = provider == "Spansh"
        && q.page < 19
        && raw["count"].as_u64().map_or(rows.len() == 100, |count| {
            count > u64::from(q.page + 1) * 100
        });
    Ok(
        json!({"results":output,"received":rows.len(),"truncated":if provider=="EDData" {rows.len()>=1000} else {q.page==19 && raw["count"].as_u64().map_or(rows.len()>=100,|n|n>2000)},"reportedCount":raw["count"],"page":q.page,"hasMore":more,"reference":raw["reference"],"coverage":"Bounded community reports, not a complete current market census"}),
    )
}
pub async fn fetch(q: &MarketSearch, provider: &str) -> Result<ProviderResult> {
    revalidate(q)?;
    let client = crate::http::client("commodity search", std::time::Duration::from_secs(25))
        .build()
        .map_err(|e| e.to_string())?;
    let (url, response) = if provider == "Spansh" {
        let url = "https://spansh.co.uk/api/stations/search".to_string();
        let body = payload(q)?;
        let r = crate::spansh_gate::send(|| client.post(&url).json(&body))
            .await
            .map_err(|e| match e {
                crate::spansh_gate::GateError::Network(_) => None,
                paused => Some(paused.to_string()),
            });
        (url, r)
    } else {
        let mut url = reqwest::Url::parse("https://api.eddata.dev/v2/system/name/")
            .map_err(|e| e.to_string())?;
        url.path_segments_mut()
            .map_err(|_| "Invalid provider URL")?
            .pop_if_empty()
            .push(q.system.trim())
            .extend(["commodity", "name"])
            .push(&commodity(&q.commodity).unwrap().symbol)
            .extend([
                "nearby",
                if q.side == "sell" {
                    "imports"
                } else {
                    "exports"
                },
            ]);
        url.query_pairs_mut()
            .append_pair("maxDistance", &q.radius.to_string())
            .append_pair(
                "maxDaysAgo",
                &((q.max_age as f64 / 24.0).ceil() as u32).to_string(),
            )
            .append_pair("fleetCarriers", "false")
            .append_pair("minVolume", &q.min_volume.max(1).to_string());
        let r = client.get(url.clone()).send().await.map_err(|_| None);
        (url.to_string(), r)
    };
    let mut response = response.map_err(|e: Option<String>| {
        e.unwrap_or_else(|| {
            format!("{provider} is unavailable; local journal data remains available")
        })
    })?;
    if !response.status().is_success() {
        return Err(format!(
            "{provider} returned HTTP {}",
            response.status().as_u16()
        ));
    }
    let bytes = crate::http::read_capped(&mut response, 12_000_000)
        .await
        .map_err(|e| match e {
            crate::http::BodyError::Incomplete => "Incomplete market response",
            crate::http::BodyError::TooLarge => "Market response exceeds size limit",
        })?;
    let raw: Value = serde_json::from_slice(&bytes).map_err(|_| "Invalid market JSON")?;
    let data = normalize(q, raw, provider)?;
    Ok(ProviderResult{provider:provider.into(),retrieved_at:Utc::now().to_rfc3339(),expires_at:(Utc::now()+Duration::minutes(10)).to_rfc3339(),classification: crate::state::Classification::CommunityReported,source_id:url,data,warning:Some("Reported prices can change. Check freshness, demand, bulk-sale effects, permits and station access in game. Distances are straight-line, not plotted routes.".into())})
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rare_goods_are_verified_catalog_queries() {
        let mut q = query();
        q.commodity = "Lavian Brandy".into();
        q.side = "buy".into();
        assert!(validate(&q).is_ok());
        let rare = commodity("lavianbrandy").unwrap();
        assert!(rare.rare);
        assert_eq!(rare.market_id, Some(128106744));
        assert_eq!(
            payload(&q).unwrap()["filters"]["marketplace"][0]["commodity"]["value"][0],
            "Lavian Brandy"
        );
        assert!(!commodity("Rare Artwork").unwrap().rare);
        let rows=normalize(&q,json!({"results":[{"name":"Rare Port","system_name":"Lave","distance":10,"has_large_pad":true,"is_planetary":false,"market":[{"commodity":"Lavian Brandy","buy_price":3500,"sell_price":1000,"supply":12,"demand":0}]}]}),"Spansh").unwrap();
        assert_eq!(rows["results"][0]["commodity"], "Lavian Brandy");
        assert_eq!(rows["results"][0]["supply"], 12.0);
    }
    fn query() -> MarketSearch {
        serde_json::from_value(
            json!({"system":"Sol","commodity":"Platinum","side":"sell","radius":100}),
        )
        .unwrap()
    }
    #[test]
    fn payload_filters_the_correct_price_and_quantity() {
        let mut q = query();
        let p = payload(&q).unwrap();
        assert!(p["filters"]["marketplace"][0].get("sell_price").is_some());
        assert!(p["filters"]["marketplace"][0].get("demand").is_some());
        q.side = "buy".into();
        let p = payload(&q).unwrap();
        assert!(p["filters"]["marketplace"][0].get("buy_price").is_some());
        assert!(p["filters"]["marketplace"][0].get("supply").is_some());
    }
    #[test]
    fn buy_sell_and_unknown_schema() {
        let mut q = query();
        let r = json!({"name":"Port","system_name":"Sol","market_id":1,"distance":0,"is_planetary":false,"has_large_pad":true,"market_updated_at":"2026-10-16T10:00:00Z","market":[{"commodity":"Platinum","buy_price":200,"sell_price":180,"supply":50,"demand":20}]});
        let n = normalize(&q, json!({"results":[r.clone()]}), "Spansh").unwrap();
        assert_eq!(n["results"][0]["sell"], 180.0);
        assert_eq!(n["results"][0]["buy"], 200.0);
        assert!(n["results"][0]["systemAddress"].is_null());
        let mut addressed = r.clone();
        addressed["system_id64"] = json!(18_014_398_509_481_985u64);
        let n = normalize(&q, json!({"results":[addressed]}), "Spansh").unwrap();
        assert_eq!(n["results"][0]["systemAddress"], "18014398509481985");
        q.side = "buy".into();
        assert_eq!(
            normalize(&q, json!({"results":[r]}), "Spansh").unwrap()["results"][0]["supply"],
            50.0
        );
        assert!(normalize(&q, json!({}), "Spansh").is_err());
    }
    #[test]
    fn cache_separates_profiles_providers_and_pages() {
        let mut q = query();
        q.provider = "Spansh".into();
        let k = cache_key(&q, Some("A:Live")).unwrap();
        assert_ne!(k, cache_key(&q, Some("B:Live")).unwrap());
        assert_ne!(k, cache_key(&q, Some("A:Legacy")).unwrap());
        q.page = 1;
        assert_ne!(k, cache_key(&q, Some("A:Live")).unwrap());
        q.page = 0;
        q.provider = "EDData".into();
        assert_ne!(k, cache_key(&q, Some("A:Live")).unwrap());
    }
    #[test]
    fn page_limits() {
        let mut q = query();
        let raw = json!({"count":100,"results":[]});
        assert_eq!(normalize(&q, raw, "Spansh").unwrap()["hasMore"], false);
        let raw = json!({"count":101,"results":[]});
        assert_eq!(normalize(&q, raw, "Spansh").unwrap()["hasMore"], true);
        q.page = 19;
        let raw = json!({"count":2001,"results":[]});
        assert_eq!(normalize(&q, raw, "Spansh").unwrap()["hasMore"], false);
    }
    #[test]
    fn rejects_radius_identity_and_filters() {
        let mut q = query();
        q.radius = 5000;
        assert!(payload(&q).is_err());
        q.radius = 100;
        q.commodity = "fake".into();
        assert!(payload(&q).is_err());
        q.commodity = "Gold".into();
        q.large_pad = true;
        let n=normalize(&q,json!({"results":[{"name":"Port","system_name":"Sol","distance":501,"market":[{"commodity":"Gold","sell_price":10,"demand":50}]}]}),"Spansh").unwrap();
        assert!(n["results"].as_array().unwrap().is_empty());
    }
    #[test]
    fn zero_demand_survives_normalization() {
        let q = query();
        let data = normalize(&q, json!([{"commodityName":"Platinum","stationName":"Port","systemName":"Sol","demand":0,"sellPrice":0}]), "EDData").unwrap();
        assert_eq!(data["results"][0]["demand"], 0.0);
    }
    #[test]
    fn eddata_uses_commander_viewpoint() {
        let q = query();
        let n=normalize(&q,json!([{"commodityName":"platinum","stationName":"Port","systemName":"Sol","marketId":1,"buyPrice":180,"sellPrice":200,"demand":10,"stock":20,"updatedAt":"2026-10-16T10:00:00Z","systemAddress":10477373803u64}]),"EDData").unwrap();
        assert_eq!(n["results"][0]["sell"], 200.0);
        assert_eq!(n["results"][0]["buy"], 180.0);
        assert_eq!(n["results"][0]["systemAddress"], "10477373803");
    }
}
