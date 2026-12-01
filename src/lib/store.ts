import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { settingsStorage } from './settings-storage';
import type { Snapshot, Page } from './types';
import type { MaterialCategory } from './replenishment';
import type { SystemNotification } from './arrival-alerts';
import { normalizeSearchRadius, type SearchRadius } from './search-preferences';
export const widgetIds = [
  'banner',
  'candidates',
  'opportunities',
  'system',
  'commander',
  'hge',
  'mining',
  'materials',
  'engineers',
  'traders',
  'missions',
  'ai',
  'outlook',
  'station',
] as const;
export type WidgetId = (typeof widgetIds)[number];
export function normalizeDiscoveriesHeight(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.round(Math.max(300, Math.min(2800, value)))
    : null;
}
type Layout = {
  order: WidgetId[];
  hidden: WidgetId[];
  sizes: Partial<Record<WidgetId, 'normal' | 'wide' | 'tall'>>;
};
const legacyDefaultLayout = (): Layout => ({
  order: [
    'system',
    'missions',
    'materials',
    'engineers',
    'traders',
    'ai',
    'outlook',
    'commander',
    'hge',
    'mining',
  ],
  hidden: ['commander', 'hge', 'mining'],
  sizes: {},
});
// Upgrade existing and saved dashboards once, preserving other panel preferences.
export function migrateDashboardLayout(value: unknown): Layout {
  if (!value || typeof value !== 'object') return legacyDefaultLayout();
  const old = value as Partial<Layout>;
  const valid = (id: unknown): id is WidgetId => widgetIds.includes(id as WidgetId);
  const order: WidgetId[] = [
    ...new Set((Array.isArray(old.order) ? old.order : []).filter(valid)),
  ].filter((id) => id !== 'missions');
  for (const id of legacyDefaultLayout().order) {
    if (id !== 'missions' && !order.includes(id)) order.push(id);
  }
  order.splice(order.indexOf('system') + 1, 0, 'missions');
  const hidden = [...new Set((Array.isArray(old.hidden) ? old.hidden : []).filter(valid))].filter(
    (id) => id !== 'missions',
  );
  const sizes: Layout['sizes'] = {};
  for (const id of widgetIds) {
    const size = old.sizes?.[id];
    if (size === 'normal' || size === 'wide' || size === 'tall') sizes[id] = size;
  }
  return { order, hidden, sizes };
}
const referenceLayout = (): Layout => ({
  order: [
    'banner',
    'system',
    'candidates',
    'opportunities',
    'missions',
    'materials',
    'engineers',
    'traders',
    'ai',
    'outlook',
    'commander',
    'hge',
    'mining',
  ],
  hidden: ['traders', 'ai', 'outlook', 'commander', 'hge', 'mining'],
  sizes: {},
});
// Split the old system panel in place. Keep optional widgets, hidden choices,
// custom order, sizes and saved layouts; version 4 layouts are idempotent.
export function migrateRedesignedDashboardLayout(value: unknown): Layout {
  if (!value || typeof value !== 'object') return referenceLayout();
  const old = value as Partial<Layout>;
  const valid = (id: unknown): id is WidgetId => widgetIds.includes(id as WidgetId);
  const order = [...new Set((Array.isArray(old.order) ? old.order : []).filter(valid))];
  if (!order.includes('system')) order.unshift('system');
  const added: WidgetId[] = [];
  if (!order.includes('banner')) {
    order.splice(order.indexOf('system'), 0, 'banner');
    added.push('banner');
  }
  if (!order.includes('candidates')) {
    order.splice(order.indexOf('system') + 1, 0, 'candidates');
    added.push('candidates');
  }
  if (!order.includes('opportunities')) {
    order.splice(order.indexOf('candidates') + 1, 0, 'opportunities');
    added.push('opportunities');
  }
  for (const id of referenceLayout().order) if (!order.includes(id)) order.push(id);
  const hidden = [...new Set((Array.isArray(old.hidden) ? old.hidden : []).filter(valid))];
  if (hidden.includes('system')) for (const id of added) if (!hidden.includes(id)) hidden.push(id);
  const sizes: Layout['sizes'] = {};
  for (const id of widgetIds) {
    const size = old.sizes?.[id];
    if (size === 'normal' || size === 'wide' || size === 'tall') sizes[id] = size;
  }
  return { order, hidden, sizes };
}
export const consoleWidgetIds = ['banner', 'system', 'station', 'ai'] as const;
const defaultLayout = (): Layout => ({ order: [...consoleWidgetIds], hidden: [], sizes: {} });
export function migrateConsoleDashboardLayout(value: unknown): Layout {
  const previous = (value && typeof value === 'object' ? value : {}) as Partial<Layout>;
  const sizes: Layout['sizes'] = {};
  for (const id of consoleWidgetIds) {
    const size = previous.sizes?.[id];
    if (size === 'normal' || size === 'wide' || size === 'tall') sizes[id] = size;
  }
  return { ...defaultLayout(), sizes };
}
type Store = {
  discoveryRequest?: {
    scope?: string;
    body?: string;
    prospect?: boolean;
    serial: number;
    page: 'HGE Finder' | 'Mining';
    system: string;
    material?: string;
    confirmed: boolean;
  };
  previousDashboardLayout: unknown;
  previousSavedDashboardLayout: unknown;
  savedConsolePreferences: {
    density: 'compact' | 'comfortable';
    showUnavailableServices: boolean;
    discoveriesHeight?: number | null;
  } | null;
  consoleDensity: 'compact' | 'comfortable';
  discoveriesHeight: number | null;
  setDiscoveriesHeight: (height: number | null) => void;
  showUnavailableServices: boolean;
  setConsoleDensity: (density: 'compact' | 'comfortable') => void;
  setShowUnavailableServices: (show: boolean) => void;
  hgeMaterial?: string;
  arrivalAlerts: boolean;
  arrivalPopupActive: boolean;
  systemNotifications: SystemNotification[];
  setArrivalAlerts: (enabled: boolean) => void;
  searchRadii: { hge: SearchRadius; mining: SearchRadius };
  setSearchRadius: (kind: 'hge' | 'mining', radius: number) => void;
  materialsWidget: { category: MaterialCategory; percent: number; lowOnly: boolean };
  setMaterialsWidget: (changes: Partial<Store['materialsWidget']>) => void;
  page: Page;
  builderTab: string;
  builderHull: string;
  setBuilderTab: (tab: string) => void;
  openBuildPlanner: (hull?: string) => void;
  snapshot: Snapshot | null;
  selected: string | null;
  error: string | null;
  compact: boolean;
  textSize: 'standard' | 'large' | 'extra-large';
  navigation: 'auto' | 'expanded' | 'rail';
  layout: Layout;
  savedLayout: Layout | null;
  favorites: string[];
  favoriteSystems: string[];
  toggleFavoriteSystem: (name: string) => void;
  favoriteStations: string[];
  toggleFavoriteStation: (name: string) => void;
  setPage: (page: Page) => void;
  setSnapshot: (s: Snapshot) => void;
  select: (id: string | null) => void;
  setError: (error: string | null) => void;
  setCompact: (v: boolean) => void;
  setTextSize: (v: Store['textSize']) => void;
  setNavigation: (v: Store['navigation']) => void;
  move: (id: WidgetId, direction: number) => void;
  hide: (id: WidgetId) => void;
  resize: (id: WidgetId) => void;
  resetLayout: () => void;
  saveLayout: () => void;
  restoreLayout: () => void;
  favorite: (name: string) => void;
};
export const useApp = create<Store>()(
  persist(
    (set) => ({
      page: 'Dashboard',
      arrivalPopupActive: false,
      builderTab: 'Owned ships',
      builderHull: 'python',
      setBuilderTab: (builderTab) => set({ builderTab }),
      openBuildPlanner: (builderHull = 'python') =>
        set({ page: 'Ships & Builds', builderTab: 'Build planner', builderHull }),
      snapshot: null,
      selected: null,
      error: null,
      compact: false,
      textSize: 'large',
      navigation: 'auto',
      layout: defaultLayout(),
      previousDashboardLayout: null,
      previousSavedDashboardLayout: null,
      savedConsolePreferences: null,
      consoleDensity: 'compact',
      discoveriesHeight: null,
      setDiscoveriesHeight: (height) =>
        set({ discoveriesHeight: normalizeDiscoveriesHeight(height) }),
      showUnavailableServices: false,
      setConsoleDensity: (consoleDensity) => set({ consoleDensity }),
      setShowUnavailableServices: (showUnavailableServices) => set({ showUnavailableServices }),
      savedLayout: null,
      favorites: [],
      favoriteSystems: [],
      favoriteStations: [],
      toggleFavoriteStation: (name) =>
        set((s) => ({
          favoriteStations: s.favoriteStations.includes(name)
            ? s.favoriteStations.filter((v) => v !== name)
            : [...s.favoriteStations, name],
        })),
      toggleFavoriteSystem: (name) =>
        set((s) => ({
          favoriteSystems: s.favoriteSystems.includes(name)
            ? s.favoriteSystems.filter((v) => v !== name)
            : [...s.favoriteSystems, name],
        })),
      materialsWidget: { category: 'Raw', percent: 25, lowOnly: true },
      searchRadii: { hge: 100, mining: 100 },
      arrivalAlerts: true,
      systemNotifications: [],
      setArrivalAlerts: (arrivalAlerts) => set({ arrivalAlerts }),
      setSearchRadius: (kind, radius) =>
        set((s) => ({ searchRadii: { ...s.searchRadii, [kind]: normalizeSearchRadius(radius) } })),
      setMaterialsWidget: (changes) =>
        set((s) => ({
          materialsWidget: {
            ...s.materialsWidget,
            ...changes,
            percent:
              changes.percent == null || !Number.isFinite(changes.percent)
                ? s.materialsWidget.percent
                : Math.max(1, Math.min(100, Math.round(changes.percent))),
          },
        })),
      setPage: (page) => set({ page }),
      setSnapshot: (snapshot) => set({ snapshot }),
      select: (selected) => set({ selected }),
      setError: (error) => set({ error }),
      setCompact: (compact) => set({ compact }),
      setTextSize: (textSize) => set({ textSize }),
      setNavigation: (navigation) => set({ navigation }),
      move: (id, direction) =>
        set((s) => {
          const order = [...s.layout.order];
          const i = order.indexOf(id),
            j = Math.max(0, Math.min(order.length - 1, i + direction));
          [order[i], order[j]] = [order[j], order[i]];
          return { layout: { ...s.layout, order } };
        }),
      hide: (id) =>
        set((s) => ({
          layout: {
            ...s.layout,
            hidden: s.layout.hidden.includes(id)
              ? s.layout.hidden.filter((x) => x !== id)
              : [...s.layout.hidden, id],
          },
        })),
      resize: (id) =>
        set((s) => ({
          layout: {
            ...s.layout,
            sizes: {
              ...s.layout.sizes,
              [id]:
                s.layout.sizes[id] === 'wide'
                  ? 'tall'
                  : s.layout.sizes[id] === 'tall'
                    ? 'normal'
                    : 'wide',
            },
          },
        })),
      resetLayout: () =>
        set({
          layout: defaultLayout(),
          consoleDensity: 'compact',
          showUnavailableServices: false,
          discoveriesHeight: null,
        }),
      saveLayout: () =>
        set((s) => ({
          savedLayout: structuredClone(s.layout),
          savedConsolePreferences: {
            density: s.consoleDensity,
            showUnavailableServices: s.showUnavailableServices,
            discoveriesHeight: s.discoveriesHeight,
          },
        })),
      restoreLayout: () =>
        set((s) => ({
          layout: s.savedLayout
            ? migrateConsoleDashboardLayout(structuredClone(s.savedLayout))
            : defaultLayout(),
          ...(s.savedConsolePreferences
            ? {
                consoleDensity: s.savedConsolePreferences.density,
                showUnavailableServices: s.savedConsolePreferences.showUnavailableServices,
                discoveriesHeight: normalizeDiscoveriesHeight(
                  s.savedConsolePreferences.discoveriesHeight,
                ),
              }
            : {}),
        })),
      favorite: (name) =>
        set((s) => ({
          favorites: s.favorites.includes(name)
            ? s.favorites.filter((x) => x !== name)
            : [...s.favorites, name],
        })),
    }),
    {
      name: 'frameshift-ui-v1',
      storage: createJSONStorage(() => settingsStorage),
      version: 5,
      migrate: (persisted, version) => {
        const previous = persisted as Partial<Store>;
        return {
          compact: previous.compact ?? false,
          textSize: previous.textSize ?? 'large',
          navigation: previous.navigation ?? 'auto',
          favorites: previous.favorites ?? [],
          favoriteSystems: previous.favoriteSystems ?? [],
          favoriteStations: previous.favoriteStations ?? [],
          selected: previous.selected ?? null,
          previousDashboardLayout: previous.previousDashboardLayout ?? previous.layout ?? null,
          previousSavedDashboardLayout:
            previous.previousSavedDashboardLayout ?? previous.savedLayout ?? null,
          savedConsolePreferences: previous.savedConsolePreferences ?? null,
          consoleDensity: previous.consoleDensity ?? 'compact',
          discoveriesHeight: normalizeDiscoveriesHeight(previous.discoveriesHeight),
          showUnavailableServices: previous.showUnavailableServices ?? false,
          arrivalAlerts: previous.arrivalAlerts ?? true,
          materialsWidget: previous.materialsWidget ?? {
            category: 'Raw',
            percent: 25,
            lowOnly: true,
          },
          searchRadii: {
            hge: normalizeSearchRadius(previous.searchRadii?.hge),
            mining: normalizeSearchRadius(previous.searchRadii?.mining),
          },
          layout: migrateConsoleDashboardLayout(
            migrateRedesignedDashboardLayout(
              version < 2
                ? legacyDefaultLayout()
                : version < 3
                  ? migrateDashboardLayout(previous.layout)
                  : previous.layout,
            ),
          ),
          savedLayout:
            version < 3
              ? previous.savedLayout || previous.layout
                ? migrateConsoleDashboardLayout(
                    migrateRedesignedDashboardLayout(
                      migrateDashboardLayout(previous.savedLayout ?? previous.layout),
                    ),
                  )
                : null
              : previous.savedLayout
                ? migrateConsoleDashboardLayout(
                    migrateRedesignedDashboardLayout(previous.savedLayout),
                  )
                : null,
        };
      },
      partialize: (s) => ({
        compact: s.compact,
        textSize: s.textSize,
        navigation: s.navigation,
        layout: s.layout,
        savedLayout: s.savedLayout,
        favorites: s.favorites,
        favoriteSystems: s.favoriteSystems,
        favoriteStations: s.favoriteStations,
        selected: s.selected,
        materialsWidget: s.materialsWidget,
        searchRadii: s.searchRadii,
        arrivalAlerts: s.arrivalAlerts,
        previousDashboardLayout: s.previousDashboardLayout,
        previousSavedDashboardLayout: s.previousSavedDashboardLayout,
        savedConsolePreferences: s.savedConsolePreferences,
        consoleDensity: s.consoleDensity,
        discoveriesHeight: s.discoveriesHeight,
        showUnavailableServices: s.showUnavailableServices,
      }),
    },
  ),
);
