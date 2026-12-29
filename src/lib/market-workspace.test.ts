import { beforeEach, describe, expect, it, vi } from 'vitest';
import { command } from './bridge';
import { openCommodities, useMarkets, type Workspace } from './market-workspace';
import { useApp } from './store';
import type { Snapshot } from './types';

vi.mock('./bridge', () => ({ command: vi.fn(), desktop: true }));
const mocked = vi.mocked(command);
// Each test uses its own scope: the save queue is kept per scope for the whole module.
let n = 0;
const nextScope = () => `market-workspace:live:QA${++n}`;
const entry = (scope: string) => useMarkets.getState().entries[scope];
/** Lets queued saves run, so a test can check that none happened. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const saved = (call: number) => mocked.mock.calls[call][1]?.value as Workspace;
beforeEach(() => {
  mocked.mockReset();
  useMarkets.setState({ entries: {}, request: undefined });
});

describe('loading the trading workspace', () => {
  it('keeps at most 30 alerts and 20 routes and only known commodity kinds', async () => {
    const scope = nextScope();
    mocked.mockResolvedValueOnce({
      alerts: Array.from({ length: 40 }, (_, i) => ({ id: String(i) })),
      routes: Array.from({ length: 25 }, (_, i) => ({ id: String(i) })),
      quantity: 64,
      commodityKind: 'Invented',
    });
    await useMarkets.getState().load(scope);
    expect(mocked).toHaveBeenCalledWith('get_preference', { key: scope });
    const { ready, value } = entry(scope);
    expect(ready).toBe(true);
    expect(value.alerts).toHaveLength(30);
    expect(value.routes).toHaveLength(20);
    expect(value.quantity).toBe(64);
    expect(value.commodityKind).toBe('All');
  });
  it('keeps market history preferences when saving an unrelated quantity', async () => {
    const scope = nextScope();
    mocked.mockResolvedValueOnce({ intelligence: { history: true, days: 90 } });
    await useMarkets.getState().load(scope);
    useMarkets.getState().save(scope, { quantity: 20 });
    await settle();
    expect(saved(1).intelligence).toMatchObject({ history: true, days: 90 });
  });
  it('reads a scope once', async () => {
    const scope = nextScope();
    mocked.mockResolvedValue({ commodityKind: 'Rare' });
    await useMarkets.getState().load(scope);
    await useMarkets.getState().load(scope);
    expect(mocked).toHaveBeenCalledTimes(1);
    expect(entry(scope).value.commodityKind).toBe('Rare');
  });
});

describe('saving the trading workspace', () => {
  async function loaded(stored: Partial<Workspace> | null = null) {
    const scope = nextScope();
    mocked.mockResolvedValueOnce(stored);
    await useMarkets.getState().load(scope);
    mocked.mockReset();
    return scope;
  }
  it('ignores a change before the workspace has loaded', async () => {
    const scope = nextScope();
    useMarkets.getState().save(scope, { quantity: 10 });
    await settle();
    expect(mocked).not.toHaveBeenCalled();
    expect(entry(scope)).toBeUndefined();
  });
  it('shows a change at once and saves it with the rest of the workspace, in order', async () => {
    const scope = await loaded({ quantity: 64 });
    mocked.mockResolvedValue(undefined);
    useMarkets.getState().save(scope, { commodityKind: 'Rare' });
    useMarkets.getState().save(scope, { quantity: 8 });
    expect(entry(scope).value).toMatchObject({ commodityKind: 'Rare', quantity: 8 });
    await vi.waitFor(() => expect(mocked).toHaveBeenCalledTimes(2));
    expect(saved(0)).toMatchObject({ commodityKind: 'Rare', quantity: 64 });
    expect(saved(1)).toMatchObject({ commodityKind: 'Rare', quantity: 8 });
  });
  it('reports a failed save and still saves the next change', async () => {
    const scope = await loaded();
    mocked.mockRejectedValueOnce('disk full').mockResolvedValueOnce(undefined);
    useMarkets.getState().save(scope, { quantity: 1 });
    await vi.waitFor(() => expect(entry(scope).error).toBe('disk full'));
    useMarkets.getState().save(scope, { quantity: 2 });
    await vi.waitFor(() => expect(mocked).toHaveBeenCalledTimes(2));
    expect(saved(1).quantity).toBe(2);
    expect(entry(scope).error).toBeUndefined();
  });
  it('never saves over a stored workspace that could not be read', async () => {
    const scope = nextScope();
    mocked.mockRejectedValueOnce('database locked');
    await useMarkets.getState().load(scope);
    expect(entry(scope)).toMatchObject({ ready: true, error: 'database locked' });
    useMarkets.getState().save(scope, { quantity: 5 });
    await settle();
    expect(mocked).toHaveBeenCalledTimes(1);
  });
});

describe('opening Commodities from another screen', () => {
  it('asks for the tab and commodity on behalf of the selected commander', () => {
    useApp.setState({
      selected: 'B',
      snapshot: { state: { active: 'A' } } as Snapshot,
    });
    openCommodities('Buy', 'Gold', 'Sol', 'Abraham Lincoln');
    expect(useMarkets.getState().request).toMatchObject({
      owner: 'B',
      tab: 'Buy',
      commodity: 'Gold',
      system: 'Sol',
      station: 'Abraham Lincoln',
    });
    expect(useApp.getState().page).toBe('Commodities');
    useApp.setState({ selected: null });
    openCommodities();
    expect(useMarkets.getState().request).toMatchObject({ owner: 'A', tab: 'Sell' });
  });
});
