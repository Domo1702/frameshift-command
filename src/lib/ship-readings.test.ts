import { expect, it } from 'vitest';
import { shipReadings } from './ship-readings';
import type { Commander } from './types';
/** The current ship's fitted modules (the fixture always has a loadout). */
const fitted = (commander: Commander) => commander.ships['1'].Modules ?? [];
const c = (): Commander =>
  ({
    current_ship: '1',
    ships: {
      '1': {
        Ship: 'sidewinder',
        timestamp: '2026-10-13T12:00:00Z',
        MaxJumpRange: 25.5,
        UnladenMass: 50,
        Modules: [
          { Slot: 'SmallHardpoint1', Item: 'hpt_beamlaser_fixed_small', On: true },
          { Slot: 'Slot01_Size1', Item: 'int_shieldgenerator_size1_class1', On: true },
          { Slot: 'TinyHardpoint1', Item: 'hpt_shieldbooster_size0_class5', On: true },
        ],
      },
    },
    companion: {},
  }) as unknown as Commander;
it('uses actual engineered DPS and percent shield modifiers, with disabled modules excluded', () => {
  const commander = c();
  const modules = fitted(commander);
  modules[0].Engineering = {
    BlueprintName: 'Weapon_Efficient',
    Level: 5,
    Modifiers: [{ Label: 'DamagePerSecond', Value: 30.4 }],
  };
  modules[1].Engineering = {
    BlueprintName: 'ShieldGenerator_Reinforced',
    Level: 5,
    ExperimentalEffect: 'special_shield_health',
    Modifiers: [{ Label: 'ShieldGenStrength', Value: 120, OriginalValue: 80 }],
  };
  modules[2].Engineering = {
    BlueprintName: 'ShieldBooster_Thermic',
    Level: 5,
    Modifiers: [{ Label: 'DefenceModifierShieldMultiplier', Value: 26 }],
  };
  expect(shipReadings(commander).dps).toBe(30.4);
  expect(shipReadings(commander).shield).toBeCloseTo(60.48, 2);
  modules[0].On = false;
  modules[2].On = false;
  expect(shipReadings(commander).dps).toBe(0);
  expect(shipReadings(commander).shield).toBeCloseTo(48, 2);
});
it('keeps incomplete, stale, unknown weapon and unsupported engineering values unavailable', () => {
  const commander = c();
  fitted(commander)[0].Item = 'unknown_weapon';
  expect(shipReadings(commander).dps).toBeNull();
  fitted(commander)[1].Engineering = {
    BlueprintName: 'ShieldGenerator_Reinforced',
    Level: 5,
  };
  expect(shipReadings(commander).shield).toBeNull();
  commander.ships['1'].loadout_status = 'Changed since last Loadout';
  expect(shipReadings(commander).shield).toBeNull();
  expect(shipReadings(commander).range).toBe(25.5);
  delete commander.ships['1'].Modules;
  expect(shipReadings(commander).dps).toBeNull();
});
it('uses unchanged shield strength for resistance engineering with Fast Charge, while requiring strength-changing modifiers', () => {
  const commander = c();
  commander.ships['1'].Ship = 'smallcombat01_nx';
  const shield = fitted(commander)[1];
  shield.Item = 'int_shieldgenerator_size5_class3_fast';
  shield.Engineering = {
    BlueprintName: 'ShieldGenerator_Thermic',
    Level: 3,
    ExperimentalEffect: 'special_shield_regenerative',
    Modifiers: [{ Label: 'RegenRate', Value: 2.5 }],
  };
  expect(shipReadings(commander).shield).toBeCloseTo(225 * 1.4 * 1.2);
  for (const effect of [
    'special_shield_health',
    'special_shield_efficient',
    'special_shield_thermic',
    'special_shield_kinetic',
    'unknown_future_experimental',
  ]) {
    shield.Engineering.ExperimentalEffect = effect;
    expect(shipReadings(commander).shield).toBeNull();
  }
  shield.Engineering.ExperimentalEffect = 'special_shield_regenerative';
  shield.Engineering.BlueprintName = 'ShieldGenerator_Reinforced';
  expect(shipReadings(commander).shield).toBeNull();
});
it('uses current fuel/cargo only for a matching fresh main-ship status and otherwise labels the journal maximum', () => {
  const commander = c();
  fitted(commander).push({
    Slot: 'FrameShiftDrive',
    Item: 'int_hyperdrive_size2_class5',
    On: true,
  });
  commander.companion.Status = {
    frameshift_ship_id: '1',
    timestamp: '2026-10-13T12:01:00Z',
    Fuel: { FuelMain: 2, FuelReservoir: 0.1 },
    Cargo: 0,
    Flags: 1 << 24,
  };
  const light = shipReadings(commander);
  expect(light.rangeBasis).toContain('Current unboosted');
  commander.companion.Status.Cargo = 10;
  expect(shipReadings(commander).range).toBeLessThan(light.range!);
  commander.companion.Status.frameshift_ship_id = '2';
  expect(shipReadings(commander).range).toBe(25.5);
  expect(shipReadings(commander).rangeBasis).toContain('maximum');
});

it('keeps shields and weapons visible after utility engineering but does not calculate range from stale mass', () => {
  const commander = c();
  fitted(commander).push({
    Slot: 'FrameShiftDrive',
    Item: 'int_hyperdrive_size2_class5',
    On: true,
  });
  commander.companion.Status = {
    frameshift_ship_id: '1',
    timestamp: '2026-10-13T12:01:00Z',
    Fuel: { FuelMain: 2, FuelReservoir: 0.1 },
    Cargo: 0,
    Flags: 1 << 24,
  };
  const before = shipReadings(commander);
  const ship = commander.ships['1'];
  ship.loadout_status = 'Changed since last Loadout; cached';
  ship.loadout_stale_stats = ['range'];
  expect(shipReadings(commander)).toMatchObject({
    dps: before.dps,
    shield: before.shield,
    range: 25.5,
  });
  expect(before.shield).toBeGreaterThan(0);
  expect(shipReadings(commander).rangeBasis).toContain('Last journal');
  ship.loadout_stale_stats.push('shield');
  expect(shipReadings(commander)).toMatchObject({ dps: before.dps, shield: null });
  ship.loadout_stale_stats = ['range', 'dps'];
  expect(shipReadings(commander)).toMatchObject({ dps: null, shield: before.shield });
  delete ship.loadout_stale_stats;
  expect(shipReadings(commander)).toMatchObject({ dps: null, shield: null });
});
