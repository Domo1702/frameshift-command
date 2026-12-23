import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  controlMirror,
  mirrorVoiceAvailable,
  onAvailability,
  type MirrorVoiceAction,
} from './mirror-voice';
import { defaults, type Config } from './tactical-hud/model';
import { useHud } from './tactical-hud/store';

vi.mock('./bridge', () => ({ desktop: true, command: vi.fn() }));

type Status = { emergency: boolean; test: boolean; vr: { mirrorReason: string } };

const flying = (): Config => {
  const config = defaults();
  return { ...config, enabled: true, vr: { ...config.vr, target: 'headset', mirror: true } };
};

/** A renderer in state `reason`; `after` are the states it reports, one a poll, once a request was sent. */
function mirror(
  reason: string,
  after: string[] = [],
  {
    config = flying(),
    status = {},
    ...state
  }: {
    config?: Config;
    status?: Partial<Status>;
    ready?: boolean;
    busy?: boolean;
    configuration?: Config | null;
  } = {},
) {
  let current = reason;
  let sent = false;
  const act = vi.fn<(action: 'mirror-show' | 'mirror-hide') => Promise<boolean>>(() => {
    sent = true;
    return Promise.resolve(true);
  });
  const read = vi.fn(() => {
    if (sent) current = after.shift() ?? current;
    return Promise.resolve({
      emergency: false,
      test: false,
      ...status,
      vr: { mirrorReason: current },
    });
  });
  const getState = () => ({ ready: true, busy: false, configuration: null, config, ...state });
  const ask = async (action: MirrorVoiceAction) => {
    const answer = controlMirror(action, { getState, act, read });
    await vi.runAllTimersAsync();
    return answer;
  };
  return { act, read, ask };
}
const state = (requested: boolean | null, visible: boolean | null, reason: string) => ({
  ok: true,
  requested,
  visible,
  reason,
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('shows the mirror, answering once the renderer reports it drawing', async () => {
  const { act, ask } = mirror('mirror-hidden', ['mirror-hidden', 'mirror-starting', 'visible']);
  await expect(ask('show')).resolves.toEqual(state(true, true, 'visible'));
  expect(act).toHaveBeenCalledExactlyOnceWith('mirror-show');
});

it('hides the mirror, answering once the renderer reports it hidden', async () => {
  const { act, ask } = mirror('visible', ['visible', 'mirror-hidden']);
  await expect(ask('hide')).resolves.toEqual(state(false, false, 'hidden'));
  expect(act).toHaveBeenCalledExactlyOnceWith('mirror-hide');
});

it('hides a mirror that a cockpit panel suppresses, so it does not return', async () => {
  const { act, ask } = mirror('parent-suppressed', ['mirror-hidden']);
  await expect(ask('hide')).resolves.toEqual(state(false, false, 'hidden'));
  expect(act).toHaveBeenCalledOnce();
});

it('toggles from what the renderer reports', async () => {
  const off = mirror('mirror-hidden', ['visible']);
  await expect(off.ask('toggle')).resolves.toEqual(state(true, true, 'visible'));
  expect(off.act).toHaveBeenCalledWith('mirror-show');
  const on = mirror('parent-suppressed', ['mirror-hidden']);
  await expect(on.ask('toggle')).resolves.toEqual(state(false, false, 'hidden'));
  expect(on.act).toHaveBeenCalledWith('mirror-hide');
});

it('reports the state without changing it', async () => {
  const { act, ask } = mirror('parent-suppressed');
  await expect(ask('status')).resolves.toEqual(state(true, false, 'suppressed'));
  expect(act).not.toHaveBeenCalled();
});

it('does not send a second request for a mirror that is already on', async () => {
  const { act, ask } = mirror('visible');
  await expect(ask('show')).resolves.toEqual(state(true, true, 'visible'));
  expect(act).not.toHaveBeenCalled();
});

describe('a mirror that cannot be shown', () => {
  it.each([
    ['calibration-required', 'calibration_required'],
    ['mirror-ineligible', 'not_in_cockpit'],
    ['unverified-scene', 'not_in_cockpit'],
    ['headset-unavailable', 'headset_unavailable'],
    ['runtime-inactive', 'headset_unavailable'],
    ['disabled', 'unavailable'],
    ['something-new', 'unavailable'],
    ['constructor', 'unavailable'],
  ])('answers %s with %s and sends nothing the renderer would drop', async (reason, spoken) => {
    const { act, ask } = mirror(reason);
    await expect(ask('show')).resolves.toEqual(state(false, false, spoken));
    expect(act).not.toHaveBeenCalled();
  });

  it('names Emergency hide, and a test preview as unavailable', async () => {
    const hidden = mirror('mirror-hidden', [], { status: { emergency: true } });
    await expect(hidden.ask('show')).resolves.toEqual(state(false, false, 'emergency_hidden'));
    const testing = mirror('mirror-hidden', [], { status: { test: true } });
    await expect(testing.ask('show')).resolves.toEqual(state(false, false, 'unavailable'));
    expect(hidden.act).not.toHaveBeenCalled();
  });

  it('names the setting that keeps it off before asking the renderer', async () => {
    const config = flying();
    for (const [changed, reason] of [
      [{ ...config, enabled: false }, 'hud_off'],
      [{ ...config, mode: 'disabled' }, 'hud_off'],
      [{ ...config, vr: { ...config.vr, target: 'desktop' } }, 'vr_off'],
      [{ ...config, vr: { ...config.vr, target: 'disabled' } }, 'vr_off'],
    ] as const) {
      const { read, ask } = mirror('disabled', [], { config: changed });
      await expect(ask('show')).resolves.toEqual(state(false, false, reason));
      expect(read).not.toHaveBeenCalled();
    }
  });

  it('refuses when it never appears', async () => {
    const { ask } = mirror('mirror-hidden');
    await expect(ask('show')).resolves.toMatchObject({ ok: false, code: 'mirror_failed' });
  });

  it('reports a mirror still starting, or failing, after the wait', async () => {
    const slow = mirror('mirror-hidden', ['mirror-starting']);
    await expect(slow.ask('show')).resolves.toEqual(state(true, false, 'starting'));
    const minimised = mirror('mirror-hidden', ['mirror-source']);
    await expect(minimised.ask('show')).resolves.toEqual(state(true, false, 'window_unavailable'));
  });
});

it('does not guess the state a shortcut conflict hides', async () => {
  const busy = mirror('mirror-key-busy');
  await expect(busy.ask('toggle')).resolves.toEqual(state(null, null, 'shortcut_busy'));
  expect(busy.act).not.toHaveBeenCalled();
  await expect(busy.ask('show')).resolves.toEqual(state(null, null, 'shortcut_busy'));
  expect(busy.act).toHaveBeenCalledExactlyOnceWith('mirror-show');
});

it('refuses while the HUD is loading, busy or being configured, and when the renderer refuses', async () => {
  for (const blocked of [{ ready: false }, { busy: true }, { configuration: flying() }]) {
    const { act, ask } = mirror('mirror-hidden', [], blocked);
    await expect(ask('show')).resolves.toMatchObject({ ok: false, code: 'not_ready' });
    expect(act).not.toHaveBeenCalled();
  }
  const { act, ask } = mirror('mirror-hidden');
  act.mockResolvedValueOnce(false);
  await expect(ask('show')).resolves.toMatchObject({ ok: false, code: 'mirror_failed' });
});

it('is available only on Windows with the mirror enabled, and says when that changes', () => {
  const original = useHud.getState();
  const userAgent = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Windows NT 10.0');
  try {
    useHud.setState({ ready: true, configuration: null, config: defaults() });
    const changed = vi.fn();
    const stop = onAvailability(mirrorVoiceAvailable, changed);
    expect(mirrorVoiceAvailable()).toBe(false);
    useHud.setState({ config: flying() });
    expect(mirrorVoiceAvailable()).toBe(true);
    useHud.setState({ now: 1 });
    expect(changed).toHaveBeenCalledOnce();
    stop();
    userAgent.mockReturnValue('X11; Linux x86_64');
    expect(mirrorVoiceAvailable()).toBe(false);
  } finally {
    useHud.setState(original);
    userAgent.mockRestore();
  }
});
