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
import { CommandError } from '../command-error';
import { createHudSynchronisation, HudSyncFailure } from './synchronisation';
import type { VrTarget } from './vr';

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

type ConfigurationSummary = { enabled: boolean; target: VrTarget };
type PreferenceDiagnostic = {
  phase: 'loading' | 'loaded' | 'saving' | 'saved' | 'readFailed' | 'failed';
  saved: ConfigurationSummary | null;
  lastAttemptAt: number | null;
  lastSuccessAt: number | null;
  lastError: { subsystem: 'preferences'; code: 'readFailed' | 'saveFailed'; at: number } | null;
};
type SynchronisationDiagnostic = {
  phase: 'notAttempted' | 'preparing' | 'sending' | 'accepted' | 'failed';
  requested: (ConfigurationSummary & { applicationLanguage: string }) | null;
  lastAttemptAt: number | null;
  lastSuccessAt: number | null;
  lastError: {
    subsystem: HudSyncFailure['subsystem'];
    code: HudSyncFailure['code'];
    at: number;
  } | null;
};
const configurationSummary = (config: Config): ConfigurationSummary => ({
  enabled: config.enabled,
  target: config.vr.target,
});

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
  preference: PreferenceDiagnostic;
  synchronisation: SynchronisationDiagnostic;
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
let sceneSync: ((retry?: boolean) => Promise<void>) | undefined;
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
  preference: {
    phase: 'loading',
    saved: null,
    lastAttemptAt: null,
    lastSuccessAt: null,
    lastError: null,
  },
  synchronisation: {
    phase: 'notAttempted',
    requested: null,
    lastAttemptAt: null,
    lastSuccessAt: null,
    lastError: null,
  },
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
        await sceneSync?.(true);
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
  useHud.setState((state) => ({
    config: next,
    error: null,
    preference: { ...state.preference, phase: 'saving', lastAttemptAt: Date.now() },
  }));
  try {
    await writes.run('config', () =>
      command('set_preference', { key: preferenceKey, value: next }),
    );
    useHud.setState((state) => ({
      preference: {
        ...state.preference,
        saved: configurationSummary(next),
        lastSuccessAt: Date.now(),
        phase: state.config === next ? 'saved' : state.preference.phase,
      },
    }));
  } catch {
    // WHY: a failed older write must not replace a newer pending edit. Session-only changes
    // retain the established behaviour unless the caller asked to roll back.
    useHud.setState((state) => ({
      config: rollbackOnError && state.config === next ? config : state.config,
      error: state.config === next ? { key: 'preferenceNotSaved' } : state.error,
      preference: {
        ...state.preference,
        phase: state.config === next ? 'failed' : state.preference.phase,
        lastError: { subsystem: 'preferences', code: 'saveFailed', at: Date.now() },
      },
    }));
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
    (value) => {
      const config = readConfig(value);
      useHud.setState((state) => ({
        ready: true,
        config,
        preference: { ...state.preference, phase: 'loaded', saved: configurationSummary(config) },
      }));
    },
    () =>
      useHud.setState((state) => ({
        ready: true,
        error: { key: 'settingsUnreadable' },
        preference: {
          ...state.preference,
          phase: 'readFailed',
          lastError: { subsystem: 'preferences', code: 'readFailed', at: Date.now() },
        },
      })),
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
  const fixture = config.enabled ? buildScene(previewMode, config, simulation, now, true) : [];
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
    cards: config.enabled ? productionScene(mode, layoutConfig, production, now) : [],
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

/** Only explicitly selected, non-personal diagnostic fields cross into a support export. */
export function frontendHudDiagnostics() {
  const { config, preference, synchronisation } = useHud.getState();
  return {
    requestedSettings: configurationSummary(config),
    preference,
    synchronisation,
    applicationLanguage: localization.get().applicationLocale,
  };
}

function requestedPresentation() {
  const state = useHud.getState();
  // WHY: settings are optimistic in the editor, but the runtime follows the outcome of the latest
  // serialized preference write (including a deliberate session-only change if persistence failed).
  if (!state.ready || state.preference.phase === 'saving') return null;
  const locale = localization.get().applicationLocale;
  let frame: ReturnType<typeof payload>;
  try {
    frame = payload(state);
  } catch {
    const failure = new HudSyncFailure('presentationGeneration', 'invalidPresentation');
    useHud.setState((current) => ({
      synchronisation: {
        ...current.synchronisation,
        phase: 'failed',
        requested: { ...configurationSummary(state.config), applicationLanguage: locale },
        lastAttemptAt: Date.now(),
        lastError: { subsystem: failure.subsystem, code: failure.code, at: Date.now() },
      },
    }));
    throw failure;
  }
  const key = JSON.stringify({
    ...frame,
    locale,
    productionRevision: undefined,
    ...(frame.enabled ? {} : { productionSessionMs: undefined, adaptiveRevision: undefined }),
  });
  return { key, locale, frame };
}

async function deliverPresentation(
  request: NonNullable<ReturnType<typeof requestedPresentation>>,
  superseded: () => boolean,
) {
  const { frame, locale } = request;
  useHud.setState((state) => ({
    synchronisation: {
      ...state.synchronisation,
      phase: 'preparing',
      requested: { enabled: frame.enabled, target: frame.vr.target, applicationLanguage: locale },
      lastAttemptAt: Date.now(),
    },
  }));
  let subsystem: HudSyncFailure['subsystem'] = 'artwork';
  try {
    const { cards, fixtureCards, ...settings } = frame;
    const textures = frame.enabled
      ? await (await import('./paint')).rendererArtwork(cards, fixtureCards)
      : { cards: [], fixtureCards: [] };
    if (superseded()) return false;
    subsystem = 'transport';
    useHud.setState((state) => ({
      synchronisation: { ...state.synchronisation, phase: 'sending' },
    }));
    const status = await command<NativeStatus>('tactical_hud_sync', {
      frame: { ...settings, ...textures },
    });
    useHud.setState((state) => ({
      status,
      synchronisation: { ...state.synchronisation, phase: 'accepted', lastSuccessAt: Date.now() },
    }));
    return true;
  } catch (error) {
    const failure =
      error instanceof HudSyncFailure
        ? error
        : subsystem === 'artwork'
          ? new HudSyncFailure('artwork', 'artworkUnavailable')
          : error instanceof CommandError && error.code === 'invalid_input'
            ? new HudSyncFailure('presentationValidation', 'invalidPresentation')
            : new HudSyncFailure('transport', 'deliveryFailed');
    useHud.setState((state) => ({
      synchronisation: {
        ...state.synchronisation,
        phase: 'failed',
        lastError: { subsystem: failure.subsystem, code: failure.code, at: Date.now() },
      },
    }));
    throw failure;
  }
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
    const delivery = createHudSynchronisation(requestedPresentation, deliverPresentation);
    const sync = delivery.request;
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
        next.preference.phase !== prev.preference.phase ||
        next.vrCalibration !== prev.vrCalibration ||
        next.ready !== prev.ready ||
        next.simulation !== prev.simulation ||
        next.previewMode !== prev.previewMode ||
        next.now !== prev.now ||
        next.production !== prev.production
      ) {
        // WHY: the delivery records the failure with its originating subsystem.
        void sync().catch(() => undefined);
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
      delivery.stop();
      sceneSync = undefined;
      forget();
      stopLocale();
      unlisten?.();
      window.clearInterval(clock);
      window.clearInterval(poll);
    };
  }, []);
}
