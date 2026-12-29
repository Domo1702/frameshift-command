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
const byCommodity = new Map<string, Commodity>();
for (const item of commodities)
  for (const value of [item.symbol, item.name]) {
    const key = commodityKey(value);
    if (!byCommodity.has(key)) byCommodity.set(key, item);
  }
export const findCommodity = (s: string) => byCommodity.get(commodityKey(s));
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
  provider: 'combined' | 'auto' | 'Spansh' | 'EDData' | 'local';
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
    received?: number;
    throttled?: boolean;
    truncated?: boolean;
    reportedCount?: number;
    reference?: { x: number; y: number; z: number };
    coverage?: string;
  };
};
export type MarketSort = 'pure' | 'balanced' | 'revenue' | 'price' | 'distance' | 'volume' | 'age';
export const validNumber = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n >= 0;
export function observationAge(stamp: string | null, now = Date.now()): number | null {
  if (!stamp || typeof stamp !== 'string') return null;
  const match = /^(\d{4}-\d{2}-\d{2})[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/i.exec(
    stamp,
  );
  if (!match || new Date(match[1]).toJSON()?.slice(0, 10) !== match[1]) return null;
  const age = now - Date.parse(match[2] ? stamp : stamp + 'Z');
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

const commodityIdentity = (name: string) =>
  findCommodity(name)?.symbol.toLowerCase() ?? commodityKey(name);
const normalized = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ');
const marketNumber = (r: MarketRow) =>
  Number.isSafeInteger(r.marketId) && Number(r.marketId) > 0 ? r.marketId : undefined;
const location = (r: MarketRow) => JSON.stringify([normalized(r.system), normalized(r.station)]);
export function sameMarket(a: MarketRow, b: MarketRow) {
  return marketNumber(a) && marketNumber(b)
    ? a.marketId === b.marketId
    : location(a) === location(b);
}
// Reconcile whole observations before rejecting zero volume. Never borrow an older price.
export function reconcileMarkets(rows: MarketRow[], now = Date.now()) {
  const latest = new Map<string, MarketRow>();
  const ids = new Map<string, Set<number>>();
  const identified = rows.filter((row) =>
    [row.station, row.system, row.commodity, row.source].every(
      (value) => typeof value === 'string' && value.trim(),
    ),
  );
  for (const row of identified) {
    const id = marketNumber(row),
      key = location(row);
    if (id) {
      const known = ids.get(key) ?? new Set<number>();
      known.add(id);
      ids.set(key, known);
    }
  }
  for (const row of identified) {
    const age = observationAge(row.observedAt, now);
    if (age == null) continue;
    const place = location(row),
      known = ids.get(place);
    const id = marketNumber(row) ?? (known?.size === 1 ? [...known][0] : undefined);
    const key = JSON.stringify([id ?? place, commodityIdentity(row.commodity)]);
    const old = latest.get(key);
    if (
      !old ||
      age < (observationAge(old.observedAt, now) ?? Infinity) ||
      (age === observationAge(old.observedAt, now) && /journal$/i.test(row.source))
    )
      latest.set(key, { ...row, marketId: id, id: key });
  }
  return [...latest.values()];
}
export function eligible(row: MarketRow, pad: string) {
  return (
    canLand(row, pad) &&
    row.permit !== true &&
    !/carrier|restricted|closed/i.test(row.stationType ?? '')
  );
}
export function saleEstimate(price: number, quantity: number, demand: number) {
  const tonnes = Math.min(quantity, demand),
    revenue = price * tonnes;
  if (
    !Number.isSafeInteger(quantity) ||
    !Number.isSafeInteger(demand) ||
    tonnes <= 0 ||
    price <= 0 ||
    !Number.isSafeInteger(revenue)
  )
    return null;
  return { tonnes, revenue, partial: tonnes < quantity };
}
export function buyerOptions(rows: MarketRow[], commodity: string, quantity: number, pad: string) {
  const now = Date.now();
  const offers = rows.flatMap((row) => {
    if (
      !eligible(row, pad) ||
      commodityIdentity(row.commodity) !== commodityIdentity(commodity) ||
      !validNumber(row.distance) ||
      !row.sell ||
      row.sell <= 0 ||
      !row.demand ||
      !Number.isSafeInteger(row.demand) ||
      !Number.isSafeInteger(quantity) ||
      quantity <= 0
    )
      return [];
    const offer = saleEstimate(row.sell, quantity, row.demand);
    return offer ? [{ row, price: row.sell, distance: row.distance, ...offer }] : [];
  });
  type Offer = (typeof offers)[number];
  function pick(score: (o: Offer) => number, fullOnly = false) {
    let best: Offer | undefined,
      value = -Infinity;
    for (const offer of offers) {
      if (fullOnly && offer.partial) continue;
      const next = score(offer);
      if (
        !best ||
        next > value ||
        (next === value &&
          (offer.distance < best.distance ||
            (offer.distance === best.distance && offer.row.id.localeCompare(best.row.id) < 0)))
      ) {
        best = offer;
        value = next;
      }
    }
    return best;
  }
  const highestRevenue = pick((o) => o.revenue),
    full = pick((o) => o.price, true);
  return {
    highestPrice: pick((o) => o.price),
    highestRevenue,
    full,
    best: full ?? highestRevenue,
    closest: pick((o) => -o.distance),
    freshest: pick((o) => -(observationAge(o.row.observedAt, now) ?? Infinity)),
    balanced: pick((o) => marketScore(o.row, 'sell', quantity, now)),
  };
}
export function marketScore(row: MarketRow, side: MarketSide, quantity: number, now: number) {
  const volume = row[side === 'sell' ? 'demand' : 'supply'] ?? 0;
  const price = row[side] ?? 0;
  const value = side === 'sell' ? price : 1 / price;
  const hours = (observationAge(row.observedAt, now) ?? Infinity) / 3600000;
  return (
    (value * Math.min(volume, Math.max(1, quantity))) /
    (1 + hours / 24 + (row.distance ?? Infinity) / 500)
  );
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
      commodityIdentity(r.commodity) === commodityIdentity(q.commodity) &&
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
  const scores = new Map<MarketRow, number>();
  if (sort === 'balanced' || sort === 'age')
    for (const row of filtered)
      scores.set(
        row,
        sort === 'balanced'
          ? marketScore(row, q.side, quantity, now)
          : -(observationAge(row.observedAt, now) ?? Infinity),
      );
  return filtered.sort((a, b) => {
    // Adequate demand/supply is ranked before price for the entered load.
    if (sort === 'price') {
      const enough = Number((b[volume] ?? 0) >= quantity) - Number((a[volume] ?? 0) >= quantity);
      if (enough) return enough;
    }
    if (scores.size)
      return (
        (scores.get(b) ?? 0) - (scores.get(a) ?? 0) ||
        (a.distance ?? 0) - (b.distance ?? 0) ||
        a.id.localeCompare(b.id)
      );
    if (sort === 'revenue')
      return (
        (b.sell ?? 0) * Math.min(quantity, b.demand ?? 0) -
        (a.sell ?? 0) * Math.min(quantity, a.demand ?? 0)
      );
    if (sort === 'distance') return (a.distance ?? 0) - (b.distance ?? 0);
    if (sort === 'volume') return (b[volume] ?? 0) - (a[volume] ?? 0);
    return q.side === 'buy' ? (a.buy ?? 0) - (b.buy ?? 0) : (b.sell ?? 0) - (a.sell ?? 0);
  });
}
export function localMarket(c: Commander | undefined, demo: boolean): MarketRow[] {
  const station = currentStation(c, demo),
    market = c?.companion.Market;
  if (
    station?.Docked !== true ||
    !station.StarSystem ||
    !Number.isSafeInteger(station.MarketID) ||
    !(Number(station.MarketID) > 0) ||
    !market?.Items ||
    !Array.isArray(market.Items) ||
    String(market.MarketID) !== String(station.MarketID) ||
    market.StarSystem !== station.StarSystem ||
    market.StationName !== station.StationName
  )
    return [];
  const stamp = market.timestamp ?? market.evidence?.observed_at;
  if (
    !stamp ||
    observationAge(stamp) == null ||
    Date.parse(stamp) < Date.parse(station.evidence?.observed_at ?? '') ||
    (market.evidence &&
      (market.evidence.provider === 'Simulated' ||
        market.evidence.source_id?.startsWith('Simulated replay') === true) !== demo)
  )
    return [];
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
export function cargoValuations(c: Commander | undefined, values: Record<string, MarketRow[]>) {
  const items = cargoRows(c).map((item) => {
    const restricted = item.mission || item.stolen || !findCommodity(item.name);
    const buyer = restricted
      ? undefined
      : buyerOptions(values[item.name] ?? [], item.name, item.quantity, tradingShip(c).pad).best;
    const profit = buyer && !buyer.partial && item.cost != null ? buyer.revenue - item.cost : null;
    return { ...item, restricted, buyer, profit };
  });
  const available = items.filter((i) => !i.restricted);
  const valued = available.filter((i) => i.buyer);
  const sum = (values: (number | null | undefined)[]) =>
    values.some((v) => v != null) ? values.reduce<number>((total, v) => total + (v ?? 0), 0) : null;
  return {
    items,
    quantity: sum(available.map((i) => i.quantity)) ?? 0,
    restricted: sum(items.filter((i) => i.restricted).map((i) => i.quantity)) ?? 0,
    cost: sum(available.map((i) => i.cost)),
    profit: sum(valued.map((i) => i.profit)),
    revenue: sum(valued.map((i) => i.buyer?.revenue)),
    valued: valued.length,
    unvalued: available.length - valued.length,
    partial: valued.filter((i) => i.buyer?.partial).length,
  };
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
  roi?: number;
  totalDistance?: number | null;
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
    commodityIdentity(buy.commodity) !== commodityIdentity(sell.commodity) ||
    sameMarket(buy, sell) ||
    !validNumber(tonnes) ||
    !validNumber(budget) ||
    !sell.sell ||
    observationAge(buy.observedAt, now) == null ||
    observationAge(sell.observedAt, now) == null ||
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
    distance != null && Number.isFinite(distance) && validNumber(range) && range > 0
      ? Math.ceil(distance / range)
      : null;
  const ages = [observationAge(buy.observedAt, now), observationAge(sell.observedAt, now)];
  return {
    id: `${buy.id}->${sell.id}`,
    buy,
    sell,
    tonnes: count,
    unitMargin: sell.sell - buy.buy,
    roi: (100 * (sell.sell - buy.buy)) / buy.buy,
    totalDistance: distance != null && validNumber(buy.distance) ? buy.distance + distance : null,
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
  sort = 'profit',
  selected?: string,
) {
  if (!validNumber(minProfit) || !validNumber(capacity) || !capacity || !budget || !quantity)
    return [];
  // Bound memory even when several provider pages have already been visited.
  const best: TradeRoute[] = [];
  const now = Date.now();
  let retained: TradeRoute | undefined;
  const compare = (a: TradeRoute, b: TradeRoute) =>
    (sort === 'unit'
      ? b.unitMargin - a.unitMargin
      : sort === 'roi'
        ? (b.roi ?? 0) - (a.roi ?? 0)
        : sort === 'distance'
          ? (a.distance ?? Infinity) - (b.distance ?? Infinity)
          : sort === 'total'
            ? (a.totalDistance ?? Infinity) - (b.totalDistance ?? Infinity)
            : sort === 'jumps'
              ? (a.estimatedJumps ?? Infinity) - (b.estimatedJumps ?? Infinity)
              : sort === 'age'
                ? (a.observationAge ?? Infinity) - (b.observationAge ?? Infinity)
                : 0) ||
    b.grossMargin - a.grossMargin ||
    a.id.localeCompare(b.id);
  for (const buy of buys) {
    for (const sell of sells) {
      const upper =
        ((sell.sell ?? 0) - (buy.buy ?? 0)) *
        Math.min(
          quantity,
          capacity,
          buy.supply ?? 0,
          sell.demand ?? 0,
          Math.floor(budget / (buy.buy ?? 0)),
        );
      if (
        upper < minProfit ||
        (sort === 'profit' &&
          best.length === 200 &&
          upper < best[199].grossMargin &&
          (!selected || selected !== buy.id + '->' + sell.id))
      )
        continue;
      const route = routeEstimate(buy, sell, quantity, budget, capacity, range, now);
      if (!route || !validNumber(route.distance) || route.grossMargin < minProfit) continue;
      if (route.id === selected) retained = route;
      let low = 0,
        high = best.length;
      while (low < high) {
        const mid = (low + high) >>> 1;
        if (compare(best[mid], route) <= 0) low = mid + 1;
        else high = mid;
      }
      if (low < 200) best.splice(low, 0, route);
      if (best.length > 200) best.pop();
    }
  }
  if (retained && !best.includes(retained)) best.push(retained);
  return best;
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
  conditions?: import('./market-conditions').Conditions;
  prices?: Record<string, number>;
  notifiedAt?: number;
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
