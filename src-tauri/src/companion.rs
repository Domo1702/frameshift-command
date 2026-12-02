//! Records from the game's companion files and single-instance journal events, kept as the game wrote them with
//! the fields FrameShift adds (`evidence`, `frameshift_*`). Serialised as one object keyed by the record's name, as
//! before this was a struct. Fields named as the game names them are the game's; journal fields a record does not
//! declare stay in its `other` map.
use crate::state::Evidence;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Companion {
    /// The last Status.json reading, with what FrameShift knew when it read it (`frameshift_*`).
    #[serde(rename = "Status", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub status: Option<Status>,
    /// When the current game session started (LoadGame).
    #[serde(
        rename = "SurfaceSession",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub surface_session: Option<SurfaceSession>,
    /// The station or settlement the commander is docked at (Location, Docked).
    #[serde(
        rename = "StationLocation",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_location: Option<StationLocation>,
    /// The station left last.
    #[serde(
        rename = "LastDockedLocation",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub last_docked_location: Option<StationLocation>,
    /// The settlement approached last (ApproachSettlement).
    #[serde(
        rename = "NearbySettlement",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub nearby_settlement: Option<Snapshot>,
    /// Which artwork the dashboard shows for the current system and station.
    #[serde(
        rename = "DashboardArtwork",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub dashboard_artwork: Option<DashboardArtwork>,
    /// The last Market.json with items.
    #[serde(rename = "Market", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub market: Option<Market>,
    /// The last Outfitting record.
    #[serde(
        rename = "Outfitting",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub outfitting: Option<Snapshot>,
    /// The last Shipyard record.
    #[serde(rename = "Shipyard", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub shipyard: Option<Snapshot>,
    /// The last ModuleInfo record.
    #[serde(
        rename = "ModuleInfo",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub module_info: Option<Snapshot>,
    /// The last CarrierStats record.
    #[serde(
        rename = "CarrierStats",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub carrier_stats: Option<Snapshot>,
    /// The last CarrierTradeOrder record.
    #[serde(
        rename = "CarrierTradeOrder",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub carrier_trade_order: Option<Snapshot>,
    /// The last CarrierBuy record.
    #[serde(
        rename = "CarrierBuy",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub carrier_buy: Option<Snapshot>,
    /// The last CarrierJump record.
    #[serde(
        rename = "CarrierJump",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub carrier_jump: Option<Snapshot>,
    /// The ship locker snapshot (ShipLocker), kept until a newer one is read.
    #[serde(
        rename = "ShipLocker",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub ship_locker: Option<crate::inventory::Inventory>,
    /// The last Statistics record.
    #[serde(
        rename = "Statistics",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub statistics: Option<Statistics>,
    /// Powerplay pledge (Powerplay, PowerplayJoin, PowerplayDefect, PowerplayLeave).
    #[serde(rename = "Powerplay", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub powerplay: Option<PowerplayPledge>,
    /// Squadron membership (SquadronStartup and the join and leave events).
    #[serde(rename = "Squadron", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub squadron: Option<Squadron>,
    /// FSSDiscoveryScan results by system address.
    #[serde(
        rename = "SystemSurvey",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub system_survey: Option<BTreeMap<String, SystemSurvey>>,
    /// When each material category was last reported in full (Materials).
    #[serde(
        rename = "MaterialsSnapshot",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub materials_snapshot: Option<MaterialsSnapshot>,
    /// Recent material pickups, newest last.
    #[serde(
        rename = "MaterialCollections",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub material_collections: Option<Vec<MaterialPickup>>,
    /// What each commodity in the hold cost, by commodity.
    #[serde(
        rename = "CargoCosts",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub cargo_costs: Option<BTreeMap<String, CargoCost>>,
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
    /// The slot for a station or carrier record kept as its event wrote it, by event name (Market is typed apart).
    pub fn latest_mut(&mut self, event: &str) -> Option<&mut Option<Snapshot>> {
        Some(match event {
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

/// A record kept as the game wrote it, with its evidence; for records nothing reads field by field.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Snapshot {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub event: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub timestamp: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// Fuel in the main tank and the reservoir, in tonnes.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct StatusFuel {
    #[serde(rename = "FuelMain", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub main: Option<f64>,
    #[serde(
        rename = "FuelReservoir",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub reservoir: Option<f64>,
}

/// The last Status.json reading, with what FrameShift knew when it read it (`frameshift_*`).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Status {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub timestamp: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub event: Option<String>,
    /// Ship and SRV state bits (see `status_flags`).
    #[serde(rename = "Flags", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub flags: Option<u64>,
    /// On-foot state bits (see `status_flags`).
    #[serde(rename = "Flags2", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub flags2: Option<u64>,
    /// Power distributor pips (half-pips) to systems, engines and weapons.
    #[serde(rename = "Pips", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "Array<number>")]
    pub pips: Option<Vec<u64>>,
    #[serde(rename = "FireGroup", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub fire_group: Option<u64>,
    #[serde(rename = "GuiFocus", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub gui_focus: Option<u64>,
    #[serde(rename = "Fuel", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub fuel: Option<StatusFuel>,
    /// Tonnes of cargo aboard.
    #[serde(rename = "Cargo", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub cargo: Option<f64>,
    #[serde(
        rename = "LegalState",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub legal_state: Option<String>,
    #[serde(rename = "Balance", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub balance: Option<i64>,
    #[serde(rename = "Latitude", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub latitude: Option<f64>,
    #[serde(rename = "Longitude", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub longitude: Option<f64>,
    #[serde(rename = "Altitude", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub altitude: Option<f64>,
    /// Degrees.
    #[serde(rename = "Heading", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub heading: Option<f64>,
    #[serde(rename = "BodyName", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub body_name: Option<String>,
    /// Metres.
    #[serde(
        rename = "PlanetRadius",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub planet_radius: Option<f64>,
    /// On foot: health, 0 to 1.
    #[serde(rename = "Health", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub health: Option<f64>,
    /// On foot: oxygen, 0 to 1.
    #[serde(rename = "Oxygen", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub oxygen: Option<f64>,
    /// On foot: temperature in kelvin.
    #[serde(
        rename = "Temperature",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub temperature: Option<f64>,
    /// The ship the reading was taken in.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub frameshift_ship_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub frameshift_commander_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub frameshift_system: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub frameshift_system_address: Option<String>,
    /// False once Status.json is gone (the game is not running).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub frameshift_available: Option<bool>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// When the current game session started (LoadGame).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct SurfaceSession {
    pub timestamp: String,
}

/// A faction as a station record names it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct StationFaction {
    #[serde(rename = "Name", default)]
    pub name: String,
    #[serde(
        rename = "FactionState",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub faction_state: Option<String>,
}

/// The station or settlement the commander is docked at or walking in (from Location, Docked, Disembark, Embark).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct StationLocation {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub event: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub timestamp: Option<String>,
    #[serde(
        rename = "StarSystem",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub star_system: Option<String>,
    #[serde(
        rename = "SystemAddress",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub system_address: Option<u64>,
    #[serde(
        rename = "StationName",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_name: Option<String>,
    #[serde(
        rename = "StationName_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_name_localised: Option<String>,
    #[serde(
        rename = "StationType",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_type: Option<String>,
    #[serde(rename = "MarketID", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub market_id: Option<u64>,
    #[serde(
        rename = "StationFaction",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_faction: Option<StationFaction>,
    #[serde(
        rename = "StationGovernment",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_government: Option<String>,
    #[serde(
        rename = "StationServices",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_services: Option<Vec<String>>,
    #[serde(rename = "Docked", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub docked: Option<bool>,
    #[serde(rename = "OnFoot", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub on_foot: Option<bool>,
    #[serde(rename = "Taxi", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub taxi: Option<bool>,
    #[serde(
        rename = "StationAllegiance",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_allegiance: Option<String>,
    #[serde(
        rename = "StationGovernment_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_government_localised: Option<String>,
    #[serde(
        rename = "StationEconomy",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_economy: Option<String>,
    #[serde(
        rename = "StationEconomy_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_economy_localised: Option<String>,
    #[serde(
        rename = "StationEconomies",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_economies: Option<Vec<crate::current_system::StationEconomy>>,
    #[serde(
        rename = "StationState",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_state: Option<String>,
    /// Light seconds from the arrival star.
    #[serde(
        rename = "DistFromStarLS",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub dist_from_star_ls: Option<f64>,
    #[serde(
        rename = "LandingPads",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub landing_pads: Option<crate::current_system::LandingPads>,
    /// The body a surface station or settlement is on.
    #[serde(rename = "Body", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub body: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    /// When the station's services were reported.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub services_evidence: Option<Evidence>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// Which artwork the dashboard shows: a key per system and per station, and a rotating index for each.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct DashboardArtwork {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub system_key: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub system_index: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub station_key: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub station_index: Option<u64>,
}

impl DashboardArtwork {
    /// Moves to the next artwork for `kind` ("system" or "station") when its key changed; the first key starts at 0.
    pub fn rotate(&mut self, kind: &str, key: String) {
        let (current, index) = if kind == "system" {
            (&mut self.system_key, &mut self.system_index)
        } else {
            (&mut self.station_key, &mut self.station_index)
        };
        if current.as_deref() != Some(key.as_str()) {
            *index = Some(if current.is_some() {
                index.unwrap_or(0).saturating_add(1)
            } else {
                0
            });
            *current = Some(key);
        }
    }
}

/// One commodity in a market.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct MarketItem {
    /// The commodity symbol (`$gold_name;`).
    #[serde(rename = "Name", default)]
    pub name: String,
    #[serde(
        rename = "Name_Localised",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub name_localised: Option<String>,
    #[serde(rename = "Category", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub category: Option<String>,
    #[serde(rename = "BuyPrice", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub buy_price: Option<u64>,
    #[serde(rename = "SellPrice", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub sell_price: Option<u64>,
    #[serde(rename = "MeanPrice", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub mean_price: Option<u64>,
    #[serde(rename = "Stock", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub stock: Option<u64>,
    #[serde(rename = "Demand", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub demand: Option<u64>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// The last Market.json with items.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Market {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub event: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub timestamp: Option<String>,
    #[serde(rename = "MarketID", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub market_id: Option<u64>,
    #[serde(
        rename = "StationName",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub station_name: Option<String>,
    #[serde(
        rename = "StarSystem",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub star_system: Option<String>,
    #[serde(rename = "Items", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub items: Option<Vec<MarketItem>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// The Statistics event. Each section maps the game's statistic names to their values; sections not declared here
/// stay in `other`.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Statistics {
    #[serde(rename = "Combat", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "Record<string, unknown>")]
    pub combat: Option<Map<String, Value>>,
    #[serde(rename = "Trading", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "Record<string, unknown>")]
    pub trading: Option<Map<String, Value>>,
    #[serde(rename = "Smuggling", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "Record<string, unknown>")]
    pub smuggling: Option<Map<String, Value>>,
    #[serde(rename = "Mining", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "Record<string, unknown>")]
    pub mining: Option<Map<String, Value>>,
    #[serde(
        rename = "Exploration",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "Record<string, unknown>")]
    pub exploration: Option<Map<String, Value>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// The Powerplay pledge as the last Powerplay event left it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct PowerplayPledge {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub event: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub timestamp: Option<String>,
    /// The pledged power; null after leaving.
    #[serde(rename = "Power", default)]
    pub power: Option<String>,
    #[serde(rename = "Rank", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub rank: Option<u64>,
    #[serde(rename = "Merits", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub merits: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// Squadron membership as the last squadron event left it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Squadron {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub event: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub timestamp: Option<String>,
    /// The squadron's name; null after leaving, being kicked or the squadron disbanding.
    #[serde(rename = "SquadronName", default)]
    pub squadron_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// One system's FSSDiscoveryScan.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct SystemSurvey {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub timestamp: Option<String>,
    #[serde(rename = "BodyCount", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub body_count: Option<u64>,
    #[serde(
        rename = "NonBodyCount",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional, type = "number")]
    pub non_body_count: Option<u64>,
    /// Fraction of the system's bodies found, 0 to 1.
    #[serde(rename = "Progress", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub progress: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evidence: Option<Evidence>,
    #[serde(flatten)]
    #[ts(skip)]
    pub other: Map<String, Value>,
}

/// When each material category was last reported in full (Materials).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct MaterialsSnapshot {
    pub timestamp: String,
    /// The categories the event listed (Raw, Manufactured, Encoded).
    pub categories: Vec<String>,
}

/// A material pickup, for the collection notice.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct MaterialPickup {
    pub id: String,
    pub name: String,
    pub category: String,
    #[ts(type = "number")]
    pub collected: i64,
    pub evidence: Evidence,
}

/// What the commodity now in the hold cost: the running quantity and total paid, for one ship.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct CargoCost {
    /// Units held; null when unknown.
    #[ts(type = "number | null")]
    pub quantity: Option<u64>,
    /// Total paid for them; null when unknown.
    pub cost: Option<f64>,
    pub timestamp: String,
    /// The ship holding them.
    pub ship: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Reads the game's companion files from a journal folder (read-only) into their types and checks each one
    /// serialises back to the same values. Run with FRAMESHIFT_JOURNAL_DIR=<folder>.
    /// Equal JSON, with numbers compared by value (a whole-number float may come back as `20.0`).
    fn same_values(a: &Value, b: &Value) -> bool {
        match (a, b) {
            (Value::Number(x), Value::Number(y)) => x.as_f64() == y.as_f64(),
            (Value::Array(x), Value::Array(y)) => {
                x.len() == y.len() && x.iter().zip(y).all(|(x, y)| same_values(x, y))
            }
            (Value::Object(x), Value::Object(y)) => {
                x.len() == y.len()
                    && x.iter()
                        .all(|(k, v)| y.get(k).is_some_and(|w| same_values(v, w)))
            }
            _ => a == b,
        }
    }

    #[test]
    #[ignore = "manual check against real companion files"]
    fn real_companion_files_round_trip() {
        fn check<T: serde::de::DeserializeOwned + Serialize>(dir: &str, file: &str) {
            let Ok(text) = std::fs::read_to_string(format!("{dir}/{file}")) else {
                println!("{file}: not present");
                return;
            };
            let raw: Value = serde_json::from_str(&text).unwrap();
            let typed: T = serde_json::from_value(raw.clone()).unwrap();
            let back = serde_json::to_value(&typed).unwrap();
            assert!(same_values(&raw, &back), "{file} changed: {raw} -> {back}");
            println!("{file}: round trip ok");
        }
        let dir = std::env::var("FRAMESHIFT_JOURNAL_DIR").expect("FRAMESHIFT_JOURNAL_DIR");
        check::<Status>(&dir, "Status.json");
        check::<Market>(&dir, "Market.json");
        check::<crate::inventory::Inventory>(&dir, "ShipLocker.json");
        check::<Snapshot>(&dir, "Outfitting.json");
        check::<Snapshot>(&dir, "Shipyard.json");
        check::<Snapshot>(&dir, "ModulesInfo.json");
    }
}
