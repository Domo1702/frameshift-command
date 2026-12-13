import { useEffect } from 'react';
import { create } from 'zustand';
import { listen } from '@tauri-apps/api/event';
import { command, desktop } from '../bridge';
import {
  defaults,
  decide,
  effectiveMode,
  preferenceKey,
  readConfig,
  type Activity,
  type Config,
} from './model';
import { applyFixture, newSimulation, type Simulation } from './simulation';
import { buildScene } from './skin';
import { productionScene } from './live-scene';
import type { Production } from './production';
import { serialQueue } from '../serial-queue';
import { vrSlots, type VrStatus } from './vr';
import { localization } from '../../localization/session';
import { tCopy, type HudError } from './copy';

export type NativeStatus = {
  process: string;
  backend: string;
  connection: string;
  gameDetected: boolean;
  focused: boolean;
  minimized: boolean;
  visible: boolean;
  reason: string;
  guiFocus: number | null;
  telemetryStatus: string;
  frameMs: number;
  fps: number;
  memoryMib: number;
  ack: string;
  ackMs: number | null;
  error: string | null;
  emergency: boolean;
  hotkeyReady: boolean;
  test: boolean;
  productionRevision: number;
  vr?: VrStatus;
};
/** What the desktop renderer can be asked to do; `hide` and `resume` are the Emergency hide and its release. */
export type HudAction = 'start' | 'stop' | 'restart' | 'test' | 'hide' | 'resume';
const browserStatus: NativeStatus = {
  process: 'Browser preview',
  backend: 'Browser',
  connection: 'Desktop required',
  gameDetected: false,
  focused: false,
  minimized: false,
  visible: false,
  reason: 'Desktop runtime unavailable',
  guiFocus: null,
  telemetryStatus: 'Status unavailable',
  frameMs: 0,
  fps: 0,
  memoryMib: 0,
  ack: 'None',
  ackMs: null,
  error: null,
  emergency: false,
  hotkeyReady: false,
  test: false,
  productionRevision: 0,
};

type State = {
  config: Config;
  ready: boolean;
  simulation: Simulation;
  previewMode: Activity;
  now: number;
  production: Production | null;
  /** The renderer's last report. `status.emergency` is the one Emergency hide flag. */
  status: NativeStatus;
  error: HudError | null;
  busy: boolean;
  vrCalibration: number;
  update: (change: (config: Config) => Config) => void;
  setPreview: (mode: Activity) => void;
  simulate: (input: unknown) => void;
  scenario: (run: (state: Simulation, config: Config, at: number) => Simulation) => void;
  /**
   * Runs a renderer action. False when it did not run (another action is in progress, or the browser preview has no
   * renderer) or failed; the failure is shown on the HUD page.
   */
  action: (action: HudAction) => Promise<boolean>;
};
const writes = serialQueue();
let boot: Promise<void> | undefined;
let sceneSync: (() => Promise<void>) | undefined;
export const useHud = create<State>((set, get) => ({
  config: defaults(),
  ready: false,
  simulation: newSimulation(),
  now: Date.now(),
  previewMode: 'mining',
  production: null,
  status: desktop
    ? { ...browserStatus, process: 'Stopped', backend: 'Pending', connection: 'Disconnected' }
    : browserStatus,
  error: null,
  busy: false,
  vrCalibration: 0,
  update(change) {
    if (!get().ready) return;
    void saveHudSettings(change).catch(() => undefined);
  },
  setPreview(previewMode) {
    set({ previewMode });
  },
  simulate(input) {
    set((state) => ({
      simulation: applyFixture(state.simulation, input, state.config),
      now: Date.now(),
    }));
  },
  scenario(run) {
    set((state) => {
      const now = Date.now();
      return { now, simulation: run(state.simulation, state.config, now) };
    });
  },
  async action(action) {
    if (get().busy && action !== 'hide') return false;
    // WHY: Hide at once, before the renderer answers; the browser preview has no renderer to resume.
    if (action === 'hide') set((state) => ({ status: { ...state.status, emergency: true } }));
    if (action === 'resume' && !desktop)
      set((state) => ({ status: { ...state.status, emergency: false } }));
    if (!desktop) return action === 'hide' || action === 'resume';
    if (action !== 'hide') set({ busy: true, error: null });
    try {
      if (['start', 'test', 'restart'].includes(action)) {
        // Start from the settings just chosen: wait for any queued settings save first. A failed save has
        // already shown its own error and does not block starting the HUD.
        await writes.run('config', () => Promise.resolve());
        await sceneSync?.();
      }
      set({ status: await command<NativeStatus>('tactical_hud_action', { action }) });
      return true;
    } catch (error) {
      set({ error: typeof error === 'string' ? { reported: error } : { key: 'actionFailed' } });
      return false;
    } finally {
      if (action !== 'hide') set({ busy: false });
    }
  },
}));

export async function saveHudSettings(
  change: (config: Config) => Config,
  { rollbackOnError = false } = {},
) {
  const { config, ready } = useHud.getState();
  if (!ready) throw Error('Tactical HUD preferences are still loading.');
  const next = readConfig(change(config));
  useHud.setState({ config: next, error: null });
  try {
    await writes.run('config', () =>
      command('set_preference', { key: preferenceKey, value: next }),
    );
  } catch {
    // A newer change may already be queued. Only undo this write while its settings are still current.
    if (rollbackOnError && useHud.getState().config === next) useHud.setState({ config });
    useHud.setState({ error: { key: 'preferenceNotSaved' } });
    throw Error('The Tactical HUD preference could not be saved.');
  }
}

export async function hudPresentation(refreshScene = false) {
  if (refreshScene) await sceneSync?.();
  return command<NativeStatus>('tactical_hud_status');
}

export function applyProduction(view: Production) {
  const previous = useHud.getState().production;
  if (previous && previous.revision >= view.revision) return;
  useHud.setState({ production: view, now: Date.now() });
}

function loadPreferences() {
  return (boot ??= command<unknown>('get_preference', { key: preferenceKey }).then(
    (value) => useHud.setState({ ready: true, config: readConfig(value) }),
    () =>
      useHud.setState({
        ready: true,
        error: { key: 'settingsUnreadable' },
      }),
  ));
}
function payload(state: State) {
  const { config, simulation, previewMode, production, now } = state;
  const testConfig = { ...config, mode: previewMode };
  const adaptive = production?.adaptive;
  const mode =
    adaptive && adaptive.layout !== 'automatic'
      ? adaptive.layout
      : effectiveMode(config.mode, 'notifications');
  const name = adaptive?.layoutProfile;
  const layoutConfig =
    name && Object.hasOwn(config.profiles, name)
      ? { ...config, layouts: config.profiles[name] }
      : config;
  const fixture = buildScene(previewMode, config, simulation, now, true);
  return {
    enabled: config.enabled,
    mode,
    visibility: config.visibility,
    monitor: config.monitor,
    hotkey: config.hotkey,
    fixtureEligible: decide(testConfig, simulation.game, false, true) === 'Eligible to render',
    fixtureReason: decide(testConfig, simulation.game, false, true),
    productionSessionMs: production?.sessionMs ?? 0,
    productionRevision: production?.revision ?? 0,
    adaptiveRevision: adaptive?.presentationRevision ?? 0,
    vr: {
      target: config.vr.target,
      seated: config.vr.layout.seated,
      calibration: state.vrCalibration,
      exclusionYaw: config.vr.layout.exclusionYaw,
      exclusionPitch: config.vr.layout.exclusionPitch,
      panels: vrSlots.map((slot) => config.vr.layout.panels[slot]),
    },
    cards: productionScene(mode, layoutConfig, production, now),
    fixtureCards:
      config.vr.target === 'desktop'
        ? fixture
        : fixture.map((card) =>
            card.id === 'demo'
              ? card
              : { ...card, title: tCopy('demoHud.text.demoPrefix', { value: card.title }) },
          ),
  };
}
export function useTacticalHudRuntime() {
  useEffect(() => {
    void loadPreferences();
    let mounted = true;
    const clock = window.setInterval(() => {
      const state = useHud.getState();
      const expired = (at: number | null | undefined) =>
        at != null && state.now < at && at <= Date.now();
      const liveExpiry =
        state.production?.active.some((notice) => expired(notice.expiresAt)) ||
        Object.values(state.production?.facts ?? {}).some((value) =>
          expired(
            value?.expiresAt == null
              ? null
              : value.expiresAt + (state.production?.clockCorrectionMs ?? 0),
          ),
        );
      const scan = state.production?.facts['combat.target'];
      const clockCorrection = state.production?.clockCorrectionMs ?? 0;
      const scanAgeChanged =
        state.config.enabled &&
        (state.production?.adaptive?.layout ?? state.config.mode) === 'combat' &&
        scan &&
        (scan.expiresAt === null || scan.expiresAt > state.now - clockCorrection) &&
        (expired(
          scan.at +
            clockCorrection +
            (state.production?.combat?.preferences.scanFreshSeconds ?? 20) * 1000,
        ) ||
          Math.floor((Date.now() - scan.at - clockCorrection) / 5000) !==
            Math.floor((state.now - scan.at - clockCorrection) / 5000));
      if (
        liveExpiry ||
        scanAgeChanged ||
        state.simulation.notices.length ||
        (state.config.enabled && state.simulation.scanAt)
      ) {
        useHud.setState({ now: Date.now() });
      }
    }, 500);
    if (!desktop) return () => window.clearInterval(clock);
    let accepted = '';
    let queued: Promise<void> | undefined;
    let dirty = false;
    let condition = false;
    let unlisten: (() => void) | undefined;
    const refresh = () =>
      command<Production>('tactical_hud_production').then((view) => {
        if (mounted) applyProduction(view);
      });
    void listen<Production>('tactical-hud-production', (event) => {
      if (mounted) applyProduction(event.payload);
    })
      .then((stop) => {
        if (!mounted) {
          stop();
          return;
        }
        unlisten = stop;
        return refresh();
      })
      .catch(() => {
        if (mounted) useHud.setState({ error: { key: 'telemetryUnavailable' } });
      });
    function sync() {
      const state = useHud.getState();
      if (!state.ready || (!state.config.enabled && !condition)) return Promise.resolve();
      condition = state.config.enabled;
      dirty = true;
      queued ??= Promise.resolve()
        .then(async () => {
          while (mounted && dirty) {
            dirty = false;
            const locale = localization.get().applicationLocale;
            const next = payload(useHud.getState());
            // History, diagnostics and status timestamps do not change a native scene.
            const key = JSON.stringify({ ...next, locale, productionRevision: undefined });
            if (key === accepted) continue;
            const { cards, fixtureCards, ...settings } = next;
            const textures = next.enabled
              ? await (await import('./paint')).rendererArtwork(cards, fixtureCards)
              : { cards: [], fixtureCards: [] };
            if (!mounted) return;
            if (locale !== localization.get().applicationLocale) {
              dirty = true;
              continue;
            }
            const response = await command<NativeStatus>('tactical_hud_sync', {
              frame: { ...settings, ...textures },
            });
            accepted = key;
            if (mounted) useHud.setState({ status: response });
          }
        })
        .finally(() => {
          queued = undefined;
        });
      return queued;
    }
    sceneSync = sync;
    let locale = localization.get().applicationLocale;
    const stopLocale = localization.subscribe(() => {
      const current = localization.get().applicationLocale;
      if (current === locale) return;
      locale = current;
      void sync().catch(() => undefined);
    });
    const forget = useHud.subscribe((next, prev) => {
      if (
        next.config !== prev.config ||
        next.vrCalibration !== prev.vrCalibration ||
        next.ready !== prev.ready ||
        next.simulation !== prev.simulation ||
        next.previewMode !== prev.previewMode ||
        next.now !== prev.now ||
        next.production !== prev.production
      ) {
        void sync().catch(() => useHud.setState({ error: { key: 'stateNotDelivered' } }));
      }
    });
    void sync().catch(() => undefined);
    let polling = false;
    const tick = async () => {
      if (polling || !useHud.getState().config.enabled) return;
      polling = true;
      try {
        const status = await command<NativeStatus>('tactical_hud_status');
        if (mounted) useHud.setState({ status });
        if (status.productionRevision > (useHud.getState().production?.revision ?? -1))
          await refresh();
      } catch {
        if (mounted) useHud.setState({ error: { key: 'statusUnavailable' } });
      } finally {
        polling = false;
      }
    };
    const poll = window.setInterval(() => void tick(), 350);
    return () => {
      mounted = false;
      sceneSync = undefined;
      forget();
      stopLocale();
      unlisten?.();
      window.clearInterval(clock);
      window.clearInterval(poll);
    };
  }, []);
}
