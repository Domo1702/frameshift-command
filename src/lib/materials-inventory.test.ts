import { expect, it } from 'vitest';
import {
  materialInventory,
  materialDisplayFamily,
  materialRows,
  defaultMaterialFilters,
  familyName,
  materialDemand,
  parseMaterialView,
  materialFamilies,
} from './materials-inventory';
import {
  curatedSources,
  materialSources,
  sourceTarget,
  sourceFreshness,
  sourceDistance,
  validatePersonalSource,
} from './material-sources';
import { materialBySymbol } from './catalog';
import type { Commander } from './types';
import { newBuild, preset } from './builder';
import { catalog, moduleBySymbol } from './catalog';
import type { EngineeringGoal } from './engineer-planner';
it('separates Guardian and Thargoid display families while retaining non-tradable capacity and legacy filters', () => {
  const items = materialInventory(undefined, []);
  for (const category of ['Manufactured', 'Encoded'] as const) {
    const guardian = materialRows(
      items,
      category,
      { ...defaultMaterialFilters(), family: 'Guardian' },
      [],
    );
    const thargoid = materialRows(
      items,
      category,
      { ...defaultMaterialFilters(), family: 'Thargoid' },
      [],
    );
    expect(guardian.length).toBeGreaterThan(0);
    expect(thargoid.length).toBeGreaterThan(0);
    expect(
      guardian.every((m) => materialDisplayFamily(m) === 'Guardian' && m.capacity === null),
    ).toBe(true);
    expect(
      thargoid.every((m) => materialDisplayFamily(m) === 'Thargoid' && m.capacity === null),
    ).toBe(true);
    const legacy = materialRows(
      items,
      category,
      { ...defaultMaterialFilters(), family: 'None' },
      [],
    );
    expect(legacy).toHaveLength(guardian.length + thargoid.length);
    expect(parseMaterialView({ category, filter: { family: 'Guardian' } }).filter.family).toBe(
      'Guardian',
    );
  }
});
it('combines active unlinked goals once, skips paused/complete goals and validates saved filters', () => {
  const build = preset(newBuild('python'), 'Trading');
  const assignment = {
    moduleId: moduleBySymbol.get('int_hyperdrive_size5_class5')!.id,
    enabled: true,
    priority: 1,
    blueprint: 'FSD_LongRange',
    grade: 1,
    rolls: 1,
  };
  const goal = {
    id: 'g',
    name: 'FSD',
    state: 'active',
    assignment,
    engineers: [],
    desired: 'G1',
    notes: '',
    created: '2026-10-14',
  } as EngineeringGoal;
  expect(materialDemand([], [goal]).length).toBeGreaterThan(0);
  expect(materialDemand([], [{ ...goal, state: 'paused' }])).toEqual([]);
  expect(materialDemand([], [{ ...goal, state: 'complete' }])).toEqual([]);
  expect(materialDemand([build], [{ ...goal, buildId: build.id }])).toEqual(
    materialDemand([build]),
  );
  expect(
    parseMaterialView({
      category: 'Raw',
      filter: { grade: 5, query: 13, owned: 'yes', sort: 'bad' },
    }),
  ).toEqual({ category: 'Raw', filter: defaultMaterialFilters() });
  const special = catalog.materials.find((m) => m.family === 'None')!;
  expect(
    materialInventory(undefined, []).find((m) => m.symbol === special.symbol)?.capacity,
  ).toBeNull();
});
it('uses actual families, ascending grades, per-material limits and authoritative zero counts', () => {
  const c = {
    materials: { iron: { name: 'iron', count: 128 } },
    companion: { MaterialsSnapshot: { categories: ['Raw'] } },
  } as unknown as Commander;
  const all = materialInventory(c, []),
    raw = materialRows(all, 'Raw', defaultMaterialFilters(), []);
  expect(raw.every((m) => m.grade != null && m.grade < 5)).toBe(true);
  expect(familyName('Raw', '6')).toBe('Rhenium');
  for (const family of new Set(raw.map((m) => m.family))) {
    const grades = raw.filter((m) => m.family === family).map((m) => m.grade);
    expect(grades).toEqual([...grades].sort());
  }
  expect(raw.find((m) => m.symbol === 'iron')).toMatchObject({ owned: 128, capacity: 300 });
  expect(raw.find((m) => m.symbol === 'polonium')).toMatchObject({ owned: 0, capacity: 150 });
  expect(all.find((m) => m.symbol === 'adaptiveencryptors')?.owned).toBeNull();
  expect(
    materialRows(all, 'Raw', { ...defaultMaterialFilters(), owned: true }, []).map((m) => m.symbol),
  ).toEqual(['iron']);
  expect(
    materialRows(all, 'Raw', { ...defaultMaterialFilters(), query: 'POLONIUM', grade: 4 }, []).map(
      (m) => m.symbol,
    ),
  ).toEqual(['polonium']);
});
it('keeps journal-only alien quantities without inventing grades, limits or trade eligibility', () => {
  const c = {
    materials: {
      guardian_powercell: { name: '$Guardian_PowerCell_name;', count: 17 },
      tg_causticshard: {
        name: 'tg_causticshard',
        display_name: 'Caustic Shard',
        category: 'Manufactured',
        count: 7,
      },
      guardian_future: {
        display_name: 'New Guardian Component',
        category: 'Manufactured',
        count: 0,
      },
      future_data: { name: 'future_data', category: 'Encoded', count: 4 },
      malformed: { name: 'malformed', category: 'Manufactured', count: -1 },
      cargo: { name: 'cargo', category: 'Cargo', count: 5 },
    },
    companion: { MaterialsSnapshot: { categories: ['Manufactured'] } },
  } as unknown as Commander;
  const all = materialInventory(c, []);
  expect(all.find((m) => m.symbol === 'guardian_powercell')).toMatchObject({
    owned: 17,
    capacity: null,
  });
  expect(all.filter((m) => m.symbol === 'guardian_powercell')).toHaveLength(1);
  expect(all.find((m) => m.symbol === 'tg_causticshard')).toMatchObject({
    name: 'Caustic Shard',
    owned: 7,
    grade: null,
    capacity: null,
  });
  expect(materialDisplayFamily(all.find((m) => m.symbol === 'guardian_future')!)).toBe('Guardian');
  expect(all.find((m) => m.symbol === 'guardian_future')?.owned).toBe(0);
  expect(all.find((m) => m.symbol === 'malformed')?.owned).toBeNull();
  expect(all.some((m) => m.symbol === 'cargo')).toBe(false);
  expect(materialFamilies('Encoded', all)).toContain('Special');
  expect(
    materialRows(
      all,
      'Manufactured',
      { ...defaultMaterialFilters(), owned: true, family: 'Thargoid' },
      [],
    ).map((m) => m.symbol),
  ).toEqual(['tg_causticshard']);
  expect(
    materialRows(all, 'Manufactured', { ...defaultMaterialFilters(), grade: 3 }, []).some(
      (m) => m.symbol === 'tg_causticshard',
    ),
  ).toBe(false);
  expect(materialInventory(undefined, []).some((m) => m.symbol === 'tg_causticshard')).toBe(false);
  c.materials.tg_causticshard.count = 10;
  expect(materialInventory(c, []).find((m) => m.symbol === 'tg_causticshard')?.owned).toBe(10);
});
it('validates source identities, surface coordinates, HGE separation and provenance', () => {
  for (const s of curatedSources) {
    for (const id of s.materials) expect(materialBySymbol.has(id), id).toBe(true);
    expect(s.referenceUrl).toMatch(/^https:\/\//);
    // The fields material-sources.ts reads the bundled file as.
    for (const key of [
      'id',
      'sourceType',
      'siteName',
      'notes',
      'compatibility',
      'confidence',
    ] as const)
      expect(typeof s[key], `${s.id} ${key}`).toBe('string');
    for (const key of ['systemName', 'bodyName', 'reviewedAt'] as const)
      expect(['string', 'undefined'], `${s.id} ${key}`).toContain(typeof s[key]);
    for (const key of ['latitude', 'longitude'] as const)
      expect(['number', 'undefined'], `${s.id} ${key}`).toContain(typeof s[key]);
    expect(s.observedAt === null || typeof s.observedAt === 'string').toBe(true);
    if (s.latitude != null) expect(sourceTarget(s, s.materials[0])).not.toBeNull();
  }
  const polonium = materialBySymbol.get('polonium')!;
  expect(materialSources(polonium).length).toBeGreaterThan(1);
  const pharma = [...materialBySymbol.values()].find((m) => m.name === 'Pharmaceutical Isolators')!;
  const hge = materialSources(pharma).find((s) => s.sourceType === 'HGE')!;
  expect(hge).toBeDefined();
  expect(sourceTarget(hge, pharma.symbol)).toBeNull();
  expect(sourceFreshness(curatedSources[0], 'Legacy')).toContain('Live terrain');
  expect(sourceFreshness(curatedSources[0], 'Live', Date.parse('2026-10-14'))).toContain(
    'Needs Verification',
  );
  expect(sourceDistance(undefined, curatedSources[0])).toBeNull();
  expect(
    sourceDistance(
      {
        system: { StarSystem: 'Sol', StarPos: [0, 0, 0] },
        known_systems: {},
      } as unknown as Commander,
      curatedSources[0],
    ),
  ).toBeCloseTo(Math.hypot(337.8125, 562.96875, -1457.84375));
  expect(() =>
    validatePersonalSource({
      ...curatedSources[0],
      personal: true,
      id: 'personal:test',
      latitude: 100,
    }),
  ).toThrow();
});
