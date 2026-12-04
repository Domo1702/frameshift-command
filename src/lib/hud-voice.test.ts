import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { switchHud } from './hud-voice';
import { defaults, type Config } from './tactical-hud/model';

vi.mock('./bridge', () => ({ desktop: true, command: vi.fn() }));

type Status = { emergency: boolean; visible: boolean; vr?: { visible: boolean } };
type Snapshot = {
  ready: boolean;
  config: Config;
  status: Status;
  action: (action: 'resume') => Promise<boolean>;
};

/** A HUD store whose runtime clears Emergency hide on a resume, and a save that updates its settings. */
function store(start: Partial<Snapshot> = {}) {
  const listeners = new Set<(state: Snapshot) => void>();
  const action = vi.fn((): Promise<boolean> => {
    set({ status: { ...state.status, emergency: false } });
    return Promise.resolve(true);
  });
  let state: Snapshot = {
    ready: true,
    config: { ...defaults(), enabled: false },
    status: { emergency: false, visible: false },
    action,
    ...start,
  };
  function set(patch: Partial<Snapshot>) {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener(state));
  }
  const save = vi.fn((change: (config: Config) => Config) => {
    set({ config: change(state.config) });
    return Promise.resolve();
  });
  return {
    action,
    save,
    set,
    getState: () => state,
    subscribe: (listener: (state: Snapshot) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    listeners,
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('turns the HUD off through the Enable Tactical HUD setting', async () => {
  const hud = store({ config: { ...defaults(), enabled: true } });
  await expect(switchHud('hide', hud, hud.save, true)).resolves.toEqual({
    ok: true,
    enabled: false,
    visible: false,
  });
  expect(hud.getState().config.enabled).toBe(false);
  expect(hud.action).not.toHaveBeenCalled();
});

it('turns the HUD on, and reports drawing once the renderer says so', async () => {
  const hud = store();
  const answer = switchHud('show', hud, hud.save, true);
  await vi.advanceTimersByTimeAsync(700);
  hud.set({ status: { emergency: false, visible: true } });
  await expect(answer).resolves.toEqual({ ok: true, enabled: true, visible: true });
  expect(hud.getState().config.enabled).toBe(true);
  expect(hud.listeners.size).toBe(0);
});

it('counts a headset as drawing', async () => {
  const hud = store();
  const answer = switchHud('show', hud, hud.save, true);
  hud.set({ status: { emergency: false, visible: false, vr: { visible: true } } });
  await expect(answer).resolves.toMatchObject({ visible: true });
});

it('clears a leftover Emergency hide when turning the HUD on', async () => {
  const hud = store({ status: { emergency: true, visible: false } });
  const answer = switchHud('show', hud, hud.save, true, 1000);
  await vi.advanceTimersByTimeAsync(1000);
  await expect(answer).resolves.toEqual({ ok: true, enabled: true, visible: false });
  expect(hud.action).toHaveBeenCalledWith('resume');
  expect(hud.getState().status.emergency).toBe(false);
});

it('refuses as emergency_hidden, with the setting on, when the Emergency hide could not be cleared', async () => {
  const hud = store({ status: { emergency: true, visible: false } });
  hud.action.mockImplementationOnce(() => Promise.resolve(false));
  await expect(switchHud('show', hud, hud.save, true)).resolves.toMatchObject({
    ok: false,
    code: 'emergency_hidden',
  });
  expect(hud.getState().config.enabled).toBe(true);
  expect(hud.listeners.size).toBe(0);
});

it('answers with the state at answer time when the HUD is turned off meanwhile', async () => {
  const hud = store();
  const answer = switchHud('show', hud, hud.save, true);
  await switchHud('hide', hud, hud.save, true);
  hud.set({ status: { emergency: false, visible: true } });
  await expect(answer).resolves.toEqual({ ok: true, enabled: false, visible: false });
});

it('turns on but reports not drawing when the game keeps it suppressed', async () => {
  const hud = store();
  const answer = switchHud('show', hud, hud.save, true, 3000);
  await vi.advanceTimersByTimeAsync(3000);
  await expect(answer).resolves.toEqual({ ok: true, enabled: true, visible: false });
  expect(hud.listeners.size).toBe(0);
});

it('refuses while settings load or outside the desktop app, changing nothing', async () => {
  const loading = store({ ready: false });
  await expect(switchHud('show', loading, loading.save, true)).resolves.toMatchObject({
    ok: false,
    code: 'not_ready',
  });
  const browser = store();
  await expect(switchHud('hide', browser, browser.save, false)).resolves.toMatchObject({
    ok: false,
    code: 'not_ready',
  });
  expect(loading.save).not.toHaveBeenCalled();
  expect(browser.save).not.toHaveBeenCalled();
});

it('reports a HUD that could not be switched as failed', async () => {
  const hud = store();
  const failing = vi.fn(() => Promise.reject(new Error('disk full')));
  await expect(switchHud('show', hud, failing, true)).resolves.toMatchObject({
    ok: false,
    code: 'hud_failed',
  });
  expect(hud.action).not.toHaveBeenCalled();
});

it('reports the switch when only writing the setting failed', async () => {
  const hud = store({ config: { ...defaults(), enabled: true } });
  const unsaved = vi.fn((change: (config: Config) => Config) => {
    hud.set({ config: change(hud.getState().config) });
    return Promise.reject(new Error('disk full'));
  });
  await expect(switchHud('hide', hud, unsaved, true)).resolves.toEqual({
    ok: true,
    enabled: false,
    visible: false,
  });
});
