import { expect, it } from 'vitest';
import { combatHardpoints } from './combat-hardpoints';
import type { Commander } from './types';
const ship = (Modules: unknown[]) =>
  ({
    current_ship: '1',
    ships: { '1': { Ship: 'federation_corvette', Modules } },
  }) as unknown as Commander;
it('groups only identical recorded counts and never fills missing ammo from capacity', () => {
  const rows = combatHardpoints(
    ship([
      {
        Slot: 'HugeHardpoint1',
        Item: 'hpt_multicannon_gimbal_huge',
        AmmoInClip: 90,
        AmmoInHopper: 2010,
      },
      {
        Slot: 'HugeHardpoint2',
        Item: 'hpt_multicannon_gimbal_huge',
        AmmoInClip: 90,
        AmmoInHopper: 2010,
      },
      {
        Slot: 'LargeHardpoint1',
        Item: 'hpt_multicannon_gimbal_huge',
        AmmoInClip: 10,
        AmmoInHopper: 0,
      },
      { Slot: 'MediumHardpoint1', Item: 'hpt_railgun_fixed_medium' },
      { Slot: 'TinyHardpoint1', Item: 'hpt_chafflauncher_tiny', AmmoInClip: 1, AmmoInHopper: 10 },
    ]),
  );
  expect(rows).toHaveLength(3);
  expect(rows[0]).toMatchObject({
    count: 2,
    clip: 90,
    reserve: 2010,
    ammo: 'recorded',
    baseDamage: 'Kinetic',
  });
  expect(rows[1]).toMatchObject({ count: 1, clip: 10, reserve: 0 });
  expect(rows[2]).toMatchObject({ clip: null, reserve: null, ammo: 'unknown' });
});
it('distinguishes energy, fuel-fed, zero, partial and unsupported observations', () => {
  const rows = combatHardpoints(
    ship([
      {
        Slot: 'LargeHardpoint1',
        Item: 'hpt_beamlaser_fixed_large',
        AmmoInClip: 0,
        AmmoInHopper: 0,
      },
      {
        Slot: 'MediumHardpoint1',
        Item: 'hpt_railgun_fixed_medium',
        AmmoInClip: 1,
        AmmoInHopper: 80,
        Engineering: { ExperimentalEffect: 'special_plasma_slug' },
      },
      {
        Slot: 'HugeHardpoint1',
        Item: 'hpt_multicannon_gimbal_huge',
        AmmoInClip: 0,
        AmmoInHopper: 0,
      },
      {
        Slot: 'HugeHardpoint2',
        Item: 'hpt_multicannon_gimbal_huge',
        AmmoInClip: -1,
        AmmoInHopper: 20,
      },
      { Slot: 'SmallHardpoint1', Item: 'unsupported_weapon' },
    ]),
  );
  expect(rows.map((r) => r.ammo)).toEqual(['energy', 'fuel', 'recorded', 'recorded', 'unknown']);
  expect(rows[3].clip).toBeNull();
  expect(rows[4].baseDamage).toBe('Unavailable');
  expect(rows[4].damage).toBeNull();
  expect(rows.slice(0, 4).every((r) => r.damage?.length)).toBe(true);
  expect(combatHardpoints(ship([]))).toEqual([]);
  expect(combatHardpoints()).toEqual([]);
});
it('keeps different engineering and recorded enabled states separate', () => {
  const Modules = [{}, { On: false }, { Engineering: { BlueprintName: 'Weapon_Overcharged' } }].map(
    (extra, i) => ({
      Slot: `LargeHardpoint${i + 1}`,
      Item: 'hpt_multicannon_gimbal_huge',
      AmmoInClip: 90,
      AmmoInHopper: 2010,
      ...extra,
    }),
  );
  expect(combatHardpoints(ship(Modules))).toHaveLength(3);
});
