import { describe, it, expect } from 'vitest';
import {
  ageLabel,
  observationAge,
  findCommodity,
  commodities,
  rareCommodities,
  filterMarkets,
  routeEstimate,
  cargoRows,
  localMarket,
  alertMatches,
  demoMarkets,
  searchMarkets,
  marketScope,
  tradingShip,
  canLand,
  type MarketQuery,
  type MarketRow,
} from './markets';
import type { Commander } from './types';
import type { Market } from './generated/Market';
import type { StationLocation } from './generated/StationLocation';
import { journalEvidence } from '../test/arrival-fixtures';
import { englishText } from './localized-text';
it('recognises rare goods by journal symbol and name without treating salvage artwork as a rare trade good', () => {
  expect(rareCommodities).toHaveLength(142);
  expect(new Set(commodities.map((c) => c.id)).size).toBe(commodities.length);
  expect(findCommodity('$lavianbrandy_name;')).toMatchObject({
    name: 'Lavian Brandy',
    rare: true,
    marketId: 128106744,
  });
  expect(findCommodity('Rare Artwork')?.rare).not.toBe(true);
});
const q: MarketQuery = {
  system: 'Sol',
  commodity: 'Platinum',
  side: 'sell',
  radius: 100,
  large_pad: true,
  planetary: false,
  max_age: 24,
  min_volume: 1,
  page: 0,
  provider: 'auto',
};
const now = Date.parse('2026-10-16T10:00:00Z');
const row: MarketRow = {
  id: '1',
  marketId: 1,
  station: 'Synthetic Port',
  system: 'Sol',
  commodity: 'Platinum',
  buy: 100,
  sell: 200,
  supply: 1000,
  demand: 1000,
  distance: 10,
  pad: 'L',
  planetary: false,
  observedAt: '2026-10-16T09:00:00Z',
  retrievedAt: '2026-10-16T10:00:00Z',
  source: 'Synthetic',
  coordinates: [0, 0, 0],
};
function commander(): Commander {
  return {
    id: 'F1:Live',
    name: 'Test',
    mode: 'Live',
    materials: {},
    ships: { '1': { Ship: 'anaconda' } },
    current_ship: '1',
    stored_modules: [],
    engineers: {},
    missions: {},
    signals: {},
    hotspots: {},
    system: { StarSystem: 'Sol', SystemAddress: 1, StarPos: [0, 0, 0] },
    cargo: {
      Vessel: 'Ship',
      Inventory: [{ Name: 'platinum', Count: 10 }],
      evidence: {
        provider: 'Journal',
        source_id: 'test',
        retrieved_at: '2026-10-16T10:00:00Z',
        observed_at: '2026-10-16T10:00:00Z',
        classification: 'LIVE_CONFIRMED',
      },
      frameshift_ship_id: '1',
    },
    backpack: null,
    ranks: null,
    reputation: null,
    warnings: [],
    companion: {},
  };
}
describe('shared commodity markets', () => {
  it('uses free cargo space and actual hull landing size rather than assuming an empty hold', () => {
    const c = commander();
    c.ships['1'].CargoCapacity = 192;
    expect(tradingShip(c).available).toBe(182);
    expect(tradingShip(c).pad).toBe('L');
    expect(canLand({ ...row, pad: 'M' }, tradingShip(c).pad)).toBe(false);
    c.cargo = null;
    expect(tradingShip(c).available).toBeNull();
  });
  it('resolves journal tokens and categories without inventing commodities', () => {
    expect(findCommodity('$platinum_name;')?.name).toBe('Platinum');
    expect(findCommodity('lowtemperaturediamond')?.category).toBeTruthy();
    expect(findCommodity('fake')).toBeUndefined();
  });
  it('keeps observation age separate from retrieval and rejects future/unknown stamps', () => {
    expect(observationAge(row.observedAt, now)).toBe(3600000);
    expect(observationAge(null, now)).toBeNull();
    expect(observationAge('2030-01-01', now)).toBeNull();
    expect(englishText(ageLabel(row.observedAt, now))).toBe('1h 0m');
  });
  it('enforces radius, pads, planet, minimum demand and freshness', () => {
    const invalid = [
      { ...row, id: 'radius', distance: 101 },
      { ...row, id: 'pad', pad: 'M' },
      { ...row, id: 'planet', planetary: true },
      { ...row, id: 'unknown', observedAt: null },
      { ...row, id: 'old', observedAt: '2026-10-14T10:00:00Z' },
      { ...row, id: 'zero', demand: 0 },
      { ...row, id: 'missing-location', distance: null },
    ];
    expect(filterMarkets([row, ...invalid], q, 'price', 120, now)).toEqual([row]);
  });
  it('uses purchase price/supply for Buy and sale price/demand for Sell', () => {
    const other = { ...row, id: '2', buy: 50, sell: 500, supply: 1, demand: 0 };
    expect(filterMarkets([row, other], q, 'price', 1, now)).toEqual([row]);
    expect(filterMarkets([row, other], { ...q, side: 'buy' }, 'price', 1, now)[0].buy).toBe(50);
  });
  it('prioritizes adequate demand before a misleading high price', () => {
    const low = { ...row, id: 'low', sell: 999, demand: 3 };
    expect(filterMarkets([low, row], q, 'price', 120, now)[0].id).toBe('1');
  });
  it('sorts distance, volume and age deterministically', () => {
    const second = {
      ...row,
      id: '2',
      distance: 2,
      demand: 2000,
      observedAt: '2026-10-16T09:59:00Z',
    };
    for (const sort of ['distance', 'volume', 'age'] as const)
      expect(filterMarkets([row, second], q, sort, 1, now)[0].id).toBe('2');
  });
  it('limits route tonnes by budget, cargo capacity, supply and demand', () => {
    const sell = {
      ...row,
      id: '2',
      marketId: 2,
      system: 'Other',
      demand: 40,
      sell: 180,
      coordinates: [30, 40, 0],
    };
    const route = routeEstimate(row, sell, 120, 3000, 100, 20, now)!;
    expect(route.tonnes).toBe(30);
    expect(route.purchaseCost).toBe(3000);
    expect(route.grossRevenue).toBe(5400);
    expect(route.grossMargin).toBe(2400);
    expect(route.distance).toBe(50);
    expect(route.estimatedJumps).toBe(3);
  });
  it('does not invent routes, distances, capacity or jumps', () => {
    expect(routeEstimate(row, row, 10, 10000, 100, 10, now)).toBeNull();
    expect(
      routeEstimate(row, { ...row, id: '2', marketId: 2 }, 10, 10000, null, 10, now),
    ).toBeNull();
    const r = routeEstimate(
      row,
      { ...row, id: '2', marketId: 2, system: 'Other', coordinates: undefined },
      10,
      10000,
      100,
      null,
      now,
    )!;
    expect(r.distance).toBeNull();
    expect(r.estimatedJumps).toBeNull();
  });
  it('preserves negative margins and rejects zero/overflow estimates', () => {
    expect(
      routeEstimate(row, { ...row, id: '2', marketId: 2, sell: 50 }, 10, 10000, 100, 10, now)
        ?.grossMargin,
    ).toBe(-500);
    expect(routeEstimate(row, { ...row, id: '2', marketId: 2 }, 10, 0, 100, 10, now)).toBeNull();
  });
  it('keeps cargo cost unknown until complete matching quantity and ship evidence exists', () => {
    const c = commander();
    expect(cargoRows(c)[0].cost).toBeNull();
    const platinum = { quantity: 10, cost: 400, ship: '1', timestamp: '2026-10-12T12:00:00Z' };
    c.companion.CargoCosts = { platinum };
    expect(cargoRows(c)[0].cost).toBe(400);
    platinum.quantity = 9;
    expect(cargoRows(c)[0].cost).toBeNull();
    c.current_ship = '2';
    expect(cargoRows(c)).toEqual([]);
  });
  it('never presents an old Market.json as currently docked station data', () => {
    const c = commander();
    const observed = row.observedAt ?? '';
    const station: StationLocation = {
      Docked: true,
      StationName: 'Port',
      StarSystem: 'Sol',
      SystemAddress: 1,
      MarketID: 42,
      evidence: journalEvidence({ observed_at: observed, classification: 'CACHED' }),
    };
    const market: Market = {
      MarketID: 42,
      StationName: 'Port',
      StarSystem: 'Sol',
      timestamp: observed,
      Items: [{ Name: 'platinum', BuyPrice: 100, SellPrice: 90, Stock: 20, Demand: 10 }],
    };
    c.companion.StationLocation = station;
    c.companion.Market = market;
    expect(localMarket(c, false)[0].buy).toBe(100);
    market.MarketID = 43;
    expect(localMarket(c, false)).toEqual([]);
    market.MarketID = 42;
    station.Docked = false;
    expect(localMarket(c, false)).toEqual([]);
  });
  it('keeps saved-search scopes separate for Commander and replay', () => {
    const c = commander();
    expect(marketScope(c, false)).not.toBe(marketScope(c, true));
    expect(marketScope(c, false)).not.toBe(marketScope({ ...c, id: 'F2:Live' }, false));
  });
  it('matches alert price and volume using the correct side', () => {
    const alert = {
      id: 'a',
      name: 'test',
      query: q,
      price: 150,
      volume: 20,
      enabled: true,
      interval: 15,
    };
    expect(alertMatches(alert, [row])).toHaveLength(1);
    expect(alertMatches({ ...alert, price: 250 }, [row])).toHaveLength(0);
    expect(alertMatches({ ...alert, query: { ...q, side: 'buy' }, price: 50 }, [row])).toHaveLength(
      0,
    );
  });
  it('labels all demo quotes simulated and keeps offline queries local', async () => {
    expect(demoMarkets(q).classification).toBe('SIMULATED');
    expect((await searchMarkets({ ...q, provider: 'local' }, false)).classification).toBe(
      'LOCAL_ONLY',
    );
  });
});
