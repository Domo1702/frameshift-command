import { command } from './bridge';
import type { ProviderResult } from './types';
import type { NearbySearch } from './generated/NearbySearch';

/** A signal Spansh reports on a ring or a body: a hotspot mineral, or a site type such as "Planetary Mining Location". */
export type SpanshSignal = { name?: string; count?: number };
export type SpanshRing = {
  name?: string;
  /** Ring composition: Icy, Rocky, Metallic or Metal Rich. */
  type?: string;
  signals?: SpanshSignal[];
  signals_updated_at?: string;
};
/** A minor faction present in a system, as Spansh reports it. */
export type SpanshFaction = {
  name?: string;
  state?: string;
  active_states?: string[];
  allegiance?: string;
  government?: string;
  /** A fraction from 0 to 1. */
  influence?: number;
};
/** One commodity a station's market lists; a market search returns only the searched commodity. */
export type SpanshMarketEntry = {
  commodity?: string;
  sell_price?: number;
  buy_price?: number;
  demand?: number;
  supply?: number;
};
/** A surface material and its share in percent. */
export type SpanshMaterial = { name?: string; share?: number };

/**
 * One row of a Spansh search. The backend passes a fixed list of Spansh's own fields through unchanged
 * (`normalize_spansh` in providers.rs), so each field has Spansh's type. It rejects a response whose rows lack a name
 * or a distance within the search radius; any other field may be missing. A row is a body, a station or a system
 * depending on the search; this type grows as more readers are typed.
 */
export type SpanshRow = {
  id?: string | number;
  id64?: number;
  name: string;
  system_name?: string;
  /** Light years from the reference system. */
  distance: number;
  /** Light seconds from the arrival star. */
  distance_to_arrival?: number;
  updated_at?: string;
  /** A station's type (Coriolis Starport, Outpost…) or a body's (Planet, Star). */
  type?: string;
  // Bodies.
  subtype?: string;
  is_landable?: boolean;
  /** In g. */
  gravity?: number;
  volcanism_type?: string;
  reserve_level?: string;
  rings?: SpanshRing[];
  materials?: SpanshMaterial[];
  signals?: SpanshSignal[];
  signals_updated_at?: string;
  // Systems.
  needs_permit?: boolean;
  population?: number;
  // Stations.
  /** Raw, Manufactured or Encoded. */
  material_trader?: string;
  is_planetary?: boolean;
  large_pads?: number;
  medium_pads?: number;
  small_pads?: number;
  market?: SpanshMarketEntry[];
  market_updated_at?: string;
  outfitting_updated_at?: string;
  // A station's system.
  system_id64?: number;
  system_population?: number;
  system_primary_economy?: string;
  /** The power or powers present. */
  system_power?: string | string[];
  minor_faction_presences?: SpanshFaction[];
};

/** The data of a Spansh provider result. */
export type SpanshResults = {
  results: SpanshRow[];
  /** Matches Spansh has indexed, across all pages. */
  count: number;
  reference?: unknown;
  page: number;
  page_size: number;
  /** Rows Spansh returned for this page, before the backend's own filtering. */
  scanned: number;
};

/** The data of a Spansh result, when the result is one. */
export function spanshResults(result?: ProviderResult | null): SpanshResults | undefined {
  // WHY: provider results carry their data untyped; the backend builds Spansh data in this shape (providers.rs).
  const data = result?.data as Partial<SpanshResults> | undefined;
  return data && Array.isArray(data.results) ? (data as SpanshResults) : undefined;
}

/** The rows of a Spansh result; none when there is no result or it has no rows. */
export function spanshRows(result?: ProviderResult | null): SpanshRow[] {
  return spanshResults(result)?.results ?? [];
}

/**
 * Runs a nearby search on Spansh through the backend, which caches the answer and needs the commander's consent.
 * `refresh` skips the cache. Background scans go through `queuedSpansh`, which paces them.
 */
export function querySpansh(search: NearbySearch, refresh = false): Promise<ProviderResult> {
  return command<ProviderResult>('query_spansh', { search, refresh });
}
