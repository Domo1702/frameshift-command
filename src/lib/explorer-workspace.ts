import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { settingsStorage } from './settings-storage';
import { command, desktop } from './bridge';
import type { Waypoint } from './explorer';
import type { Observation } from './types';
import { defaultIntelligencePreferences, type IntelligencePreferences } from './exobiology-prefs';
import { serialQueue } from './serial-queue';
export const explorerViews = ['Overview', 'Active Route', 'System & Bodies', 'Exobiology'] as const;
/** The tab buttons' names (`exploration` namespace); the views themselves stay English, as Elite Intel opens them by id. */
export const explorerTabLabels = {
  Overview: 'explorerOperations.tab.overview',
  'Active Route': 'explorerOperations.tab.activeRoute',
  'System & Bodies': 'explorerOperations.tab.systemBodies',
  Exobiology: 'explorerOperations.tab.exobiology',
} as const satisfies Record<(typeof explorerViews)[number], string>;
export type ExplorerView = (typeof explorerViews)[number];
export type RouteMode = 'In-game Route' | 'Imported CSV' | 'Saved Destinations';
export type ExplorerSession = {
  /** Legacy preference: retained on disk, ignored by the simple-only Overview. */
  overviewDetails?: boolean;
  intelligence?: IntelligencePreferences;
  intelligenceFilter?: 'All' | 'Known' | 'Predicted' | 'Confirmed';
  intelligenceSort?: 'value' | 'body' | 'signals' | 'confidence';
  intelligenceBody?: string;
  intelligenceTarget?: {
    system: string;
    body: string;
    bodyKey: string;
    address: string;
    setAt: string;
  };
  view: ExplorerView;
  mode: RouteMode;
  system?: string;
  body?: string;
  species?: string;
  imported: Waypoint[];
  importedName: string;
  importedAt?: string;
  destinations: Waypoint[];
  waypoint: number;
  scroll: Partial<Record<ExplorerView, number>>;
  notifications: Record<string, boolean>;
};
export const newExplorerSession = (): ExplorerSession => ({
  view: 'Overview',
  intelligence: { ...defaultIntelligencePreferences },
  mode: 'In-game Route',
  imported: [],
  importedName: 'Imported route',
  destinations: [],
  waypoint: 0,
  scroll: {},
  notifications: {
    route: false,
    destination: false,
    biology: true,
    analysis: true,
    sampling: true,
    codex: false,
    value: false,
  },
});
export const useExplorerWorkspace = create<{
  entries: Record<string, ExplorerSession>;
  update: (scope: string, patch: Partial<ExplorerSession>) => void;
}>()(
  persist(
    (set) => ({
      entries: {},
      update: (scope, patch) =>
        set((s) => ({
          entries: {
            ...s.entries,
            [scope]: { ...(s.entries[scope] ?? newExplorerSession()), ...patch },
          },
        })),
    }),
    {
      name: 'frameshift-explorer-v1',
      storage: createJSONStorage(() => settingsStorage),
      version: 1,
    },
  ),
);
const writes = serialQueue();
export async function saveExplorerWorkspace(scope: string) {
  if (!desktop) return;
  const data = useExplorerWorkspace.getState().entries[scope];
  await writes.run(scope, () => command('set_explorer_workspace', { scope, value: data }));
}
export async function loadExplorerWorkspace(scope: string) {
  if (!desktop) return;
  const before = useExplorerWorkspace.getState().entries[scope];
  const data = await command<ExplorerSession | null>('get_preference', {
    key: `explorer_workspace:${scope}`,
  });
  if (
    data &&
    explorerViews.includes(data.view) &&
    Array.isArray(data.imported) &&
    Array.isArray(data.destinations) &&
    before === useExplorerWorkspace.getState().entries[scope]
  )
    useExplorerWorkspace.getState().update(scope, {
      ...newExplorerSession(),
      ...data,
      notifications: { ...newExplorerSession().notifications, ...data.notifications },
    });
}
export function exportCsv(name: string, content: string) {
  const url = URL.createObjectURL(
    new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** The full observation stream is requested for an explicit export. */
export const explorerHistory = (commanderId: string | undefined) =>
  command<Observation[]>('explorer_history', { commander: commanderId });

export async function explorerHistoryPage(
  commander: string | undefined,
  filter: import('./generated/ExplorerHistoryFilter').ExplorerHistoryFilter,
) {
  const result = await command<import('./generated/ExplorerHistoryPage').ExplorerHistoryPage>(
    'explorer_history_page',
    { commander, filter },
  );
  if (
    !Array.isArray(result?.rows) ||
    result.rows.length > 30 ||
    !Array.isArray(result.categories) ||
    !Number.isSafeInteger(result.total) ||
    result.total < 0 ||
    !Number.isSafeInteger(result.page) ||
    result.page < 0
  ) {
    throw new Error('Invalid Explorer history response');
  }
  return result;
}
