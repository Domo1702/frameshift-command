import { useEffect } from 'react';
import { create } from 'zustand';
import { command, desktop } from '../bridge';
import { defaults, decide, effectiveMode, preferenceKey, readConfig, type Activity, type Config } from './model';
import { applyFixture, newSimulation, type Simulation } from './simulation';
import { buildScene } from './skin';

export type NativeStatus = {
  process: string; backend: string; connection: string; gameDetected: boolean; focused: boolean;
  minimized: boolean; visible: boolean; reason: string; guiFocus: number | null; telemetryStatus: string; frameMs: number;
  fps: number; memoryMib: number; ack: string; ackMs: number | null; error: string | null;
  emergency: boolean; hotkeyReady: boolean; test: boolean;
};
const browserStatus: NativeStatus = {
  process: 'Browser preview', backend: 'Browser', connection: 'Desktop required', gameDetected: false,
  focused: false, minimized: false, visible: false, reason: 'Desktop runtime unavailable',
  guiFocus: null, telemetryStatus: 'Status unavailable', frameMs: 0, fps: 0, memoryMib: 0, ack: 'None', ackMs: null, error: null,
  emergency: false, hotkeyReady: false, test: false,
};

type State = {
  config: Config; ready: boolean; simulation: Simulation; previewMode: Activity; now: number;
  emergency: boolean; status: NativeStatus; error: string | null; busy: boolean;
  update: (change: (config: Config) => Config) => void;
  setPreview: (mode: Activity) => void;
  simulate: (input: unknown) => void;
  scenario: (run: (state: Simulation, config: Config, at: number) => Simulation) => void;
  action: (action: string) => Promise<void>;
};
let writes = Promise.resolve();
let boot: Promise<void> | undefined;
let sceneSync: (() => Promise<void>) | undefined;
export const useHud = create<State>((set, get) => ({
  config: defaults(), ready: false, simulation: newSimulation(), now: Date.now(), previewMode: 'mining',
  emergency: false, status: desktop ? { ...browserStatus, process: 'Stopped', backend: 'Pending', connection: 'Disconnected' } : browserStatus,
  error: null, busy: false,
  update(change) {
    if (!get().ready) return;
    const next = readConfig(change(get().config));
    set({ config: next, error: null });
    writes = writes.catch(() => undefined).then(() => command('set_preference', { key: preferenceKey, value: next }));
    void writes.catch(() => set({ error: 'The Tactical HUD preference could not be saved.' }));
  },
  setPreview(previewMode) { set({ previewMode }); },
  simulate(input) {
    set((state) => ({ simulation: applyFixture(state.simulation, input, state.config), now: Date.now() }));
  },
  scenario(run) {
    set((state) => {
      const now = Date.now();
      return { now, simulation: run(state.simulation, state.config, now) };
    });
  },
  async action(action) {
    const current = get();
    if (current.busy && action !== 'hide') return;
    if (action === 'hide') set({ emergency: true });
    if (action === 'resume' && !desktop) set({ emergency: false });
    if (!desktop) return;
    if (action !== 'hide') set({ busy: true, error: null });
    try {
      if (['start', 'test', 'restart'].includes(action)) {
        await writes;
        await sceneSync?.();
      }
      const status = await command<NativeStatus>('tactical_hud_action', { action });
      set({ status, emergency: status.emergency });
    } catch (error) {
      set({ error: typeof error === 'string' ? error : 'Tactical HUD runtime action failed.' });
    } finally {
      if (action !== 'hide') set({ busy: false });
    }
  },
}));

function loadPreferences() {
  return boot ??= command<unknown>('get_preference', { key: preferenceKey }).then(
    (value) => useHud.setState({ ready: true, config: readConfig(value) }),
    () => useHud.setState({ ready: true, error: 'Saved HUD settings could not be read. Defaults are in use.' }),
  );
}
function payload(state: State) {
  const { config, simulation, previewMode, now } = state;
  const testConfig = { ...config, mode: previewMode };
  return {
    enabled: config.enabled, mode: effectiveMode(config.mode, simulation.recent), visibility: config.visibility,
    monitor: config.monitor, hotkey: config.hotkey, fixtureEligible: decide(testConfig, simulation.game, false, true) === 'Eligible to render',
    fixtureReason: decide(testConfig, simulation.game, false, true),
    cards: buildScene(effectiveMode(config.mode, simulation.recent), config, simulation, now),
    fixtureCards: buildScene(previewMode, config, simulation, now, true),
  };
}
export function useTacticalHudRuntime() {
  useEffect(() => {
    void loadPreferences();
    let mounted = true;
    const clock = window.setInterval(() => {
      const state = useHud.getState();
      if (state.simulation.notices.length || (state.config.enabled && state.simulation.scanAt)) {
        useHud.setState({ now: Date.now() });
      }
    }, 500);
    if (!desktop) return () => window.clearInterval(clock);
    let accepted = '';
    let queued = Promise.resolve();
    let condition = false;
    function sync() {
      const state = useHud.getState();
      if (!state.ready || (!state.config.enabled && !condition)) return Promise.resolve();
      condition = state.config.enabled;
      queued = queued.catch(() => undefined).then(async () => {
        if (!mounted) return;
        const next = payload(useHud.getState());
        const key = JSON.stringify(next);
        if (key === accepted) return;
        const { cards, fixtureCards, ...settings } = next;
        const textures = next.enabled
          ? await (await import('./paint')).rendererArtwork(cards, fixtureCards)
          : { cards: [], fixtureCards: [] };
        if (!mounted) return;
        const response = await command<NativeStatus>('tactical_hud_sync', {
          frame: { ...settings, ...textures },
        });
        accepted = key;
        if (mounted) useHud.setState({ status: response, emergency: response.emergency });
      });
      return queued;
    }
    sceneSync = sync;
    const forget = useHud.subscribe((next, prev) => {
      if (next.config !== prev.config || next.ready !== prev.ready || next.simulation !== prev.simulation ||
          next.previewMode !== prev.previewMode || next.now !== prev.now) {
        void sync().catch(() => useHud.setState({ error: 'Tactical HUD state did not reach the desktop runtime.' }));
      }
    });
    void sync().catch(() => undefined);
    let polling = false;
    const poll = window.setInterval(async () => {
      if (polling || !useHud.getState().config.enabled) return;
      polling = true;
      try {
        const status = await command<NativeStatus>('tactical_hud_status');
        if (mounted) useHud.setState({ status, emergency: status.emergency });
      } catch {
        if (mounted) useHud.setState({ error: 'Tactical HUD status unavailable.' });
      } finally { polling = false; }
    }, 350);
    return () => {
      mounted = false;
      sceneSync = undefined;
      forget();
      window.clearInterval(clock);
      window.clearInterval(poll);
    };
  }, []);
}
