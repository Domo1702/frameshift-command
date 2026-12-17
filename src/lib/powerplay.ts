import reference from '../../data/powerplay-reference.json';
import type { Commander, Evidence } from './types';
import type { PowerplayActivityDetail } from './generated/PowerplayActivityDetail';
import { coordinates, distance, type Point } from './routes';
/** A message in the powerplay catalogue; the screen translates it. */
export type PowerplayKey = import('i18next').ParseKeys<'powerplay'>;
export { reference as powerplayReference };
export const powers = reference.powers;
export const powerKey = (value?: string | null) =>
  (value ?? '').toLowerCase().replace(/[\s-]+/g, '');
export type PowerSystem = {
  id: string;
  name: string;
  coords?: Point | null;
  power?: string | null;
  powers: string[];
  state?: string | null;
  control_progress?: number | null;
  reinforcement?: number | null;
  undermining?: number | null;
  conflicts: Record<string, number>;
  faction?: string | null;
  allegiance?: string | null;
  population?: number | null;
  observed_at: string;
  evidence: Evidence;
  model: string;
  distance?: number;
};
export type PowerActivity = {
  id: string;
  timestamp: string;
  session: string;
  event: string;
  power?: string | null;
  system?: string | null;
  location_context?: string | null;
  delta?: number | null;
  total?: number | null;
  reported_gain?: number | null;
  /** What the record adds to its event (`powerplay.rs` `ActivityDetail`); null when it says nothing more. */
  detail: PowerplayActivityDetail | null;
  evidence: Evidence;
};
export type PowerProfile = {
  revision: number;
  pledge_known: boolean;
  power?: string | null;
  rank?: number | null;
  merits?: number | null;
  time_pledged?: number | null;
  model: string;
  observed_change: number;
  session_change: number;
  session: string;
  merits_at?: string | null;
  rank_at?: string | null;
  evidence?: Evidence | null;
  systems: Record<string, PowerSystem>;
  recent: PowerActivity[];
};
export const emptyPowerplay: PowerProfile = {
  revision: 0,
  pledge_known: false,
  model: 'unknown',
  observed_change: 0,
  session_change: 0,
  session: '',
  systems: {},
  recent: [],
};
export const profile = (c?: Commander): PowerProfile => c?.powerplay ?? emptyPowerplay;
export const powerMeta = (name?: string | null) =>
  powers.find((p) => powerKey(p.name) === powerKey(name));
export const stateLabel = (r: PowerSystem) => r.state ?? 'Unknown';
export function cycleBounds(now = Date.now()) {
  const d = new Date(now),
    tick = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 7));
  tick.setUTCDate(tick.getUTCDate() - ((tick.getUTCDay() + 3) % 7));
  if (tick.getTime() > now) tick.setUTCDate(tick.getUTCDate() - 7);
  return { start: tick.getTime(), next: tick.getTime() + 7 * 86400000 };
}
export function freshness(r: PowerSystem, now = Date.now()) {
  const stamp = Date.parse(r.observed_at);
  if (!Number.isFinite(stamp) || stamp > now + 300000) return 'Unknown date';
  return stamp < cycleBounds(now).start ? 'Before current cycle' : 'This cycle';
}
/** The label for each `freshness` value, which code compares and the screen translates. */
export const freshnessKeys = {
  'Unknown date': 'freshness.unknownDate',
  'Before current cycle': 'freshness.beforeCurrentCycle',
  'This cycle': 'freshness.thisCycle',
} as const satisfies Record<ReturnType<typeof freshness>, PowerplayKey>;
export function rankThreshold(rank: number): number | undefined {
  if (!Number.isInteger(rank) || rank < 1 || rank > 100000) return undefined;
  return rank <= 5 ? reference.progression.firstThresholds[rank] : 15000 + (rank - 5) * 8000;
}
export function rankProgress(p: PowerProfile) {
  if (p.model !== 'powerplay-2' || p.rank == null || p.merits == null) return undefined;
  if (p.rank === 0)
    return { gate: true, next: undefined, percent: undefined, remaining: undefined };
  const floor = rankThreshold(p.rank),
    next = rankThreshold(p.rank + 1);
  if (floor == null || next == null) return undefined;
  return {
    gate: false,
    next,
    percent: Math.max(0, Math.min(100, (100 * (p.merits - floor)) / (next - floor))),
    remaining: Math.max(0, next - p.merits),
  };
}
export type PowerFilters = {
  query: string;
  reference: string;
  radius: number;
  power: string;
  state: string;
  sort: 'distance' | 'updated' | 'name';
  freshness: 'all' | 'cycle' | 'day';
  target: 'All' | 'Acquisition' | 'Reinforcement' | 'Undermining' | 'Defence' | 'Saved';
};
export const defaultPowerFilters = (): PowerFilters => ({
  query: '',
  reference: '',
  radius: 100,
  power: '',
  state: '',
  sort: 'distance',
  freshness: 'all',
  target: 'All',
});
export interface PowerplayProvider {
  id: string;
  labelKey: PowerplayKey;
  coverage: 'personal' | 'regional' | 'galaxy';
  enabled: boolean;
  capabilities: { systems: boolean; controlPoints: boolean; completeCoverage: boolean };
  records: () => PowerSystem[];
  unavailableReason?: PowerplayKey;
}
export function localPowerplayProvider(c?: Commander): PowerplayProvider {
  return {
    id: 'journal',
    labelKey: 'powerplayOperations.provider.personalJournal',
    coverage: 'personal',
    enabled: true,
    capabilities: { systems: true, controlPoints: true, completeCoverage: false },
    records: () => Object.values(profile(c).systems),
  };
}
export const unavailableGalaxyProvider: PowerplayProvider = {
  id: 'galaxy',
  labelKey: 'powerplayOperations.provider.galaxyWide',
  coverage: 'galaxy',
  enabled: false,
  capabilities: { systems: false, controlPoints: false, completeCoverage: false },
  records: () => [],
  unavailableReason: 'powerplayOperations.provider.galaxyUnavailable',
};
export function referencePoint(c: Commander | undefined, name: string): Point | null {
  const key = name.trim().toLowerCase();
  if (c?.system?.StarSystem?.toLowerCase() === key) return coordinates(c.system.StarPos);
  const row = Object.values(profile(c).systems).find((r) => r.name.toLowerCase() === key);
  return (
    coordinates(row?.coords) ??
    coordinates(
      Object.values(c?.known_systems ?? {}).find((r) => String(r.name).toLowerCase() === key)
        ?.coords,
    )
  );
}
export function filterPowerSystems(
  rows: PowerSystem[],
  f: PowerFilters,
  origin: Point | null,
  now = Date.now(),
) {
  return rows
    .map((r) => {
      const at = coordinates(r.coords);
      return { ...r, distance: origin && at ? distance(origin, at) : undefined };
    })
    .filter(
      (r) =>
        (!f.query || r.name.toLowerCase().includes(f.query.toLowerCase())) &&
        (!f.power || powerKey(r.power) === powerKey(f.power)) &&
        (!f.state || r.state === f.state) &&
        (f.radius === Infinity || (r.distance != null && r.distance <= f.radius)) &&
        (f.freshness === 'all' ||
          (f.freshness === 'cycle' && freshness(r, now) === 'This cycle') ||
          (f.freshness === 'day' &&
            now - Date.parse(r.observed_at) <= 86400000 &&
            Date.parse(r.observed_at) <= now + 300000)),
    )
    .sort((a, b) =>
      f.sort === 'updated'
        ? b.observed_at.localeCompare(a.observed_at)
        : f.sort === 'name'
          ? a.name.localeCompare(b.name)
          : (a.distance ?? Infinity) - (b.distance ?? Infinity) || a.name.localeCompare(b.name),
    );
}
/** Support radius in light years by system state; other states give no support. */
const supportRadii: Record<string, number | undefined> = reference.support;
export function supportRadius(row: PowerSystem): number {
  return row.model === 'powerplay-2' ? (supportRadii[row.state ?? ''] ?? 0) : 0;
}
export type SupportLink = { from: string; to: string; distance: number; radius: number };
export function supportNetwork(rows: PowerSystem[], now = Date.now()): SupportLink[] {
  const available = rows.flatMap((r) => {
    const at = coordinates(r.coords);
    return r.model === 'powerplay-2' && r.power && at && freshness(r, now) === 'This cycle'
      ? [{ row: r, at }]
      : [];
  });
  const anchors = available.filter(({ row }) => supportRadius(row) > 0),
    links: SupportLink[] = [];
  const cells = new Map<string, { row: PowerSystem; at: Point }[]>();
  const cell = (p: Point) => p.map((v) => Math.floor(v / 30));
  for (const a of anchors) {
    const key = `${powerKey(a.row.power)}:${cell(a.at).join(',')}`;
    cells.set(key, [...(cells.get(key) ?? []), a]);
  }
  for (const { row: r, at } of available.filter(({ row }) => row.state === 'Exploited')) {
    const [x, y, z] = cell(at);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++)
          for (const a of cells.get(`${powerKey(r.power)}:${[x + dx, y + dy, z + dz].join(',')}`) ??
            []) {
            const d = distance(at, a.at),
              radius = supportRadius(a.row);
            if (d <= radius && a.row.id !== r.id)
              links.push({ from: a.row.id, to: r.id, distance: d, radius });
          }
  }
  return links;
}
export function scenario(
  rows: PowerSystem[],
  anchorId: string,
  change: 'remove' | 'Fortified' | 'Exploited',
  now = Date.now(),
) {
  const anchor = rows.find((r) => r.id === anchorId),
    links = supportNetwork(rows, now);
  const hq =
    anchor?.state === 'Headquarters' ||
    powerMeta(anchor?.power)?.hq.toLowerCase() === anchor?.name.toLowerCase();
  if (!anchor || !supportRadius(anchor) || hq)
    return { links, affected: [], remaining: [], blocked: true };
  const changed = rows
    .filter((r) => r.id !== anchorId)
    .concat(change === 'remove' ? [] : [{ ...anchor, state: change }]);
  const after = supportNetwork(changed, now);
  const formerly = links.filter((l) => l.from === anchorId).map((l) => l.to);
  return {
    links,
    remaining: after,
    affected: rows.filter((r) => formerly.includes(r.id) && !after.some((l) => l.to === r.id)),
    blocked: false,
  };
}
export function targetReason(
  r: PowerSystem,
  rows: PowerSystem[],
  power: string,
  type: PowerFilters['target'],
  now = Date.now(),
  knownLinks?: SupportLink[],
): PowerplayKey | undefined {
  if (type === 'All' || type === 'Saved') return 'powerplayOperations.reason.reportedSystem';
  if (!power || r.model !== 'powerplay-2' || freshness(r, now) !== 'This cycle') return undefined;
  if (
    type === 'Reinforcement' &&
    powerKey(r.power) === powerKey(power) &&
    ['Exploited', 'Fortified', 'Stronghold'].includes(r.state ?? '')
  )
    return 'powerplayOperations.reason.alliedHolding';
  if (
    type === 'Undermining' &&
    r.power &&
    powerKey(r.power) !== powerKey(power) &&
    ['Exploited', 'Fortified', 'Stronghold'].includes(r.state ?? '')
  )
    return 'powerplayOperations.reason.rivalHolding';
  if (
    type === 'Defence' &&
    powerKey(r.power) === powerKey(power) &&
    r.state === 'Exploited' &&
    !(knownLinks ?? supportNetwork(rows, now)).some((l) => l.to === r.id)
  )
    return 'powerplayOperations.reason.noSupport';
  const target = coordinates(r.coords);
  if (
    type === 'Acquisition' &&
    ['Unoccupied', 'Contested'].includes(r.state ?? '') &&
    target &&
    rows.some((a) => {
      const anchor = coordinates(a.coords);
      return (
        powerKey(a.power) === powerKey(power) &&
        freshness(a, now) === 'This cycle' &&
        anchor !== null &&
        supportRadius(a) > 0 &&
        distance(anchor, target) <= supportRadius(a)
      );
    })
  )
    return 'powerplayOperations.reason.withinSupport';
  return undefined;
}
