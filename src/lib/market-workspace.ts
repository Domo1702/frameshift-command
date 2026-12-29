import { create } from 'zustand';
import { useEffect } from 'react';
import { command } from './bridge';
import { useApp } from './store';
import type { Commander } from './types';
import type { MarketAlert, MarketQuery, TradeRoute, TradingTab } from './markets';
import { marketScope } from './markets';
import { serialQueue } from './serial-queue';
import { isOneOf } from './closed-sets';
import { localizedErrorText, type CatalogueText } from './localized-text';
import { translator } from '../localization/i18n';

export type Workspace = {
  intelligence?: import('./market-intelligence').Preferences;
  alerts: MarketAlert[];
  routes: TradeRoute[];
  depth?: import('./market-search').Depth;
  query?: MarketQuery;
  quantity?: number;
  commodityKind?: 'All' | 'Rare' | 'Standard';
};
/** `loadFailed`: the stored workspace could not be read, so this one is never saved over it. */
type Entry = { ready: boolean; value: Workspace; error?: string; loadFailed?: boolean };
type Request = {
  serial: number;
  owner?: string;
  tab: TradingTab;
  commodity?: string;
  system?: string;
  station?: string;
};
type State = {
  revision?: number;
  historyErrors?: Record<string, boolean>;
  entries: Record<string, Entry>;
  request?: Request;
  notice?: CatalogueText;
  activeScope?: string;
  load: (scope: string) => Promise<void>;
  save: (scope: string, change: Partial<Workspace>) => void;
};
const writes = serialQueue();
export const useMarkets = create<State>((set, get) => ({
  entries: {},
  load: async (scope) => {
    if (get().entries[scope]) return;
    set((s) => ({
      entries: { ...s.entries, [scope]: { ready: false, value: { alerts: [], routes: [] } } },
    }));
    try {
      const raw = await command<Workspace | null>('get_preference', { key: scope });
      const value: Workspace = {
        intelligence: raw?.intelligence,
        depth: raw?.depth,
        alerts: Array.isArray(raw?.alerts) ? raw.alerts.slice(0, 30) : [],
        routes: Array.isArray(raw?.routes) ? raw.routes.slice(0, 20) : [],
        query: raw?.query,
        quantity: raw?.quantity,
        commodityKind: isOneOf(['All', 'Rare', 'Standard'], raw?.commodityKind)
          ? raw.commodityKind
          : 'All',
      };
      set((s) => ({ entries: { ...s.entries, [scope]: { ready: true, value } } }));
    } catch (e) {
      set((s) => ({
        entries: {
          ...s.entries,
          [scope]: {
            ready: true,
            value: { alerts: [], routes: [] },
            error: localizedErrorText(translator.engine, e),
            loadFailed: true,
          },
        },
      }));
    }
  },
  save: (scope, change) => {
    const old = get().entries[scope];
    // A workspace that failed to load is shown empty but never saved: that would replace the stored one.
    if (!old?.ready || old.loadFailed) return;
    const value = { ...old.value, ...change };
    set((s) => ({ entries: { ...s.entries, [scope]: { ready: true, value } } }));
    void writes
      .run(scope, () => command('set_preference', { key: scope, value }))
      .catch((e) =>
        set((s) => ({
          entries: {
            ...s.entries,
            [scope]: { ...s.entries[scope], error: localizedErrorText(translator.engine, e) },
          },
        })),
      );
  },
}));
export function useMarketWorkspace(c: Commander | undefined, demo: boolean) {
  const scope = marketScope(c, demo);
  const entry = useMarkets((s) => s.entries[scope]);
  useEffect(() => {
    void useMarkets.getState().load(scope);
  }, [scope]);
  return {
    scope,
    ready: entry?.ready ?? false,
    value: entry?.value ?? { alerts: [], routes: [] },
    error: entry?.error,
    save: (v: Partial<Workspace>) => useMarkets.getState().save(scope, v),
  };
}
export function openCommodities(
  tab: TradingTab = 'Sell',
  commodity?: string,
  system?: string,
  station?: string,
) {
  const state = useApp.getState();
  const owner = state.selected ?? state.snapshot?.state.active ?? undefined;
  useMarkets.setState({ request: { serial: Date.now(), owner, tab, commodity, system, station } });
  useApp.getState().setPage('Commodities');
}
