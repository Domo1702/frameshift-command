import { it, expect, vi } from 'vitest';
import {
  collectMarkets,
  requestPage,
  freshness,
  diagnostics,
  type SearchOptions,
} from './market-search';
import {
  reconcileMarkets,
  filterMarkets,
  buyerOptions,
  tradeRoutes,
  searchMarkets,
  demoMarkets,
  type MarketQuery,
  type MarketRow,
} from './markets';

const q: MarketQuery = {
  system: 'Sol',
  commodity: 'Platinum',
  provider: 'Spansh',
  side: 'sell',
  large_pad: true,
  planetary: false,
  radius: 100,
  min_volume: 1,
  max_age: 6,
  page: 0,
};
const options: SearchOptions = {
  scope: 'private commander',
  demo: false,
  spansh: true,
  eddata: true,
  depth: 'balanced',
  local: [],
  active: () => true,
  pad: 'L',
};
const stamp = (minutes: number) => new Date(Date.now() - 60000 * minutes).toISOString();
function row(id: number, price = 220000, minutes = 10): MarketRow {
  return {
    id: String(id),
    marketId: id,
    station: 'Port ' + id,
    system: 'Sol',
    commodity: 'Platinum',
    buy: 100,
    sell: price,
    supply: 5000,
    demand: 5000,
    observedAt: stamp(minutes),
    retrievedAt: stamp(0),
    distance: 2,
    coordinates: [id, 0, 0],
    planetary: false,
    pad: 'L',
    source: 'Spansh',
  };
}
function page(query: MarketQuery, results: MarketRow[], hasMore = false) {
  return Promise.resolve({
    ...demoMarkets(query),
    provider: query.provider,
    source_id: 'secret token',
    warning: 'private path',
    data: { results, page: query.page, hasMore },
  });
}
it.each([125, 225, 250, 425])('discovers the best price at observation %i', async (winner) => {
  const count = winner > 250 ? 500 : 250;
  const rows = Array.from({ length: count }, (_, i) =>
    row(i + 1, i + 1 === winner ? 310000 : 220000),
  );
  const progress: number[] = [];
  const result = await collectMarkets(
    q,
    { ...options, progress: (v) => progress.push(v.pages.length) },
    (query) =>
      page(
        query,
        rows.slice(query.page * 100, query.page * 100 + 100),
        query.page * 100 + 100 < count,
      ),
  );
  expect(progress).toHaveLength(Math.ceil(count / 100));
  expect(result?.partial).toBe(false);
  const all = filterMarkets(reconcileMarkets(result?.report.data.results ?? []), q, 'pure', 512);
  expect(all).toHaveLength(count);
  expect(buyerOptions(all, 'Platinum', 512, 'L').highestPrice?.row.marketId).toBe(winner);
});
it.each([
  ['quick', 1],
  ['balanced', 5],
  ['deep', 20],
] as const)('bounds %s despite empty pages', async (depth, count) => {
  const result = await collectMarkets(q, { ...options, depth }, (query) =>
    page(query, query.page ? [row(1)] : [], true),
  );
  expect(result?.pages).toHaveLength(count);
  expect(result?.partial).toBe(true);
  expect(reconcileMarkets(result?.report.data.results ?? [])).toHaveLength(count === 1 ? 0 : 1);
});
it.each([0, 5000])(
  'reconciles missing IDs and newer demand %i before filtering',
  async (demand) => {
    const result = await collectMarkets({ ...q, provider: 'combined' }, options, (query) =>
      page(
        query,
        query.provider === 'Spansh'
          ? [row(1, 250000, 300)]
          : [{ ...row(1, 280000, 20), marketId: undefined, source: 'EDData', demand }],
      ),
    );
    const all = reconcileMarkets(result?.report.data.results ?? []);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ source: 'EDData', sell: 280000, demand, marketId: 1 });
    expect(filterMarkets(all, q, 'pure', 512)).toHaveLength(demand ? 1 : 0);
  },
);
it('keeps three pages through timeout and uses authorised fallback', async () => {
  const result = await collectMarkets({ ...q, provider: 'auto' }, options, (query) => {
    if (query.provider === 'EDData') return page(query, [row(5)]);
    if (query.page === 3) throw Error('timeout');
    return page(query, [row(query.page + 1)], true);
  });
  expect(result?.report.data.results).toHaveLength(4);
  expect(result?.failures).toEqual(['Spansh']);
  expect(result?.partial).toBe(true);
});
it('falls back on expired quotes and never silently relaxes age', async () => {
  const result = await collectMarkets({ ...q, provider: 'auto' }, options, (query) =>
    page(query, [query.provider === 'EDData' ? row(2, 285000) : row(1, 350000, 1800)]),
  );
  expect(filterMarkets(result?.report.data.results ?? [], q, 'pure', 1).map((r) => r.sell)).toEqual(
    [285000],
  );
});
it('stops superseded searches after cancellation', async () => {
  let active = true;
  const fetch = vi.fn((query: MarketQuery) => page(query, [row(1)], true));
  expect(
    await collectMarkets(
      q,
      {
        ...options,
        active: () => active,
        progress: () => {
          active = false;
        },
      },
      fetch,
    ),
  ).toBeUndefined();
  expect(fetch).toHaveBeenCalledTimes(1);
});
it('requires both consents and isolates local only', async () => {
  const fetch = vi.fn((query: MarketQuery) => searchMarkets(query, false));
  await expect(
    collectMarkets({ ...q, provider: 'combined' }, { ...options, eddata: false }, fetch),
  ).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
  expect((await collectMarkets({ ...q, provider: 'local' }, options))?.report.classification).toBe(
    'LOCAL_ONLY',
  );
});
it('coalesces requests within scope only', async () => {
  const o = { ...options, demo: true };
  const first = requestPage(q, o);
  expect(requestPage(q, o)).toBe(first);
  expect(requestPage(q, { ...o, scope: 'other' })).not.toBe(first);
  expect(requestPage({ ...q, page: 1 }, o)).not.toBe(first);
  await first;
  expect(requestPage(q, o)).not.toBe(first);
});
it('exports only market fields', async () => {
  const result = await collectMarkets(q, options, (query) =>
    page(query, [{ ...row(1), ...{ token: 'private' } }]),
  );
  if (!result) throw Error('missing');
  const data = diagnostics(result, q, 'L', [], 1);
  expect(data.eligible).toBe(1);
  expect(JSON.stringify(data)).not.toMatch(/secret|token|private/);
});
it('distinguishes partial unit price from full revenue', () => {
  const choices = buyerOptions(
    [{ ...row(1, 300000), demand: 100 }, row(2, 280000)],
    'Platinum',
    512,
    'L',
  );
  expect(choices.highestPrice?.partial).toBe(true);
  expect(choices.full?.revenue).toBe(143360000);
});
it('ranks a page two purchase and page four sale against capacity and budget', async () => {
  const legs = await Promise.all(
    (['buy', 'sell'] as const).map((side) =>
      collectMarkets({ ...q, side }, options, (query) =>
        page(
          query,
          [
            {
              ...row((side === 'buy' ? 1 : 10) + query.page, query.page === 3 ? 200 : 120),
              buy: query.page === 1 ? 50 : 100,
            },
          ],
          query.page < 3,
        ),
      ),
    ),
  );
  const [buy, sell] = legs.map((r) => r?.report.data.results ?? []);
  const routes = tradeRoutes(buy, sell, 512, 5000, 120, 10, 1);
  expect(routes[0]).toMatchObject({
    id: '2->13',
    roi: 300,
    totalDistance: 13,
    tonnes: 100,
    grossMargin: 15000,
  });
  expect(tradeRoutes(buy, sell, 512, 5000, 20, 10, 1)[0].tonnes).toBe(20);
  expect(tradeRoutes(buy, sell, 512, 5000, 120, 10, 15001)).toEqual([]);
});
it('classifies boundary timestamps', () => {
  expect(
    [0, 30, 31, 120, 121, 360, 361, 720, 721, 1440, 1441].map((m) => freshness(m * 60000)),
  ).toEqual([
    'veryFresh',
    'veryFresh',
    'fresh',
    'fresh',
    'recent',
    'recent',
    'ageing',
    'ageing',
    'stale',
    'stale',
    'historical',
  ]);
  expect(freshness(null)).toBe('unverified');
});
it.each([100, 500, 2000])('measures reconciliation and ranking for %i rows', (size) => {
  const input = Array.from({ length: size }, (_, i) => row(i + 1, i + 1));
  const start = performance.now();
  const rows = filterMarkets(reconcileMarkets(input), q, 'balanced', 512);
  const choices = buyerOptions(rows, 'Platinum', 512, 'L');
  console.info('market benchmark', size, performance.now() - start);
  expect(choices.full?.price).toBe(size);
});

it('retries the failed page without replacing successful pages or repeating the fallback', async () => {
  const calls: string[] = [];
  const fetch = vi.fn((query: MarketQuery) => {
    calls.push(query.provider + query.page);
    if (calls.length === 2) throw Error('timeout');
    return page(query, [row(query.page + 1)], query.provider === 'Spansh' && query.page === 0).then(
      (r) => ({ ...r, expires_at: stamp(-10) }),
    );
  });
  const search = { ...q, provider: 'auto' as const };
  const first = await collectMarkets(search, options, fetch);
  const retried = await collectMarkets(search, { ...options, retry: first, refresh: true }, fetch);
  expect(calls).toEqual(['Spansh0', 'Spansh1', 'EDData0', 'Spansh1']);
  expect(retried?.pages).toHaveLength(3);
  expect(retried?.partial).toBe(false);
});
