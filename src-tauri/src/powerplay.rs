//! Original, observation-only Powerplay projection. Schema audit: docs/powerplay-sources.md.
use crate::state::{Commander, Evidence, GameMode};
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
use ts_rs::TS;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Powerplay {
    pub revision: u64,
    pub pledge_known: bool,
    pub power: Option<String>,
    pub rank: Option<u32>,
    pub merits: Option<u64>,
    pub time_pledged: Option<u64>,
    pub model: String,
    pub observed_change: i64,
    pub session_change: i64,
    pub session: String,
    pub evidence: Option<Evidence>,
    pub merits_at: Option<String>,
    pub rank_at: Option<String>,
    pub systems: BTreeMap<String, SystemObservation>,
    pub recent: Vec<Activity>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Activity {
    pub id: String,
    pub timestamp: String,
    pub session: String,
    pub event: String,
    pub power: Option<String>,
    pub system: Option<String>,
    pub location_context: Option<String>,
    pub delta: Option<i64>,
    pub total: Option<u64>,
    pub reported_gain: Option<i64>,
    /// What the record adds to its event; `None` when it says nothing more.
    #[serde(deserialize_with = "stored_detail")]
    pub detail: Option<ActivityDetail>,
    pub evidence: Evidence,
}

/// What a recorded activity adds to its event. The screens put it into words through
/// `powerplay:powerplayTerms.detail.<code>`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "code", rename_all = "camelCase")]
#[ts(export, rename = "PowerplayActivityDetail")]
pub enum ActivityDetail {
    /// `PowerplayMerits` moved the merit balance; the activity that earned the merits is not known.
    Reconciled,
    /// The event names a power other than the recorded pledge; the profile is unchanged.
    OtherPower,
    /// A collection or delivery: `kind` is the journal's name for what was moved. Merits are not inferred.
    Quantity {
        amount: u64,
        kind: String,
    },
    QuantityUnknown,
}

/// Reads a stored activity's `detail`. Records saved before details were codes hold English text.
fn stored_detail<'de, D: Deserializer<'de>>(stored: D) -> Result<Option<ActivityDetail>, D::Error> {
    // WHY: the text is not read back into a code: the Powerplay projection upgrade (`db.rs`, version 2) rebuilds
    // every record from the journal, so an English detail only lives until then.
    match Value::deserialize(stored)? {
        Value::String(_) => Ok(None),
        value => Option::<ActivityDetail>::deserialize(value).map_err(serde::de::Error::custom),
    }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemObservation {
    pub id: String,
    pub name: String,
    pub coords: Option<[f64; 3]>,
    pub power: Option<String>,
    pub powers: Vec<String>,
    pub state: Option<String>,
    pub control_progress: Option<f64>,
    pub reinforcement: Option<u64>,
    pub undermining: Option<u64>,
    pub conflicts: BTreeMap<String, f64>,
    pub faction: Option<String>,
    pub allegiance: Option<String>,
    pub population: Option<u64>,
    pub observed_at: String,
    pub evidence: Evidence,
    pub model: String,
}
fn string(v: &Value, k: &str) -> Option<String> {
    v[k].as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 200)
        .map(str::to_string)
}
pub fn model(mode: GameMode, timestamp: &str) -> String {
    if mode == GameMode::Legacy || (!timestamp.is_empty() && timestamp < "2024-10-31") {
        "legacy"
    } else if timestamp.len() >= 10 {
        "powerplay-2"
    } else {
        "unknown"
    }
    .into()
}
fn same_power(a: &Option<String>, b: &Option<String>) -> bool {
    let key = |s: &str| {
        s.chars()
            .filter(|c| c.is_ascii_alphanumeric())
            .flat_map(char::to_lowercase)
            .collect::<String>()
    };
    a.as_deref().map(key) == b.as_deref().map(key)
}
fn switch(p: &mut Powerplay, power: Option<String>) {
    if !p.pledge_known || !same_power(&p.power, &power) {
        p.rank = None;
        p.merits = None;
        p.time_pledged = None;
        p.rank_at = None;
        p.merits_at = None;
        p.observed_change = 0;
        p.session_change = 0;
    }
    p.pledge_known = true;
    p.power = power;
}
fn observation(v: &Value, evidence: &Evidence, mode: GameMode) -> Option<SystemObservation> {
    let name = string(v, "StarSystem")?;
    let id = crate::system_address::system_key(crate::system_address::SystemAddress::of(v), &name);
    let coords = v["StarPos"]
        .as_array()
        .filter(|a| a.len() == 3)
        .and_then(|a| Some([a[0].as_f64()?, a[1].as_f64()?, a[2].as_f64()?]))
        .filter(|a| a.iter().all(|n| n.is_finite()));
    let fraction = |v: &Value| {
        v.as_f64()
            .filter(|n| n.is_finite() && (-10.0..=10.0).contains(n))
    };
    Some(SystemObservation {
        id,
        name,
        coords,
        power: string(v, "ControllingPower"),
        powers: v["Powers"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|p| p.as_str().filter(|s| s.len() <= 100).map(str::to_string))
            .take(20)
            .collect(),
        state: string(v, "PowerplayState"),
        control_progress: fraction(&v["PowerplayStateControlProgress"]),
        reinforcement: v["PowerplayStateReinforcement"].as_u64(),
        undermining: v["PowerplayStateUndermining"].as_u64(),
        conflicts: v["PowerplayConflictProgress"]
            .as_object()
            .into_iter()
            .flatten()
            .filter_map(|(k, v)| fraction(v).map(|n| (k.clone(), n)))
            .take(20)
            .collect(),
        faction: string(&v["SystemFaction"], "Name").or_else(|| string(v, "SystemFaction")),
        allegiance: string(v, "SystemAllegiance"),
        population: v["Population"].as_u64(),
        observed_at: evidence.observed_at.clone(),
        evidence: evidence.clone(),
        model: model(mode, &evidence.observed_at),
    })
}
pub fn apply(c: &mut Commander, v: &Value, evidence: &Evidence) {
    let event = v["event"].as_str().unwrap_or("");
    let p = &mut c.powerplay;
    if event == "LoadGame" {
        p.session = evidence.source_id.clone();
        p.session_change = 0;
    }
    if matches!(event, "Location" | "FSDJump" | "CarrierJump") {
        if let Some(row) = observation(v, evidence, c.mode) {
            p.systems.insert(row.id.clone(), row);
            p.revision += 1;
        }
        return;
    }
    if !event.starts_with("Powerplay") {
        return;
    }
    if p.recent.iter().any(|r| r.id == evidence.source_id) {
        return;
    }
    let mut delta = None;
    let mut detail = None;
    let event_power = string(v, "Power");
    match event {
        "PowerplayJoin" => {
            if event_power.is_none() {
                return;
            }
            switch(p, event_power.clone());
        }
        "PowerplayDefect" => {
            let to = string(v, "ToPower");
            if to.is_none() {
                return;
            }
            switch(p, to);
        }
        "PowerplayLeave" => {
            switch(p, None);
        }
        "Powerplay" => {
            if let Some(power) = event_power.clone() {
                switch(p, Some(power));
            } else if v
                .get("Power")
                .is_some_and(|v| v.is_null() || v.as_str() == Some(""))
            {
                switch(p, None);
            }
            if p.power.is_some() {
                if let Some(rank) = v["Rank"].as_u64().and_then(|n| u32::try_from(n).ok()) {
                    p.rank = Some(rank);
                    p.rank_at = Some(evidence.observed_at.clone());
                }
                if let Some(merits) = v["Merits"].as_u64() {
                    p.merits = Some(merits);
                    p.merits_at = Some(evidence.observed_at.clone());
                }
                p.time_pledged = v["TimePledged"].as_u64().or(p.time_pledged);
            }
        }
        "PowerplayMerits" | "PowerplayRank" => {
            if !p.pledge_known && event_power.is_some() {
                switch(p, event_power.clone());
            }
            let matches = p.power.is_some() && same_power(&event_power, &p.power);
            if matches {
                if event == "PowerplayMerits" {
                    if let Some(total) = v["TotalMerits"].as_u64().filter(|n| *n <= i64::MAX as u64)
                    {
                        delta = p
                            .merits
                            .filter(|n| *n <= i64::MAX as u64)
                            .map(|old| total as i64 - old as i64);
                        if let Some(change) = delta {
                            p.observed_change = p.observed_change.saturating_add(change);
                            p.session_change = p.session_change.saturating_add(change);
                        }
                        p.merits = Some(total);
                        p.merits_at = Some(evidence.observed_at.clone());
                    }
                    detail = Some(ActivityDetail::Reconciled);
                } else if let Some(rank) = v["Rank"].as_u64().and_then(|n| u32::try_from(n).ok()) {
                    p.rank = Some(rank);
                    p.rank_at = Some(evidence.observed_at.clone());
                }
            } else {
                detail = Some(ActivityDetail::OtherPower);
            }
        }
        "PowerplayCollect" | "PowerplayDeliver" => {
            detail = Some(
                match (
                    v["Count"].as_u64(),
                    string(v, "Type_Localised").or_else(|| string(v, "Type")),
                ) {
                    (Some(amount), Some(kind)) => ActivityDetail::Quantity { amount, kind },
                    _ => ActivityDetail::QuantityUnknown,
                },
            );
        }
        _ => {}
    }
    p.model = model(c.mode, &evidence.observed_at);
    if ["PowerplayMerits", "PowerplayRank"].contains(&event) && c.mode != GameMode::Legacy {
        p.model = "powerplay-2".into();
    }
    p.evidence = Some(evidence.clone());
    p.revision += 1;
    let context = c
        .system
        .as_ref()
        .and_then(|s| s.star_system.as_deref())
        .map(str::to_string);
    p.recent.push(Activity {
        id: evidence.source_id.clone(),
        timestamp: evidence.observed_at.clone(),
        session: p.session.clone(),
        event: event.into(),
        power: event_power.or(p.power.clone()),
        system: if matches!(event, "PowerplayCollect" | "PowerplayDeliver") {
            context.clone()
        } else {
            string(v, "StarSystem")
        },
        location_context: context,
        delta,
        total: if event == "PowerplayMerits" {
            v["TotalMerits"].as_u64()
        } else {
            None
        },
        reported_gain: if event == "PowerplayMerits" {
            v["MeritsGained"].as_i64()
        } else {
            None
        },
        detail,
        evidence: evidence.clone(),
    });
    if p.recent.len() > 150 {
        p.recent.drain(..p.recent.len() - 150);
    }
    // Preserve existing Dashboard pledge/allegiance behavior with a merged snapshot.
    if p.pledge_known {
        c.companion.powerplay = Some(crate::companion::PowerplayPledge {
            event: Some(
                if p.power.is_none() {
                    "PowerplayLeave"
                } else {
                    "Powerplay"
                }
                .into(),
            ),
            timestamp: Some(evidence.observed_at.clone()),
            power: p.power.clone(),
            rank: p.rank.map(u64::from),
            merits: p.merits,
            evidence: Some(evidence.clone()),
            other: Default::default(),
        });
    }
}
