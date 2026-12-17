import { expect, it } from 'vitest';
import { catalog, componentName, moduleBySymbol, shipCatalogKey, shipName } from './catalog';
import { compatible, evaluate, newBuild, preset, slotsFor } from './builder';
import { exportSlef, importSlef, journalSlots } from './slef';
import { recordedDraft } from './ships-studio';

const module = (symbol: string) => moduleBySymbol.get(symbol.toLowerCase())!;
const hull = 'mediumsmuggler01';

// The functional modules of a commander's Copperhead, as its first journal Loadout recorded them
// (UnladenMass 543.3 t, CargoCapacity 288 t, MaxJumpRange 24.71 ly; no engineering).
const recorded = {
  Ship: 'mediumsmuggler01',
  Modules: [
    ['LargeHardpoint1', 'hpt_multicannon_gimbal_large'],
    ['LargeHardpoint2', 'hpt_multicannon_gimbal_large'],
    ['MediumHardpoint1', 'hpt_pulselaser_gimbal_medium'],
    ['MediumHardpoint2', 'hpt_pulselaser_gimbal_medium'],
    ['MediumHardpoint3', 'hpt_multicannon_gimbal_medium'],
    ['MediumHardpoint4', 'hpt_multicannon_gimbal_medium'],
    ['TinyHardpoint1', 'hpt_chafflauncher_tiny'],
    ['TinyHardpoint2', 'hpt_shieldbooster_size0_class5'],
    ['TinyHardpoint3', 'hpt_scanjammer'],
    ['TinyHardpoint4', 'hpt_manifestscanneutraliser'],
    ['Armour', 'mediumsmuggler01_armour_grade3'],
    ['PowerPlant', 'int_powerplant_size6_class5'],
    ['MainEngines', 'int_engine_size6_class5'],
    ['FrameShiftDrive', 'int_hyperdrive_overcharge_size5_class5'],
    ['LifeSupport', 'int_lifesupport_size4_class5'],
    ['PowerDistributor', 'int_powerdistributor_size5_class5'],
    ['Radar', 'int_sensors_size6_class5'],
    ['FuelTank', 'int_fueltank_size5_class3'],
    ['Slot01_Size6', 'int_cargorack_size6_class1'],
    ['Slot02_Size6', 'int_largecargorack_size6_class1'],
    ['Slot03_Size5', 'int_largecargorack_size5_class1'],
    ['Slot04_Size5', 'int_cargorack_size5_class1'],
    ['Slot05_Size5', 'int_cargorack_size5_class1'],
    ['Slot06_Size5', 'int_shieldgenerator_size5_class5'],
    ['Slot07_Size4', 'int_fuelscoop_size4_class5'],
    ['Slot08_Size4', 'int_cargorack_size4_class1'],
    ['Slot09_Size2', 'int_silentrunning_mkii_size2_class3'],
    ['Slot10_Size1', 'int_dockingcomputer_advanced'],
    ['PlanetaryApproachSuite', 'int_planetapproachsuite_advanced'],
    ['CargoHatch', 'modularcargobaydoor'],
  ].map(([Slot, Item]) => ({ Slot, Item, On: true })),
};

it('resolves the journal hull to its own catalogue entry', () => {
  for (const symbol of ['MediumSmuggler01', 'mediumsmuggler01', '$MediumSmuggler01_name;'])
    expect(shipCatalogKey(symbol)).toBe(hull);
  expect(shipName('MediumSmuggler01')).toBe('Copperhead');
  expect(catalog.ships[hull].properties.class).toBe(2); // Medium landing pad.
});

it('maps every module of a recorded loadout and matches the game’s mass and cargo', () => {
  const draft = recordedDraft(recorded);
  expect(draft.ship).toBe(hull);
  expect(draft.importWarnings ?? []).toEqual([]);
  expect(draft.bulkhead).toBe(2);
  expect(Object.keys(draft.modules)).toHaveLength(recorded.Modules.length - 2); // Less armour and hatch.
  const stats = evaluate({ ...draft, fuel: 32 });
  expect(stats.errors).toEqual([]);
  expect(stats.mass).toBeCloseTo(543.3, 1);
  expect(stats.cargoCapacity).toBe(288);
  expect(stats.fuelCapacity).toBe(32);
  // One jump's fuel (the 5A SCO drive's 5.2 t); the game leaves the 0.63 t reserve out, the planner counts it.
  expect(evaluate({ ...draft, fuel: 5.2 }).range).toBeCloseTo(24.71, 1);
});

it('takes Mk II Cargo Racks only in its one size-6 and one size-5 cargo-capable slot', () => {
  const slots = slotsFor(hull);
  const six = module('Int_LargeCargoRack_Size6_Class1'),
    five = module('Int_LargeCargoRack_Size5_Class1');
  expect(five.cargo).toBe(48);
  expect(componentName(five.symbol)).toBe('5D Mk II Cargo Rack');
  expect(slots.filter((s) => compatible(s, six)).map((s) => s.id)).toEqual(['internal:1']);
  // Confirmed in game: a size-5 rack also fits the cargo-capable size-6 slot.
  expect(slots.filter((s) => compatible(s, five)).map((s) => s.id)).toEqual([
    'internal:1',
    'internal:2',
  ]);
  // Those slots stay ordinary: the recorded ship later fitted a shield generator in Slot02_Size6.
  const shield = module('Int_ShieldGenerator_Size6_Class3_Fast');
  expect(
    compatible(
      slots.find((s) => s.id === 'internal:1')!,
      shield,
    ),
  ).toBe(true);
  expect(slotsFor('imperial_corsair').some((s) => compatible(s, five))).toBe(false);
  expect(slotsFor('python').some((s) => compatible(s, six))).toBe(false);
});

it('keeps its own modules to the Copperhead and lets the Scanner Scrambler fit any hull', () => {
  const neutraliser = module('Hpt_ManifestScanNeutraliser'),
    scrambler = module('Hpt_ScanJammer'),
    stabiliser = module('Int_SilentRunning_MkII_Size2_Class3');
  expect(slotsFor(hull).filter((s) => compatible(s, neutraliser))).toHaveLength(4);
  expect(slotsFor('imperial_corsair').some((s) => compatible(s, neutraliser))).toBe(false);
  expect(slotsFor('imperial_corsair').some((s) => compatible(s, scrambler))).toBe(true);
  // Confirmed in game: only the size-2 slot offers it.
  expect(
    slotsFor(hull)
      .filter((s) => compatible(s, stabiliser))
      .map((s) => s.id),
  ).toEqual(['internal:8']);
  expect(slotsFor('imperial_corsair').some((s) => compatible(s, stabiliser))).toBe(false);
  expect(componentName('$hpt_manifestscanneutraliser_name;')).toBe('0E Manifest Scan Neutraliser');
});

it('numbers journal slots as the game does and round-trips all five bulkheads', () => {
  const slots = journalSlots(hull);
  expect(slots.get('slot01_size6')).toBe('internal:0');
  expect(slots.get('slot03_size5')).toBe('internal:2');
  expect(slots.get('slot10_size1')).toBe('internal:9');
  expect(slots.get('planetaryapproachsuite')).toBe('internal:10');
  expect(slots.get('tinyhardpoint4')).toBe('hardpoint:9');
  const draft = recordedDraft(recorded);
  const exported = exportSlef(draft);
  expect(importSlef(exported)[0].modules).toEqual(draft.modules);
  const suffixes = ['grade1', 'grade2', 'grade3', 'mirrored', 'reactive'];
  for (const [i, suffix] of suffixes.entries()) {
    const build = newBuild(hull);
    build.bulkhead = i;
    const slef = exportSlef(build);
    expect(slef[0].data.Modules[0].Item).toBe(`${hull}_armour_${suffix}`);
    expect(importSlef(slef)[0].bulkhead).toBe(i);
  }
});

it('builds valid presets for the new hull', () => {
  for (const role of ['Trading', 'Combat', 'Exploration']) {
    const build = preset(newBuild(hull), role);
    expect(evaluate(build).errors, role).toEqual([]);
  }
});
