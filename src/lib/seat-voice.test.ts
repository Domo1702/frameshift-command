import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { onAvailability } from './mirror-voice';
import { captureSeat, seatVoiceAvailable } from './seat-voice';
import { defaults, type Config } from './tactical-hud/model';
import { useHud } from './tactical-hud/store';

vi.mock('./bridge', () => ({ desktop: true, command: vi.fn() }));

const flying = (vr: Partial<Config['vr']> = {}): Config => {
  const config = defaults();
  return { ...config, enabled: true, vr: { ...config.vr, target: 'headset', ...vr } };
};
const flight = {
  reason: 'calibration-required',
  mirrorReason: 'disabled',
  headset: true,
  tracking: true,
  dashboard: false,
  gameScene: true,
  calibrated: false,
};

/**
 * A renderer that acts on a capture request one poll after it was sent, as the real one does, and refuses it when
 * `accepts` is false.
 */
function renderer(
  vr: Partial<typeof flight> = {},
  {
    accepts = true,
    config = flying(),
    status = {},
    ...state
  }: {
    accepts?: boolean;
    config?: Config;
    status?: { emergency?: boolean; test?: boolean };
    ready?: boolean;
    busy?: boolean;
    configuration?: Config | null;
  } = {},
) {
  const current = { ...flight, ...vr };
  const requests: number[] = [];
  let pending: number | undefined;
  const showMirror = vi.fn().mockResolvedValue(true);
  const read = vi.fn(() => {
    const report = { emergency: false, test: false, ...status, vr: { ...current } };
    if (pending !== undefined) {
      current.calibrated = pending !== 0 && accepts;
      if (current.mirrorReason !== 'disabled') current.mirrorReason = 'mirror-hidden';
      pending = undefined;
    }
    return Promise.resolve(report);
  });
  const calibrate = (request: number) => {
    requests.push(request);
    pending = request;
  };
  const getState = () => ({ ready: true, busy: false, configuration: null, config, ...state });
  const capture = async () => {
    const answer = captureSeat({ getState, calibrate, showMirror, read });
    await vi.runAllTimersAsync();
    return answer;
  };
  return { requests, showMirror, capture };
}
const refused = (reason: string) => ({ ok: true, captured: false, reason });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('captures the position, answering once the renderer holds it', async () => {
  const { requests, showMirror, capture } = renderer();
  await expect(capture()).resolves.toEqual({ ok: true, captured: true, reason: 'captured' });
  expect(requests).toHaveLength(1);
  expect(requests[0]).toBeGreaterThan(0);
  expect(showMirror).not.toHaveBeenCalled();
});

it('forgets an old position first, so its status cannot pass for the new one', async () => {
  const accepted = renderer({ calibrated: true, reason: 'visible' });
  await expect(accepted.capture()).resolves.toMatchObject({ captured: true });
  expect(accepted.requests[0]).toBe(0);
  expect(accepted.requests[1]).toBeGreaterThan(0);
  const rejected = renderer({ calibrated: true, reason: 'visible' }, { accepts: false });
  await expect(rejected.capture()).resolves.toEqual(refused('failed'));
});

it('brings back a mirror that was on, and only then', async () => {
  const config = flying({ mirror: true });
  const on = renderer({ calibrated: true, reason: 'visible', mirrorReason: 'visible' }, { config });
  await expect(on.capture()).resolves.toMatchObject({ captured: true });
  expect(on.showMirror).toHaveBeenCalledOnce();
  const off = renderer(
    { calibrated: true, reason: 'visible', mirrorReason: 'mirror-hidden' },
    { config },
  );
  await expect(off.capture()).resolves.toMatchObject({ captured: true });
  expect(off.showMirror).not.toHaveBeenCalled();
});

it.each([
  [{ headset: false, reason: 'runtime-inactive' }, 'headset_unavailable'],
  [{ tracking: false, reason: 'tracking-unavailable' }, 'headset_unavailable'],
  [{ dashboard: true, reason: 'dashboard' }, 'suppressed'],
  [{ gameScene: false, reason: 'unverified-scene' }, 'not_in_cockpit'],
  [{ reason: 'parent-suppressed' }, 'suppressed'],
  [{ reason: 'disabled' }, 'unavailable'],
])('keeps the old position when %o would refuse the new one', async (vr, reason) => {
  const { requests, capture } = renderer({ calibrated: true, ...vr });
  await expect(capture()).resolves.toEqual(refused(reason));
  expect(requests).toEqual([]);
});

it('captures with the cards replaced by the mirror, whose suppression then means nothing', async () => {
  const config = flying({ mirror: true, mirrorAlongside: false });
  const vr = { reason: 'parent-suppressed', mirrorReason: 'calibration-required' };
  await expect(renderer(vr, { config }).capture()).resolves.toMatchObject({ captured: true });
  await expect(renderer(vr, { config, accepts: false }).capture()).resolves.toEqual(
    refused('suppressed'),
  );
});

it('names the setting, Emergency hide or test preview that keeps the panels away', async () => {
  const config = flying();
  for (const [options, reason] of [
    [{ config: { ...config, enabled: false } }, 'hud_off'],
    [{ config: flying({ target: 'desktop' }) }, 'vr_off'],
    [{ status: { emergency: true } }, 'emergency_hidden'],
    [{ status: { test: true } }, 'unavailable'],
  ] as const) {
    const { requests, capture } = renderer({}, options);
    await expect(capture()).resolves.toEqual(refused(reason));
    expect(requests).toEqual([]);
  }
});

it('refuses while the HUD is loading, busy or being configured', async () => {
  for (const state of [{ ready: false }, { busy: true }, { configuration: flying() }]) {
    const { requests, capture } = renderer({}, state);
    await expect(capture()).resolves.toMatchObject({ ok: false, code: 'not_ready' });
    expect(requests).toEqual([]);
  }
});

it('is available while the HUD is set to show in a headset, with the mirror off', () => {
  const original = useHud.getState();
  try {
    useHud.setState({ ready: true, configuration: null, config: flying({ target: 'desktop' }) });
    const changed = vi.fn();
    const stop = onAvailability(seatVoiceAvailable, changed);
    expect(seatVoiceAvailable()).toBe(false);
    useHud.setState({ config: flying({ target: 'automatic', mirror: false }) });
    expect(seatVoiceAvailable()).toBe(true);
    expect(changed).toHaveBeenCalledOnce();
    stop();
    useHud.setState({ ready: false });
    expect(seatVoiceAvailable()).toBe(false);
  } finally {
    useHud.setState(original);
  }
});
