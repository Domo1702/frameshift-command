import { useQueries } from '@tanstack/react-query';
import { hotspotCommodities, miningName, reportedHotspots } from './intelligence';
import { coordinates, distance } from './routes';
import { compareNearbyReports, normalizeSearchRadius } from './search-preferences';
import { queuedSpansh } from './spansh-queue';
import { useApp } from './store';
import type { Commander, KnownSystem, ProviderResult, SurfaceBody } from './types';
import { spanshRows } from './spansh';
import { localizedErrorText } from './localized-text';
import { translator } from '../localization/i18n';

const priority = ['Platinum', 'Painite', 'Low Temperature Diamonds', 'Tritium', 'Void Opal'];
export const miningTargets = [...hotspotCommodities].sort((a, b) => {
  const rank = (name: string) =>
    priority.includes(name) ? priority.indexOf(name) : priority.length;
  return rank(a) - rank(b) || a.localeCompare(b);
});
export type MiningSpot = {
  system: string;
  ring: string;
  distance: number;
  count: number;
  observed?: string;
  reserve?: string;
  source: 'Mapped' | 'Reported';
};
export type MiningSpotRow = {
  material: string;
  spot?: MiningSpot;
  result?: ProviderResult;
  loading: boolean;
  queried: boolean;
  error?: string;
};
export type MiningSpotScan = {
  origin: string;
  radius: number;
  eligible: boolean;
  busy: boolean;
  rows: MiningSpotRow[];
  refresh: () => void;
};
const sameName = (a: unknown, b: unknown) =>
  typeof a === 'string' &&
  typeof b === 'string' &&
  a.trim().toLowerCase() === b.trim().toLowerCase();
const knownDate = (value: unknown, now: number) =>
  typeof value === 'string' && Number.isFinite(Date.parse(value)) && Date.parse(value) <= now;
export const pristineReserve = (value: unknown) =>
  typeof value === 'string' &&
  ['pristine', 'pristineresources'].includes(value.toLowerCase().replace(/[^a-z]/g, ''));

const nameKey = (value: unknown) =>
  typeof value === 'string' ? value.trim().toLowerCase() : undefined;
/**
 * Finds the rows of a snapshot map by name, ignoring case. WHY: the app shell asks for every hotspot of every mining
 * target on each render, and reading a long history's tens of thousands of bodies each time froze every page. The
 * index lasts as long as its map: a snapshot patch replaces a changed map and keeps an unchanged one.
 */
function nameLookup<Row>(nameOf: (row: Row) => unknown) {
  const indexes = new WeakMap<Record<string, Row>, Map<string, Row[]>>();
  const build = (rows: Record<string, Row>) => {
    const index = new Map<string, Row[]>();
    for (const row of Object.values(rows)) {
      const key = nameKey(nameOf(row));
      if (key === undefined) continue;
      const named = index.get(key);
      if (named) named.push(row);
      else index.set(key, [row]);
    }
    indexes.set(rows, index);
    return index;
  };
  return (rows: Record<string, Row> | undefined, name: string): Row[] =>
    rows ? ((indexes.get(rows) ?? build(rows)).get(name.trim().toLowerCase()) ?? []) : [];
}
const systemsNamed = nameLookup((system: KnownSystem) => system.name);
const bodiesInSystem = nameLookup((body: SurfaceBody) => body.system);

export function mappedMiningSpots(
  c: Commander | undefined,
  material: string,
  radius: number,
  demo: boolean,
  now = Date.now(),
): MiningSpot[] {
  const origin = c?.system?.StarSystem;
  if (!c || typeof origin !== 'string' || !origin.trim()) return [];
  const point = coordinates(c.system?.StarPos) ?? coordinates(c.known_systems?.[origin]?.coords);
  return Object.values(c.hotspots ?? {}).flatMap((h) => {
    if (
      typeof h.system !== 'string' ||
      !h.system.trim() ||
      typeof h.body !== 'string' ||
      !h.body.trim() ||
      typeof h.type !== 'string' ||
      miningName(h.type ?? '') !== miningName(material) ||
      h.count == null ||
      !Number.isInteger(h.count) ||
      h.count <= 0 ||
      h.evidence?.provider !== (demo ? 'Simulated' : 'Journal') ||
      !knownDate(h.evidence?.observed_at, now)
    )
      return [];
    const here = sameName(h.system, origin);
    if (
      here &&
      h.system_address != null &&
      c.system?.SystemAddress != null &&
      String(h.system_address) !== String(c.system.SystemAddress)
    )
      return [];
    const destination = coordinates(systemsNamed(c.known_systems, h.system)[0]?.coords);
    const ly = here ? 0 : point && destination ? distance(point, destination) : null;
    if (ly == null || ly > radius) return [];
    const parent = bodiesInSystem(c.surface_bodies, h.system).find(
      (body) =>
        !(
          here &&
          body.system_address != null &&
          c.system?.SystemAddress != null &&
          String(body.system_address) !== String(c.system.SystemAddress)
        ) &&
        !(
          body.system_address != null &&
          h.system_address != null &&
          String(body.system_address) !== String(h.system_address)
        ) &&
        Array.isArray(body.Rings) &&
        body.Rings.some((ring) => ring.Name === h.body) &&
        body.ring_evidence?.provider === (demo ? 'Simulated' : 'Journal') &&
        knownDate(body.ring_evidence.observed_at, now),
    );
    return [
      {
        system: h.system,
        ring: h.body,
        distance: ly,
        count: h.count,
        observed: h.evidence.observed_at,
        reserve: parent?.ReserveLevel,
        source: 'Mapped' as const,
      },
    ];
  });
}
export function nearestMiningSpot(
  result: ProviderResult | undefined,
  material: string,
  c: Commander | undefined,
  radius = 100,
  demo = false,
  enabled = true,
  now = Date.now(),
): MiningSpot | undefined {
  const local = mappedMiningSpots(c, material, radius, demo, now);
  const bodies =
    enabled &&
    !demo &&
    result?.provider === 'Spansh' &&
    ['COMMUNITY_REPORTED', 'CACHED'].includes(result.classification)
      ? spanshRows(result).filter(
          (body) =>
            body.system_name?.trim() &&
            body.name.trim() &&
            Number.isFinite(body.distance) &&
            body.distance >= 0 &&
            body.distance <= radius,
        )
      : [];
  const reports = bodies.flatMap((body) =>
    reportedHotspots([body], material)
      .filter(
        (spot): spot is typeof spot & { ring: string; count: number } =>
          !!spot.ring?.trim() && Number.isInteger(spot.count) && (spot.count ?? 0) > 0,
      )
      .map((spot) => ({
        system: spot.system,
        ring: spot.ring,
        distance: spot.distance,
        count: spot.count,
        observed: spot.observed ?? undefined,
        reserve: body.reserve_level,
        source: 'Reported' as const,
      })),
  );
  // A mapped hotspot in the current system takes priority without needing network consent.
  return (
    local
      .filter((spot) => spot.distance === 0)
      .sort((a, b) => compareNearbyReports(a, b, a.observed, b.observed, now))[0] ??
    [...local, ...reports].sort(
      (a, b) =>
        compareNearbyReports(a, b, a.observed, b.observed, now) ||
        (a.source === b.source ? a.ring.localeCompare(b.ring) : a.source === 'Mapped' ? -1 : 1),
    )[0]
  );
}

// App-level hook: jumps refresh nearby mining even while another page is selected.
export function useMiningSpots(
  c: Commander | undefined,
  demo: boolean,
  enabled: boolean,
): MiningSpotScan {
  const radius = useApp((s) => normalizeSearchRadius(s.searchRadii.mining));
  const origin = typeof c?.system?.StarSystem === 'string' ? c.system.StarSystem : '';
  const eligible = enabled && !demo && !!origin.trim();
  const queries = useQueries({
    queries: miningTargets.map((material) => ({
      queryKey: [
        'automatic-mining',
        c?.id,
        origin,
        c?.system?.SystemAddress,
        c?.system?.evidence?.observed_at ?? '',
        enabled,
        demo,
        radius,
        material,
      ],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        queuedSpansh(
          { kind: 'hotspots', system: origin, radius, mineral: material, page: 0 },
          signal,
        ),
      enabled: eligible,
      retry: false,
      staleTime: Infinity,
      gcTime: 60000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    })),
  });
  return {
    origin,
    radius,
    eligible,
    busy: eligible && queries.some((q) => q.isFetching),
    refresh: () => {
      if (eligible) for (const q of queries) void q.refetch();
    },
    rows: miningTargets.map((material, index) => {
      const q = queries[index];
      return {
        material,
        spot: nearestMiningSpot(q.data, material, c, radius, demo, enabled),
        result: eligible ? q.data : undefined,
        loading: eligible && q.isFetching,
        queried: eligible && q.isSuccess,
        error: eligible && q.error ? localizedErrorText(translator.engine, q.error) : undefined,
      };
    }),
  };
}
