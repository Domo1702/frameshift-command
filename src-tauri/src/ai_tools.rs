use serde_json::{json, Value};

fn catalog() -> &'static crate::reference_data::Catalog {
    crate::reference_data::catalog()
}
pub fn definitions() -> Vec<Value> {
    let query = json!({"type":"object","properties":{"query":{"type":"string"}},"required":["query"],"additionalProperties":false});
    vec![
        json!({"type":"function","name":"search_catalog","description":"Read up to 20 matching modules and 10 hulls from the bounded versioned catalog. Query is a name or symbol fragment; stock and unlocks are not implied.","strict":true,"parameters":query}),
        json!({"type":"function","name":"get_saved_builds","description":"Read matching local saved build definitions. No derived range, heat or combat calculations are supplied; use the planner for those. Query can be empty to list the latest drafts.","strict":true,"parameters":query}),
        json!({"type":"function","name":"get_cached_galaxy_reports","description":"Read matching cached EDSM/Spansh reports, only for consented providers. Query is a system or commodity fragment. Never treat retrieval or cached faction conditions as a live signal or current quote. Searches must first be run from galaxy screens.","strict":true,"parameters":query}),
        json!({"type":"function","name":"get_market_reports","description":"Read validated commodity market reports previously retrieved by the shared Commodities search. Query by commodity, station or system. buy is the commander purchase price and sell is sale price. Supply/demand and observation timestamps constrain any estimates. Cached data never guarantees a current quote. This read-only tool performs no network request or trade.","strict":true,"parameters":query}),
        json!({"type":"function","name":"propose_build","description":"Propose a starter draft for human review. No build, inventory or game state is changed. The UI constructs and validates the fit and shows calculations before manual application.","strict":true,"parameters":{"type":"object","properties":{"ship":{"type":"string"},"role":{"type":"string","enum":["Combat","Exploration","Trading","Laser mining","Core mining","Material farming","AX combat","General-purpose"]},"name":{"type":"string"}},"required":["ship","role","name"],"additionalProperties":false}}),
    ]
}
pub fn execute(name: &str, args: &Value, builds: &[Value], reports: &[Value]) -> Value {
    let Some(properties) = args.as_object() else {
        return json!({"error":"Tool arguments must be an object"});
    };
    if name == "propose_build" {
        if properties.len() != 3
            || !properties
                .keys()
                .all(|k| ["ship", "role", "name"].contains(&k.as_str()))
        {
            return json!({"error":"Invalid proposal arguments"});
        }
        let ship = args["ship"].as_str().unwrap_or("");
        let role = args["role"].as_str().unwrap_or("");
        let title = args["name"].as_str().unwrap_or("");
        if !catalog().ships.contains_key(ship)
            || ![
                "Combat",
                "Exploration",
                "Trading",
                "Laser mining",
                "Core mining",
                "Material farming",
                "AX combat",
                "General-purpose",
            ]
            .contains(&role)
            || title.trim().is_empty()
            || title.len() > 200
        {
            return json!({"error":"Unknown hull, unsupported role or invalid name"});
        }
        return json!({"status":"PROPOSAL_ONLY","ship":ship,"role":role,"name":title,"requires_review":true,"note":"Starter fit only. The app calculates and validates this draft before the user can apply it. No ownership, unlock, combat safety or purchase availability is implied."});
    }
    if properties.len() != 1 || !args["query"].is_string() {
        return json!({"error":"Provide only a text query"});
    }
    let query = args["query"].as_str().unwrap_or("").trim().to_lowercase();
    if query.len() > 100 {
        return json!({"error":"Query exceeds 100 characters"});
    }
    match name {
        "search_catalog" => {
            if query.is_empty() {
                return json!({"error":"Enter a name or symbol fragment"});
            }
            let c = catalog();
            let modules: Vec<Value> = c
                .modules
                .iter()
                .filter(|m| {
                    // NOTE: `preEngineered` is an object, never `true`, so this keeps pre-engineered modules listed
                    // (finding 87). The name and symbol are matched in their JSON form, with quotes, as before.
                    !m.pre_engineered
                        .as_ref()
                        .and_then(Value::as_bool)
                        .unwrap_or(false)
                        && format!("{} {}", json!(m.name), json!(m.symbol))
                            .to_lowercase()
                            .contains(&query)
                })
                .take(20)
                .map(|m| {
                    let mut output = serde_json::Map::new();
                    for key in [
                        "id", "name", "symbol", "group", "category", "class", "rating", "mass",
                        "power", "pgen", "cost", "cargo", "fuel",
                    ] {
                        let value = match key {
                            "id" => Some(json!(m.id)),
                            "name" => Some(json!(m.name)),
                            "symbol" => Some(json!(m.symbol)),
                            _ => m.facts.get(key).cloned(),
                        };
                        if let Some(v) = value {
                            output.insert(key.into(), v);
                        }
                    }
                    Value::Object(output)
                })
                .collect();
            let ships: Vec<Value> = c
                .ships
                .iter()
                .filter(|(id, s)| {
                    format!("{} {}", id, s["properties"]["name"])
                        .to_lowercase()
                        .contains(&query)
                })
                .take(10)
                .map(|(id, s)| json!({"symbol":id,"properties":s["properties"],"slots":s["slots"]}))
                .collect();
            json!({"catalog_version":c.version,"source":c.source,"retrieved":c.retrieved,"modules":modules,"ships":ships,"note":"Catalog facts only; bounded matches, no stock or ownership assertion."})
        }
        "get_saved_builds" => {
            json!({"drafts":builds.iter().filter(|b|b["name"].as_str().unwrap_or("").to_lowercase().contains(&query)).take(5).collect::<Vec<_>>(),"calculated_statistics":"Not supplied; use the deterministic planner. A draft does not establish ownership."})
        }
        "get_market_reports" => {
            json!({"reports":reports.iter().filter(|r|r["data"]["results"].as_array().is_some_and(|a|a.iter().any(|r|r.get("buy").is_some()&&r.get("observedAt").is_some())) && r.to_string().to_lowercase().contains(&query)).take(3).collect::<Vec<_>>(),"note":"Source observations only, not guaranteed current quotes. buy=commander buys, sell=commander sells. Unknown costs stay unknown. Gross revenue is not net profit; bulk-sale effects and operating costs are not known."})
        }
        "get_cached_galaxy_reports" => {
            json!({"reports":reports.iter().filter(|r|r.to_string().to_lowercase().contains(&query)).take(3).collect::<Vec<_>>(),"note":"Cached reports only. Missing matches do not establish absence. Source observation times and expiry must be respected."})
        }
        _ => json!({"error":"Tool unavailable"}),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn market_tools_keep_prices_sourced_and_costs_unknown() {
        let report = json!({"provider":"Spansh","retrieved_at":"2026-10-16T10:00:00Z","data":{"results":[{"commodity":"Gold","buy":100,"sell":90,"supply":20,"demand":10,"observedAt":"2026-10-16T09:00:00Z"}]}});
        let result = execute(
            "get_market_reports",
            &json!({"query":"Gold"}),
            &[],
            &[report],
        );
        assert_eq!(result["reports"][0]["data"]["results"][0]["sell"], 90);
        assert!(result["note"]
            .as_str()
            .unwrap()
            .contains("Unknown costs stay unknown"));
        assert_eq!(
            execute("get_market_reports", &json!({"query":"Missing"}), &[], &[])["reports"],
            json!([])
        );
        assert!(execute(
            "get_market_reports",
            &json!({"query":"Gold","invent":true}),
            &[],
            &[]
        )
        .get("error")
        .is_some());
    }
    #[test]
    fn factual_tools_keep_unknown_and_drafts_explicit() {
        let result = execute("search_catalog", &json!({"query":"Python"}), &[], &[]);
        assert!(!result["ships"].as_array().unwrap().is_empty());
        assert!(result.get("inventory").is_none());
        let result = execute("get_saved_builds", &json!({"query":""}), &[], &[]);
        assert_eq!(result["drafts"], json!([]));
        assert!(result["calculated_statistics"]
            .as_str()
            .unwrap()
            .contains("Not supplied"));
    }
    #[test]
    fn proposals_are_bounded_and_never_apply_changes() {
        let proposal = execute(
            "propose_build",
            &json!({"ship":"python","role":"Exploration","name":"Draft"}),
            &[],
            &[],
        );
        assert_eq!(proposal["status"], "PROPOSAL_ONLY");
        assert_eq!(proposal["requires_review"], true);
        assert!(execute(
            "propose_build",
            &json!({"ship":"fake","role":"Exploration","name":"Draft"}),
            &[],
            &[]
        )
        .get("error")
        .is_some());
        assert!(execute(
            "propose_build",
            &json!({"ship":"python","role":"Exploration","name":"Draft","write":true}),
            &[],
            &[]
        )
        .get("error")
        .is_some());
        assert!(execute("delete_inventory", &json!({"query":""}), &[], &[])
            .get("error")
            .is_some());
    }
}
