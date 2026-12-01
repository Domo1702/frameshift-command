//! The commander's ranks and superpower reputation, as the journal last reported them. Field names are the
//! journal's; fields not declared here (the event name and time) stay in `other`.
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

/// One rank table: the Rank (rank numbers), Progress (percent to the next rank) or Promotion (only the promoted
/// ranks) event. The event name stays in `other`.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct RankTable {
    #[serde(rename = "Combat", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub combat: Option<u64>,
    #[serde(rename = "Trade", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub trade: Option<u64>,
    #[serde(rename = "Explore", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub explore: Option<u64>,
    #[serde(rename = "Soldier", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub soldier: Option<u64>,
    #[serde(
        rename = "Exobiologist",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub exobiologist: Option<u64>,
    #[serde(rename = "Empire", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub empire: Option<u64>,
    #[serde(
        rename = "Federation",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub federation: Option<u64>,
    #[serde(rename = "CQC", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub cqc: Option<u64>,
    /// When the game reported this table (a promotion newer than the Rank table wins).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub timestamp: Option<String>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// The last Rank, Progress and Promotion events.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Ranks {
    #[serde(rename = "Rank", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub rank: Option<RankTable>,
    #[serde(rename = "Progress", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub progress: Option<RankTable>,
    #[serde(rename = "Promotion", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub promotion: Option<RankTable>,
}

impl Ranks {
    /// Records a Rank, Progress or Promotion event; a table with an unexpected shape is kept as far as it reads.
    pub fn record(&mut self, event: &str, value: &Value) {
        let table = serde_json::from_value(value.clone()).unwrap_or_else(|e| {
            tracing::warn!(error = %e, event, "Rank record with an unexpected shape was kept untyped");
            RankTable {
                other: value.as_object().cloned().unwrap_or_default(),
                ..Default::default()
            }
        });
        match event {
            "Rank" => self.rank = Some(table),
            "Progress" => self.progress = Some(table),
            _ => self.promotion = Some(table),
        }
    }
}

impl Reputation {
    /// The Reputation event; one with an unexpected shape is kept as far as it reads.
    pub fn from_record(value: &Value) -> Self {
        serde_json::from_value(value.clone()).unwrap_or_else(|e| {
            tracing::warn!(error = %e, "Reputation record with an unexpected shape was kept untyped");
            Self {
                other: value.as_object().cloned().unwrap_or_default(),
                ..Default::default()
            }
        })
    }
}

/// Reputation with the superpowers, in percent.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Reputation {
    #[serde(rename = "Empire", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub empire: Option<f64>,
    #[serde(
        rename = "Federation",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub federation: Option<f64>,
    #[serde(rename = "Alliance", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub alliance: Option<f64>,
    #[serde(
        rename = "Independent",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub independent: Option<f64>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}
