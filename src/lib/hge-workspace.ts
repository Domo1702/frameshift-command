import { spanshRows, type SpanshRow } from './spansh';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { settingsStorage } from './settings-storage';
import { hgeRules, matchingFactions } from './intelligence';
import { compareNearbyReports, type SearchRadius } from './search-preferences';
import type { ProviderResult } from './types';
import type { CatalogueText } from './localized-text';

export type HgeFilters = {
  material: string;
  state: string;
  reference: string;
  excludePermit: boolean;
};
export type HgeQuery = HgeFilters & { system: string; radius: SearchRadius; page: number };
export type HgeSearch = { query: HgeQuery; report: ProviderResult };
export type HgeSort = 'nearby' | 'distance' | 'age';
export const defaultHgeFilters = (): HgeFilters => ({
  material: hgeRules[5].material,
  state: hgeRules[5].states[0],
  reference: '',
  excludePermit: true,
});
export type HgeSession = {
  filters: HgeFilters;
  sort: HgeSort;
  includeExpired: boolean;
  last?: HgeSearch;
};
const freshSession = (): HgeSession => ({
  filters: defaultHgeFilters(),
  sort: 'nearby',
  includeExpired: false,
});
export const useHgeWorkspace = create<{
  entries: Record<string, HgeSession>;
  update: (scope: string, change: Partial<HgeSession>) => void;
  filter: (scope: string, change: Partial<HgeFilters>) => void;
}>()(
  persist(
    (set) => ({
      entries: {},
      update: (scope, change) =>
        set((s) => ({
          entries: {
            ...s.entries,
            [scope]: { ...(s.entries[scope] ?? freshSession()), ...change },
          },
        })),
      filter: (scope, change) =>
        set((s) => {
          const old = s.entries[scope] ?? freshSession();
          return {
            entries: { ...s.entries, [scope]: { ...old, filters: { ...old.filters, ...change } } },
          };
        }),
    }),
    {
      name: 'frameshift-hge-operations-v1',
      storage: createJSONStorage(() => settingsStorage),
      version: 1,
    },
  ),
);

export function hgePayload(q: HgeQuery) {
  const rule = hgeRules.find((r) => r.material === q.material);
  if (!rule || !rule.states.includes(q.state))
    throw Error('Choose a supported material and faction state.');
  return {
    kind: 'hge',
    system: q.system,
    radius: q.radius,
    category: 'All',
    state: q.state,
    allegiances: rule.allegiances,
    mineral: q.material,
    large_pad: false,
    exclude_planetary: false,
    exclude_permit: q.excludePermit,
    page: q.page,
  };
}
export function hgeRows(search: HgeSearch, sort: HgeSort, now: number): SpanshRow[] {
  const { query, report } = search;
  const rule = hgeRules.find((r) => r.material === query.material);
  if (!rule) return [];
  return spanshRows(report)
    .slice(0, 50)
    .filter(
      (r) =>
        r.name.trim() &&
        Number.isFinite(r.distance) &&
        r.distance >= 0 &&
        r.distance <= query.radius &&
        (!query.excludePermit || r.needs_permit === false) &&
        matchingFactions(r, query.state, rule.allegiances).length > 0,
    )
    .sort((a, b) => {
      if (sort === 'distance') return a.distance - b.distance;
      if (sort === 'age')
        return (
          validObservation(b.updated_at, now) - validObservation(a.updated_at, now) ||
          a.distance - b.distance
        );
      return compareNearbyReports(a, b, a.updated_at, b.updated_at, now);
    });
}
export function validObservation(value: unknown, now: number) {
  const stamp = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(stamp) && stamp <= now + 300000 ? stamp : 0;
}
/** How long ago a candidate was observed, for the screen to word. */
export function observationAge(value: unknown, now: number): CatalogueText {
  const stamp = validObservation(value, now);
  if (!stamp) return { key: 'exploration:hgeTerms.observationAge.unknown' };
  const minutes = Math.max(0, Math.floor((now - stamp) / 60000));
  return minutes < 1
    ? { key: 'exploration:hgeTerms.observationAge.justNow' }
    : minutes < 60
      ? { key: 'exploration:hgeTerms.observationAge.minutes', values: { minutes } }
      : minutes < 1440
        ? {
            key: 'exploration:hgeTerms.observationAge.hours',
            values: { hours: Math.floor(minutes / 60) },
          }
        : {
            key: 'exploration:hgeTerms.observationAge.days',
            values: { days: Math.floor(minutes / 1440) },
          };
}
/** How current a search report is, for the screen to word. */
export function reportStatus(report: ProviderResult, now: number): CatalogueText {
  if (Date.parse(report.expires_at) <= now)
    return { key: 'exploration:hgeTerms.reportStatus.stale' };
  if (/cached/i.test(report.classification))
    return { key: 'exploration:hgeTerms.reportStatus.cached' };
  return report.classification === 'COMMUNITY_REPORTED'
    ? { key: 'exploration:hgeTerms.reportStatus.community' }
    : { key: 'exploration:hgeTerms.reportStatus.unknown' };
}
