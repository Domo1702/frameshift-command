import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { powerIntelligenceDefaults, vaultSearch } from './powerplay-intelligence';
import type { Commander } from './types';

// One mock function shared by every fresh copy of the module (each test reloads it: the preferences load once per
// app session).
const mocked = vi.hoisted(() => vi.fn<(name: string, args?: Record<string, unknown>) => unknown>());
vi.mock('./bridge', () => ({ command: mocked, desktop: true }));
const fresh = () => import('./use-powerplay-intelligence');
const saves = () => mocked.mock.calls.filter(([name]) => name === 'set_preference');
beforeEach(() => {
  vi.resetModules();
  mocked.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Powerplay intelligence preferences', () => {
  it('loads once, keeping only valid values', async () => {
    const m = await fresh();
    mocked.mockResolvedValueOnce({
      radius: 333,
      community: 'yes',
      preferredPower: 'Aisling Duval',
    });
    const first = m.loadPowerIntelligencePrefs(),
      second = m.loadPowerIntelligencePrefs();
    await Promise.all([first, second]);
    await m.loadPowerIntelligencePrefs();
    expect(mocked).toHaveBeenCalledTimes(1);
    expect(mocked).toHaveBeenCalledWith('get_preference', { key: 'powerplay_intelligence' });
    expect(m.usePowerIntelligencePrefs.getState()).toMatchObject({
      loaded: true,
      prefs: {
        ...powerIntelligenceDefaults,
        radius: 100,
        community: false,
        preferredPower: 'Aisling Duval',
      },
    });
  });
  it('reports a failed load and tries again next time', async () => {
    const m = await fresh();
    mocked.mockRejectedValueOnce('database locked').mockResolvedValueOnce(null);
    await m.loadPowerIntelligencePrefs();
    expect(m.usePowerIntelligencePrefs.getState()).toMatchObject({
      loaded: false,
      error: 'database locked',
    });
    await m.loadPowerIntelligencePrefs();
    expect(m.usePowerIntelligencePrefs.getState()).toMatchObject({ loaded: true, error: '' });
  });
  it('shows a change at once and saves each change in order', async () => {
    const m = await fresh();
    let finish!: () => void;
    mocked
      .mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)))
      .mockResolvedValue(undefined);
    const first = m.savePowerIntelligencePrefs({ community: true });
    const second = m.savePowerIntelligencePrefs({ radius: 500 });
    expect(m.usePowerIntelligencePrefs.getState().prefs).toMatchObject({
      community: true,
      radius: 500,
    });
    await vi.waitFor(() => expect(saves()).toHaveLength(1));
    finish();
    await Promise.all([first, second]);
    expect(saves().map(([, args]) => args?.value)).toEqual([
      { ...powerIntelligenceDefaults, community: true },
      { ...powerIntelligenceDefaults, community: true, radius: 500 },
    ]);
  });
  it('reports a failed save to the page and to the caller', async () => {
    const m = await fresh();
    mocked.mockRejectedValueOnce('read-only database');
    await expect(m.savePowerIntelligencePrefs({ automatic: false })).rejects.toBe(
      'read-only database',
    );
    expect(m.usePowerIntelligencePrefs.getState().error).toBe(
      'Settings were not saved: read-only database',
    );
  });
});

describe('Powerplay intelligence refresh', () => {
  // WHY: the hook reads only the commander's id and current system.
  const commander = { id: 'QA', system: { StarSystem: 'Cubeo' } } as Commander;
  const queries = () =>
    mocked.mock.calls.filter(([name]) => name === 'query_powerplay_intelligence');
  it('asks again once a paused refresh may run, at the time the backend sent', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
    vi.setSystemTime(new Date('2026-12-09T09:59:00Z'));
    const m = await fresh();
    // The module copy the hook was loaded with, so that the hook recognises the error.
    const { CommandError } = await import('./command-error');
    const until = '2026-12-09T10:00:00+00:00';
    const paused = new CommandError('throttled', `EliteHub refresh paused until ${until}`, {
      messageKey: 'errors:elitehub.paused',
      arguments: { until },
    });
    mocked.mockImplementation((name) =>
      name === 'get_preference' ? Promise.resolve({ community: true }) : Promise.reject(paused),
    );
    const search = vaultSearch('Cubeo');
    const { result } = renderHook(() => m.usePowerplayIntelligence(commander, false, search));
    await vi.waitFor(() => expect(result.current.error).toBe(paused.message));
    expect(queries()).toHaveLength(1);
    mocked.mockImplementation(() =>
      Promise.resolve({
        classification: 'COMMUNITY_REPORTED',
        rows: [],
        note: { code: 'providerPaging' },
      }),
    );
    await act(() => vi.advanceTimersByTimeAsync(55_000));
    expect(queries()).toHaveLength(1);
    await act(() => vi.advanceTimersByTimeAsync(6_000));
    expect(queries()).toHaveLength(2);
    expect(result.current.error).toBe('');
    expect(result.current.report?.note).toEqual({ code: 'providerPaging' });
  });
  it('does not schedule a retry for a failure that is not a pause', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
    mocked.mockImplementation((name) =>
      name === 'get_preference'
        ? Promise.resolve({ community: true })
        : Promise.reject(new Error('EliteHub refresh paused until 2026-12-09T10:00:00+00:00')),
    );
    const m = await fresh();
    const search = vaultSearch('Cubeo');
    const { result } = renderHook(() => m.usePowerplayIntelligence(commander, false, search));
    await vi.waitFor(() => expect(result.current.error).toContain('paused'));
    await act(() => vi.advanceTimersByTimeAsync(120_000));
    expect(queries()).toHaveLength(1);
  });
});
