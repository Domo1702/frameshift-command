import { describe, expect, it } from 'vitest';
import shipyardText from '../../data/shipyard.csv?raw';
import { catalog, shipCatalogKey, shipJournalSymbol, shipName } from './catalog';
import { newBuild } from './builder';
import { exportSlef, importSlef } from './slef';
import { shipReadings } from './ship-readings';
import type { Commander } from './types';

// Independent audited identities, including ships whose journal and hull names differ.
const expected = {
  SideWinder: 'sidewinder',
  Eagle: 'eagle',
  Hauler: 'hauler',
  Adder: 'adder',
  Viper: 'viper',
  CobraMkIII: 'cobra_mk_iii',
  Type6: 'type_6_transporter',
  Dolphin: 'dolphin',
  Type7: 'type_7_transport',
  Asp: 'asp',
  Vulture: 'vulture',
  Empire_Trader: 'imperial_clipper',
  Federation_Dropship: 'federal_dropship',
  Orca: 'orca',
  Type9: 'type_9_heavy',
  Python: 'python',
  BelugaLiner: 'beluga',
  FerDeLance: 'fer_de_lance',
  Anaconda: 'anaconda',
  Federation_Corvette: 'federal_corvette',
  Cutter: 'imperial_cutter',
  DiamondBack: 'diamondback',
  Empire_Courier: 'imperial_courier',
  DiamondBackXL: 'diamondback_explorer',
  Empire_Eagle: 'imperial_eagle',
  Federation_Dropship_MkII: 'federal_assault_ship',
  Federation_Gunship: 'federal_gunship',
  Viper_MkIV: 'viper_mk_iv',
  CobraMkIV: 'cobra_mk_iv',
  Independant_Trader: 'keelback',
  Asp_Scout: 'asp_scout',
  Type9_Military: 'type_10_defender',
  Krait_MkII: 'krait_mkii',
  TypeX: 'alliance_chieftain',
  TypeX_2: 'alliance_crusader',
  TypeX_3: 'alliance_challenger',
  Krait_Light: 'krait_phantom',
  Mamba: 'mamba',
  Python_NX: 'python_nx',
  Type8: 'type_8_transport',
  Mandalay: 'mandalay',
  CobraMkV: 'cobramkv',
  Corsair: 'imperial_corsair',
  PantherMkII: 'panthermkii',
  LakonMiner: 'type_11_prospector',
  Explorer_NX: 'explorer_nx',
  SmallCombat01_NX: 'kestrel',
  MediumTransport01: null,
  AnacondaMkII: 'anacondamkii',
  MediumSmuggler01: 'mediumsmuggler01',
};
const supported = Object.entries(expected).filter((row): row is [string, string] => row[1] != null);

describe('Ship journal identities', () => {
  it('audits every bundled shipyard entry and covers every hull without duplicate catalog entries', () => {
    const symbols = shipyardText
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((row) => row.split(',')[1]);
    expect(symbols).toEqual(Object.keys(expected));
    expect(supported.map(([, key]) => key).sort()).toEqual(Object.keys(catalog.ships).sort());
  });

  it.each(Object.entries(expected))(
    'resolves %s without confusing ship variants',
    (symbol, key) => {
      expect(shipCatalogKey(symbol)).toBe(key);
      expect(shipCatalogKey(` $${symbol.toUpperCase()}_name; `)).toBe(key);
      if (key) {
        expect(shipCatalogKey(key)).toBe(key);
        expect(shipJournalSymbol(key)).toBe(symbol.toLowerCase());
        expect(shipName(symbol)).toBe(catalog.ships[key].properties.name);
      }
    },
  );

  it.each(supported)('calculates shield capacity from the correct hull for %s', (symbol, key) => {
    const hull = catalog.ships[key];
    const size = Math.max(
      ...hull.slots.internal.map((slot) => (typeof slot === 'number' ? slot : slot.class)),
    );
    const shield = catalog.modules.find(
      (m) => m.group === 'sg' && m.class === size && m.rating === 'A',
    );
    expect(shield).toBeDefined();
    const c = {
      current_ship: '1',
      ships: {
        '1': { Ship: symbol, Modules: [{ Slot: 'Slot01', Item: shield!.symbol, On: true }] },
      },
      companion: {},
    } as unknown as Commander;
    const journal = shipReadings(c).shield;
    c.ships['1'].Ship = key;
    expect(journal).toBeGreaterThan(0);
    expect(journal).toBe(shipReadings(c).shield);
  });

  it.each(supported)(
    'round-trips %s through SLEF using real journal ship and armour identifiers',
    (symbol, key) => {
      const build = newBuild(key);
      build.bulkhead = catalog.ships[key].bulkheads.findIndex((b) =>
        b.symbol?.toLowerCase().endsWith('_armour_grade3'),
      );
      if (build.bulkhead < 0) build.bulkhead = 2;
      const exported = exportSlef(build);
      expect(exported[0].data.Ship).toBe(symbol.toLowerCase());
      expect(exported[0].data.Modules[0].Item).toBe(`${symbol.toLowerCase()}_armour_grade3`);
      const imported = importSlef(exported)[0];
      expect(imported.ship).toBe(key);
      expect(imported.bulkhead).toBe(build.bulkhead);
      expect(imported.importWarnings ?? []).toEqual([]);
      // Previously saved FrameShift SLEF files used canonical hull keys in armour.
      exported[0].data.Ship = key;
      exported[0].data.Modules[0].Item = `${key}_armour_grade3`;
      expect(importSlef(exported)[0].bulkhead).toBe(build.bulkhead);
    },
  );

  it('preserves unsupported hulls and incomplete engineering as unavailable', () => {
    expect(shipName('MediumTransport01')).toBe('Lynx Highliner');
    for (const symbol of [
      'MediumTransport01',
      'unknown_future_ship',
      '__proto__',
      'constructor',
      '',
      undefined,
    ]) {
      expect(shipCatalogKey(symbol)).toBeNull();
      const c = {
        current_ship: '1',
        ships: { '1': { Ship: symbol, Modules: [] } },
      } as unknown as Commander;
      expect(shipReadings(c).shield).toBeNull();
    }
    const c = {
      current_ship: '1',
      ships: {
        '1': {
          Ship: 'Federation_Corvette',
          Modules: [
            {
              Item: 'int_shieldgenerator_size7_class5_strong',
              Engineering: { BlueprintName: 'ShieldGenerator_Reinforced', Level: 5 },
            },
          ],
        },
      },
    } as unknown as Commander;
    expect(shipReadings(c).shield).toBeNull();
  });
});
