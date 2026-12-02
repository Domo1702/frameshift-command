import { beforeEach, describe, expect, it, vi } from 'vitest';
import { powerIntelligenceDefaults } from './powerplay-intelligence';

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
