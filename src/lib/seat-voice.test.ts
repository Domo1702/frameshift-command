import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { HudVehicle } from './generated/HudVehicle';
import { captureSeat, seatTool } from './seat-voice';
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
 * `accepts` is false. With `forgets` false it keeps its old position when asked to forget it.
 */
function renderer(
  vr: Partial<typeof flight> = {},
  {
    accepts = true,
    forgets = true,
    config = flying(),
    status = {},
    vehicle,
    ...state
  }: {
    accepts?: boolean;
    forgets?: boolean;
    config?: Config;
    /** Where the adaptive HUD places the commander; without it, it has no view yet. */
    vehicle?: HudVehicle;
    status?: { emergency?: boolean; test?: boolean };
    ready?: boolean;
    busy?: boolean;
    configuration?: Config | null;
  } = {},
) {
  const current = { ...flight, ...vr };
  const requests: number[] = [];
  let pending: number | undefined;
  const held: boolean[] = [];
  const hold = vi.fn((busy: boolean) => held.push(busy));
  const showMirror = vi.fn(() => Promise.resolve(held.at(-1) === false));
  const read = vi.fn(() => {
    const report = { emergency: false, test: false, ...status, vr: { ...current } };
    if (pending !== undefined) {
      current.calibrated = pending === 0 ? !forgets && current.calibrated : accepts;
      if (current.mirrorReason !== 'disabled') current.mirrorReason = 'mirror-hidden';
      pending = undefined;
    }
    return Promise.resolve(report);
  });
  const calibrate = (request: number) => {
    requests.push(request);
    pending = request;
  };
  const production = vehicle ? { adaptive: { context: { vehicle } } } : null;
  const getState = () => ({
    ready: true,
    busy: false,
    configuration: null,
    config,
    production,
    ...state,
  });
  const capture = async () => {
    const answer = captureSeat({ getState, hold, calibrate, showMirror, read });
    // Settled together, so an answer that rejects while the timers run is handled.
    await Promise.allSettled([answer, vi.runAllTimersAsync()]);
    return answer;
  };
  return { requests, held, read, showMirror, capture };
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

it('fails without asking for a new position when the old one is not forgotten', async () => {
  const { requests, capture } = renderer(
    { calibrated: true, reason: 'visible' },
    { forgets: false },
  );
  await expect(capture()).resolves.toEqual(refused('failed'));
  expect(requests).toEqual([0]);
});

it('brings back a mirror that was on, and only then', async () => {
  const on = renderer({ calibrated: true, reason: 'visible', mirrorReason: 'visible' });
  await expect(on.capture()).resolves.toMatchObject({ captured: true });
  expect(on.showMirror).toHaveBeenCalledOnce();
  const off = renderer({ calibrated: true, reason: 'visible', mirrorReason: 'mirror-hidden' });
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

it('captures with parent-suppressed cards while the mirror reports a state its open gate allows', async () => {
  for (const mirrorReason of ['mirror-hidden', 'calibration-required']) {
    const { requests, capture } = renderer({ reason: 'parent-suppressed', mirrorReason });
    await expect(capture()).resolves.toMatchObject({ captured: true });
    expect(requests).toHaveLength(1);
  }
  const vr = { reason: 'parent-suppressed', mirrorReason: 'calibration-required' };
  await expect(renderer(vr, { accepts: false }).capture()).resolves.toEqual(refused('suppressed'));
});

it.each([
  ['parent-suppressed', 'suppressed'],
  ['mirror-ineligible', 'not_in_cockpit'],
])(
  'keeps the old position when the mirror reports %s, whose gate is shut too, naming it %s as the mirror tool does',
  async (mirrorReason, reason) => {
    const { requests, capture } = renderer({
      calibrated: true,
      reason: 'parent-suppressed',
      mirrorReason,
    });
    await expect(capture()).resolves.toEqual(refused(reason));
    expect(requests).toEqual([]);
  },
);

it.each([
  ['srv', 'not_in_cockpit'],
  ['planetaryFoot', 'not_in_cockpit'],
  ['stationFoot', 'not_in_cockpit'],
  ['unsupported', 'not_in_cockpit'],
  ['mainShip', 'suppressed'],
  ['fighter', 'suppressed'],
  ['unknown', 'suppressed'],
] as const)(
  'names suppressed cards in a %s as %s, as the mirror tool names the same place',
  async (vehicle, reason) => {
    const { requests, capture } = renderer(
      { calibrated: true, reason: 'parent-suppressed' },
      { vehicle },
    );
    await expect(capture()).resolves.toEqual(refused(reason));
    expect(requests).toEqual([]);
  },
);

it('names a capture the renderer refuses outside a ship as not_in_cockpit', async () => {
  const vr = { reason: 'parent-suppressed', mirrorReason: 'calibration-required' };
  await expect(
    renderer(vr, { accepts: false, vehicle: 'planetaryFoot' }).capture(),
  ).resolves.toEqual(refused('not_in_cockpit'));
});

it('holds the HUD busy while it captures, and lets go before asking the mirror back', async () => {
  const { held, showMirror, capture } = renderer({
    calibrated: true,
    reason: 'visible',
    mirrorReason: 'visible',
  });
  await expect(capture()).resolves.toMatchObject({ captured: true });
  expect(held).toEqual([true, false]);
  await expect(showMirror.mock.results[0]?.value).resolves.toBe(true);
});

it('lets go of the HUD when reading the renderer fails', async () => {
  const { held, read, capture } = renderer();
  read.mockRejectedValueOnce(new Error('IPC unavailable'));
  await expect(capture()).rejects.toThrow('IPC unavailable');
  expect(held).toEqual([true, false]);
});

it('answers from the settings alone when they keep the panels out of the headset', async () => {
  const { held, read, capture } = renderer({}, { config: flying({ target: 'disabled' }) });
  await expect(capture()).resolves.toEqual(refused('vr_off'));
  expect(read).not.toHaveBeenCalled();
  expect(held).toEqual([]);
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
    const stop = seatTool.onChange(changed);
    expect(seatTool.available()).toBe(false);
    useHud.setState({ config: flying({ target: 'automatic', mirror: false }) });
    expect(seatTool.available()).toBe(true);
    expect(changed).toHaveBeenCalledOnce();
    stop();
    useHud.setState({ ready: false });
    expect(seatTool.available()).toBe(false);
  } finally {
    useHud.setState(original);
  }
});
