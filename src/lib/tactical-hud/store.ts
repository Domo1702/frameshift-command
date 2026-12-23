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
import { mirrorFields, vrSlots } from './vr';
import { localization } from '../../localization/session';
import { tCopy, type HudError } from './copy';
import { CommandError } from '../command-error';
import { createHudSynchronisation, HudSyncFailure } from './synchronisation';
import type { VrTarget } from './vr';
import type { HudStatus } from '../generated/HudStatus';
import type { HudVrStatus } from '../generated/HudVrStatus';

export type NativeStatus = HudStatus;
export function isConfigurationStatus(
  value: unknown,
): value is Pick<NativeStatus, 'configuration'> {
  return (
    value !== null &&
    typeof value === 'object' &&
    'configuration' in value &&
    typeof value.configuration === 'boolean'
  );
}
/** What the desktop renderer can be asked to do; `hide` and `resume` are the Emergency hide and its release. */
export type HudAction =
  'mirror-show' | 'mirror-hide' | 'start' | 'stop' | 'restart' | 'test' | 'hide' | 'resume';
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
  configuration: false,
  productionRevision: 0,
  vr: {
    reason: 'disabled',
    mirrorReason: 'disabled',
    headset: false,
    tracking: false,
    dashboard: false,
    gameScene: false,
    visible: false,
    calibrated: false,
    uploadMs: 0,
    uploads: 0,
  } satisfies HudVrStatus,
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
  /** Saved settings captured while the editor holds an unsaved draft in config. */
  configuration: Config | null;
  configurationEditorMounted: boolean;
  cancelConfigurationWhenIdle: boolean;
  setConfigurationEditorMounted: (mounted: boolean) => void;
  beginConfiguration: () => void;
  retryPreferences: () => Promise<void>;
  useDefaultsAfterReadFailure: () => void;
  finishConfiguration: (save: boolean) => Promise<void>;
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
  configuration: null,
  configurationEditorMounted: false,
  cancelConfigurationWhenIdle: false,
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
  beginConfiguration() {
    const { ready, config, configuration, busy, status, preference } = get();
    if (!ready || preference.phase === 'readFailed' || configuration || busy || status.emergency)
      return;
    set({ configuration: config, cancelConfigurationWhenIdle: false, error: null });
  },
  retryPreferences() {
    return loadPreferences(true);
  },
  useDefaultsAfterReadFailure() {
    if (get().preference.phase !== 'readFailed') return;
    set((state) => ({
      config: defaults(),
      configuration: null,
      error: null,
      preference: { ...state.preference, phase: 'loaded', saved: null, lastError: null },
    }));
  },
  setConfigurationEditorMounted(mounted) {
    set({ configurationEditorMounted: mounted });
  },
  async finishConfiguration(save) {
    const { configuration, busy } = get();
    if (!configuration) return;
    if (busy) {
      if (!save) set({ cancelConfigurationWhenIdle: true });
      return;
    }
    if (!save) {
      set({ config: configuration, configuration: null, cancelConfigurationWhenIdle: false });
      return;
    }
    set({ busy: true });
    try {
      await persistHudSettings(get().config, true);
    } catch {
      // The preference diagnostic records the failure. Keep the draft open for another attempt.
    } finally {
      const state = get();
      if (state.cancelConfigurationWhenIdle && state.configuration) {
        set({
          config: state.configuration,
          configuration: null,
          cancelConfigurationWhenIdle: false,
          busy: false,
        });
      } else set({ busy: false, cancelConfigurationWhenIdle: false });
    }
  },
  update(change) {
    const { ready, configuration, config, busy, preference } = get();
    if (!ready || preference.phase === 'readFailed') return;
    if (configuration) {
      if (!busy) set({ config: readConfig(change(config)), error: null });
      return;
    }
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
    if (action === 'hide') await get().finishConfiguration(false);
    if (get().configuration && action !== 'hide' && action !== 'resume') return false;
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
): Promise<void> {
  const { config, ready, configuration, busy, preference } = useHud.getState();
  if (!ready) throw Error('Tactical HUD preferences are still loading.');
  if (preference.phase === 'readFailed') throw Error('Tactical HUD preferences could not be read.');
  // External HUD commands still save their own changes while the editor is open.
  if (configuration && busy) {
    await writes.run('config', () => Promise.resolve());
    return saveHudSettings(change, { rollbackOnError });
  }
  const next = readConfig(change(configuration ?? config));
  const draft = configuration ? readConfig(change(config)) : next;
  return persistHudSettings(
    next,
    false,
    draft,
    rollbackOnError ? { config, configuration } : undefined,
  );
}

async function persistHudSettings(
  next: Config,
  finishDraft: boolean,
  draft = next,
  rollback?: Pick<State, 'config' | 'configuration'>,
) {
  useHud.setState((state) => ({
    config: draft,
    configuration: finishDraft || !state.configuration ? state.configuration : next,
    error: null,
    preference: { ...state.preference, phase: 'saving', lastAttemptAt: Date.now() },
  }));
  const current = (state: State) =>
    (finishDraft ? state.config : (state.configuration ?? state.config)) === next;
  try {
    await writes.run('config', () =>
      command('set_preference', { key: preferenceKey, value: next }),
    );
    useHud.setState((state) => ({
      configuration: finishDraft ? null : state.configuration,
      preference: {
        ...state.preference,
        saved: configurationSummary(next),
        lastSuccessAt: Date.now(),
        phase: current(state) ? 'saved' : state.preference.phase,
      },
    }));
  } catch {
    // A failed older write must not replace a newer pending edit or reopen a cancelled draft.
    useHud.setState((state) => {
      let { config, configuration } = state;
      if (rollback && current(state)) {
        const saved = rollback.configuration ?? rollback.config;
        if (!configuration) config = saved;
        else {
          configuration = saved;
          config = mergeFailedPreference(config, draft, rollback.config);
        }
      }
      return {
        config,
        configuration,
        error: current(state) ? { key: 'preferenceNotSaved' } : state.error,
        preference: {
          ...state.preference,
          phase: current(state) ? 'failed' : state.preference.phase,
          lastError: { subsystem: 'preferences', code: 'saveFailed', at: Date.now() },
        },
      };
    });
    throw Error('The Tactical HUD preference could not be saved.');
  }
}

/** Restore only draft fields still owned by the failed save, preserving newer editor changes. */
function mergeFailedPreference(current: Config, submitted: Config, previous: Config): Config {
  const restored = { ...current };
  for (const key of Object.keys(submitted) as Array<keyof Config>) {
    if (Object.is(current[key], submitted[key])) {
      Object.assign(restored, { [key]: previous[key] });
    }
  }
  return readConfig(restored);
}

/**
 * A fresh request to capture the seated reference, for `vrCalibration`. The renderer captures whenever the value
 * changes. It reads it as an unsigned 32-bit number, where 0 means forget the position, so this stays in 1…2³²−1.
 */
export function newCalibrationRequest() {
  return (Date.now() % 4294967295) + 1;
}

/**
 * Calls `listener` whenever what `available` reads from the HUD's state changes, such as whether a tool that
 * depends on a HUD setting can be offered.
 */
export function onAvailability(available: () => boolean, listener: () => void) {
  let known = available();
  return useHud.subscribe(() => {
    const now = available();
    if (now === known) return;
    known = now;
    listener();
  });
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

function loadPreferences(retry = false) {
  if (retry) boot = undefined;
  return (boot ??= command<unknown>('get_preference', { key: preferenceKey }).then(
    (value) => {
      const config = readConfig(value);
      useHud.setState((state) => ({
        ready: true,
        config,
        preference: { ...state.preference, phase: 'loaded', saved: configurationSummary(config) },
      }));
    },
    () => {
      useHud.setState((state) => ({
        ready: true,
        error: { key: 'settingsUnreadable' },
        preference: {
          ...state.preference,
          phase: 'readFailed',
          lastError: { subsystem: 'preferences', code: 'readFailed', at: Date.now() },
        },
      }));
      boot = undefined;
    },
  ));
}
function payload(state: State) {
  const { simulation, previewMode, production, now } = state;
  const configuration = state.configuration !== null;
  const config = state.configuration ?? state.config;
  const draft = state.config;
  const testConfig = { ...draft, mode: previewMode };
  const adaptive = production?.adaptive;
  const mode =
    adaptive && adaptive.layout !== 'automatic'
      ? adaptive.layout
      : effectiveMode(config.mode, 'notifications');
  const name = adaptive?.layoutProfile;
  const profileLayouts = name ? config.profiles[name] : undefined;
  const layoutConfig = profileLayouts ? { ...config, layouts: profileLayouts } : config;
  const fixture =
    config.enabled || configuration ? buildScene(previewMode, draft, simulation, now, true) : [];
  return {
    enabled: config.enabled,
    configuration,
    mode,
    visibility: config.visibility,
    monitor: config.monitor,
    configurationMonitor: configuration ? draft.monitor : null,
    hotkey: config.hotkey,
    fixtureEligible: decide(testConfig, simulation.game, false, true) === 'Eligible to render',
    fixtureReason: decide(testConfig, simulation.game, false, true),
    productionSessionMs: production?.sessionMs ?? 0,
    productionRevision: production?.revision ?? 0,
    adaptiveRevision: adaptive?.presentationRevision ?? 0,
    vr: {
      target: config.vr.target,
      mirror: config.vr.mirror,
      mirrorKey: config.vr.mirrorKey,
      mirrorAlongside: config.vr.mirrorAlongside,
      mirrorLayout: mirrorFields.map(([key]) => config.vr.layout.mirrorPose[key]),
      seated: config.vr.layout.seated,
      calibration: state.vrCalibration,
      exclusionYaw: config.vr.layout.exclusionYaw,
      exclusionPitch: config.vr.layout.exclusionPitch,
      panels: vrSlots.map((slot) => config.vr.layout.panels[slot]),
    },
    cards: config.enabled ? productionScene(mode, layoutConfig, production, now) : [],
    fixtureCards:
      configuration || config.vr.target === 'desktop'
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
    const textures =
      frame.enabled || frame.configuration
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
        next.configuration !== prev.configuration ||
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
      const state = useHud.getState();
      if (
        polling ||
        (!state.config.enabled && (!state.configuration || !state.configurationEditorMounted))
      )
        return;
      polling = true;
      try {
        const editorActive = state.configuration && state.configurationEditorMounted;
        if (editorActive) await sceneSync?.();
        const status = await (editorActive
          ? command<NativeStatus>('tactical_hud_action', { action: 'configuration-heartbeat' })
          : command<NativeStatus>('tactical_hud_status'));
        if (editorActive && !isConfigurationStatus(status))
          throw Error('Tactical HUD configuration status is invalid.');
        if (mounted) {
          useHud.setState({ status });
          if (status.emergency || (state.configuration && !status.configuration))
            await useHud.getState().finishConfiguration(false);
        }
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
