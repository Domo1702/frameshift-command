import catalog from '../../data/commodities.json';
import rareCatalog from '../../data/rare-commodities.json';
import type { Commander, ProviderResult } from './types';
import type { CatalogueText } from './localized-text';
import { command } from './bridge';
import { currentStation } from './station-location';
import { catalog as shipCatalog, shipCatalogKey } from './catalog';

export type Commodity = {
  id: number;
  symbol: string;
  category: string;
  name: string;
  rare?: boolean;
  marketId?: number | null;
};
export const commodities: Commodity[] = [...catalog, ...rareCatalog];
export const rareCommodities = commodities.filter((c) => c.rare);
export const commodityKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/^\$|_name;$/g, '')
    .replace(/[^a-z0-9]/g, '');
export const findCommodity = (s: string) =>
  commodities.find((c) => [c.name, c.symbol].some((v) => commodityKey(v) === commodityKey(s)));
export type MarketSide = 'buy' | 'sell';
export type TradingTab = 'Buy' | 'Sell' | 'Trade Routes' | 'My Cargo';
export type MarketQuery = {
  system: string;
  commodity: string;
  side: MarketSide;
  radius: number;
  large_pad: boolean;
  planetary: boolean;
  max_age: number;
  min_volume: number;
  page: number;
  provider: 'auto' | 'Spansh' | 'EDData' | 'local';
};
export type MarketRow = {
  id: string;
  marketId?: number;
  station: string;
  system: string;
  commodity: string;
  commodityId?: number;
  buy: number | null;
  sell: number | null;
  supply: number | null;
  demand: number | null;
  distance: number | null;
  arrival?: number | null;
  pad: string;
  planetary?: boolean | null;
  stationType?: string;
  observedAt: string | null;
  retrievedAt: string;
  source: string;
  coordinates?: (number | null)[];
  permit?: boolean | null;
  /** The system's address (id64) as digits, when the provider gave it. */
  systemAddress?: string | null;
};
export type MarketReport = ProviderResult & {
  search?: MarketQuery;
  data: {
    results: MarketRow[];
    page: number;
    hasMore: boolean;
    reportedCount?: number;
    reference?: { x: number; y: number; z: number };
    coverage?: string;
  };
};
export type MarketSort = 'price' | 'distance' | 'volume' | 'age';
export const validNumber = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n >= 0;
export function observationAge(stamp: string | null, now = Date.now()): number | null {
  if (!stamp) return null;
  const age = now - Date.parse(stamp);
  return Number.isFinite(age) && age >= -60000 ? Math.max(0, age) : null;
}
/** How old a market observation is, in minutes, hours or days, for the screen to word. */
export function ageLabel(stamp: string | null, now = Date.now()): CatalogueText {
  const age = observationAge(stamp, now);
  if (age == null) return { key: 'common:status.unknown' };
  const minutes = Math.floor(age / 60000);
  return minutes < 60
    ? { key: 'common:format.minutes', values: { minutes } }
    : minutes < 1440
      ? {
          key: 'common:format.hoursMinutes',
          values: { hours: Math.floor(minutes / 60), minutes: minutes % 60 },
        }
      : { key: 'common:format.days', values: { days: Math.floor(minutes / 1440) } };
}
export function filterMarkets(
  rows: MarketRow[],
  q: MarketQuery,
  sort: MarketSort,
  quantity: number,
  now = Date.now(),
) {
  const volume = q.side === 'buy' ? 'supply' : 'demand';
  const filtered = rows.filter((r) => {
    const price = r[q.side],
      available = r[volume],
      age = observationAge(r.observedAt, now);
    return (
      commodityKey(r.commodity) === commodityKey(q.commodity) &&
      validNumber(price) &&
      price > 0 &&
      validNumber(available) &&
      available >= Math.max(1, q.min_volume) &&
      validNumber(r.distance) &&
      r.distance <= q.radius &&
      (!q.large_pad || r.pad === 'L') &&
      (q.planetary || r.planetary === false) &&
      age != null &&
      age <= q.max_age * 3600000
    );
  });
  // The filter above admits only rows with a valid price, volume and distance, so `?? 0` never applies.
  return filtered.sort((a, b) => {
    // Adequate demand/supply is ranked before price for the entered load.
    if (sort === 'price') {
      const enough = Number((b[volume] ?? 0) >= quantity) - Number((a[volume] ?? 0) >= quantity);
      if (enough) return enough;
    }
    if (sort === 'distance') return (a.distance ?? 0) - (b.distance ?? 0);
    if (sort === 'volume') return (b[volume] ?? 0) - (a[volume] ?? 0);
    if (sort === 'age')
      return (
        (observationAge(a.observedAt, now) ?? Infinity) -
        (observationAge(b.observedAt, now) ?? Infinity)
      );
    return q.side === 'buy' ? (a.buy ?? 0) - (b.buy ?? 0) : (b.sell ?? 0) - (a.sell ?? 0);
  });
}
export function localMarket(c: Commander | undefined, demo: boolean): MarketRow[] {
  const station = currentStation(c, demo),
    market = c?.companion.Market;
  if (
    !station ||
    !market?.Items ||
    !Array.isArray(market.Items) ||
    String(market.MarketID) !== String(station.MarketID) ||
    market.StarSystem !== station.StarSystem ||
    market.StationName !== station.StationName
  )
    return [];
  const stamp = market.timestamp ?? market.evidence?.observed_at;
  if (!stamp || !Number.isFinite(Date.parse(stamp))) return [];
  return market.Items.flatMap((r) => {
    const item = findCommodity(r.Name);
    if (!item) return [];
    return [
      {
        id: `Journal:${market.MarketID}:${item.symbol}`,
        marketId: market.MarketID,
        station: station.StationName,
        system: station.StarSystem ?? '',
        commodity: item.name,
        commodityId: item.id,
        buy: validNumber(r.BuyPrice) ? r.BuyPrice : null,
        sell: validNumber(r.SellPrice) ? r.SellPrice : null,
        supply: validNumber(r.Stock) ? r.Stock : null,
        demand: validNumber(r.Demand) ? r.Demand : null,
        distance: 0,
        arrival: station.DistFromStarLS,
        pad:
          (station.LandingPads?.Large ?? 0) > 0
            ? 'L'
            : (station.LandingPads?.Medium ?? 0) > 0
              ? 'M'
              : 'Unknown',
        planetary: /crater|surface|settlement|planetary/i.test(station.StationType ?? ''),
        stationType: station.StationType,
        observedAt: stamp,
        retrievedAt: market.evidence?.retrieved_at ?? stamp,
        source: demo ? 'Simulated journal' : 'Journal',
        coordinates: c?.system?.StarPos,
      },
    ];
  });
}
export function cargoRows(c?: Commander) {
  if (
    !c?.cargo ||
    c.cargo.Vessel === 'SRV' ||
    (c.cargo.frameshift_ship_id != null &&
      String(c.cargo.frameshift_ship_id) !== String(c.current_ship))
  )
    return [];
  return (Array.isArray(c.cargo.Inventory) ? c.cargo.Inventory : [])
    .filter((r) => validNumber(r.Count) && r.Count > 0)
    .map((r) => {
      const commodity = findCommodity(r.Name),
        basis = c.companion.CargoCosts?.[r.Name.toLowerCase()];
      return {
        name: commodity?.name ?? r.Name_Localised ?? r.Name,
        quantity: r.Count,
        cost:
          validNumber(basis?.cost) &&
          basis.quantity === r.Count &&
          String(basis.ship) === String(c.current_ship)
            ? basis.cost
            : null,
        mission: !!r.MissionID,
        stolen: Number(r.Stolen) > 0,
      };
    });
}
/** Landing pad size by hull class. */
const padSizes: Record<number, string | undefined> = { 1: 'S', 2: 'M', 3: 'L' };
export function tradingShip(c?: Commander) {
  const ship = c?.current_ship ? c.ships[c.current_ship] : undefined,
    key = shipCatalogKey(ship?.Ship),
    hull = key ? shipCatalog.ships[key] : undefined;
  const pad = padSizes[Number(hull?.properties.class)] ?? 'Unknown';
  const hold = ship?.CargoCapacity;
  const capacity =
    validNumber(hold) && !/changed|incomplete/i.test(ship?.loadout_status ?? '') ? hold : null;
  const inventory = c?.cargo?.Inventory;
  const current =
    Array.isArray(inventory) &&
    c?.cargo?.Vessel !== 'SRV' &&
    (c?.cargo?.frameshift_ship_id == null ||
      String(c.cargo.frameshift_ship_id) === String(c.current_ship));
  const occupied =
    current && inventory.every((r) => validNumber(r.Count))
      ? inventory.reduce((n, r) => n + r.Count, 0)
      : null;
  const available = capacity != null && occupied != null ? Math.max(0, capacity - occupied) : null;
  return { pad, capacity, occupied, available };
}
export function canLand(row: MarketRow, pad: string) {
  const ranks: Record<string, number> = { S: 1, M: 2, L: 3 };
  return !!ranks[pad] && !!ranks[row.pad] && ranks[row.pad] >= ranks[pad];
}
export type TradeRoute = {
  id: string;
  buy: MarketRow;
  sell: MarketRow;
  tonnes: number;
  unitMargin: number;
  grossRevenue: number;
  purchaseCost: number;
  grossMargin: number;
  distance: number | null;
  estimatedJumps: number | null;
  observationAge: number | null;
};
export function routeEstimate(
  buy: MarketRow,
  sell: MarketRow,
  tonnes: number,
  budget: number,
  capacity: number | null,
  range: number | null,
  now = Date.now(),
): TradeRoute | null {
  if (
    buy.commodity !== sell.commodity ||
    String(buy.marketId ?? buy.id) === String(sell.marketId ?? sell.id) ||
    !validNumber(buy.buy) ||
    !buy.buy ||
    !validNumber(sell.sell) ||
    !validNumber(buy.supply) ||
    !validNumber(sell.demand) ||
    !validNumber(capacity)
  )
    return null;
  const count = Math.floor(
    Math.min(tonnes, capacity, buy.supply, sell.demand, Math.floor(budget / buy.buy)),
  );
  if (
    count <= 0 ||
    !Number.isSafeInteger(count * buy.buy) ||
    !Number.isSafeInteger(count * sell.sell)
  )
    return null;
  let distance: number | null = null;
  const a = buy.coordinates ?? [],
    b = sell.coordinates ?? [],
    both = [...a, ...b];
  if (
    a.length === 3 &&
    b.length === 3 &&
    both.every((n): n is number => typeof n === 'number' && Number.isFinite(n))
  )
    distance = Math.hypot(both[0] - both[3], both[1] - both[4], both[2] - both[5]);
  else if (buy.system === sell.system) distance = 0;
  // These are lower bounds, never a claim that intermediate stars form a viable route.
  const estimatedJumps =
    distance != null && range != null && range > 0 ? Math.ceil(distance / range) : null;
  const ages = [observationAge(buy.observedAt, now), observationAge(sell.observedAt, now)];
  return {
    id: `${buy.id}->${sell.id}`,
    buy,
    sell,
    tonnes: count,
    unitMargin: sell.sell - buy.buy,
    grossRevenue: sell.sell * count,
    purchaseCost: buy.buy * count,
    grossMargin: (sell.sell - buy.buy) * count,
    distance,
    estimatedJumps,
    observationAge: ages.every((a) => a != null) ? Math.max(...ages) : null,
  };
}
export function tradeRoutes(
  buys: MarketRow[],
  sells: MarketRow[],
  quantity: number,
  budget: number,
  capacity: number | null,
  range: number | null,
  minProfit: number,
) {
  return buys
    .flatMap((b) =>
      sells.flatMap((s) => {
        const r = routeEstimate(b, s, quantity, budget, capacity, range);
        return r && r.grossMargin >= minProfit ? [r] : [];
      }),
    )
    .sort((a, b) => b.grossMargin - a.grossMargin)
    .slice(0, 200);
}
export async function searchMarkets(
  query: MarketQuery,
  demo: boolean,
  refresh = false,
): Promise<MarketReport> {
  if (query.provider === 'local')
    return {
      provider: 'Journal',
      retrieved_at: new Date().toISOString(),
      expires_at: new Date().toISOString(),
      classification: 'LOCAL_ONLY',
      source_id: 'Local journal only; no external query',
      warning: 'Offline mode: only the current matching station Market.json snapshot is available.',
      data: { results: [], page: 0, hasMore: false },
    };
  if (demo) return demoMarkets(query);
  return command<MarketReport>('query_markets', { search: query, refresh });
}
export function demoMarkets(q: MarketQuery): MarketReport {
  const now = new Date().toISOString();
  const systems = [
    'LTT 4487',
    'LFT 37',
    'Alpha Centauri',
    'CD-43 11917',
    'Sirius',
    'Sol',
    'HR 1185',
    'Shinrarta Dezhra',
  ];
  const stations = [
    'Bresnik Port',
    'Sagan Hub',
    'Hutton Orbital',
    'Rossi City',
    'MacLeod Station',
    'Synthetic Dock',
    'Coriolis Starport',
    'Jameson Memorial',
  ];
  return {
    provider: 'Simulated',
    retrieved_at: now,
    expires_at: now,
    classification: 'SIMULATED',
    source_id: 'Synthetic development fixture',
    warning: 'SIMULATED market data. These are not real quotes.',
    data: {
      page: q.page,
      hasMore: false,
      results: stations.map((station, i) => ({
        id: `demo:${i}:${q.commodity}`,
        marketId: i + 1,
        station,
        system: systems[i],
        commodity: q.commodity,
        buy: 223450 + i * 500,
        sell: 289445 - i * 1200,
        supply: 4218 - i * 190,
        demand: 3842 - i * 270,
        distance: [18.7, 42.1, 58.3, 63.8, 76.2, 0, 82.6, 87.3][i],
        arrival: 422,
        pad: 'L',
        planetary: false,
        stationType: 'Coriolis',
        observedAt: new Date(Date.now() - (i + 1) * 120000).toISOString(),
        retrievedAt: now,
        source: 'Simulated',
        coordinates: [i * 10, i * 2, 0],
        permit: null,
      })),
    },
  };
}
export type MarketAlert = {
  id: string;
  name: string;
  query: MarketQuery;
  price: number;
  volume: number;
  enabled: boolean;
  interval: number;
  lastChecked?: string;
  /** How many reported markets matched at the last check. */
  lastMatches?: number;
  /** The English summary earlier versions saved instead of {@link lastMatches}; the next check removes it. */
  lastMatch?: string;
  lastSignature?: string;
  error?: string;
};
export function alertMatches(alert: MarketAlert, rows: MarketRow[]) {
  return rows.filter(
    (r) =>
      validNumber(r[alert.query.side]) &&
      (alert.query.side === 'sell'
        ? (r.sell ?? 0) >= alert.price
        : (r.buy ?? Infinity) <= alert.price) &&
      ((alert.query.side === 'sell' ? r.demand : r.supply) ?? 0) >= alert.volume,
  );
}
export const marketScope = (c: Commander | undefined, demo: boolean) =>
  `market-workspace:${demo ? 'demo' : 'live'}:${c?.id ?? 'none'}`;
export function marketImage(row?: Pick<MarketRow, 'stationType'>) {
  return /planet|crater|settlement/i.test(row?.stationType ?? '')
    ? '/art/console/surface-spaceport.webp'
    : '/art/console/orbital-commercial.webp';
}
