import { expect, it } from 'vitest';
import { maxVoicePowerTargets, voicePowerTargets } from './powerplay-voice';
import type { PowerSystem } from './powerplay';
import type { SavedPowerTarget } from './powerplay-workspace';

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
