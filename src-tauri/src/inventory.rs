//! On-foot inventories (the backpack, and the ship locker in `companion`) and modules in storage, as the journal
//! reports them. Field names are the journal's; fields not declared here stay in `other`.
use crate::state::Evidence;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

/// One stack in an on-foot inventory.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct InventoryItem {
    #[serde(rename = "Name")]
    pub name: String,
    #[serde(
        rename = "Name_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub name_localised: Option<String>,
    /// The owner: 0 for the commander, otherwise who the goods belong to (for example a mission giver).
    #[serde(rename = "OwnerID", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub owner_id: Option<u64>,
    #[serde(rename = "MissionID", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub mission_id: Option<u64>,
    #[serde(rename = "Count")]
    #[ts(type = "number")]
    pub count: i64,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// An on-foot inventory snapshot (Backpack, BackpackMaterials, Resupply or ShipLocker), kept current by changes.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Inventory {
    #[serde(rename = "Items", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub items: Option<Vec<InventoryItem>>,
    #[serde(
        rename = "Components",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub components: Option<Vec<InventoryItem>>,
    #[serde(
        rename = "Consumables",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub consumables: Option<Vec<InventoryItem>>,
    #[serde(rename = "Data", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub data: Option<Vec<InventoryItem>>,
    /// Built from changes before any full snapshot, so quantities may be incomplete.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub incomplete: Option<bool>,
    /// A newer snapshot was announced and is awaited (ship locker).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub pending_refresh_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

impl Inventory {
    /// An inventory from a journal record, or none when a declared field has an unexpected type (logged).
    pub fn from_record(record: &Value) -> Option<Self> {
        serde_json::from_value(record.clone())
            .map_err(|e| tracing::warn!(error = %e, "Inventory record with an unexpected shape was ignored"))
            .ok()
    }
    /// The stacks of one category ("Items", "Components", "Consumables" or "Data").
    pub fn category_mut(&mut self, category: &str) -> &mut Option<Vec<InventoryItem>> {
        match category {
            "Items" => &mut self.items,
            "Components" => &mut self.components,
            "Consumables" => &mut self.consumables,
            _ => &mut self.data,
        }
    }
}

/// A module in storage at a station (StoredModules).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct StoredModule {
    /// The module symbol (`$int_hyperdrive_size5_class5_name;`).
    #[serde(rename = "Name")]
    pub name: String,
    #[serde(
        rename = "Name_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub name_localised: Option<String>,
    #[serde(
        rename = "StorageSlot",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub storage_slot: Option<u64>,
    #[serde(
        rename = "StarSystem",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub star_system: Option<String>,
    #[serde(
        rename = "StationName",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_name: Option<String>,
    #[serde(rename = "MarketID", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub market_id: Option<u64>,
    #[serde(
        rename = "TransferCost",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub transfer_cost: Option<u64>,
    /// Seconds a transfer to the current station takes.
    #[serde(
        rename = "TransferTime",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub transfer_time: Option<u64>,
    #[serde(rename = "Hot", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub hot: Option<bool>,
    #[serde(rename = "InTransit", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub in_transit: Option<bool>,
    #[serde(
        rename = "EngineerModifications",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub engineer_modifications: Option<String>,
    #[serde(rename = "Level", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub level: Option<u64>,
    #[serde(rename = "Quality", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub quality: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    /// Journal fields not declared above (the buy price).
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}
