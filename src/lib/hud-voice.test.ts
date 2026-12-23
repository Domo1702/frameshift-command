import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { command } from './bridge';
import { selectHudMode, switchHud } from './hud-voice';
import { defaults, type Config, type Mode } from './tactical-hud/model';
import { isConfigurationStatus, saveHudSettings, useHud } from './tactical-hud/store';

vi.mock('./bridge', () => ({ desktop: true, command: vi.fn() }));

type Status = { emergency: boolean; visible: boolean; vr?: { visible: boolean } };
type Snapshot = {
  ready: boolean;
  config: Config;
  configuration?: Config | null;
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

it('accepts explicit configuration status and rejects missing or malformed status', () => {
  expect(isConfigurationStatus({ configuration: true })).toBe(true);
  expect(isConfigurationStatus({ configuration: false })).toBe(true);
  expect(isConfigurationStatus({})).toBe(false);
  expect(isConfigurationStatus({ configuration: 'false' })).toBe(false);
  expect(isConfigurationStatus(null)).toBe(false);
});

it('keeps preferences unreadable until retry succeeds and preserves saved profiles', async () => {
  const original = useHud.getState();
  const saved = { ...defaults(), profiles: { Named: defaults().layouts } };
  useHud.setState({ ready: true, config: defaults(), configuration: null });
  vi.mocked(command)
    .mockRejectedValueOnce(new Error('Temporary read failure'))
    .mockResolvedValueOnce(saved);
  try {
    await useHud.getState().retryPreferences();
    expect(useHud.getState().preference.phase).toBe('readFailed');
    useHud.getState().beginConfiguration();
    useHud.getState().update((config) => ({ ...config, opacity: 0.51 }));
    await expect(saveHudSettings((config) => ({ ...config, opacity: 0.51 }))).rejects.toThrow(
      'could not be read',
    );
    expect(useHud.getState().configuration).toBeNull();

    await useHud.getState().retryPreferences();
    expect(useHud.getState().preference.phase).toBe('loaded');
    expect(useHud.getState().config.profiles.Named).toEqual(saved.profiles.Named);
    expect(command).toHaveBeenCalledTimes(2);
  } finally {
    useHud.setState(original);
  }
});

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

function layoutControls(config: Config, temporaryMode: Mode | null = null) {
  const hud = store({ config });
  const read = vi.fn(() => {
    const state = hud.getState();
    const { mode } = state.configuration ?? state.config;
    return Promise.resolve({
      sessionMs: 1,
      lifecycle: 'Live' as const,
      adaptive: { requested: mode, layout: temporaryMode ?? mode, temporaryMode },
    });
  });
  const override = vi.fn((mode: Mode | null) => {
    temporaryMode = mode;
    return read();
  });
  const present = vi.fn(() => Promise.resolve({ ...hud.getState().status, test: false }));
  return { ...hud, desktop: true, read, override, present };
}

it('enables the HUD and saves the selected layout without lifting Emergency hide', async () => {
  const hud = layoutControls(defaults());
  hud.set({ status: { emergency: true, visible: true } });
  await expect(selectHudMode({ mode: 'mining', temporary: false }, hud)).resolves.toEqual({
    ok: true,
    enabled: true,
    visible: false,
    requestedMode: 'mining',
    effectiveMode: 'mining',
    temporaryMode: null,
  });
  expect(hud.getState().status.emergency).toBe(true);
  expect(hud.action).not.toHaveBeenCalled();
});

it('temporarily switches the layout and restores Automatic even when already saved', async () => {
  const hud = layoutControls({ ...defaults(), enabled: true });
  hud.set({ status: { emergency: false, visible: false, vr: { visible: true } } });
  await expect(selectHudMode({ mode: 'combat', temporary: true }, hud)).resolves.toMatchObject({
    requestedMode: 'automatic',
    effectiveMode: 'combat',
    temporaryMode: 'combat',
    visible: true,
  });
  expect(hud.save).not.toHaveBeenCalled();
  await expect(selectHudMode({ mode: 'automatic', temporary: false }, hud)).resolves.toMatchObject({
    requestedMode: 'automatic',
    temporaryMode: null,
  });
  expect(hud.override.mock.calls).toEqual([['combat'], [null]]);
  expect(hud.save).toHaveBeenCalledOnce();
});

it('refuses temporary overrides when the HUD is disabled or there is no live session', async () => {
  const hud = layoutControls(defaults());
  const selection = { mode: 'combat', temporary: true } as const;
  await expect(selectHudMode(selection, hud)).resolves.toMatchObject({ code: 'hud_disabled' });
  hud.set({ config: { ...defaults(), enabled: true } });
  hud.read.mockResolvedValueOnce({ ...(await hud.read()), sessionMs: 0 });
  await expect(selectHudMode(selection, hud)).resolves.toMatchObject({ code: 'not_ready' });
  expect(hud.save).not.toHaveBeenCalled();
  expect(hud.override).not.toHaveBeenCalled();
});

it('uses saved gameplay settings when an editor draft disables the HUD', async () => {
  const saved = { ...defaults(), enabled: true, mode: 'combat' as const };
  const hud = layoutControls(saved);
  hud.set({ config: { ...saved, enabled: false }, configuration: saved });

  await expect(selectHudMode({ mode: 'mining', temporary: true }, hud)).resolves.toMatchObject({
    ok: true,
    enabled: true,
    requestedMode: 'combat',
    effectiveMode: 'mining',
  });
  expect(hud.read).toHaveBeenCalledTimes(2);
  expect(hud.override).toHaveBeenCalledWith('mining');
});

it('does not allow a draft to enable temporary gameplay while saved settings are off', async () => {
  const saved = { ...defaults(), enabled: false, mode: 'combat' as const };
  const hud = layoutControls(saved);
  hud.set({ config: { ...saved, enabled: true }, configuration: saved });

  await expect(selectHudMode({ mode: 'mining', temporary: true }, hud)).resolves.toMatchObject({
    code: 'hud_disabled',
  });
  expect(hud.read).not.toHaveBeenCalled();
  expect(hud.override).not.toHaveBeenCalled();
});

it('reports a selected layout truthfully when no live frame or status is available', async () => {
  const hud = layoutControls({ ...defaults(), enabled: true });
  hud.present.mockResolvedValueOnce({ emergency: false, visible: true, test: true });
  await expect(selectHudMode({ mode: 'minimal', temporary: false }, hud)).resolves.toMatchObject({
    effectiveMode: 'minimal',
    visible: false,
  });
  hud.present.mockRejectedValueOnce(new Error('Status unavailable'));
  await expect(selectHudMode({ mode: 'combat', temporary: false }, hud)).resolves.toMatchObject({
    effectiveMode: 'combat',
    visible: null,
  });
});

it('waits for the renderer when a saved layout turns the HUD on', async () => {
  const hud = layoutControls({ ...defaults(), enabled: false });
  hud.present
    .mockResolvedValueOnce({ emergency: false, visible: false, test: false })
    .mockResolvedValueOnce({ emergency: false, visible: true, test: false });
  const answer = selectHudMode({ mode: 'mining', temporary: false }, hud);
  await vi.advanceTimersByTimeAsync(350);
  await expect(answer).resolves.toMatchObject({
    enabled: true,
    visible: true,
    requestedMode: 'mining',
  });
  expect(hud.present).toHaveBeenCalledTimes(2);
});

it('answers hidden once the wait passes, and does not wait when the HUD was already on', async () => {
  const off = layoutControls({ ...defaults(), enabled: false });
  await expect(selectHudMode({ mode: 'combat', temporary: false }, off, 0)).resolves.toMatchObject({
    enabled: true,
    visible: false,
  });
  expect(off.present).toHaveBeenCalledOnce();

  const disabled = layoutControls({ ...defaults(), enabled: true, mode: 'disabled' });
  const answer = selectHudMode({ mode: 'mining', temporary: false }, disabled);
  await vi.advanceTimersByTimeAsync(3500);
  await expect(answer).resolves.toMatchObject({ visible: false, requestedMode: 'mining' });
  expect(disabled.present.mock.calls.length).toBeGreaterThan(1);

  const on = layoutControls({ ...defaults(), enabled: true });
  await expect(selectHudMode({ mode: 'combat', temporary: false }, on)).resolves.toMatchObject({
    visible: false,
  });
  expect(on.present).toHaveBeenCalledOnce();
});

it('restores the HUD settings after a failed layout save', async () => {
  const original = useHud.getState();
  const config = defaults();
  useHud.setState({ ready: true, config });
  vi.mocked(command).mockRejectedValueOnce(new Error('Disk full'));
  try {
    await expect(
      saveHudSettings((state) => ({ ...state, enabled: true, mode: 'mining' }), {
        rollbackOnError: true,
      }),
    ).rejects.toThrow('could not be saved');
    expect(useHud.getState().config).toBe(config);
    expect(useHud.getState().preference.phase).toBe('failed');
    expect(useHud.getState().preference.lastError?.subsystem).toBe('preferences');
  } finally {
    useHud.setState(original);
  }
});

it('preserves the latest settings when an older preference write fails', async () => {
  const original = useHud.getState();
  useHud.setState({ ready: true, config: defaults() });
  vi.mocked(command).mockRejectedValueOnce(new Error('Disk full')).mockResolvedValueOnce(undefined);
  try {
    const first = saveHudSettings((config) => ({ ...config, enabled: true }), {
      rollbackOnError: true,
    });
    const second = saveHudSettings((config) => ({ ...config, enabled: false }));
    await expect(first).rejects.toThrow('could not be saved');
    await second;
    expect(useHud.getState().config.enabled).toBe(false);
    expect(useHud.getState().preference).toMatchObject({
      phase: 'saved',
      saved: { enabled: false },
    });
  } finally {
    useHud.setState(original);
  }
});

it('rolls back failed voice fields without replacing newer draft edits', async () => {
  const original = useHud.getState();
  const saved = { ...defaults(), enabled: true, mode: 'combat' as const };
  useHud.setState({ ready: true, config: saved, configuration: null, busy: false });
  let rejectWrite!: (error: Error) => void;
  vi.mocked(command).mockReturnValueOnce(
    new Promise((_, reject) => {
      rejectWrite = reject;
    }),
  );
  try {
    useHud.getState().beginConfiguration();
    const pending = saveHudSettings((config) => ({ ...config, mode: 'exobiology' }), {
      rollbackOnError: true,
    });
    useHud.getState().update((config) => ({ ...config, opacity: 0.51 }));
    rejectWrite(new Error('Disk full'));
    await expect(pending).rejects.toThrow('could not be saved');

    expect(useHud.getState().configuration?.mode).toBe('combat');
    expect(useHud.getState().config).toMatchObject({ mode: 'combat', opacity: 0.51 });
  } finally {
    useHud.setState(original);
  }
});

it('keeps a newer deliberate draft layout when an older voice save fails', async () => {
  const original = useHud.getState();
  const saved = { ...defaults(), enabled: true, mode: 'combat' as const };
  useHud.setState({ ready: true, config: saved, configuration: null, busy: false });
  let rejectWrite!: (error: Error) => void;
  vi.mocked(command).mockReturnValueOnce(
    new Promise((_, reject) => {
      rejectWrite = reject;
    }),
  );
  try {
    useHud.getState().beginConfiguration();
    const pending = saveHudSettings((config) => ({ ...config, mode: 'exobiology' }), {
      rollbackOnError: true,
    });
    useHud.getState().update((config) => ({ ...config, mode: 'mining' }));
    rejectWrite(new Error('Disk full'));
    await expect(pending).rejects.toThrow('could not be saved');

    expect(useHud.getState().configuration?.mode).toBe('combat');
    expect(useHud.getState().config.mode).toBe('mining');
  } finally {
    useHud.setState(original);
  }
});

it('keeps unsaved HUD editor adjustments separate from external saved HUD commands', async () => {
  const original = useHud.getState();
  useHud.setState({ ready: true, config: defaults(), configuration: null, busy: false });
  try {
    useHud.getState().beginConfiguration();
    useHud.getState().update((config) => ({ ...config, opacity: 0.4 }));
    await saveHudSettings((config) => ({ ...config, enabled: true, mode: 'combat' }));
    expect(useHud.getState().config.opacity).toBe(0.4);
    expect(useHud.getState().preference).toMatchObject({
      phase: 'saved',
      saved: { enabled: true },
    });
    expect(useHud.getState().configuration?.opacity).toBe(defaults().opacity);
    await useHud.getState().finishConfiguration(false);
    expect(useHud.getState().config).toMatchObject({
      enabled: true,
      mode: 'combat',
      opacity: defaults().opacity,
    });
    expect(useHud.getState().configuration).toBeNull();
  } finally {
    useHud.setState(original);
  }
});

it('keeps a failed configuration draft open and records a successful retry', async () => {
  const original = useHud.getState();
  const config = defaults();
  useHud.setState({ ready: true, config, configuration: null, busy: false });
  try {
    useHud.getState().beginConfiguration();
    useHud.getState().update((draft) => ({ ...draft, enabled: true }));
    vi.mocked(command)
      .mockRejectedValueOnce(new Error('Disk full'))
      .mockResolvedValueOnce(undefined);
    await useHud.getState().finishConfiguration(true);
    expect(useHud.getState().configuration).toBe(config);
    expect(useHud.getState().preference.phase).toBe('failed');
    await useHud.getState().finishConfiguration(true);
    expect(useHud.getState().configuration).toBeNull();
    expect(useHud.getState().preference).toMatchObject({
      phase: 'saved',
      saved: { enabled: true },
    });
  } finally {
    useHud.setState(original);
  }
});

it('cancels a configuration draft when its editor closes during a failed save', async () => {
  const original = useHud.getState();
  const config = { ...defaults(), mode: 'combat' as const };
  useHud.setState({
    ready: true,
    config,
    configuration: null,
    configurationEditorMounted: true,
    cancelConfigurationWhenIdle: false,
    busy: false,
  });
  let rejectWrite!: (error: Error) => void;
  vi.mocked(command).mockReturnValueOnce(
    new Promise((_, reject) => {
      rejectWrite = reject;
    }),
  );
  try {
    useHud.getState().beginConfiguration();
    useHud.getState().update((draft) => ({ ...draft, mode: 'mining' }));
    const saving = useHud.getState().finishConfiguration(true);
    useHud.getState().setConfigurationEditorMounted(false);
    await useHud.getState().finishConfiguration(false);
    expect(useHud.getState().cancelConfigurationWhenIdle).toBe(true);

    rejectWrite(new Error('Disk full'));
    await saving;

    expect(useHud.getState().configuration).toBeNull();
    expect(useHud.getState().config.mode).toBe('combat');
    expect(useHud.getState().cancelConfigurationWhenIdle).toBe(false);
    expect(useHud.getState().busy).toBe(false);
  } finally {
    useHud.setState(original);
  }
});
