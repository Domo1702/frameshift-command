import { expect, it } from 'vitest';
import {
  catalog,
  componentName,
  componentSize,
  componentType,
  moduleBySymbol,
  shipCatalogKey,
} from './catalog';
import { compatible, evaluate, newBuild, preset, slotsFor } from './builder';
import { defense } from './defense';
import { exportSlef, importSlef, journalSlots } from './slef';
import { shipReadings } from './ship-readings';
import { recordedDraft } from './ships-studio';
import type { Commander } from './types';

const module = (symbol: string) => moduleBySymbol.get(symbol.toLowerCase())!;
const hull = 'anacondamkii';

it('uses the Mk II hull coefficient rather than stock fitted shield or original Anaconda', () => {
  expect(shipCatalogKey('$AnacondaMkII_name;')).toBe(hull);
  const c = {
    current_ship: '1',
    companion: {},
    ships: {
      '1': {
        Ship: 'AnacondaMkII',
        MaxJumpRange: 39.2384,
        Modules: [{ Slot: 'Slot03_Size7', Item: 'int_shieldgenerator_size7_class1', On: true }],
      },
    },
  } as unknown as Commander;
  const readings = shipReadings(c);
  expect(readings.range).toBe(39.2384);
  expect(readings.shield).toBeCloseTo(403, 0); // Independent stock fit published by Inara.
  expect(defense(newBuild(hull)).hull).toBe(1341); // 745 base × 1.8 stock alloy.
  c.ships['1'].Ship = 'anaconda';
  expect(shipReadings(c).shield).not.toBe(readings.shield);
});

it('round-trips all six distinct armour finishes and names the stock variant correctly', () => {
  const symbols = ['grade1_default', 'grade1', 'grade2', 'grade3', 'mirrored', 'reactive'];
  for (const [i, suffix] of symbols.entries()) {
    const item = `${hull}_armour_${suffix}`;
    const build = newBuild(hull);
    build.bulkhead = i;
    const slef = exportSlef(build);
    expect(slef[0].data.Modules[0].Item).toBe(item);
    expect(importSlef(slef)[0].bulkhead).toBe(i);
    expect(componentName(`$${item}_name;`)).toBe(catalog.ships[hull].bulkheads[i].name);
    expect(componentType(item)).toBe('Armour / bulkheads');
    expect(componentSize(item)).toBe('hull');
  }
  expect(componentName('anacondamkii_armour_grade1_default')).toBe('Lightweight Alloy');
  expect(componentName('anacondamkii_armour_grade3')).toBe(
    'Mk II Ablative Military Grade Composite',
  );
});

it('maps Cargo01, military and approach slots without shifting ordinary journal numbering', () => {
  const slots = journalSlots(hull);
  expect(slots.get('cargo01')).toBe('internal:3');
  expect(slots.get('military01')).toBe('internal:7');
  expect(slots.get('military02')).toBe('internal:8');
  expect(slots.get('slot04_size5')).toBe('internal:4');
  expect(slots.get('slot10_size2')).toBe('internal:12');
  expect(slots.get('slot11_size1')).toBe('internal:13');
  expect(slots.get('planetaryapproachsuite')).toBe('internal:14');
  const draft = recordedDraft({
    Ship: 'AnacondaMkII',
    Modules: [
      { Slot: 'Armour', Item: 'anacondamkii_armour_grade1_default' },
      { Slot: 'Cargo01', Item: 'int_largecargorack_size6_class1' },
      { Slot: 'Slot04_Size5', Item: 'int_cargorack_size5_class1' },
      { Slot: 'PlanetaryApproachSuite', Item: 'int_planetapproachsuite_advanced' },
    ],
  });
  expect(draft.importWarnings ?? []).toEqual([]);
  const exported = exportSlef(draft)[0].data.Modules;
  expect(exported.map((m) => m.Slot)).toEqual([
    'Armour',
    'cargo01',
    'slot04_size5',
    'planetaryapproachsuite',
  ]);
  expect(evaluate(draft).cargoCapacity).toBe(128);
});

it('restricts the Mk II rack to cargo compartments and the repeater to the two supported large mounts', () => {
  const slots = slotsFor(hull),
    rack = module('Int_LargeCargoRack_Size6_Class1');
  expect(rack.cargo).toBe(96);
  expect(componentName(rack.symbol)).toBe('6D Mk II Cargo Rack');
  expect(componentType(rack.symbol)).toBe('Cargo racks');
  expect(slots.filter((s) => compatible(s, rack)).map((s) => s.id)).toEqual(['internal:3']);
  expect(slotsFor('anaconda').some((s) => compatible(s, rack))).toBe(false);
  const volley = module('Hpt_MiningToolV2_Fixed_Large');
  expect(slots.filter((s) => compatible(s, volley)).map((s) => s.id)).toEqual([
    'hardpoint:3',
    'hardpoint:4',
  ]);
  expect(slotsFor('anaconda').some((s) => compatible(s, volley))).toBe(false);
  expect(slotsFor('type_11_prospector').filter((s) => compatible(s, volley))).toHaveLength(1);
  const hangar = module('Int_FighterBayMk2_Size5_Class1');
  expect(slots.some((s) => compatible(s, hangar))).toBe(true);
  expect(slotsFor('anaconda').some((s) => compatible(s, hangar))).toBe(false);
  const build = preset(newBuild(hull), 'Trading');
  expect(evaluate(build).errors).toEqual([]);
  expect(evaluate(build).fuelCapacity).toBe(64);
  expect(evaluate(build).range).toBeGreaterThan(0);
});
