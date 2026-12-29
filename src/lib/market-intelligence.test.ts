import { it, expect, vi, afterEach } from 'vitest';
import {
  exposure,
  summary,
  series,
  median,
  compare,
  statistics,
  recommendations,
  quality,
  preferences,
  travel,
  equivalents,
  defaults,
} from './market-intelligence';
import { cleanRows } from './market-history';
import { fields, encodeReport } from './market-export';
import { meetsConditions, dueNotice, alertPrices } from './market-conditions';
import type { MarketRow, MarketAlert } from './markets';
const now = Date.parse('2026-10-10T00:00:00Z');
const at = (minutes: number) => new Date(now - minutes * 60000).toISOString();
const a: MarketRow = {
  id: 'a',
  station: 'Alpha',
  system: 'Sol',
  commodity: 'Platinum',
  marketId: 1,
  source: 'Spansh',
  sell: 300000,
  demand: 600,
  supply: 0,
  buy: 0,
  observedAt: at(2),
  retrievedAt: at(1),
  distance: 25,
  pad: 'L',
};
const b = {
  ...a,
  id: 'b',
  station: 'Bravo',
  marketId: 2,
  sell: 285000,
  demand: 10000,
  distance: 120,
};
const after = { ...b, source: 'Journal', sell: 272000, observedAt: at(0) };
afterEach(() => {
  vi.useRealTimers();
});
it.each([
  [10, 'low'],
  [11, 'moderate'],
  [25, 'moderate'],
  [26, 'high'],
  [50, 'high'],
  [51, 'veryHigh'],
  [100, 'veryHigh'],
  [101, 'insufficient'],
] as const)('advisory boundary %i', (cargo, level) =>
  expect(exposure(cargo, 100).level).toBe(level),
);
it('preserves unknown and zero without a payout adjustment', () => {
  expect(exposure(512, 2048)).toEqual({ ratio: 25, coverage: 4, level: 'moderate' });
  expect(exposure(1, 0)).toEqual({ ratio: null, coverage: 0, level: 'insufficient' });
  expect(exposure(1, null).level).toBe('unknown');
});
it('keeps the high price and the stronger, lower priced bid visible', () => {
  const { picks, ranked } = recommendations([a, b], [a, b], 512, [], false, defaults, now);
  expect(picks.price?.row).toBe(a);
  expect(picks.safest?.row).toBe(b);
  expect(picks.full?.revenue).toBe(153600000);
  expect(picks.balanced?.row).toBe(b);
  expect(ranked).toHaveLength(2);
  expect(
    recommendations([{ ...a, demand: 100 }, b], [], 512, [], false, defaults, now).picks.full?.row,
  ).toBe(b);
  expect(
    recommendations([{ ...a, demand: 100 }], [], 512, [], false, defaults, now).picks.price
      ?.revenue,
  ).toBe(30000000);
});
it('preserves previous reports and calculates signed and absolute discrepancies', () => {
  const pair = { before: b, after };
  expect(compare(pair, 'sell')).toMatchObject({
    delta: -13000,
    absolute: 13000,
    level: 'noticeable',
  });
  expect(compare(pair, 'sell').percent).toBeCloseTo(-4.56, 2);
  expect(compare(pair, 'buy').percent).toBeNull();
  expect(statistics([pair], 'sell', 5)).toMatchObject({ within: 100, count: 1, median: 13000 });
  expect(statistics([], 'sell', 5).within).toBeNull();
  expect(b.sell).toBe(285000);
});
it('matches only identical markets and commodities', () => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  expect(equivalents([a, b, { ...b, commodity: 'Gold' }, { ...b, marketId: 4 }], after)).toEqual([
    b,
  ]);
});
it('preserves gaps, does not count repeated timestamps, distinguishes zero stock from prices', () => {
  const rows = [250000, 260000, 270000, 280000, 290000].map((sell, i) => ({
    ...a,
    sell,
    observedAt: at((5 - i) * 360),
  }));
  const points = series([...rows, ...rows], 'sell');
  expect(points).toHaveLength(5);
  expect(points[1].time - points[0].time).toBe(21600000);
  expect(summary(points)).toMatchObject({ median: 270000, average: 270000, delta: 10000 });
  expect(summary(points)?.percent).toBeCloseTo(100 / 28);
  expect(median([3, 5, 4, 1])).toBe(3.5);
  expect(series(rows, 'supply')[0].value).toBe(0);
  expect(summary(series(rows, 'buy'))).toBeNull();
  expect(summary(series([a], 'sell'))).toBeNull();
  expect(series([...rows, b], 'sell', true)).toHaveLength(2);
  expect(series([...rows, { ...a, sell: 0 }], 'sell', true)).toHaveLength(0);
});
it('compares revenue and straight-line travel only with support', () => {
  const left = { ...a, sell: 280000 },
    right = { ...b, sell: 290000 };
  expect(travel(left, right, 500, 0)).toMatchObject({
    distance: 95,
    revenue: 5000000,
    jumps: null,
    perJump: null,
  });
  expect(travel(left, right, 500, 25, 200000)).toMatchObject({
    jumps: 4,
    perJump: 1250000,
    margin: 5000000,
  });
  expect(travel(left, left, 500, 25).perLy).toBeNull();
});
it('distinguishes caution, age, verification and uncertainty', () => {
  expect(quality(after, 'sell', false, false, defaults, now)).toBe('verified');
  expect(quality(a, 'sell', false, true, defaults, now)).toBe('caution');
  expect(quality({ ...a, observedAt: at(1500) }, 'sell', false, false, defaults, now)).toBe(
    'stale',
  );
  expect(quality({ ...a, observedAt: null }, 'sell', false, false, defaults, now)).toBe(
    'unverified',
  );
});
it('validates retention and monotonic thresholds', () => {
  expect(preferences({ days: 8, low: 55, coverage: NaN, notify: true })).toEqual({
    ...defaults,
    notify: true,
  });
});
it('rejects simulated and cross-environment observations and private export fields', () => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  const dirty = {
    ...a,
    station: ' =1+1',
    name: 'secret',
    token: 'hidden',
    system: 'C:\\Users\\private',
  };
  expect(cleanRows([dirty, { ...a, source: 'Simulated journal' }])).toHaveLength(1);
  expect(cleanRows([a], true)).toHaveLength(0);
  const csv = encodeReport([fields(dirty)], 'csv');
  expect(csv).toContain("' =1+1");
  expect(csv).not.toMatch(/hidden|private|secret/);
  expect(JSON.parse(encodeReport([fields(dirty)], 'json'))).toMatchObject([
    { supply: 0, sell: 300000 },
  ]);
  expect(encodeReport([fields(dirty)], 'txt')).not.toContain('private');
});
it('requires explicit zero before a return, a known cost for margin, and applies cooldown', () => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  const alert: MarketAlert = {
    id: 'test',
    enabled: true,
    name: 'Pt',
    query: {
      side: 'sell',
      system: 'Sol',
      commodity: 'Platinum',
      radius: 200,
      large_pad: true,
      planetary: true,
      max_age: 6,
      min_volume: 1,
      page: 0,
      provider: 'local',
    },
    price: 1,
    interval: 5,
    volume: 512,
    conditions: { returned: true },
  };
  expect(meetsConditions(alert, a, [])).toBe(false);
  alert.prices = alertPrices(alert, [{ ...a, demand: 0 }]);
  expect(meetsConditions(alert, a, [])).toBe(true);
  alert.conditions = { margin: 1 };
  expect(meetsConditions(alert, a, [])).toBe(false);
  alert.conditions = { coverage: 4, full: true, cost: 280000, margin: 1000, revenue: 100000000 };
  expect(meetsConditions(alert, b, [])).toBe(true);
  expect(meetsConditions(alert, a, [])).toBe(false);
  expect(dueNotice(now, 30, 'a', 'b', now + 500)).toBe(false);
  expect(dueNotice(now, 30, 'a', 'a', now + 3600000)).toBe(false);
  expect(dueNotice(now, 30, 'a', 'b', now + 3600000)).toBe(true);
});
