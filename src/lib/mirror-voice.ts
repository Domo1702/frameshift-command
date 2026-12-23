// Elite Intel shows and hides the VR cockpit mirror through the same renderer actions as the Tactical HUD page.

import type { Refusal } from './build-parts';
import { desktop } from './bridge';
import type { Config } from './tactical-hud/model';
import { hudPresentation, useHud, type NativeStatus } from './tactical-hud/store';

export type MirrorVoiceAction = 'show' | 'hide' | 'toggle' | 'status';
/** Why the mirror is, or is not, on screen: the protocol's own words, not the renderer's (`docs/ELITE-INTEL.md`). */
export type MirrorVoiceReason =
  | 'visible'
  | 'hidden'
  | 'starting'
  | 'suppressed'
  | 'calibration_required'
  | 'emergency_hidden'
  | 'hud_off'
  | 'vr_off'
  | 'headset_unavailable'
  | 'not_in_cockpit'
  | 'window_unavailable'
  | 'shortcut_busy'
  | 'unavailable'
  | 'failed';
/**
 * `requested` is whether the mirror is switched on, `visible` whether it draws right now. Both are null when the
 * renderer reports a shortcut conflict, which hides its state.
 */
type MirrorVoiceState = {
  ok: true;
  requested: boolean | null;
  visible: boolean | null;
  reason: MirrorVoiceReason;
};
export type MirrorVoice = (action: MirrorVoiceAction) => Promise<MirrorVoiceState | Refusal>;

export type MirrorStatus = Pick<NativeStatus, 'emergency' | 'test'> & {
  vr: Pick<NativeStatus['vr'], 'mirrorReason'>;
};
type MirrorControls = {
  getState: () => {
    ready: boolean;
    busy: boolean;
    config: Pick<Config, 'enabled' | 'mode'> & { vr: Pick<Config['vr'], 'target'> };
    configuration: unknown;
  };
  act: (action: 'mirror-show' | 'mirror-hide') => Promise<boolean>;
  read: () => Promise<MirrorStatus>;
};

/** How long an answer waits for the mirror to appear or go. It stays well inside Elite Intel's five-second timeout. */
const settleWaitMs = 3000;
const statusPollMs = 350;

/** What each renderer state means: whether the mirror is switched on in it, and what to tell the commander. */
const rendererStates: Record<string, [requested: boolean, reason: MirrorVoiceReason]> = {
  visible: [true, 'visible'],
  'mirror-hidden': [false, 'hidden'],
  'mirror-starting': [true, 'starting'],
  'mirror-resizing': [true, 'starting'],
  'parent-suppressed': [true, 'suppressed'],
  dashboard: [true, 'suppressed'],
  'tracking-unavailable': [true, 'headset_unavailable'],
  'mirror-source': [true, 'window_unavailable'],
  'mirror-stalled': [true, 'failed'],
  'mirror-failed': [true, 'failed'],
  'submission-failed': [false, 'failed'],
  'calibration-required': [false, 'calibration_required'],
  'mirror-ineligible': [false, 'not_in_cockpit'],
  'unverified-scene': [false, 'not_in_cockpit'],
  'headset-unavailable': [false, 'headset_unavailable'],
  'runtime-unavailable': [false, 'headset_unavailable'],
  'runtime-inactive': [false, 'headset_unavailable'],
  'runtime-not-installed': [false, 'headset_unavailable'],
  'loader-unavailable': [false, 'headset_unavailable'],
  'incompatible-runtime': [false, 'headset_unavailable'],
  'initialization-failed': [false, 'headset_unavailable'],
};
/** Switched off, the renderer takes a request to show the mirror only from these; from the rest it drops it. */
const showable: readonly MirrorVoiceReason[] = ['hidden', 'failed', 'shortcut_busy'];

const controls: MirrorControls = {
  getState: useHud.getState,
  act: (action) => useHud.getState().action(action),
  read: () => hudPresentation(),
};

export const mirrorVoice: MirrorVoice = (action) => controlMirror(action, controls);

/** Whether the commander enabled the cockpit mirror, which only the Windows application has. */
export function mirrorVoiceAvailable() {
  const { ready, configuration, config } = useHud.getState();
  return (
    desktop &&
    navigator.userAgent.includes('Windows') &&
    ready &&
    (configuration ?? config).vr.mirror
  );
}

/** Calls `listener` whenever what `available` reads from the HUD's settings changes. */
export function onAvailability(available: () => boolean, listener: () => void) {
  let known = available();
  return useHud.subscribe(() => {
    const now = available();
    if (now === known) return;
    known = now;
    listener();
  });
}

export async function controlMirror(
  action: MirrorVoiceAction,
  { getState, act, read }: MirrorControls,
  waitMs = settleWaitMs,
): Promise<MirrorVoiceState | Refusal> {
  const { ready, busy, configuration, config } = getState();
  if (!ready || busy || configuration)
    return refusal('not_ready', 'The Tactical HUD is loading, busy or being configured.');
  const off = headsetOff(config);
  if (off) return notShown(off);

  const before = mirrorState(await read());
  if (action === 'status' || (action === 'toggle' && before.requested === null)) return before;
  const show = action === 'show' || (action === 'toggle' && !before.requested);
  if (show && !before.requested && !showable.includes(before.reason)) return before;
  if (!(show && before.requested) && !(await act(show ? 'mirror-show' : 'mirror-hide')))
    return refusal('mirror_failed', 'The renderer did not take the mirror request.');

  const after = await settled(show, read, waitMs);
  if (show && after.reason === 'hidden')
    return refusal('mirror_failed', 'The mirror did not appear.');
  return after;
}

/**
 * The mirror's state once the renderer acted on the request, or as it stands after `waitMs`.
 * WHY polling: the renderer runs in its own process, and its first reports still describe the time before the request.
 */
async function settled(show: boolean, read: MirrorControls['read'], waitMs: number) {
  const deadline = Date.now() + waitMs;
  for (;;) {
    const state = mirrorState(await read());
    const done = show
      ? state.reason !== 'hidden' && state.reason !== 'starting'
      : state.requested !== true;
    if (done || Date.now() >= deadline) return state;
    await new Promise((resolve) => setTimeout(resolve, statusPollMs));
  }
}

/** The setting that keeps FrameShift out of the headset altogether, if there is one. */
export function headsetOff(config: {
  enabled: boolean;
  mode: Config['mode'];
  vr: Pick<Config['vr'], 'target'>;
}): 'hud_off' | 'vr_off' | undefined {
  if (!config.enabled || config.mode === 'disabled') return 'hud_off';
  return config.vr.target === 'desktop' || config.vr.target === 'disabled' ? 'vr_off' : undefined;
}

export function mirrorState({ emergency, test, vr }: MirrorStatus): MirrorVoiceState {
  if (emergency) return notShown('emergency_hidden');
  if (vr.mirrorReason === 'mirror-key-busy')
    return { ok: true, requested: null, visible: null, reason: 'shortcut_busy' };
  // A test preview, a renderer that is not running yet and any state this code does not know.
  if (test || !Object.hasOwn(rendererStates, vr.mirrorReason)) return notShown('unavailable');
  const [requested, reason] = rendererStates[vr.mirrorReason];
  return { ok: true, requested, visible: reason === 'visible', reason };
}

function notShown(reason: MirrorVoiceReason): MirrorVoiceState {
  return { ok: true, requested: false, visible: false, reason };
}

function refusal(code: string, message: string): Refusal {
  return { ok: false, code, message };
}
