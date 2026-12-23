// Elite Intel controls HUD visibility and layout through the same settings and override as the Tactical HUD page.

import type { Refusal } from './build-parts';
import { command, desktop } from './bridge';
import { serialQueue } from './serial-queue';
import { adaptiveOverride } from './tactical-hud/client';
import type { Config, Mode } from './tactical-hud/model';
import type { Production } from './tactical-hud/production';
import {
  applyProduction,
  hudPresentation,
  saveHudSettings,
  useHud,
  type NativeStatus,
} from './tactical-hud/store';

export type HudVoiceAction = 'hide' | 'show';
/** `enabled` is the Enable Tactical HUD setting; `visible` whether the HUD draws right now, on the desktop or in VR. */
export type HudVoiceState = { ok: true; enabled: boolean; visible: boolean };
export type HudVoice = (action: HudVoiceAction) => Promise<HudVoiceState | Refusal>;
type VoiceMode = Exclude<Mode, 'disabled'>;
type ModeSelection =
  | { mode: VoiceMode; temporary: false }
  | { mode: Exclude<VoiceMode, 'automatic'>; temporary: true };
type HudModeVoiceState = {
  ok: true;
  enabled: boolean;
  visible: boolean | null;
  requestedMode: Mode;
  effectiveMode: Mode;
  temporaryMode: Mode | null;
};
export type HudModeVoice = (selection: ModeSelection) => Promise<HudModeVoiceState | Refusal>;

/** The part of the HUD store this adapter reads and drives. */
type HudSnapshot = {
  ready: boolean;
  config: Pick<Config, 'enabled' | 'mode'>;
  configuration?: Pick<Config, 'enabled' | 'mode'> | null;
  status: Pick<NativeStatus, 'emergency' | 'visible'> & { vr?: { visible: boolean } };
  action: (action: 'resume') => Promise<boolean>;
};
type HudStore = {
  getState: () => HudSnapshot;
  subscribe: (listener: (state: HudSnapshot) => void) => () => void;
};
/** Saves a settings change, as the settings page does; throws when it could not be saved. */
type SaveSettings = (change: (config: Config) => Config) => Promise<void>;
type LayoutView = Pick<Production, 'lifecycle' | 'sessionMs'> & {
  adaptive?: Pick<NonNullable<Production['adaptive']>, 'requested' | 'layout' | 'temporaryMode'>;
};
type LayoutStatus = HudSnapshot['status'] & Pick<NativeStatus, 'test'>;
type LayoutControls = {
  getState: () => {
    ready: boolean;
    config: Pick<Config, 'enabled' | 'mode'>;
    configuration?: Pick<Config, 'enabled' | 'mode'> | null;
  };
  save: SaveSettings;
  read: () => Promise<LayoutView>;
  override: (mode: Exclude<VoiceMode, 'automatic'> | null) => Promise<LayoutView>;
  present: () => Promise<LayoutStatus>;
  desktop: boolean;
};

function gameplaySettings(state: {
  config: Pick<Config, 'enabled' | 'mode'>;
  configuration?: Pick<Config, 'enabled' | 'mode'> | null;
}) {
  return state.configuration ?? state.config;
}

/**
 * How long turning the HUD on waits for the renderer to report that it draws: it may have to start first, and its
 * status is polled every 350 ms. This still answers well inside Elite Intel's five-second timeout.
 */
const drawWaitMs = 3000;
/** How often a layout choice that turned the HUD on reads the renderer status while it waits, as the store polls. */
const statusPollMs = 350;

export const hudVoice: HudVoice = async (action) => {
  // A voice request to hide the HUD also releases an open desktop configuration preview.
  if (desktop && action === 'hide') await useHud.getState().finishConfiguration(false);
  const result = await switchHud(action, useHud, saveHudSettings, desktop);
  if (desktop && action === 'hide') await useHud.getState().finishConfiguration(false);
  return result;
};

const layoutRequests = serialQueue();
const layoutControls: LayoutControls = {
  getState: useHud.getState,
  save: (change) => saveHudSettings(change, { rollbackOnError: true }),
  read: () => command<Production>('tactical_hud_production').then(updateLayoutView),
  override: (mode) => adaptiveOverride(mode).then(updateLayoutView),
  present: () => hudPresentation(true),
  desktop,
};

function updateLayoutView(view: Production) {
  applyProduction(view);
  return view;
}

export const hudModeVoice: HudModeVoice = (selection) =>
  layoutRequests.run('layout', () => selectHudMode(selection, layoutControls));

export async function selectHudMode(
  selection: ModeSelection,
  controls: LayoutControls,
  waitMs = drawWaitMs,
) {
  const state = controls.getState();
  const config = gameplaySettings(state);
  const { ready } = state;
  const wasShown = config.enabled && config.mode !== 'disabled';
  if (!controls.desktop || !ready)
    return refusal('not_ready', 'Tactical HUD layout control requires ready desktop settings.');

  let view: LayoutView;
  if (selection.temporary) {
    if (!config.enabled || config.mode === 'disabled')
      return refusal(
        'hud_disabled',
        'Enable the FrameShift HUD and select a layout before using a temporary layout.',
      );
    const current = await controls.read();
    if (current.lifecycle !== 'Live' || current.sessionMs <= 0)
      return refusal('not_ready', 'A temporary layout requires a live game session.');
    view = await controls.override(selection.mode);
  } else {
    await controls.save((current) => ({ ...current, enabled: true, mode: selection.mode }));
    view = await controls.read();
    if (view.adaptive?.temporaryMode) view = await controls.override(null);
  }

  if (!view.adaptive) return refusal('not_ready', 'The Tactical HUD layout is unavailable.');
  // WHY: A saved choice turns on a HUD that was off or set to Disabled, and its renderer has to start before it
  // can report drawing.
  // Answering at once would tell Elite Intel the layout is hidden when it is about to appear.
  const status = await presented(controls, wasShown ? 0 : waitMs);
  const { enabled } = gameplaySettings(controls.getState());
  return {
    ok: true,
    enabled,
    visible: status ? enabled && !status.test && drawing(status) : null,
    requestedMode: view.adaptive.requested,
    effectiveMode: view.adaptive.layout,
    temporaryMode: view.adaptive.temporaryMode,
  } satisfies HudModeVoiceState;
}

export async function switchHud(
  action: HudVoiceAction,
  store: HudStore,
  save: SaveSettings,
  runsOnDesktop: boolean,
  waitMs = drawWaitMs,
): Promise<HudVoiceState | Refusal> {
  if (!runsOnDesktop)
    return refusal('not_ready', 'The Tactical HUD runs only in the desktop application.');
  if (!store.getState().ready)
    return refusal('not_ready', 'Tactical HUD settings are still loading.');
  const enabled = action === 'show';
  const saved = await save((config) => ({ ...config, enabled })).then(
    () => true,
    () => false,
  );
  // WHY: The store applies a change before writing it, so a failed write still switches the HUD for this session.
  // The commander hears what happened; the HUD page shows the save error.
  if (!saved && store.getState().config.enabled !== enabled)
    return refusal('hud_failed', 'The Tactical HUD could not be switched.');
  if (!enabled) return answer(store, false);
  // WHY: The setting is on, but an Emergency hide that would not clear keeps the HUD off screen until the commander
  // releases it here. Saying it appears once the screen allows would be wrong, so this is its own refusal.
  if (!(await resumed(store)))
    return refusal(
      'emergency_hidden',
      'The Tactical HUD is on, but Emergency hide still keeps it off screen.',
    );
  return answer(store, await drawn(store, waitMs));
}

/**
 * The renderer status, read again every `statusPollMs` until it draws or `waitMs` passes. Null when it cannot be
 * read. Emergency hide and the test preview do not end by waiting, so they answer at once.
 */
async function presented(controls: LayoutControls, waitMs: number): Promise<LayoutStatus | null> {
  const deadline = Date.now() + waitMs;
  for (;;) {
    const status = await controls.present().catch(() => null);
    if (!status || status.test || status.emergency || drawing(status) || Date.now() >= deadline)
      return status;
    await new Promise((resolve) => setTimeout(resolve, statusPollMs));
  }
}

/** The state at answer time: a later call may have switched the HUD while this one waited. */
function answer(store: HudStore, drawnNow: boolean): HudVoiceState {
  const { enabled } = store.getState().config;
  return { ok: true, enabled, visible: enabled && drawnNow };
}

/**
 * Clears an Emergency hide left on from earlier, which would keep a HUD the commander just asked for off screen.
 * False when it is still on: the runtime was busy or refused.
 */
async function resumed(store: HudStore): Promise<boolean> {
  if (!store.getState().status.emergency) return true;
  return (await store.getState().action('resume')) && !store.getState().status.emergency;
}

/** Whether the renderer reports drawing within `waitMs`. Galaxy map, menus or the game out of focus keep it hidden. */
function drawn(store: HudStore, waitMs: number): Promise<boolean> {
  if (drawing(store.getState().status)) return Promise.resolve(true);
  return new Promise((resolve) => {
    const finish = (value: boolean) => {
      clearTimeout(timer);
      stop();
      resolve(value);
    };
    const timer = setTimeout(() => finish(false), waitMs);
    const stop = store.subscribe((state) => {
      if (drawing(state.status)) finish(true);
    });
  });
}

function drawing(status: HudSnapshot['status']) {
  return !status.emergency && (status.visible || status.vr?.visible === true);
}

function refusal(code: string, message: string): Refusal {
  return { ok: false, code, message };
}
