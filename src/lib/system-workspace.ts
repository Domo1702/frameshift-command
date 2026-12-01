import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { settingsStorage } from './settings-storage';
import { useApp } from './store';
import type { Commander, Page } from './types';
import {
  defaultSearchFilters,
  systemKey,
  type SearchFilters,
  type StationIntel,
  type SystemIntel,
} from './system-intelligence';
import type { Point } from './routes';

export const searchModes = [
  'Systems',
  'Stations & Services',
  'Outfitting',
  'Saved Destinations',
] as const;
export type SearchMode = (typeof searchModes)[number];
export type Destination = {
  id: string;
  system: string;
  station?: string;
  note: string;
  coords?: Point;
  savedAt: string;
  record: SystemIntel;
  stationRecord?: StationIntel;
};
export type SystemSession = {
  mode: SearchMode;
  filters: SearchFilters;
  selected?: string;
  results: SystemIntel[];
  details: Record<string, SystemIntel>;
  destinations: Destination[];
  itinerary: Destination[];
  outfitting?: { query: string; type: string; size: string; rating: string; exactId?: string };
  lastSearch?: { reference: string; page: number; count: number; coverage: string };
};
export const freshSystemSession = (): SystemSession => ({
  mode: 'Systems',
  filters: defaultSearchFilters(),
  results: [],
  details: {},
  destinations: [],
  itinerary: [],
});
export const systemScope = (c: Commander | undefined, demo: boolean) =>
  `${demo ? 'replay' : 'live'}:${c?.id ?? 'unassigned'}`;
export const useSystemWorkspace = create<{
  entries: Record<string, SystemSession>;
  update: (scope: string, change: Partial<SystemSession>) => void;
  filter: (scope: string, change: Partial<SearchFilters>) => void;
  cache: (scope: string, detail: SystemIntel) => void;
  bookmark: (scope: string, record: SystemIntel, station?: StationIntel) => void;
  note: (scope: string, id: string, note: string) => void;
  remove: (scope: string, id: string) => void;
  route: (scope: string, record: SystemIntel, station?: StationIntel) => void;
}>()(
  persist(
    (set) => ({
      entries: {},
      update: (scope, change) =>
        set((s) => ({
          entries: {
            ...s.entries,
            [scope]: { ...(s.entries[scope] ?? freshSystemSession()), ...change },
          },
        })),
      filter: (scope, change) =>
        set((s) => {
          const old = s.entries[scope] ?? freshSystemSession();
          return {
            entries: { ...s.entries, [scope]: { ...old, filters: { ...old.filters, ...change } } },
          };
        }),
      cache: (scope, detail) =>
        set((s) => {
          const old = s.entries[scope] ?? freshSystemSession();
          const details = { ...old.details, [systemKey(detail.name)]: detail };
          return {
            entries: {
              ...s.entries,
              [scope]: { ...old, details: Object.fromEntries(Object.entries(details).slice(-20)) },
            },
          };
        }),
      bookmark: (scope, record, station) =>
        set((s) => {
          const old = s.entries[scope] ?? freshSystemSession();
          const id = destinationId(record.name, station);
          if (old.destinations.some((d) => d.id === id)) return s;
          return {
            entries: {
              ...s.entries,
              [scope]: {
                ...old,
                destinations: [
                  ...old.destinations,
                  {
                    id,
                    system: record.name,
                    station: station?.name,
                    note: '',
                    coords: record.coords,
                    savedAt: new Date().toISOString(),
                    record,
                    stationRecord: station,
                  },
                ],
              },
            },
          };
        }),
      note: (scope, id, note) =>
        set((s) => {
          const old = s.entries[scope];
          if (!old) return s;
          return {
            entries: {
              ...s.entries,
              [scope]: {
                ...old,
                destinations: old.destinations.map((d) =>
                  d.id === id ? { ...d, note: note.slice(0, 500) } : d,
                ),
              },
            },
          };
        }),
      remove: (scope, id) =>
        set((s) => {
          const old = s.entries[scope];
          if (!old) return s;
          return {
            entries: {
              ...s.entries,
              [scope]: { ...old, destinations: old.destinations.filter((d) => d.id !== id) },
            },
          };
        }),
      route: (scope, record, station) =>
        set((s) => {
          const old = s.entries[scope] ?? freshSystemSession();
          const id = destinationId(record.name, station);
          if (old.itinerary.some((d) => d.id === id) || old.itinerary.length >= 20) return s;
          return {
            entries: {
              ...s.entries,
              [scope]: {
                ...old,
                itinerary: [
                  ...old.itinerary,
                  {
                    id,
                    system: record.name,
                    station: station?.name,
                    note: '',
                    coords: record.coords,
                    savedAt: new Date().toISOString(),
                    record,
                    stationRecord: station,
                  },
                ],
              },
            },
          };
        }),
    }),
    {
      name: 'frameshift-system-intelligence-v1',
      storage: createJSONStorage(() => settingsStorage),
      version: 1,
    },
  ),
);
export const destinationId = (name: string, station?: StationIntel) =>
  station?.id ?? `system:${systemKey(name)}`;
export type SystemRequest = {
  serial: number;
  scope: string;
  mode: SearchMode;
  system?: string;
  station?: string;
  moduleId?: string;
  services?: string[];
  returnTo?: Page;
};
export const useSystemNavigation = create<{ request?: SystemRequest }>(() => ({}));
export function openSystemSearch(context: Partial<Omit<SystemRequest, 'serial' | 'scope'>> = {}) {
  const state = useApp.getState();
  const id =
    state.selected && state.snapshot?.state.commanders[state.selected]
      ? state.selected
      : state.snapshot?.state.active;
  const c = id ? state.snapshot?.state.commanders[id] : undefined;
  useSystemNavigation.setState((s) => ({
    request: {
      mode: 'Systems',
      ...context,
      scope: systemScope(c, state.snapshot?.demo ?? true),
      serial: (s.request?.serial ?? 0) + 1,
    },
  }));
  state.setPage('Live Galaxy');
}
