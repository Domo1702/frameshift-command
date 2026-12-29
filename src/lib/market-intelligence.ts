import {
  findCommodity,
  observationAge,
  saleEstimate,
  sameMarket,
  type MarketRow,
  type MarketSide,
} from './markets';

export const defaults = {
  history: false,
  days: 30,
  verify: true,
  notify: false,
  alerts: true,
  cooldown: 30,
  threshold: 5,
  low: 10,
  moderate: 25,
  high: 50,
  fresh: 2,
  stale: 24,
  coverage: 4,
  exposure: true,
  preferred: 'balanced',
};
export type Preferences = typeof defaults;
export function preferences(raw?: Partial<Preferences>) {
  const result = { ...defaults };
  for (const [key, value] of Object.entries(raw ?? {})) {
    if (!Object.hasOwn(defaults, key) || typeof value !== typeof defaults[key as keyof Preferences])
      continue;
    if (typeof value === 'number' && (!Number.isFinite(value) || value <= 0 || value > 10080))
      continue;
    Object.assign(result, { [key]: value });
  }
  if (![7, 30, 90, 180].includes(result.days)) result.days = 30;
  if (!(result.low < result.moderate && result.moderate < result.high && result.high <= 100))
    Object.assign(result, { low: 10, moderate: 25, high: 50 });
  if (result.fresh > result.stale) Object.assign(result, { fresh: 2, stale: 24 });
  if (
    !['balanced', 'price', 'full', 'safest', 'closest', 'freshest', 'historical'].includes(
      result.preferred,
    )
  )
    result.preferred = 'balanced';
  return result;
}
export type Observation = MarketRow & { previous?: MarketRow[] };
export type Comparison = { before: MarketRow; after: MarketRow };
export const timestamp = (row: MarketRow) =>
  Date.parse(
    (row.observedAt ?? '') + (/(Z|[+-]\d\d:?\d\d)$/i.test(row.observedAt ?? '') ? '' : 'Z'),
  );
export const stationKey = (r: MarketRow) =>
  JSON.stringify([r.marketId ?? null, r.station.toLowerCase(), r.system.toLowerCase()]);
export function exposure(cargo: number, demand: number | null, p = defaults) {
  if (
    demand == null ||
    !Number.isSafeInteger(demand) ||
    demand < 0 ||
    !Number.isSafeInteger(cargo) ||
    cargo <= 0
  )
    return { level: 'unknown', ratio: null, coverage: null } as const;
  const ratio = demand ? (100 * cargo) / demand : null;
  const level =
    ratio == null || cargo > demand
      ? 'insufficient'
      : ratio <= p.low
        ? 'low'
        : ratio <= p.moderate
          ? 'moderate'
          : ratio <= p.high
            ? 'high'
            : 'veryHigh';
  return { level, ratio, coverage: demand / cargo } as const;
}
export function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length ? (sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2 : null;
}
export const change = (a: number | null, b: number | null) =>
  a == null || b == null ? null : b - a;
export function difference(a: number | null, b: number | null) {
  const delta = a && b && a > 0 && b > 0 ? b - a : null;
  return { delta, percent: delta == null || !a ? null : (100 * delta) / a };
}
export function compare({ before, after }: Comparison, side: MarketSide) {
  const { delta, percent } = difference(before[side], after[side]);
  const size = Math.abs(percent ?? 0);
  return {
    delta,
    percent,
    absolute: delta == null ? null : Math.abs(delta),
    supply: change(before.supply, after.supply),
    demand: change(before.demand, after.demand),
    hours: (timestamp(after) - timestamp(before)) / 3600000,
    level:
      percent == null
        ? 'unavailable'
        : size < 2
          ? 'minor'
          : size < 5
            ? 'noticeable'
            : size < 10
              ? 'significant'
              : 'large',
  } as const;
}
export function equivalents(raw: MarketRow[], selected: MarketRow) {
  const providers = new Map<string, MarketRow>();
  const item = findCommodity(selected.commodity);
  for (const r of raw) {
    if (
      !item ||
      r.source === selected.source ||
      !sameMarket(r, selected) ||
      findCommodity(r.commodity)?.id !== item.id ||
      observationAge(r.observedAt) == null ||
      !['Journal', 'Spansh', 'EDData'].includes(r.source)
    )
      continue;
    if (
      r.system.toLowerCase() !== selected.system.toLowerCase() ||
      r.station.toLowerCase() !== selected.station.toLowerCase()
    )
      continue;
    const old = providers.get(r.source);
    if (!old || timestamp(old) < timestamp(r)) providers.set(r.source, r);
  }
  return [...providers.values()];
}
export function quality(
  row: MarketRow,
  side: MarketSide,
  partial: boolean,
  conflict: boolean,
  p = defaults,
  now = Date.now(),
) {
  const age = observationAge(row.observedAt, now);
  const volume = side === 'sell' ? row.demand : row.supply;
  if (
    age == null ||
    !row.station ||
    !row.system ||
    !findCommodity(row.commodity) ||
    !row[side] ||
    !['Journal', 'Spansh', 'EDData'].includes(row.source)
  )
    return 'unverified';
  if (age > p.stale * 3600000) return 'stale';
  if (
    conflict ||
    !row.marketId ||
    !volume ||
    !['S', 'M', 'L'].includes(row.pad) ||
    partial ||
    row.permit === true
  )
    return 'caution';
  if (row.source === 'Journal') return 'verified';
  return age <= p.fresh * 3600000 ? 'recent' : 'usable';
}
export type Metric = MarketSide | 'supply' | 'demand';
export function series(rows: MarketRow[], metric: Metric, regional = false) {
  // Choose a whole report first. A newer unavailable quote must not revive an older price.
  const samples = new Map<string, MarketRow>();
  for (const r of rows) {
    const time = timestamp(r);
    if (!Number.isFinite(time)) continue;
    const key = stationKey(r) + (regional ? '' : time);
    const old = samples.get(key);
    if (!old || timestamp(old) < time || (timestamp(old) === time && r.source === 'Journal'))
      samples.set(key, r);
  }
  return [...samples.values()]
    .flatMap((r) => {
      const value = r[metric];
      if (
        value == null ||
        !Number.isFinite(value) ||
        value < 0 ||
        (!value && ['buy', 'sell'].includes(metric))
      )
        return [];
      return [{ time: timestamp(r), value, source: r.source, station: r.station }];
    })
    .sort((a, b) => a.time - b.time);
}
export function summary(points: ReturnType<typeof series>) {
  if (points.length < 2) return null;
  const values = points.map((r) => r.value),
    latest = values[values.length - 1],
    previous = values[values.length - 2];
  return {
    count: values.length,
    latest,
    previous,
    low: Math.min(...values),
    high: Math.max(...values),
    average: values.reduce((a, b) => a + b, 0) / values.length,
    median: median(values),
    delta: latest - previous,
    percent: previous ? (100 * (latest - previous)) / previous : null,
  };
}
export function statistics(pairs: Comparison[], side: MarketSide, tolerance: number) {
  const rows = pairs.map((pair) => compare(pair, side));
  const values = rows.flatMap((r) => (r.percent == null ? [] : [Math.abs(r.percent)]));
  const differences = rows.flatMap((r) => (r.absolute == null ? [] : [r.absolute]));
  return {
    count: rows.length,
    unavailable: rows.length - values.length,
    conflicts: values.filter((n) => n > 0).length,
    median: median(differences),
    percent: median(values),
    within: values.length
      ? (100 * values.filter((n) => n <= tolerance).length) / values.length
      : null,
    largest: differences.length ? Math.max(...differences) : null,
    hours: rows.length ? rows.reduce((n, r) => n + r.hours, 0) / rows.length : null,
  };
}
export function travel(a: MarketRow, b: MarketRow, cargo: number, jump: number, cost?: number) {
  const distance = change(a.distance, b.distance);
  const jumps =
    Number.isFinite(jump) && jump > 0 && a.distance != null && b.distance != null
      ? Math.ceil(b.distance / jump) - Math.ceil(a.distance / jump)
      : null;
  const sale = (r: MarketRow) => saleEstimate(r.sell ?? 0, cargo, r.demand ?? 0);
  const left = sale(a),
    right = sale(b);
  const revenue = change(left?.revenue ?? null, right?.revenue ?? null);
  const margin =
    revenue != null && cost != null && left && right
      ? revenue - cost * (right.tonnes - left.tonnes)
      : null;
  return {
    distance,
    jumps,
    revenue,
    margin: margin != null && Number.isSafeInteger(margin) ? margin : null,
    perLy: distance != null && distance > 0 && revenue != null ? revenue / distance : null,
    perJump: jumps != null && jumps > 0 && revenue != null ? revenue / jumps : null,
  };
}

// Input has already passed Phase 2 reconciliation, ship, expiry and availability checks.
export function recommendations(
  rows: MarketRow[],
  raw: MarketRow[],
  cargo: number,
  history: MarketRow[],
  partial: boolean,
  p = defaults,
  now = Date.now(),
) {
  const groups = new Map<string, MarketRow[]>();
  const evidence = new Map<string, MarketRow[]>();
  for (const [source, map] of [
    [history, groups],
    [raw, evidence],
  ] as const)
    for (const r of source) {
      const key =
        map === groups
          ? stationKey(r)
          : JSON.stringify([r.system.toLowerCase(), r.station.toLowerCase()]);
      const list = map.get(key) ?? [];
      list.push(r);
      map.set(key, list);
    }
  const ranked = rows
    .flatMap((row) => {
      const sale = saleEstimate(row.sell ?? 0, cargo, row.demand ?? 0);
      const age = observationAge(row.observedAt, now);
      if (!sale || age == null || row.distance == null) return [];
      const others = equivalents(
        evidence.get(JSON.stringify([row.system.toLowerCase(), row.station.toLowerCase()])) ?? [],
        row,
      );
      const conflict = others.some(
        (before) => Math.abs(compare({ before, after: row }, 'sell').percent ?? 0) >= p.threshold,
      );
      const grade = quality(row, 'sell', partial, conflict, p, now);
      const coverage = (row.demand ?? 0) / cargo;
      const baseline = summary(
        series(
          (groups.get(stationKey(row)) ?? []).filter((r) => timestamp(r) < timestamp(row)),
          'sell',
        ),
      )?.median;
      const historical = difference(baseline ?? null, row.sell).percent;
      const score =
        (sale.revenue * Math.min(1, coverage / p.coverage)) /
        (1 +
          row.distance / 100 +
          age / 86400000 +
          Number(conflict) +
          Number(['caution', 'unverified', 'stale'].includes(grade)) * 0.5);
      return [{ row, ...sale, grade, coverage, conflict, score, historical, age } as const];
    })
    .sort((a, b) => a.row.id.localeCompare(b.row.id));
  type Candidate = (typeof ranked)[number];
  const best = (score: (c: Candidate) => number | null) =>
    ranked.reduce<Candidate | undefined>((winner, c) => {
      const value = score(c);
      return value != null && (!winner || value > (score(winner) ?? -Infinity)) ? c : winner;
    }, undefined);
  return {
    ranked,
    picks: {
      price: best((c) => c.row.sell),
      full: best((c) => (c.partial ? null : c.revenue)),
      safest: best((c) => (c.partial ? null : c.coverage)),
      closest: best((c) => -(c.row.distance ?? Infinity)),
      freshest: best((c) => -c.age),
      balanced: best((c) => c.score),
      historical: best((c) => c.historical),
    },
  };
}
