// Elite Intel captures the seated reference as "Capture looking straight ahead" on the Tactical HUD page does.

import type { Refusal } from './build-parts';
import { desktop } from './bridge';
import { headsetOff, mirrorState, type MirrorStatus } from './mirror-voice';
import type { Config } from './tactical-hud/model';
import { hudPresentation, useHud, type NativeStatus } from './tactical-hud/store';

/** How the capture went, or what kept it from happening: the protocol's words (`docs/ELITE-INTEL.md`). */
export type SeatVoiceReason =
  | 'captured'
  | 'suppressed'
  | 'emergency_hidden'
  | 'hud_off'
  | 'vr_off'
  | 'headset_unavailable'
  | 'not_in_cockpit'
  | 'unavailable'
  | 'failed';
type SeatVoiceState = { ok: true; captured: boolean; reason: SeatVoiceReason };
export type SeatVoice = () => Promise<SeatVoiceState | Refusal>;

type SeatStatus = MirrorStatus & {
  vr: Pick<
    NativeStatus['vr'],
    'reason' | 'headset' | 'tracking' | 'dashboard' | 'gameScene' | 'calibrated'
  >;
};
type SeatConfig = Pick<Config, 'enabled' | 'mode'> & {
  vr: Pick<Config['vr'], 'target' | 'mirror' | 'mirrorAlongside'>;
};
type SeatControls = {
  getState: () => { ready: boolean; busy: boolean; config: SeatConfig; configuration: unknown };
  /** Sets the capture request the renderer acts on when it changes; 0 forgets the position. */
  calibrate: (request: number) => void;
  showMirror: () => Promise<boolean>;
  /** The renderer status, once the settings and capture request as they stand have been handed to it. */
  read: () => Promise<SeatStatus>;
};

/** How long both steps together wait for the renderer. It stays well inside Elite Intel's five-second timeout. */
const captureWaitMs = 3000;
const statusPollMs = 100;

const controls: SeatControls = {
  getState: useHud.getState,
  calibrate: (vrCalibration) => useHud.setState({ vrCalibration }),
  showMirror: () => useHud.getState().action('mirror-show'),
  read: () => hudPresentation(true),
};

export const seatVoice: SeatVoice = () => captureSeat(controls);

/** Whether the Tactical HUD is set to show in a headset, so there are panels to place. */
export function seatVoiceAvailable() {
  const { ready, configuration, config } = useHud.getState();
  const { target } = (configuration ?? config).vr;
  return desktop && ready && target !== 'desktop' && target !== 'disabled';
}

export async function captureSeat(
  { getState, calibrate, showMirror, read }: SeatControls,
  waitMs = captureWaitMs,
): Promise<SeatVoiceState | Refusal> {
  const { ready, busy, configuration, config } = getState();
  if (!ready || busy || configuration)
    return {
      ok: false,
      code: 'not_ready',
      message: 'The Tactical HUD is loading, busy or being configured.',
    };
  const before = await read();
  const blocked = headsetOff(config) ?? blockedBy(before, config);
  if (blocked) return { ok: true, captured: false, reason: blocked };

  const deadline = Date.now() + waitMs;
  const calibrated = async (wanted: boolean) => {
    for (;;) {
      const status = await read();
      if (status.vr.calibrated === wanted || Date.now() >= deadline) return status;
      await new Promise((resolve) => setTimeout(resolve, statusPollMs));
    }
  };
  // WHY: the renderer reports only whether it holds a position, not which. Forgetting the old one first makes the
  // new one visible in its status; a capture it refuses would lose the old one anyway.
  if (before.vr.calibrated) {
    calibrate(0);
    if ((await calibrated(false)).vr.calibrated)
      return { ok: true, captured: false, reason: 'failed' };
  }
  calibrate((Date.now() % 4294967295) + 1);
  const after = await calibrated(true);
  if (!after.vr.calibrated) {
    const reason = after.vr.reason === 'parent-suppressed' ? 'suppressed' : 'failed';
    return { ok: true, captured: false, reason: blockedBy(after, config) ?? reason };
  }
  // The renderer drops the mirror with the old position. One that was on comes back in its new place; if it does
  // not, the position is captured all the same, and the commander can ask for the mirror.
  if (mirrorState(before).requested) await showMirror();
  return { ok: true, captured: true, reason: 'captured' };
}

/** What would make the renderer refuse the capture right now, as far as its status tells. */
function blockedBy(status: SeatStatus, config: SeatConfig): SeatVoiceReason | undefined {
  const { emergency, test, vr } = status;
  if (emergency) return 'emergency_hidden';
  if (test || vr.reason === 'disabled') return 'unavailable';
  if (!vr.headset || !vr.tracking) return 'headset_unavailable';
  if (vr.dashboard) return 'suppressed';
  if (!vr.gameScene) return 'not_in_cockpit';
  // With the cards replaced by the mirror they always report suppressed, which then says nothing about the game.
  const cardsTell = !config.vr.mirror || config.vr.mirrorAlongside;
  const mirrorDraws = vr.mirrorReason === 'visible' || vr.mirrorReason === 'mirror-starting';
  return cardsTell && vr.reason === 'parent-suppressed' && !mirrorDraws ? 'suppressed' : undefined;
}
