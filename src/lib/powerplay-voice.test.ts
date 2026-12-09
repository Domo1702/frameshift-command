import { afterEach, describe, expect, it, vi } from 'vitest';
import { maxVoicePowerTargets, powerplayVoice, voicePowerTargets } from './powerplay-voice';
import type { PowerSystem } from './powerplay';
import {
  freshPowerWorkspace,
  usePowerWorkspace,
  type SavedPowerTarget,
} from './powerplay-workspace';
import { systemScope } from './system-workspace';
import { useApp } from './store';
import type { Commander, Snapshot } from './types';

// WHY: the workspace is read from the backend's preferences; here a test decides what loaded instead.
vi.mock('./powerplay-workspace', async (original) => ({
  ...(await original<typeof import('./powerplay-workspace')>()),
  loadPowerWorkspace: vi.fn(() => Promise.resolve()),
}));

const system = (id: string, name: string, x: number | null, extra: Partial<PowerSystem> = {}) =>
  ({
    id,
    name,
    coords: x == null ? null : [x, 0, 0],
    power: 'Aisling Duval',
    powers: [],
    state: 'Exploited',
    conflicts: {},
    observed_at: '2026-12-01T00:00:00Z',
    model: 'powerplay-2',
    ...extra,
    // WHY: a test record carries the fields the voice list reads, not every field of a live one.
  }) as unknown as PowerSystem;
const saved = (
  record: PowerSystem,
  priority: SavedPowerTarget['priority'] = 'Normal',
  type: SavedPowerTarget['type'] = 'All',
): SavedPowerTarget => ({
  id: record.id,
  record,
  note: 'my secret plan',
  priority,
  savedAt: '',
  type,
});

it('lists every target highest priority first, then nearest, then by name', () => {
  const { count, targets } = voicePowerTargets(
    [
      saved(system('1', 'Far normal', 50)),
      saved(system('2', 'Low near', 1), 'Low'),
      saved(system('3', 'High far', 90), 'High', 'Acquisition'),
      saved(system('4', 'Near normal', 10.04)),
      saved(system('5', 'Nowhere', null)),
      saved(system('6', 'Also near', 10.04)),
    ],
    {},
    [0, 0, 0],
  );
  expect(count).toBe(6);
  expect(targets.map((t) => t.system)).toEqual([
    'High far',
    'Also near',
    'Near normal',
    'Far normal',
    'Nowhere',
    'Low near',
  ]);
  expect(targets[0]).toEqual({
    system: 'High far',
    address: '3',
    priority: 'high',
    type: 'acquisition',
    distance: 90,
  });
  expect(targets[1]).toMatchObject({ type: null, distance: 10 });
  expect(JSON.stringify(targets)).not.toContain('secret');
});

it('places a target by the newest journal record, and sends no address for a name id', () => {
  const { targets } = voicePowerTargets(
    [
      saved(system('670417429889', 'Diaguandri', null)),
      saved(system('spansh:x', 'Sol', null), 'Normal', 'Saved'),
    ],
    { other: system('670417429889', 'Diaguandri', 5) },
    [0, 0, 0],
  );
  expect(targets[0]).toMatchObject({ system: 'Diaguandri', address: '670417429889', distance: 5 });
  expect(targets[1]).toMatchObject({ address: null, type: null, distance: null });
});

it(`sends at most ${maxVoicePowerTargets} and counts them all`, () => {
  const many = Array.from({ length: 60 }, (_, i) => saved(system(String(i + 1), `S${i}`, i)));
  const { count, targets } = voicePowerTargets(many, {}, [0, 0, 0]);
  expect(count).toBe(60);
  expect(targets).toHaveLength(maxVoicePowerTargets);
});

describe('powerplayVoice.targets', () => {
  // WHY: the voice tool reads only the commander's id, system and Powerplay record from a snapshot.
  const commander = {
    id: 'F1234567:Jameson',
    system: { StarSystem: 'Sol', StarPos: [0, 0, 0] },
  } as unknown as Commander;
  const snapshot = (demo: boolean) =>
    // WHY: as above, only the active commander and the replay flag are read.
    ({
      demo,
      state: { active: commander.id, commanders: { [commander.id]: commander } },
    }) as unknown as Snapshot;
  const scope = systemScope(commander, false);
  afterEach(() => {
    useApp.setState({ snapshot: null });
    usePowerWorkspace.setState({ entries: {}, loaded: {} });
  });

  it('passes the commander refusals on as they are', async () => {
    await expect(powerplayVoice.targets()).resolves.toMatchObject({ ok: false, code: 'not_ready' });
    useApp.setState({ snapshot: snapshot(true) });
    await expect(powerplayVoice.targets()).resolves.toMatchObject({ ok: false, code: 'simulated' });
  });

  it('answers lookup_failed when the saved targets did not load', async () => {
    useApp.setState({ snapshot: snapshot(false) });
    await expect(powerplayVoice.targets()).resolves.toEqual({
      ok: false,
      code: 'lookup_failed',
      message: 'FrameShift could not read its targets.',
    });
  });

  it('lists the loaded targets for the game account playing', async () => {
    useApp.setState({ snapshot: snapshot(false) });
    usePowerWorkspace.setState({
      entries: {
        [scope]: {
          ...freshPowerWorkspace(),
          targets: [saved(system('670417429889', 'Diaguandri', 3), 'High', 'Acquisition')],
        },
      },
      loaded: { [scope]: true },
    });
    await expect(powerplayVoice.targets()).resolves.toEqual({
      ok: true,
      fid: 'F1234567',
      count: 1,
      targets: [
        {
          system: 'Diaguandri',
          address: '670417429889',
          priority: 'high',
          type: 'acquisition',
          distance: 3,
        },
      ],
    });
  });
});
