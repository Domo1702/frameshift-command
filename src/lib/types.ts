import type { SourceRow } from './source-row';
// Journal records preserve extensible Frontier JSON fields. Typed projections wrap these records.
export type JournalRecord = Record<string, any>;
import type { Evidence } from './generated/Evidence';
import type { Cargo } from './generated/Cargo';
import type { Inventory } from './generated/Inventory';
import type { Ranks } from './generated/Ranks';
import type { Reputation } from './generated/Reputation';
import type { StoredModule } from './generated/StoredModule';
import type { Signal } from './generated/Signal';
import type { NavBeaconScan } from './generated/NavBeaconScan';
import type { SignalFlight } from './generated/SignalFlight';
import type { Hotspot } from './generated/Hotspot';
import type { KnownSystem } from './generated/KnownSystem';
import type { SurfaceBody } from './generated/SurfaceBody';
import type { Companion } from './generated/Companion';
import type { ExplorerSystem } from './generated/ExplorerSystem';
import type { Organic } from './generated/Organic';
import type { Sale } from './generated/Sale';
import type { NavigationRoute } from './generated/NavigationRoute';
import type { Observation } from './generated/Observation';
export type { ExplorerSystem, Organic, Sale, NavigationRoute, Observation };
export type { SurfaceBody };
export type { KnownSystem };
export type { Signal, NavBeaconScan, SignalFlight, Hotspot };
export type { Inventory, Ranks, Reputation, StoredModule };
export type { Evidence, Cargo };
export type { CargoItem } from './generated/CargoItem';
import type { Ship } from './generated/Ship';
export type { Ship };
export type { ShipModule } from './generated/ShipModule';
import type { Mission } from './generated/Mission';
export type { Mission };
import type { Material } from './generated/Material';
export type { Material };
import type { Engineer } from './generated/Engineer';
export type { Engineer };
export type { EngineerAccess } from './generated/EngineerAccess';
import type { CurrentSystem } from './generated/CurrentSystem';
export type { CurrentSystem };
export type Commander = {
  navigation?: import('./navigation-plan').NavigationState;
  operations?: import('./operations').Operations;
  carrier?: import('./carrier').Fleet;
  powerplay?: import('./powerplay').PowerProfile;
  id: string;
  name: string;
  mode: import('./generated/GameMode').GameMode;
  credits?: number | null;
  assets?: number | null;
  system: CurrentSystem | null;
  current_ship?: string | null;
  materials: Record<string, Material>;
  ships: Record<string, Ship>;
  stored_modules: StoredModule[];
  engineers: Record<string, Engineer>;
  missions: Record<string, Mission>;
  signals: Record<string, Signal>;
  pending_signals?: Record<string, Signal>;
  signal_scan?: NavBeaconScan | null;
  signal_flight?: SignalFlight | null;
  hotspots: Record<string, Hotspot>;
  surface_bodies?: Record<string, SurfaceBody>;
  cargo: Cargo | null;
  backpack: Inventory | null;
  ranks: Ranks | null;
  reputation: Reputation | null;
  /**
   * Companion-file records by name, and engineering records keyed by identity. The engineering records are the
   * journal's EngineerContribution and EngineerCraft events as written; readers check each field.
   */
  companion: Companion & {
    [key: `EngineerContribution:${string}` | `EngineerCraft:${string}`]: SourceRow;
  };
  known_systems?: Record<string, KnownSystem>;
  explorer?: {
    systems: Record<string, ExplorerSystem>;
    organics: Record<string, Organic>;
    sales: Record<string, Sale>;
    route: NavigationRoute | null;
    route_updated: string;
    active_sample?: string | null;
    revision: number;
    recent?: Observation[];
    latest_id?: string;
    current_system?: string;
    /** When the commander last died; unsold data recorded before it was lost. */
    last_death?: string;
  };
  last_event?: string;
  evidence?: Evidence;
  warnings: string[];
};
export type Snapshot = {
  stream_revision?: number;
  state: {
    commanders: Record<string, Commander>;
    active: string | null;
    events_processed: number;
    last_source?: string;
  };
  demo: boolean;
  /** The backend's journal connection; the browser preview, which has no backend, reports `Browser preview`. */
  connection: Omit<import('./generated/Connection').Connection, 'status'> & {
    status: import('./generated/ConnectionStatus').ConnectionStatus | 'Browser preview';
  };
};
export type { ProviderResult } from './generated/ProviderResult';
export type Page =
  | 'Navigation'
  | 'Powerplay'
  | 'Combat Operations'
  | 'Commodities'
  | 'Market Alerts'
  | 'Galaxy Map'
  | 'Data'
  | 'Fleet Carrier'
  | 'Dashboard'
  | 'Materials'
  | 'Ships & Builds'
  | 'Components'
  | 'Traders'
  | 'Engineers'
  | 'Live Galaxy'
  | 'HGE Finder'
  | 'Mining'
  | 'Explorer'
  | 'Missions'
  | 'AI Search'
  | 'Settings';
