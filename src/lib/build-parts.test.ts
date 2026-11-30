import { expect, it } from 'vitest';
import { catalog, type Module } from './catalog';
import { newBuild, type Build } from './builder';
import { buildParts, commanderFid, voiceBuilds, type BuildParts } from './build-parts';
import type { Commander } from './types';

const base = (group: string, size: number, rating: string, guardian = false): Module =>
  catalog.modules.find(
    (m) =>
      m.group === group &&
      m.class === size &&
      m.rating === rating &&
      !m.preEngineered &&
      m.symbol.toLowerCase().includes('guardian') === guardian,
  )!;
const fsd5A = base('fsd', 5, 'A');
const fsd5C = base('fsd', 5, 'C');
const ls4A = base('ls', 4, 'A');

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
function python(modules: Record<string, unknown>[], shipId = 7) {
  return { [String(shipId)]: { Ship: 'python', ShipID: shipId, Modules: modules } };
}
function build(modules: Build['modules'], extra: Partial<Build> = {}): Build {
  return { ...newBuild('python'), modules, ...extra };
}
const assign = (m: Module, extra = {}) => ({
  moduleId: m.id,
  enabled: true,
  priority: 1,
  ...extra,
});
const parts = (result: ReturnType<typeof buildParts>) => {
  if ('ok' in result) throw Error(result.code);
  return result as BuildParts;
};

it('buys what the ship lacks, by the game symbol, and leaves what is fitted', () => {
  const c = commander({
    ships: python([
      { Slot: 'FrameShiftDrive', Item: fsd5C.symbol },
      { Slot: 'LifeSupport', Item: ls4A.symbol },
    ]),
  });
  const result = parts(
    buildParts(build({ 'core:2': assign(fsd5A), 'core:3': assign(ls4A) }), c, 7),
  );
  expect(result.hullOwned).toBe(true);
  expect(result.toBuy).toEqual([
    {
      slot: 'core:2',
      symbol: fsd5A.symbol,
      name: fsd5A.name,
      size: 5,
      rating: 'A',
      cost: fsd5A.cost,
      kind: 'standard',
    },
  ]);
  expect(result.inStorage).toEqual([]);
  expect(result.engineeringOnly).toBe(0);
});

it('counts a fitted base that still needs its blueprint as engineering, not shopping', () => {
  const c = commander({ ships: python([{ Slot: 'FrameShiftDrive', Item: fsd5A.symbol }]) });
  const result = parts(
    buildParts(build({ 'core:2': assign(fsd5A, { blueprint: 'FSD_LongRange', grade: 5 }) }), c, 7),
  );
  expect(result.toBuy).toEqual([]);
  expect(result.engineeringOnly).toBe(1);
});

it('names a stored module instead of buying it, once per stored copy', () => {
  const c = commander({
    ships: python([]),
    stored_modules: [
      { Name: fsd5A.symbol, StarSystem: 'Borann' },
      { Name: ls4A.symbol, StarSystem: 'Sol', Hot: true },
    ],
  });
  const result = parts(
    buildParts(build({ 'core:2': assign(fsd5A), 'core:3': assign(ls4A) }), c, 7),
  );
  expect(result.inStorage).toEqual([
    { symbol: fsd5A.symbol, name: expect.any(String), system: 'Borann' },
  ]);
  // A hot module cannot be fitted until it is cleaned, so it is no substitute.
  expect(result.toBuy.map((p) => p.symbol)).toEqual([ls4A.symbol]);
});

it('without a ship to compare, buys everything and says whether the hull is owned', () => {
  const result = parts(
    buildParts(build({ 'core:2': assign(fsd5A) }, { bulkhead: 2 }), commander(), undefined),
  );
  expect(result.hullOwned).toBe(false);
  expect(result.toBuy.map((p) => p.slot)).toEqual(['core:2', 'armour']);
  expect(result.toBuy[1]).toMatchObject({ size: 1, kind: 'standard' });
  expect(result.toBuy[1].symbol.toLowerCase()).toBe('python_armour_grade3');
});

it('buys bulkheads only when the fitted ones differ', () => {
  const c = commander({
    ships: python([{ Slot: 'Armour', Item: 'python_armour_grade3' }]),
  });
  expect(parts(buildParts(build({}, { bulkhead: 2 }), c, 7)).toBuy).toEqual([]);
  expect(parts(buildParts(build({}, { bulkhead: 0 }), c, 7)).toBuy.map((p) => p.slot)).toEqual([
    'armour',
  ]);
});

it('marks Guardian and Powerplay modules, which are sold under conditions of their own', () => {
  const guardian = catalog.modules.find(
    (m) => m.group === 'pp' && m.class <= 7 && m.symbol.toLowerCase().includes('guardian'),
  )!;
  const result = parts(buildParts(build({ 'core:0': assign(guardian) }), commander(), undefined));
  expect(result.toBuy[0].kind).toBe('guardian');
  expect(catalog.modules.some((m) => m.powerplay)).toBe(true);
});

it('refuses a ship that is missing, of another hull, or has no recorded loadout', () => {
  const b = build({ 'core:2': assign(fsd5A) });
  expect(buildParts(b, commander(), 7)).toMatchObject({ ok: false, code: 'unknown_ship' });
  const other = commander({ ships: { '7': { Ship: 'anaconda', ShipID: 7, Modules: [] } } });
  expect(buildParts(b, other, 7)).toMatchObject({ ok: false, code: 'hull_mismatch' });
  const blank = commander({ ships: { '7': { Ship: 'python', ShipID: 7 } } });
  expect(buildParts(b, blank, 7)).toMatchObject({ ok: false, code: 'loadout_unknown' });
  expect(buildParts({ schema: 2 }, commander(), undefined)).toMatchObject({
    ok: false,
    code: 'build_needs_review',
  });
});

it('lists valid saved builds newest first, filtered by hull, with the ship each came from', () => {
  const older = build({}, { name: 'Old', updatedAt: '2026-01-01T00:00:00Z' });
  const newer = build(
    {},
    { name: 'New', updatedAt: '2026-02-01T00:00:00Z', recordedSource: { ShipID: 7 } },
  );
  const anaconda = { ...newBuild('anaconda'), name: 'Miner', updatedAt: '2026-03-01T00:00:00Z' };
  const listed = voiceBuilds([older, { broken: true }, anaconda, newer]);
  expect(listed.map((b) => b.name)).toEqual(['Miner', 'New', 'Old']);
  expect(listed[1]).toMatchObject({ hull: 'python', shipId: 7 });
  expect(listed[2].shipId).toBeUndefined();
  expect(voiceBuilds([older, anaconda, newer], 'Python').map((b) => b.name)).toEqual([
    'New',
    'Old',
  ]);
  expect(voiceBuilds([older], 'future_ship')).toEqual([]);
});

it('reports the game account without FrameShift’s mode suffix', () => {
  expect(commanderFid(commander())).toBe('F1234');
  expect(commanderFid(commander({ id: 'Jameson' }))).toBe('Jameson');
});
