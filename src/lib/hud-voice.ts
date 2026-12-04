// Turns the whole Tactical HUD on or off by voice, through the same **Enable Tactical HUD** setting as the switch on
// its settings page: for Elite Intel the choice is to use FrameShift's HUD or not. Turning it on starts the live
// renderer, as that switch does. Elite Intel never touches single cards or other settings: the commander sets those
// up here.

import type { Refusal } from './build-parts';
import { desktop } from './bridge';
import type { Config } from './tactical-hud/model';
import { saveHudSettings, useHud, type NativeStatus } from './tactical-hud/store';

export type HudVoiceAction = 'hide' | 'show';
/** `enabled` is the Enable Tactical HUD setting; `visible` whether the HUD draws right now, on the desktop or in VR. */
export type HudVoiceState = { ok: true; enabled: boolean; visible: boolean };
export type HudVoice = (action: HudVoiceAction) => Promise<HudVoiceState | Refusal>;

/** The part of the HUD store this adapter reads and drives. */
type HudSnapshot = {
  ready: boolean;
  config: Pick<Config, 'enabled'>;
  status: Pick<NativeStatus, 'emergency' | 'visible'> & { vr?: { visible: boolean } };
  action: (action: 'resume') => Promise<boolean>;
};
type HudStore = {
  getState: () => HudSnapshot;
  subscribe: (listener: (state: HudSnapshot) => void) => () => void;
};
/** Saves a settings change, as the settings page does; throws when it could not be saved. */
type SaveSettings = (change: (config: Config) => Config) => Promise<void>;

/**
 * How long turning the HUD on waits for the renderer to report that it draws: it may have to start first, and its
 * status is polled every 350 ms. This still answers well inside Elite Intel's five-second timeout.
 */
const drawWaitMs = 3000;

export const hudVoice: HudVoice = (action) => switchHud(action, useHud, saveHudSettings, desktop);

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
