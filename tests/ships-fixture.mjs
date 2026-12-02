import { readFileSync } from 'node:fs';
import { consoleSnapshot } from './console-fixture.mjs';
const catalog = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const groups = ['pp', 't', 'fsd', 'ls', 'pd', 's', 'ft'];
const names = [
  'PowerPlant',
  'MainEngines',
  'FrameShiftDrive',
  'LifeSupport',
  'PowerDistributor',
  'Radar',
  'FuelTank',
];
/** A synthetic snapshot in the app's shape. @returns {import('../src/lib/types').Snapshot} */
export function shipsSnapshot() {
  const s = consoleSnapshot(),
    c = s.state.commanders[s.state.active];
  c.name = 'SYNTHETIC FLEET QA';
  c.ships = {};
  const hulls = [
    ['Krait_MkII', 'krait_mkii'],
    ['Anaconda', 'anaconda'],
    ['CobraMkIII', 'cobra_mk_iii'],
    ['Cutter', 'imperial_cutter'],
    ['Python', 'python'],
  ];
  for (const [i, [symbol, key]] of hulls.entries()) {
    const id = String(20 + i),
      hull = catalog.ships[key];
    const modules = groups.map((group, n) => {
      const module =
        catalog.modules.find(
          (m) =>
            m.group === group &&
            m.class === hull.slots.standard[n] &&
            m.rating === (group === 'ft' ? 'C' : 'A') &&
            !m.preEngineered,
        ) ??
        catalog.modules.find(
          (m) => m.group === group && m.class === hull.slots.standard[n] && !m.preEngineered,
        );
      return {
        Slot: names[n],
        Item: module.symbol,
        On: true,
        Priority: 0,
        Health: 1,
        Value: module.cost,
      };
    });
    c.ships[id] = {
      ShipID: Number(id),
      Ship: symbol,
      ShipName: [
        'Synthetic Venture',
        'Synthetic Long Road',
        'Synthetic Shadow',
        'Synthetic Celestial',
        'Synthetic Resolve',
      ][i],
      StarSystem: i ? 'Sirius' : 'Karama',
      StationName: 'Synthetic QA Port',
      timestamp: c.system.evidence.observed_at,
      Modules: modules,
      CargoCapacity: 114,
      FuelCapacity: { Main: 32 },
      MaxJumpRange: 37.4,
      HullHealth: 0.95,
      Rebuy: 12000000,
      loadout_status: 'Cached journal loadout',
      evidence: c.system.evidence,
    };
  }
  c.current_ship = '20';
  c.stored_modules = ['fsd', 'sg', 'sb', 'bl', 'fs', 'hr', 'pd', 't', 'ls', 's', 'pp', 'cr'].map(
    (group, i) => {
      const m =
        catalog.modules.find(
          (m) => m.group === group && m.class <= 5 && m.rating === 'A' && !m.preEngineered,
        ) ?? catalog.modules.find((m) => m.group === group && !m.preEngineered);
      return {
        StorageSlot: i,
        Name: m.symbol,
        StarSystem: i % 2 ? 'Sirius' : 'Sol',
        StationName: i % 2 ? 'Synthetic Sirius Port' : 'Synthetic Sol Port',
        ...(i === 11 ? {} : { TransferTime: i * 300 + 120, TransferCost: i * 1200 }),
        ...(i % 2
          ? {
              EngineerModifications:
                group === 'sg' ? 'ShieldGenerator_Reinforced' : 'FSD_LongRange',
              Level: 3,
              Quality: 1,
            }
          : {}),
        evidence: c.system.evidence,
      };
    },
  );
  return s;
}
