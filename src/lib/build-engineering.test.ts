import { expect, it } from 'vitest';
import { catalog, type Module } from './catalog';
import { newBuild, type Build } from './builder';
import {
  buildEngineering,
  findEngineers,
  maxFoundEngineers,
  type EngineeringNames,
} from './build-engineering';
import type { Commander, ShipModule } from './types';

const fsd5A: Module = catalog.modules.find(
  (m) => m.group === 'fsd' && m.class === 5 && m.rating === 'A' && !m.preEngineered,
)!;
const otherEncodedG5 = catalog.materials.find(
  (m) => m.category === 'Encoded' && m.grade === 5 && m.symbol !== 'dataminedwake',
)!;

function commander(extra: Partial<Commander> = {}): Commander {
  return {
    id: 'F1234:Live',
    name: 'QA',
    mode: 'Live',
    system: null,
    materials: {},
    ships: {},
    stored_modules: [],
    engineers: {},
    missions: {},
    signals: {},
    hotspots: {},
    cargo: null,
    backpack: null,
    ranks: null,
    reputation: null,
    companion: {},
    warnings: [],
    ...extra,
  };
}
const held = (symbol: string, count: number, category = 'Encoded') => ({
  [symbol]: { name: symbol, category, count },
});
function python(modules: ShipModule[], shipId = 7) {
  return { [String(shipId)]: { Ship: 'python', ShipID: shipId, Modules: modules } };
}
function build(modules: Build['modules']): Build {
  return { ...newBuild('python'), id: 'b1', name: 'Explorer', modules };
}
const longRange = (extra = {}) => ({
  moduleId: fsd5A.id,
  enabled: true,
  priority: 1,
  blueprint: 'FSD_LongRange',
  grade: 5,
  experimental: 'special_fsd_heavy',
  ...extra,
});
const fittedFsd = (level: number, experimental = '') => ({
  Slot: 'FrameShiftDrive',
  Item: fsd5A.symbol,
  Engineering: {
    BlueprintName: 'FSD_LongRange',
    Level: level,
    Quality: 1,
    ExperimentalEffect: experimental,
  },
});
const answer = (result: ReturnType<typeof buildEngineering>) => {
  if ('ok' in result) throw Error(result.code);
  return result;
};
const felicity = {
  'Felicity Farseer': { Engineer: 'Felicity Farseer', Progress: 'Unlocked' as const, Rank: 5 },
};

it('lists a fitted module short of its grade, what is fitted, and the unlocked engineer who can do it', () => {
  const c = commander({ ships: python([fittedFsd(4)]), engineers: felicity });
  const result = answer(buildEngineering(build({ 'core:2': longRange() }), c, 7));
  expect(result.build).toEqual({ id: 'b1', name: 'Explorer', hull: 'python' });
  expect(result.modules).toEqual([
    {
      slot: 'core:2',
      journalSlot: 'frameshiftdrive',
      symbol: fsd5A.symbol,
      name: fsd5A.name,
      blueprint: 'FSD_LongRange',
      blueprintName: expect.any(String) as unknown,
      grade: 5,
      experimental: 'special_fsd_heavy',
      experimentalName: 'Mass Manager',
      fittedBlueprint: 'FSD_LongRange',
      fittedGrade: 4,
      engineer: {
        name: 'Felicity Farseer',
        system: 'Deciat',
        address: '6681123623626',
        station: 'Farseer Inc',
        access: 'unlocked',
        rank: 5,
        maxGrade: 5,
      },
      materials: expect.any(Array) as unknown,
    },
  ]);
});

it('leaves out a module engineered as asked, its experimental effect included', () => {
  const c = commander({ ships: python([fittedFsd(5, 'special_fsd_heavy')]) });
  expect(answer(buildEngineering(build({ 'core:2': longRange() }), c, 7)).modules).toEqual([]);
  // At grade but without the effect, only the effect is left, so only its materials are short.
  const noEffect = answer(
    buildEngineering(
      build({ 'core:2': longRange() }),
      commander({ ships: python([fittedFsd(5)]) }),
      7,
    ),
  );
  expect(noEffect.modules).toHaveLength(1);
  expect(noEffect.modules[0]).toMatchObject({ fittedGrade: 5, experimental: 'special_fsd_heavy' });
  expect(noEffect.materials.map((m) => m.symbol)).not.toContain('dataminedwake');
});

// The game writes no Loadout after crafting: a craft newer than the recorded one is what is fitted.
const crafted = (timestamp: string, level: number, experimental?: string) => ({
  'EngineerCraft:7:FrameShiftDrive': {
    timestamp,
    event: 'EngineerCraft',
    Slot: 'FrameShiftDrive',
    Module: fsd5A.symbol,
    BlueprintName: 'FSD_LongRange',
    Level: level,
    Quality: 1,
    ...(experimental ? { ExperimentalEffect: experimental } : {}),
  },
});
const loadoutAt = (timestamp: string) => ({
  '7': { ...python([fittedFsd(2)])['7'], timestamp },
});

it('counts a craft made since the recorded loadout as fitted', () => {
  const c = commander({
    ships: loadoutAt('2026-12-14T03:45:58Z'),
    companion: crafted('2026-12-14T04:01:46Z', 5, 'special_fsd_heavy'),
  });
  expect(answer(buildEngineering(build({ 'core:2': longRange() }), c, 7)).modules).toEqual([]);
  // Part-way through: the craft's grade is what is fitted now.
  const partWay = commander({
    ships: loadoutAt('2026-12-14T03:45:58Z'),
    companion: crafted('2026-12-14T04:00:10Z', 4),
  });
  expect(
    answer(buildEngineering(build({ 'core:2': longRange() }), partWay, 7)).modules[0],
  ).toMatchObject({ fittedBlueprint: 'FSD_LongRange', fittedGrade: 4 });
});

it('ignores a craft older than the recorded loadout, which already shows it', () => {
  const c = commander({
    ships: loadoutAt('2026-12-14T05:00:00Z'),
    companion: crafted('2026-12-14T04:01:46Z', 5, 'special_fsd_heavy'),
  });
  expect(answer(buildEngineering(build({ 'core:2': longRange() }), c, 7)).modules[0]).toMatchObject(
    { fittedGrade: 2 },
  );
});

it("gives each module its own material cost, which the plan's shortfall adds up", () => {
  const result = answer(buildEngineering(build({ 'core:2': longRange() }), commander(), undefined));
  const [module] = result.modules;
  expect(module.materials.length).toBeGreaterThan(0);
  for (const { symbol, required } of module.materials) {
    expect(catalog.materials.some((m) => m.symbol === symbol)).toBe(true);
    expect(result.materials.find((m) => m.symbol === symbol)?.required).toBe(required);
  }
});

it('without a ship lists every engineered module, and an engineer with no record is unknown', () => {
  const result = answer(buildEngineering(build({ 'core:2': longRange() }), commander(), undefined));
  expect(result.modules).toHaveLength(1);
  expect(result.modules[0].fittedGrade).toBeUndefined();
  expect(result.modules[0].engineer?.access).toBe('unknown');
  // With no materials listed by the journal, counts are unknown rather than none.
  expect(result.materials.every((m) => m.owned === undefined && m.missing === undefined)).toBe(
    true,
  );
});

it('lists only short materials, and a trade from one the plan does not need', () => {
  const c = commander({
    ships: python([fittedFsd(4)]),
    materials: {
      ...held('arsenic', 5, 'Raw'),
      ...held('chemicalmanipulators', 5, 'Manufactured'),
      ...held('disruptedwakeechoes', 100),
      ...held('galvanisingalloys', 5, 'Manufactured'),
      ...held(otherEncodedG5.symbol, 10),
    },
  });
  const result = answer(buildEngineering(build({ 'core:2': longRange() }), c, 7));
  const wake = result.materials.find((m) => m.symbol === 'dataminedwake');
  expect(wake).toMatchObject({ category: 'encoded', grade: 5, required: 1, owned: 0, missing: 1 });
  expect(result.materials.map((m) => m.symbol)).not.toContain('arsenic');
  expect(result.trades.find((t) => t.to === 'dataminedwake')).toEqual({
    category: 'encoded',
    from: otherEncodedG5.symbol,
    fromName: otherEncodedG5.name,
    give: 6,
    to: 'dataminedwake',
    toName: 'Datamined Wake Exceptions',
    get: 1,
  });
  // A material the plan needs is never given up, and no source is spent past what is held.
  expect(result.trades.map((t) => t.from)).not.toContain('disruptedwakeechoes');
  const spent = result.trades
    .filter((t) => t.from === otherEncodedG5.symbol)
    .reduce((sum, t) => sum + t.give, 0);
  expect(spent).toBeLessThanOrEqual(10);
});

it('names modules, blueprints, effects and materials as asked', () => {
  const names: EngineeringNames = {
    module: (symbol) => `module:${symbol}`,
    material: (symbol) => `material:${symbol}`,
    blueprint: (symbol) => `blueprint:${symbol}`,
    experimental: (symbol) => `effect:${symbol}`,
  };
  const result = answer(
    buildEngineering(build({ 'core:2': longRange() }), commander(), undefined, names),
  );
  expect(result.modules[0]).toMatchObject({
    name: `module:${fsd5A.symbol}`,
    blueprintName: 'blueprint:FSD_LongRange',
    experimentalName: 'effect:special_fsd_heavy',
  });
  expect(result.materials.every((m) => m.name === `material:${m.symbol}`)).toBe(true);
});

it('refuses a ship that is not in the fleet, of another hull, or with no loadout', () => {
  const b = build({ 'core:2': longRange() });
  expect(buildEngineering(b, commander(), 7)).toMatchObject({ ok: false, code: 'unknown_ship' });
  const anaconda = { '7': { Ship: 'anaconda', ShipID: 7, Modules: [] } };
  expect(buildEngineering(b, commander({ ships: anaconda }), 7)).toMatchObject({
    code: 'hull_mismatch',
  });
  const noLoadout = { '7': { Ship: 'python', ShipID: 7 } };
  expect(buildEngineering(b, commander({ ships: noLoadout }), 7)).toMatchObject({
    code: 'loadout_unknown',
  });
  expect(buildEngineering({ broken: true }, commander(), undefined)).toMatchObject({
    code: 'build_needs_review',
  });
});

const found = (result: ReturnType<typeof findEngineers>) => {
  if ('ok' in result) throw Error(result.code);
  return result;
};
const english = (_symbol: string, name: string) => name;

it('finds the engineers who offer a module at the grade, unlocked first', () => {
  const c = commander({ engineers: felicity });
  const result = found(findEngineers(c, fsd5A.symbol, 5, english));
  expect(result.module).toEqual({ symbol: fsd5A.symbol, name: fsd5A.name });
  expect(result.engineers.length).toBeGreaterThan(1);
  expect(result.engineers.length).toBeLessThanOrEqual(maxFoundEngineers);
  expect(result.engineers[0]).toMatchObject({
    name: 'Felicity Farseer',
    system: 'Deciat',
    access: 'unlocked',
    rank: 5,
    maxGrade: 5,
  });
  expect(result.engineers.every((e) => e.maxGrade >= 5)).toBe(true);
  expect(result.engineers.slice(1).every((e) => e.access === 'unknown')).toBe(true);
});

it('without a grade lists every engineer who offers the module, and takes the symbol in any case', () => {
  const c = commander();
  const atFive = found(findEngineers(c, fsd5A.symbol, 5, english)).engineers;
  const any = found(findEngineers(c, fsd5A.symbol.toLowerCase(), undefined, english)).engineers;
  expect(any.length).toBeGreaterThanOrEqual(atFive.length);
  expect(any.every((e) => e.maxGrade >= 1)).toBe(true);
});

it('names the module as asked', () => {
  const result = found(findEngineers(commander(), fsd5A.symbol, 3, () => 'Frameshift-Antrieb'));
  expect(result.module.name).toBe('Frameshift-Antrieb');
});

it('refuses a symbol no module has, and a module no engineer works on', () => {
  expect(findEngineers(commander(), 'Int_Nothing_Size9_Class9', 5, english)).toMatchObject({
    ok: false,
    code: 'unknown_module',
  });
  const booster = catalog.modules.find((m) => m.group === 'gfsb')!;
  expect(findEngineers(commander(), booster.symbol, undefined, english)).toMatchObject({
    ok: false,
    code: 'not_engineerable',
  });
});
