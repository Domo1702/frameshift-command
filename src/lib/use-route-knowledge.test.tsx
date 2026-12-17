import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import type { Commander, ProviderResult, Snapshot } from './types';
import type { Waypoint } from './explorer';

// One mock function shared by every fresh copy of the modules (each test reloads them).
const mocked = vi.hoisted(() => vi.fn<(name: string, args?: Record<string, unknown>) => unknown>());
vi.mock('./bridge', () => ({ command: mocked, desktop: true }));
const c = { id: 'QA:Live' } as Commander;
const route = (count: number): Waypoint[] =>
  Array.from({ length: count }, (_, i) => ({ system: `System ${i}` }));
const report: ProviderResult = {
  provider: 'EDSM',
  classification: 'COMMUNITY_REPORTED',
  source_id: 'test',
  retrieved_at: '2026-12-01T12:00:00Z',
  expires_at: '2099-01-01T00:00:00Z',
  data: { systems: [] },
};
function Wrapper({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
let on = true;
async function watching() {
  const { useApp } = await import('./store');
  useApp.setState({
    snapshot: {
      connection: { status: on ? 'Watching' : 'Stopped' },
      state: { active: c.id },
    } as unknown as Snapshot,
  });
}
/** A fresh module: its pacing clock and pause are kept between calls for the whole app session. */
async function hook(waypoints: Waypoint[], demo = false, consent = true) {
  await watching();
  const { useRouteKnowledge } = await import('./use-route-knowledge');
  return renderHook(() => useRouteKnowledge(c, waypoints, demo, consent), { wrapper: Wrapper });
}
/** The route lookups asked for (the app store also reads its settings through `command`). */
const lookups = () =>
  mocked.mock.calls
    .filter(([name]) => name === 'query_route_systems')
    .map(([, args]) => args as { systems: string[]; cacheOnly: boolean });
const sent = lookups;
/** The next route lookup fails, as when EDSM is down. */
function failNextLookup() {
  let failed = false;
  mocked.mockImplementation((name) => {
    if (name !== 'query_route_systems') return Promise.resolve(null);
    if (failed) return Promise.resolve(report);
    failed = true;
    return Promise.reject(new Error('EDSM unavailable'));
  });
}
beforeEach(() => {
  vi.resetModules();
  mocked.mockReset();
  mocked.mockImplementation((name) =>
    name === 'query_route_systems' ? Promise.resolve(report) : Promise.resolve(null),
  );
  vi.useFakeTimers({ shouldAdvanceTime: true });
  on = true;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('route knowledge lookups', () => {
  it('makes no request without consent or in the simulated replay', async () => {
    await hook(route(3), false, false);
    await hook(route(3), true, true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(lookups()).toEqual([]);
  });
  it('asks in batches of 50 names, at least 2.1 seconds apart', async () => {
    await hook(route(60));
    await vi.advanceTimersByTimeAsync(100);
    expect(sent().map((a) => a.systems.length)).toEqual([50]);
    await vi.advanceTimersByTimeAsync(1900);
    expect(lookups()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(300);
    expect(sent().map((a) => a.systems.length)).toEqual([50, 10]);
  });
  it('reads only the cache while the journal is not being watched', async () => {
    on = false;
    await hook(route(1));
    await vi.advanceTimersByTimeAsync(100);
    expect(sent()).toEqual([{ systems: ['System 0'], cacheOnly: true }]);
  });
  it('pauses live lookups for a minute after EDSM fails, until refreshed', async () => {
    failNextLookup();
    const view = await hook(route(1));
    await vi.advanceTimersByTimeAsync(100);
    expect(lookups()).toHaveLength(1);
    expect(view.result.current.get({ system: 'System 0' }).state).toBe('unavailable');
    act(() => view.result.current.refresh());
    await vi.advanceTimersByTimeAsync(2500);
    expect(lookups()).toHaveLength(2);
  });
  it('refuses a live lookup during the pause without asking EDSM', async () => {
    failNextLookup();
    await watching();
    const { useRouteKnowledge } = await import('./use-route-knowledge');
    renderHook(() => useRouteKnowledge(c, route(1), false, true), { wrapper: Wrapper });
    await vi.advanceTimersByTimeAsync(100);
    renderHook(() => useRouteKnowledge(c, [{ system: 'Other' }], false, true), {
      wrapper: Wrapper,
    });
    await vi.advanceTimersByTimeAsync(5000);
    expect(lookups()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(60000);
    renderHook(() => useRouteKnowledge(c, [{ system: 'Later' }], false, true), {
      wrapper: Wrapper,
    });
    await vi.advanceTimersByTimeAsync(3000);
    expect(lookups()).toHaveLength(2);
  });
});
