import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { listen } from '@tauri-apps/api/event';
import { command } from './bridge';
import {
  saveSurfaceSettings,
  surfacePreference,
  surfaceWindow,
  trackExobiology,
  trackSurface,
  useSurfaceState,
  type SurfaceState,
} from './surface-client';
import type { SurfaceTarget } from './surface-navigation';
import { useApp } from './store';
import type { Snapshot } from './types';

// `desktop` is read on each call, so one file can cover the desktop app and the browser preview.
const bridge = vi.hoisted(() => ({ desktop: true }));
vi.mock('./bridge', () => ({
  command: vi.fn(),
  get desktop() {
    return bridge.desktop;
  },
}));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn() }));
const mocked = vi.mocked(command);
const listened = vi.mocked(listen);
const target: SurfaceTarget = {
  id: 't1',
  materialId: 'polonium',
  systemName: ' Sol ',
  bodyName: 'Mercury',
  latitude: 10,
  longitude: 20,
  siteName: 'Crater',
};
const state = (commanderId: string, extra: Partial<SurfaceState> = {}) =>
  ({
    snapshot: null,
    commanderId,
    target,
    settings: { arrival: 5000, compact: true },
    ...extra,
  }) as SurfaceState;
const calls = (name: string) => mocked.mock.calls.filter(([n]) => n === name);
beforeEach(() => {
  mocked.mockReset();
  listened.mockReset();
  bridge.desktop = true;
});
afterEach(cleanup);

describe('the surface tracker state on the desktop', () => {
  it('cleans the backend state: a valid target, settings in range', async () => {
    listened.mockResolvedValue(() => {});
    mocked.mockResolvedValue(state('A'));
    const { result } = renderHook(() => useSurfaceState());
    await waitFor(() => expect(result.current.commanderId).toBe('A'));
    expect(result.current.target?.systemName).toBe('Sol');
    expect(result.current.settings).toEqual({
      arrival: 100,
      compact: true,
      alwaysOnTop: false,
      restore: false,
    });
  });
  it('drops an invalid target and keeps an event over an older read', async () => {
    listened.mockReturnValue(new Promise(() => {}));
    let finish!: (s: SurfaceState) => void;
    mocked.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useSurfaceState());
    await waitFor(() => expect(listened).toHaveBeenCalled());
    const deliver = listened.mock.calls[0][1] as (e: { payload: SurfaceState }) => void;
    act(() => deliver({ payload: state('New', { target: { ...target, latitude: 200 } }) }));
    expect(result.current.commanderId).toBe('New');
    expect(result.current.target).toBeNull();
    await act(async () => {
      finish(state('Old'));
      await Promise.resolve();
    });
    expect(result.current.commanderId).toBe('New');
  });
  it('sends targets, exobiology targets, settings and window actions to the backend', async () => {
    mocked.mockResolvedValue(undefined);
    await trackSurface('A', false, target);
    await trackExobiology('A', false, 'org1');
    await saveSurfaceSettings({ arrival: 200, compact: false, alwaysOnTop: true, restore: false });
    await surfaceWindow('open', 'exobiology');
    expect(mocked.mock.calls.map(([name]) => name)).toEqual([
      'set_surface_target',
      'set_exobiology_target',
      'set_surface_settings',
      'surface_window',
    ]);
  });
});

describe('the surface tracker in the browser preview', () => {
  beforeEach(() => {
    bridge.desktop = false;
    useApp.setState({
      selected: 'B',
      snapshot: {
        demo: true,
        state: { active: 'A', commanders: { A: {}, B: {} } },
      } as unknown as Snapshot,
    });
  });
  it("reads the selected commander's target, the settings and the exobiology target", async () => {
    mocked.mockImplementation((_, args) => {
      const key = String(args?.key);
      if (key === surfacePreference('B', true)) return Promise.resolve(target);
      if (key === 'exobiology_target:simulated:B') return Promise.resolve('org1');
      return Promise.resolve({ arrival: 300 });
    });
    const { result } = renderHook(() => useSurfaceState());
    await waitFor(() => expect(result.current.commanderId).toBe('B'));
    expect(result.current.target?.id).toBe('t1');
    expect(result.current.exobiologyId).toBe('org1');
    expect(result.current.settings.arrival).toBe(300);
  });
  it('saves to preferences and tells open views to reread them', async () => {
    mocked.mockResolvedValue(undefined);
    const reread = vi.fn();
    window.addEventListener('surface-state', reread);
    await trackSurface('B', true, target);
    await trackExobiology('B', true, null);
    await saveSurfaceSettings({ arrival: 200, compact: false, alwaysOnTop: false, restore: true });
    window.removeEventListener('surface-state', reread);
    expect(calls('set_preference').map(([, args]) => args?.key)).toEqual([
      'surface_target:simulated:B',
      'exobiology_target:simulated:B',
      'surface_settings',
    ]);
    expect(reread).toHaveBeenCalledTimes(3);
  });
  it('explains that the separate tracker window needs the Windows app', async () => {
    await expect(surfaceWindow('open')).rejects.toThrow(/available in the Windows app/);
    await expect(surfaceWindow('close')).resolves.toBeUndefined();
  });
});
