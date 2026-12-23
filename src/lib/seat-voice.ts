// Elite Intel captures the seated reference as "Capture looking straight ahead" on the Tactical HUD page does.

import { refusal, type Refusal } from './voice-refusal';
import { desktop } from './bridge';
import type { HudVehicle } from './generated/HudVehicle';
import { headsetOff, mirrorState, type MirrorStatus } from './mirror-voice';
import type { Config } from './tactical-hud/model';
import { includesHeadset } from './tactical-hud/vr';
import {
  hudPresentation,
  newCalibrationRequest,
  onAvailability,
  useHud,
  type NativeStatus,
} from './tactical-hud/store';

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
  vr: Pick<Config['vr'], 'target'>;
};
type SeatControls = {
  getState: () => {
    ready: boolean;
    busy: boolean;
    config: SeatConfig;
    configuration: unknown;
    /** Where the commander is, from the adaptive HUD. It only names a refusal, never decides one. */
    production: { adaptive?: { context: { vehicle: HudVehicle } } } | null;
  };
  /** Marks the HUD busy, as its own actions do, or no longer busy. */
  hold: (busy: boolean) => void;
  /** Sets the capture request the renderer acts on when it changes; 0 forgets the position. */
  calibrate: (request: number) => void;
  showMirror: () => Promise<boolean>;
  /** The renderer status, once the settings and capture request as they stand have been handed to it. */
  read: () => Promise<SeatStatus>;
};

/** How long both steps together wait for the renderer. It stays well inside Elite Intel's five-second timeout. */
const captureWaitMs = 3000;
/** Out of a ship or fighter, as the mirror tool's `not_in_cockpit` means it. */
const outOfCockpit: readonly HudVehicle[] = ['srv', 'planetaryFoot', 'stationFoot', 'unsupported'];
const statusPollMs = 100;

const controls: SeatControls = {
  getState: useHud.getState,
  hold: (busy) => useHud.setState({ busy }),
  calibrate: (vrCalibration) => useHud.setState({ vrCalibration }),
  showMirror: () => useHud.getState().action('mirror-show'),
  read: () => hudPresentation(true),
};

/** The seat tool as the Elite Intel client takes it, offered and withdrawn as the mirror tool is. */
export const seatTool = {
  capture: () => captureSeat(controls),
  available: seatVoiceAvailable,
  onChange: (listener: () => void) => onAvailability(seatVoiceAvailable, listener),
};

/** Whether the Tactical HUD is set to show in a headset, so there are panels to place. */
function seatVoiceAvailable() {
  const { ready, configuration, config } = useHud.getState();
  return desktop && ready && includesHeadset((configuration ?? config).vr.target);
}

export async function captureSeat(
  controls: SeatControls,
  waitMs = captureWaitMs,
): Promise<SeatVoiceState | Refusal> {
  const { ready, busy, configuration, config, production } = controls.getState();
  if (!ready || busy || configuration)
    return refusal('not_ready', 'The Tactical HUD is loading, busy or being configured.');
  const off = headsetOff(config);
  if (off) return notCaptured(off);
  const vehicle = production?.adaptive?.context.vehicle ?? 'unknown';
  // WHY: a capture waits up to `waitMs` for the renderer. Holding the HUD busy meanwhile, as its own actions do,
  // makes the mirror tool answer `not_ready` and disables the Tactical HUD page's buttons until it is done, so
  // nothing else changes the mirror or the position under it. Emergency hide still works.
  controls.hold(true);
  const { answer, mirrorBack } = await capture(controls, vehicle, waitMs).finally(() =>
    controls.hold(false),
  );
  // WHY: the renderer drops the mirror with the old position, so one that was on is asked back in its new place,
  // once the HUD is no longer busy, which its mirror action requires. Whether it comes back is not reported: the
  // capture has already succeeded, and the commander can ask for the mirror.
  if (mirrorBack) await controls.showMirror();
  return answer;
}

/**
 * Forgets the old position, if there is one, and captures the new one. `mirrorBack` is whether a mirror that was on
 * must be asked back after a successful capture.
 */
async function capture(
  { calibrate, read }: SeatControls,
  vehicle: HudVehicle,
  waitMs: number,
): Promise<{ answer: SeatVoiceState; mirrorBack: boolean }> {
  const before = await read();
  const blocked = blockedBy(before, vehicle);
  if (blocked) return { answer: notCaptured(blocked), mirrorBack: false };

  const deadline = Date.now() + waitMs;
  const calibrated = async (wanted: boolean) => {
    for (;;) {
      const status = await read();
      if (status.vr.calibrated === wanted || Date.now() >= deadline) return status;
      await new Promise((resolve) => setTimeout(resolve, statusPollMs));
    }
  };
  // WHY: the renderer reports only whether it holds a position, not which. Forgetting the old one first makes the
  // new one visible in its status; a capture it refuses would lose the old one anyway. A forget request the renderer
  // is too slow for stays set and still takes effect later, so a `failed` answer may have lost it too.
  if (before.vr.calibrated) {
    calibrate(0);
    if ((await calibrated(false)).vr.calibrated)
      return { answer: notCaptured('failed'), mirrorBack: false };
  }
  calibrate(newCalibrationRequest());
  const after = await calibrated(true);
  if (after.vr.calibrated)
    return {
      answer: { ok: true, captured: true, reason: 'captured' },
      mirrorBack: mirrorState(before).requested === true,
    };
  const reason = after.vr.reason === 'parent-suppressed' ? suppressed(vehicle) : 'failed';
  return { answer: notCaptured(blockedBy(after, vehicle) ?? reason), mirrorBack: false };
}

function notCaptured(reason: SeatVoiceReason): SeatVoiceState {
  return { ok: true, captured: false, reason };
}

/** What would make the renderer refuse the capture right now, as far as its status tells. */
function blockedBy(status: SeatStatus, vehicle: HudVehicle): SeatVoiceReason | undefined {
  const { emergency, test, vr } = status;
  if (emergency) return 'emergency_hidden';
  if (test || vr.reason === 'disabled') return 'unavailable';
  if (!vr.headset || !vr.tracking) return 'headset_unavailable';
  if (vr.dashboard) return 'suppressed';
  if (!vr.gameScene) return 'not_in_cockpit';
  if (vr.reason !== 'parent-suppressed') return undefined;
  // WHY: suppressed cards refuse a capture only without the mirror. With it, the renderer also takes one while the
  // mirror's own gate is open, as in hyperspace or with the cards replaced by the mirror. The gate is not in the
  // status, but the mirror reaches these two states only with it shut, and names them as the mirror tool does. Any
  // other leaves the renderer to decide.
  if (vr.mirrorReason === 'disabled') return suppressed(vehicle);
  if (vr.mirrorReason === 'mirror-ineligible') return 'not_in_cockpit';
  return vr.mirrorReason === 'parent-suppressed' ? 'suppressed' : undefined;
}

/**
 * Suppressed cards say nothing of why. The vehicle tells a commander out of a ship or fighter apart, so the answer
 * is `not_in_cockpit`, as the mirror tool gives for the same situation, rather than `suppressed`.
 */
function suppressed(vehicle: HudVehicle): 'suppressed' | 'not_in_cockpit' {
  return outOfCockpit.includes(vehicle) ? 'not_in_cockpit' : 'suppressed';
}
