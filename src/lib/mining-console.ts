import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { settingsStorage } from './settings-storage';
import type { Commander, ProviderResult, SurfaceBody } from './types';
import { miningCatalogue, miningName, reportedHotspots } from './intelligence';
import { miningBodyRows } from './mining';
import { spanshRows } from './spansh';
import { coordinates, distance } from './routes';
import { isOneOf } from './closed-sets';
import type { i18n } from 'i18next';
import { localizedText, type CatalogueKey } from './localized-text';

export type MiningMode = 'Asteroid Mining' | 'Rhino Surface Mining';
export type MiningSearch = 'Reported Sites' | 'Prospect Locations';
export const miningModes: MiningMode[] = ['Asteroid Mining', 'Rhino Surface Mining'];
export const miningSearches: MiningSearch[] = ['Reported Sites', 'Prospect Locations'];
export const asteroidResources = miningCatalogue.commodities.filter((r) => r.rings.length);
export const rhinoResources = miningCatalogue.commodities.filter((r) => r.planetary);
export type MiningFilters = {
  resource: string;
  reference: string;
  source: 'all' | 'journal';
  reserve: string;
  ring: string;
  freshness: number;
  minCount: number;
  sort: 'distance' | 'freshness' | 'reserve' | 'count';
  currentOnly: boolean;
  favoritesOnly: boolean;
};
type MiningWorkspace = {
  mode: MiningMode;
  search: MiningSearch;
  views: Record<string, Partial<MiningFilters>>;
  favorites: string[];
};
const emptyWorkspace = (): MiningWorkspace => ({
  mode: miningModes[0],
  search: miningSearches[0],
  views: {},
  favorites: [],
});
export const miningScope = (c: Commander | undefined, demo: boolean) =>
  `${demo ? 'replay' : 'live'}:${c?.id ?? 'none'}`;
export const miningView = (mode: MiningMode, search: MiningSearch) => `${mode}:${search}`;
export const useMiningWorkspace = create(
  persist<{
    entries: Record<string, MiningWorkspace>;
    update: (scope: string, change: Partial<MiningWorkspace>) => void;
    filter: (scope: string, view: string, change: Partial<MiningFilters>) => void;
    favorite: (scope: string, id: string) => void;
  }>(
    (set) => ({
      entries: {},
      update: (scope, change) =>
        set((s) => ({
          entries: {
            ...s.entries,
            [scope]: { ...(s.entries[scope] ?? emptyWorkspace()), ...change },
          },
        })),
      filter: (scope, view, change) =>
        set((s) => {
          const old = s.entries[scope] ?? emptyWorkspace();
          return {
            entries: {
              ...s.entries,
              [scope]: {
                ...old,
                views: { ...old.views, [view]: { ...old.views[view], ...change } },
              },
            },
          };
        }),
      favorite: (scope, id) =>
        set((s) => {
          const old = s.entries[scope] ?? emptyWorkspace();
          return {
            entries: {
              ...s.entries,
              [scope]: {
                ...old,
                favorites: old.favorites.includes(id)
                  ? old.favorites.filter((f) => f !== id)
                  : [...old.favorites, id].slice(-1000),
              },
            },
          };
        }),
    }),
    { name: 'frameshift-mining-console-v1', storage: createJSONStorage(() => settingsStorage) },
  ),
);
export function miningFilters(raw?: Partial<MiningFilters>): MiningFilters {
  const { resource, reserve, ring, freshness, minCount, sort } = raw ?? {};
  return {
    resource:
      typeof resource === 'string' && asteroidResources.some((r) => r.name === resource)
        ? resource
        : 'Platinum',
    reference: typeof raw?.reference === 'string' ? raw.reference.slice(0, 200) : '',
    source: raw?.source === 'journal' ? 'journal' : 'all',
    reserve: isOneOf(['Pristine', 'Major', 'Common', 'Low', 'Depleted'], reserve) ? reserve : 'All',
    ring: isOneOf(['Metallic', 'Metal Rich', 'Rocky', 'Icy'], ring) ? ring : 'All',
    freshness: isOneOf([7, 30, 90], freshness) ? freshness : 0,
    minCount:
      typeof minCount === 'number' && Number.isInteger(minCount) && minCount >= 0 && minCount <= 100
        ? minCount
        : 0,
    sort: isOneOf(['freshness', 'reserve', 'count'], sort) ? sort : 'distance',
    currentOnly: raw?.currentOnly === true,
    favoritesOnly: raw?.favoritesOnly === true,
  };
}
export type MiningRow = {
  id: string;
  system: string;
  body: string;
  ring?: string;
  resource?: string;
  composition?: string;
  reserve?: string;
  reserveObserved?: string;
  count?: number;
  distance: number;
  arrival?: number;
  bodyType?: string;
  gravity?: number;
  landable?: boolean;
  observed?: string;
  retrieved?: string;
  source: 'Journal' | 'Spansh' | 'Simulated';
  prospect: boolean;
};
const same = (a: unknown, b: unknown) =>
  typeof a === 'string' &&
  typeof b === 'string' &&
  a.trim().toLowerCase() === b.trim().toLowerCase();
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const date = (v: unknown) =>
  typeof v === 'string' && Number.isFinite(Date.parse(v)) && Date.parse(v) <= Date.now() + 300000
    ? v
    : undefined;
export const reserveLevel = (v: unknown) =>
  (['Pristine', 'Major', 'Common', 'Low', 'Depleted'] as const).find(
    (s) => typeof v === 'string' && s.toLowerCase() === v.replace(/Resources$/i, '').toLowerCase(),
  );
/** A reserve level (`Pristine`, `PristineResources`) in words in the display language; undefined for one not known. */
export const reserveLevelText = (engine: i18n, v: unknown) => {
  const level = reserveLevel(v);
  return level ? localizedText(engine, { key: reserveLevelKeys[level] }) : undefined;
};
const reserveLevelKeys = {
  Pristine: 'mining:reserveLevel.pristine',
  Major: 'mining:reserveLevel.major',
  Common: 'mining:reserveLevel.common',
  Low: 'mining:reserveLevel.low',
  Depleted: 'mining:reserveLevel.depleted',
} as const satisfies Record<NonNullable<ReturnType<typeof reserveLevel>>, CatalogueKey>;
const ringType = (v: unknown) =>
  ({
    eRingClass_Metalic: 'Metallic',
    eRingClass_MetalRich: 'Metal Rich',
    eRingClass_Rocky: 'Rocky',
    eRingClass_Icy: 'Icy',
  })[String(v)] ??
  (['Metallic', 'Metal Rich', 'Rocky', 'Icy'].includes(String(v)) ? String(v) : undefined);
export function miningAge(row: MiningRow, now = Date.now()) {
  const stamp = row.observed ? Date.parse(row.observed) : NaN;
  return Number.isFinite(stamp) && stamp <= now + 300000
    ? Math.max(0, (now - stamp) / 86400000)
    : null;
}
/** What backs a row: a recorded scan, a community report, a prospect, and so on; `mining:miningEvidence.<kind>` names it. */
export function miningEvidenceKind(
  row: MiningRow,
): 'prospect' | 'simulated' | 'stale' | 'journal' | 'community' | 'unknown' {
  if (row.prospect) return 'prospect';
  if (row.source === 'Simulated') return 'simulated';
  const age = miningAge(row);
  if (age !== null && age > 30) return 'stale';
  return row.source === 'Journal' ? 'journal' : row.source === 'Spansh' ? 'community' : 'unknown';
}
function localDistance(c: Commander, origin: string, system: string) {
  const point = (name: string) =>
    same(c.system?.StarSystem, name)
      ? coordinates(c.system?.StarPos)
      : coordinates(Object.values(c.known_systems ?? {}).find((r) => same(r.name, name))?.coords);
  const from = point(origin),
    to = point(system);
  return same(origin, system) ? 0 : from && to ? distance(from, to) : null;
}
export function localMiningRows(
  c: Commander | undefined,
  demo: boolean,
  mode: MiningMode,
  search: MiningSearch,
  resource: string,
  origin: string,
  radius: number,
): MiningRow[] {
  if (!c || !origin || (mode === 'Rhino Surface Mining' && search === 'Prospect Locations'))
    return [];
  const source = demo ? 'Simulated' : 'Journal';
  const validBody = (b: SurfaceBody) =>
    typeof b.system === 'string' &&
    !(
      same(b.system, c.system?.StarSystem) &&
      b.system_address != null &&
      c.system?.SystemAddress != null &&
      String(b.system_address) !== String(c.system.SystemAddress)
    );
  const bodies = Object.values(c.surface_bodies ?? {}).filter(validBody);
  const locate = (system: string) => {
    const ly = localDistance(c, origin, system);
    return ly !== null && ly <= radius ? ly : null;
  };
  const base = (
    b: Partial<SurfaceBody>,
    observed: unknown,
    prospect = false,
  ): MiningRow | undefined => {
    const ly = b.system ? locate(b.system) : null;
    if (ly === null || !b.body || !b.system) return;
    return {
      id: '',
      system: b.system,
      body: b.body,
      distance: ly,
      source,
      prospect,
      observed: date(observed),
      reserve: reserveLevel(b.ReserveLevel),
      reserveObserved: date(b.ring_evidence?.observed_at),
      landable: b.Landable,
      bodyType: b.PlanetClass,
      gravity: num(b.SurfaceGravity) ? b.SurfaceGravity / 9.80665 : undefined,
      arrival: num(b.DistanceFromArrivalLS) ? b.DistanceFromArrivalLS : undefined,
    };
  };
  let rows: MiningRow[] = [];
  if (mode === 'Asteroid Mining' && search === 'Reported Sites') {
    rows = Object.values(c.hotspots ?? {}).flatMap((h) => {
      if (
        !validBody(h) ||
        miningName(String(h.type ?? '')) !== miningName(resource) ||
        h.evidence?.provider !== source ||
        !date(h.evidence?.observed_at) ||
        h.count == null ||
        !Number.isInteger(h.count) ||
        h.count <= 0
      )
        return [];
      const parent = bodies.find(
        (b) =>
          same(b.system, h.system) &&
          (h.system_address == null ||
            b.system_address == null ||
            String(b.system_address) === String(h.system_address)) &&
          b.ring_evidence?.provider === source &&
          !!date(b.ring_evidence?.observed_at) &&
          b.Rings?.some((r) => r.Name === h.body),
      );
      const b = base(
        { ...(parent ?? {}), system: h.system, body: parent?.body ?? h.body },
        h.evidence.observed_at,
      );
      return b
        ? [
            {
              ...b,
              ring: h.body,
              resource,
              count: h.count,
              composition: ringType(parent?.Rings?.find((r) => r.Name === h.body)?.RingClass),
            },
          ]
        : [];
    });
  } else if (mode === 'Asteroid Mining') {
    const resourceTypes = asteroidResources.find((r) => r.name === resource)?.rings ?? [];
    rows = bodies.flatMap((b) => {
      const evidence = b.ring_evidence;
      return evidence?.provider !== source || !date(evidence.observed_at)
        ? []
        : (b.Rings ?? []).flatMap((r) => {
            const composition = ringType(r.RingClass);
            const row = base(b, evidence.observed_at, true);
            return row &&
              composition &&
              resourceTypes.includes(composition) &&
              typeof r.Name === 'string'
              ? [{ ...row, ring: r.Name, composition, resource }]
              : [];
          });
    });
  } else {
    rows = bodies.flatMap((b) => {
      if (
        b.Landable !== true ||
        b.signal_evidence?.provider !== source ||
        !date(b.signal_evidence.observed_at)
      )
        return [];
      const signal = (b.signals ?? []).find(
        (s) =>
          ['planetarymininglocation', 'saasignaltypeplanetarymining'].includes(
            miningName(String(s.Type_Localised ?? s.Type ?? '')),
          ) &&
          Number.isInteger(s.Count) &&
          s.Count > 0,
      );
      const row = base(b, b.signal_evidence.observed_at);
      return row && signal ? [{ ...row, count: signal.Count }] : [];
    });
  }
  return rows.map((r) => ({
    ...r,
    id: `${source}:${mode}:${search}:${r.system}:${r.ring ?? r.body}:${r.resource ?? ''}`,
  }));
}
export function communityMiningRows(
  result: ProviderResult | undefined,
  mode: MiningMode,
  search: MiningSearch,
  resource: string,
  radius: number,
): MiningRow[] {
  if (
    !result ||
    result.provider !== 'Spansh' ||
    !['CACHED', 'COMMUNITY_REPORTED'].includes(result.classification) ||
    (mode === 'Rhino Surface Mining' && search === 'Prospect Locations')
  )
    return [];
  const bodies = spanshRows(result).flatMap((b) =>
    b.system_name?.trim() && b.name.trim() && num(b.distance) && b.distance <= radius
      ? [{ ...b, system_name: b.system_name }]
      : [],
  );
  return bodies.flatMap((b) => {
    const common = {
      system: b.system_name,
      body: b.name,
      distance: b.distance,
      arrival: num(b.distance_to_arrival) ? b.distance_to_arrival : undefined,
      reserve: reserveLevel(b.reserve_level),
      bodyType: b.subtype,
      landable: b.is_landable,
      gravity: num(b.gravity) ? b.gravity : undefined,
      source: 'Spansh' as const,
      retrieved: date(result.retrieved_at),
      prospect: search === 'Prospect Locations',
    };
    const rows: MiningRow[] =
      mode === 'Asteroid Mining' && search === 'Reported Sites'
        ? reportedHotspots([b], resource)
            .filter(
              (s): s is typeof s & { ring: string; count: number } =>
                !!s.ring?.trim() && Number.isInteger(s.count) && (s.count ?? 0) > 0,
            )
            .map((s) => ({
              ...common,
              id: '',
              ring: s.ring,
              composition: ringType(s.composition),
              resource,
              count: s.count,
              observed: date(s.observed),
            }))
        : miningBodyRows(mode === 'Asteroid Mining' ? 'rings' : 'planetary', [b], resource).map(
            (r) => ({
              ...common,
              id: '',
              ring: r.ring,
              composition: r.composition,
              resource: mode === 'Asteroid Mining' ? resource : undefined,
              count: mode === 'Asteroid Mining' ? undefined : r.sites,
              observed: date(r.observed),
            }),
          );
    return rows.map((r) => ({
      ...r,
      id: `Spansh:${mode}:${search}:${r.system}:${r.ring ?? r.body}:${r.resource ?? ''}`,
    }));
  });
}
export function filterMiningRows(
  rows: MiningRow[],
  filters: MiningFilters,
  favorites: string[],
  reference: string,
) {
  const ranks = ['Pristine', 'Major', 'Common', 'Low', 'Depleted'];
  return rows
    .filter(
      (r) =>
        (filters.source !== 'journal' || r.source !== 'Spansh') &&
        (!filters.currentOnly || same(r.system, reference)) &&
        (filters.reserve === 'All' || r.reserve === filters.reserve) &&
        (filters.ring === 'All' || r.composition === filters.ring) &&
        (!filters.minCount || (r.count ?? 0) >= filters.minCount) &&
        (!filters.freshness || (miningAge(r) ?? Infinity) <= filters.freshness) &&
        (!filters.favoritesOnly || favorites.includes(r.id)),
    )
    .sort(
      (a, b) =>
        (filters.sort === 'freshness'
          ? (miningAge(a) ?? Infinity) - (miningAge(b) ?? Infinity)
          : filters.sort === 'reserve'
            ? (a.reserve ? ranks.indexOf(a.reserve) : 99) -
              (b.reserve ? ranks.indexOf(b.reserve) : 99)
            : filters.sort === 'count'
              ? (b.count ?? -1) - (a.count ?? -1)
              : a.distance - b.distance) ||
        a.distance - b.distance ||
        a.id.localeCompare(b.id),
    );
}
