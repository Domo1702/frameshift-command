//! Records from the game's companion files and single-instance journal events, kept as the game wrote them with
//! the fields FrameShift adds (`evidence`, `frameshift_*`). Serialised as one object keyed by the record's name, as
//! before this was a struct; the records themselves are typed one at a time (finding 1).
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Companion {
    /// The last Status.json reading, with what FrameShift knew when it read it (`frameshift_*`).
    #[serde(rename = "Status", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "Record<string, any>")]
    pub status: Option<Value>,
    /// When the current game session started (LoadGame).
    #[serde(
        rename = "SurfaceSession",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub surface_session: Option<Value>,
    /// The station or settlement the commander is docked at (Location, Docked).
    #[serde(
        rename = "StationLocation",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub station_location: Option<Value>,
    /// The station left last.
    #[serde(
        rename = "LastDockedLocation",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub last_docked_location: Option<Value>,
    /// The settlement approached last (ApproachSettlement).
    #[serde(
        rename = "NearbySettlement",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub nearby_settlement: Option<Value>,
    /// Which artwork the dashboard shows for the current system and station.
    #[serde(
        rename = "DashboardArtwork",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub dashboard_artwork: Option<Value>,
    /// The last Market.json with items.
    #[serde(rename = "Market", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "Record<string, any>")]
    pub market: Option<Value>,
    /// The last Outfitting record.
    #[serde(
        rename = "Outfitting",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub outfitting: Option<Value>,
    /// The last Shipyard record.
    #[serde(rename = "Shipyard", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "Record<string, any>")]
    pub shipyard: Option<Value>,
    /// The last ModuleInfo record.
    #[serde(
        rename = "ModuleInfo",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub module_info: Option<Value>,
    /// The last CarrierStats record.
    #[serde(
        rename = "CarrierStats",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub carrier_stats: Option<Value>,
    /// The last CarrierTradeOrder record.
    #[serde(
        rename = "CarrierTradeOrder",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub carrier_trade_order: Option<Value>,
    /// The last CarrierBuy record.
    #[serde(
        rename = "CarrierBuy",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub carrier_buy: Option<Value>,
    /// The last CarrierJump record.
    #[serde(
        rename = "CarrierJump",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub carrier_jump: Option<Value>,
    /// The ship locker snapshot (ShipLocker), kept until a newer one is read.
    #[serde(
        rename = "ShipLocker",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub ship_locker: Option<Value>,
    /// The last Statistics record.
    #[serde(
        rename = "Statistics",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub statistics: Option<Value>,
    /// Powerplay pledge (Powerplay, PowerplayJoin, PowerplayDefect, PowerplayLeave).
    #[serde(rename = "Powerplay", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "Record<string, any>")]
    pub powerplay: Option<Value>,
    /// Squadron membership (SquadronStartup and the join and leave events).
    #[serde(rename = "Squadron", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "Record<string, any>")]
    pub squadron: Option<Value>,
    /// FSSDiscoveryScan results by system address.
    #[serde(
        rename = "SystemSurvey",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub system_survey: Option<Value>,
    /// When each material category was last reported in full (Materials).
    #[serde(
        rename = "MaterialsSnapshot",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub materials_snapshot: Option<Value>,
    /// Recent material pickups, newest last.
    #[serde(
        rename = "MaterialCollections",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub material_collections: Option<Value>,
    /// What each commodity in the hold cost, by commodity.
    #[serde(
        rename = "CargoCosts",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, any>")]
    pub cargo_costs: Option<Value>,
    /// Removed when read: older versions kept a copy of the plotted route here (now `explorer.route`).
    #[serde(rename = "NavRoute", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "Record<string, any>")]
    pub nav_route: Option<Value>,
    /// Records kept per identity, under `EngineerContribution:<engineer>:<type>:<commodity>:<material>:<faction>` and
    /// `EngineerCraft:<ship>:<slot>`, and any record an older version stored under another name.
    #[serde(flatten)]
    #[ts(skip)]
    pub keyed: BTreeMap<String, Value>,
}

impl Companion {
    /// Takes the companion-file snapshots (Status, Market, Outfitting, Shipyard, ModuleInfo, ShipLocker) from
    /// `previous`, including their absence.
    pub fn keep_file_snapshots(&mut self, previous: &Self) {
        self.status.clone_from(&previous.status);
        self.market.clone_from(&previous.market);
        self.outfitting.clone_from(&previous.outfitting);
        self.shipyard.clone_from(&previous.shipyard);
        self.module_info.clone_from(&previous.module_info);
        self.ship_locker.clone_from(&previous.ship_locker);
    }
    /// The slot for a station or carrier record stored as its event wrote it, by event name.
    pub fn latest_mut(&mut self, event: &str) -> Option<&mut Option<Value>> {
        Some(match event {
            "Market" => &mut self.market,
            "Outfitting" => &mut self.outfitting,
            "Shipyard" => &mut self.shipyard,
            "ModuleInfo" => &mut self.module_info,
            "CarrierStats" => &mut self.carrier_stats,
            "CarrierTradeOrder" => &mut self.carrier_trade_order,
            "CarrierBuy" => &mut self.carrier_buy,
            _ => return None,
        })
    }
    /// The keyed records whose key starts with `prefix` (`EngineerContribution:`, `EngineerCraft:`).
    pub fn keyed_with<'a>(
        &'a self,
        prefix: &'a str,
    ) -> impl Iterator<Item = (&'a String, &'a Value)> {
        self.keyed
            .range(prefix.to_owned()..)
            .take_while(move |(k, _)| k.starts_with(prefix))
    }
}
