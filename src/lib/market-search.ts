import { recordHistory } from './market-history';
import { LocalizedError } from './localized-text';
import { CommandError } from './command-error';
import {
  eligible,
  filterMarkets,
  reconcileMarkets,
  searchMarkets,
  observationAge,
  findCommodity,
  type MarketQuery,
  type MarketReport,
  type MarketRow,
} from './markets';

export const budgets = { quick: 1, balanced: 5, deep: 20 };
export type Depth = keyof typeof budgets;
export type SearchOptions = {
  scope: string;
  demo: boolean;
  spansh: boolean;
  eddata: boolean;
  depth: Depth;
  pad: string;
  active: () => boolean;
  refresh?: boolean;
  retry?: SearchResult;
  local: MarketRow[];
  progress?: (value: SearchResult) => void;
};
export type SearchResult = {
  report: MarketReport;
  pages: MarketReport[];
  failures: string[];
  partial: boolean;
  duration: number;
};
const inFlight = new Map<string, Promise<MarketReport>>();

export function requestPage(query: MarketQuery, options: SearchOptions) {
  const key = JSON.stringify([
    options.scope,
    options.demo,
    query.provider,
    query.system,
    query.commodity,
    query.side,
    query.radius,
    query.page,
    query.max_age,
    query.min_volume,
    query.large_pad,
    query.planetary,
  ]);
  const shared = inFlight.get(key);
  if (shared) return shared;
  if (inFlight.size >= 32) throw new LocalizedError('errors:markets.throttled');
  // Cache hits need no pacing. Only retry a refusal from the native two-second gate.
  const job = (async () => {
    try {
      const answer = await searchMarkets(query, options.demo, options.refresh);
      if (!answer.data.throttled) return answer;
    } catch (error) {
      if (!(error instanceof CommandError && error.code === 'throttled')) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 2100));
    if (!options.active()) throw new LocalizedError('errors:markets.stateChanged');
    return searchMarkets(query, options.demo, options.refresh);
  })().finally(() => inFlight.delete(key));
  inFlight.set(key, job);
  return job;
}

export function marketRows(report: MarketReport | undefined, q: MarketQuery, local: MarketRow[]) {
  const rows =
    report?.search && report.search.system !== q.system ? [] : (report?.data.results ?? []);
  return [
    ...rows,
    ...local.filter(
      (r) =>
        r.system === q.system &&
        findCommodity(r.commodity)?.symbol === findCommodity(q.commodity)?.symbol,
    ),
  ];
}
function withDistance(page: MarketReport) {
  const ref = page.data.reference;
  return page.data.results.map((row) => {
    const xyz = row.coordinates;
    if (
      row.distance != null ||
      !ref ||
      xyz?.length !== 3 ||
      !xyz.every((v): v is number => typeof v === 'number' && Number.isFinite(v))
    )
      return row;
    return { ...row, distance: Math.hypot(xyz[0] - ref.x, xyz[1] - ref.y, xyz[2] - ref.z) };
  });
}
function providers(q: MarketQuery, o: SearchOptions): MarketQuery['provider'][] {
  if (q.provider === 'local' || o.demo) return [q.provider];
  if (q.provider === 'combined') return o.spansh && o.eddata ? ['Spansh', 'EDData'] : [];
  if (q.provider === 'auto')
    return o.spansh ? (o.eddata ? ['Spansh', 'EDData'] : ['Spansh']) : o.eddata ? ['EDData'] : [];
  return (q.provider === 'Spansh' ? o.spansh : q.provider === 'EDData' && o.eddata)
    ? [q.provider]
    : [];
}
// WHY: keep page order, fallback decisions and partial results in a single sequential loop.
export async function collectMarkets(q: MarketQuery, o: SearchOptions, fetchPage = requestPage) {
  const start = Date.now(),
    pages: MarketReport[] = [],
    failures: string[] = [];
  let limited = false,
    lastError: unknown;
  const snapshot = (): SearchResult => {
    const last = pages[pages.length - 1];
    const report = {
      ...last,
      search: q,
      provider: [...new Set(pages.map((p) => p.provider))].join(' + '),
      data: { ...last.data, results: pages.flatMap(withDistance) },
    };
    return {
      report,
      pages: [...pages],
      failures: [...failures],
      partial: limited || !!failures.length || !!last.data.hasMore,
      duration: Date.now() - start,
    };
  };
  if (
    !q.system.trim() ||
    !findCommodity(q.commodity) ||
    !Number.isSafeInteger(q.min_volume) ||
    q.min_volume < 1
  )
    throw new LocalizedError('errors:markets.chooseCommodity');
  for (const provider of providers(q, o)) {
    const limit = provider === 'Spansh' ? budgets[o.depth] : 1;
    for (let page = 0; page < limit; page++) {
      if (!o.active()) return;
      if (Date.now() - start > 120000) {
        limited = true;
        break;
      }
      const query = { ...q, provider, page };
      try {
        // A retry reuses compatible, unexpired pages from this exact search.
        const retained = o.retry?.pages.find(
          (p) =>
            p.provider === provider &&
            p.data.page === page &&
            !p.data.throttled &&
            Date.parse(p.expires_at) > Date.now(),
        );
        const result = retained ?? (await fetchPage(query, o));
        if (!o.active()) return;
        if (
          !Array.isArray(result?.data?.results) ||
          result.data.results.some(
            (row) =>
              !row ||
              typeof row.commodity !== 'string' ||
              typeof row.source !== 'string' ||
              typeof row.system !== 'string' ||
              typeof row.station !== 'string',
          ) ||
          (result.data.page != null && result.data.page !== page) ||
          (!o.demo && provider !== 'local' && result.provider && result.provider !== provider)
        )
          throw new LocalizedError('trade:search.invalid');
        if (!o.demo && !retained && provider !== 'local')
          recordHistory(o.scope, result.data.results);
        pages.push({ ...result, search: query });
        const stale =
          result.classification === 'CACHED' &&
          (Date.parse(result.expires_at) <= Date.now() || (o.refresh && !retained));
        if (stale) failures.push(provider);
        limited ||=
          !!result.data.truncated ||
          (provider === 'EDData' && result.data.results.length >= 1000) ||
          (!!result.data.hasMore && page + 1 === limit);
        o.progress?.(snapshot());
        if (!result.data.hasMore || stale) break;
      } catch (error) {
        lastError = error;
        failures.push(provider);
        break;
      }
    }
    if (
      q.provider === 'auto' &&
      pages.length &&
      !failures.length &&
      !o.retry?.pages.some((p) => p.provider === 'EDData')
    ) {
      const rows = reconcileMarkets(marketRows(snapshot().report, q, o.local));
      if (
        filterMarkets(rows, q, 'price', 1).some(
          (r) => eligible(r, o.pad) && !r.source.endsWith('Journal'),
        )
      )
        break;
    }
  }
  if (!o.active()) return;
  if (
    !pages.length &&
    o.local.some(
      (r) =>
        r.system === q.system &&
        findCommodity(r.commodity)?.symbol === findCommodity(q.commodity)?.symbol,
    )
  ) {
    const local = await searchMarkets({ ...q, provider: 'local' }, o.demo);
    pages.push({ ...local, search: q });
    if (!failures.length) failures.push(q.provider);
  }
  if (!pages.length)
    throw lastError instanceof Error ? lastError : new LocalizedError('errors:markets.consent');
  return snapshot();
}

export function freshness(age: number | null) {
  if (age == null) return 'unverified';
  const hours = age / 3600000;
  return hours <= 0.5
    ? 'veryFresh'
    : hours <= 2
      ? 'fresh'
      : hours <= 6
        ? 'recent'
        : hours <= 12
          ? 'ageing'
          : hours <= 24
            ? 'stale'
            : 'historical';
}
export function diagnostics(
  result: SearchResult,
  q: MarketQuery,
  pad: string,
  local: MarketRow[],
  quantity: number,
) {
  const raw = marketRows(result.report, q, local),
    now = Date.now();
  const unique = reconcileMarkets(raw, now);
  const filtered = filterMarkets(unique, q, 'price', quantity, now);
  const candidates = filtered.filter((r) => eligible(r, pad));
  const ranked = filterMarkets(candidates, q, 'balanced', quantity, now);
  const valid = new Set(candidates.map((r) => r.id));
  const observations = raw.map((r) => {
    const {
      station,
      system,
      marketId,
      commodity,
      observedAt,
      retrievedAt,
      source,
      buy,
      sell,
      supply,
      demand,
      distance,
    } = r;
    const age = observationAge(observedAt, now);
    return {
      station,
      system,
      marketId,
      commodity,
      observedAt,
      retrievedAt,
      source,
      buy,
      sell,
      supply,
      demand,
      distance,
      freshness: freshness(age),
    };
  });
  const { system, commodity, side, radius, max_age, min_volume, planetary, large_pad, provider } =
    q;
  return {
    system,
    commodity,
    side,
    radius,
    max_age,
    min_volume,
    planetary,
    large_pad,
    provider,
    pad,
    quantity,
    pages: result.pages.map((p) => ({
      provider: p.provider,
      page: p.data.page,
      cache: p.classification === 'CACHED',
      retrieved: p.retrieved_at,
      received: p.data.received ?? p.data.results.length,
    })),
    failures: result.failures,
    partial: result.partial,
    duration: result.duration,
    observations,
    unique: unique.length,
    duplicates: raw.filter((r) => observationAge(r.observedAt, now) != null).length - unique.length,
    stale: raw.filter((r) => (observationAge(r.observedAt, now) ?? 0) > max_age * 3600000).length,
    incompatible: unique.filter(
      (r) =>
        !eligible(r, pad) || (large_pad && r.pad !== 'L') || (!planetary && r.planetary !== false),
    ).length,
    eligible: candidates.length,
    recommendation: {
      method: 'balanced',
      id: ranked[0]?.id,
      reason: 'load-limited value discounted by age and distance',
    },
    decisions: unique.map((r) => ({
      id: r.id,
      source: r.source,
      eligible: valid.has(r.id),
      compatible: eligible(r, pad),
      observedAt: r.observedAt,
    })),
  };
}
