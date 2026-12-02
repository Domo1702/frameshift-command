import { useEffect, useEffectEvent, useLayoutEffect } from 'react';
import { create } from 'zustand';
import type { Page } from './types';

/** A request to show one tab of a page, made before or after the page mounts. */
type TabRequest = { page: Page; tab: string; serial: number; at: number };
type RoutedTabs = {
  request: TabRequest | null;
  /** The tab each mounted tabbed page is showing, by tab id. */
  visible: Partial<Record<Page, string>>;
};

/** A request this old is ignored: whoever asked has already given up (Elite Intel waits two seconds). */
export const tabRequestLifetimeMs = 2000;

/** Not persisted: a request lives only until its page applies it. */
export const useRoutedTabs = create<RoutedTabs>(() => ({ request: null, visible: {} }));

let serial = 0;
export function requestTab(page: Page, tab: string) {
  useRoutedTabs.setState({ request: { page, tab, serial: ++serial, at: Date.now() } });
}

/**
 * Lets something outside a page (Elite Intel) choose its tab, and reports which tab it shows.
 *
 * `current` is the tab id the page shows now; `apply` switches the page to a tab id it was asked for. A page that
 * loads saved state asynchronously passes `ready` only once that state is in, so the saved tab cannot overwrite
 * the requested one. Call it after the page's own effects, so a mount effect of the page cannot either.
 */
export function useRoutedTab(
  page: Page,
  current: string,
  apply: (tab: string) => void,
  ready = true,
) {
  const request = useRoutedTabs((s) => s.request);
  const take = useEffectEvent(() => {
    if (!ready || !request || request.page !== page) return;
    useRoutedTabs.setState({ request: null });
    if (Date.now() - request.at <= tabRequestLifetimeMs) apply(request.tab);
  });
  // Runs for each new request (and when the page becomes ready), not each time `apply` is a new function.
  useEffect(() => take(), [request?.serial, ready]);
  useLayoutEffect(() => {
    useRoutedTabs.setState((s) => ({ visible: { ...s.visible, [page]: current } }));
  }, [page, current]);
  useLayoutEffect(
    () => () =>
      useRoutedTabs.setState((s) => {
        const visible = { ...s.visible };
        delete visible[page];
        return { visible };
      }),
    [page],
  );
}

/** A tab's id from its on-screen name: `My Cargo` → `my-cargo`, `System & Bodies` → `system-bodies`. */
export const tabId = (label: string) =>
  label
    .trim()
    .toLowerCase()
    .replace(/\s*&\s*/g, '-')
    .replace(/\s+/g, '-');
