import { expect, it } from 'vitest';
import { replenishmentRows } from './replenishment';

it('scales targets by capacity, rounds whole units and uses a strict below-target check', () => {
  const c = {
    materials: {
      iron: { name: 'iron', category: 'Raw', count: 75 },
      arsenic: { name: 'arsenic', category: 'Raw', count: 62 },
      selenium: { name: 'selenium', category: 'Raw', count: 37 },
      pharmaceuticalisolators: {
        name: 'pharmaceuticalisolators',
        category: 'Manufactured',
        count: 3,
      },
    },
  };
  const raw = replenishmentRows(c, 'Raw');
  expect(raw.find((m) => m.symbol === 'iron')).toMatchObject({ target: 75, low: false, needed: 0 });
  expect(raw.find((m) => m.symbol === 'arsenic')).toMatchObject({
    target: 63,
    low: true,
    needed: 1,
  });
  expect(raw.find((m) => m.symbol === 'selenium')).toMatchObject({
    target: 38,
    low: true,
    needed: 1,
  });
  expect(replenishmentRows(c, 'Manufactured')[0]).toMatchObject({ target: 25, needed: 22 });
  expect(replenishmentRows(c, 'Manufactured', 50)[0]).toMatchObject({ target: 50, needed: 47 });
});
it('treats counts JavaScript cannot represent exactly as unknown, and never invents missing inventory records', () => {
  const rows = replenishmentRows(
    {
      materials: {
        iron: { name: 'iron', category: 'Raw', count: Number.MAX_SAFE_INTEGER + 2 },
        future: { name: 'future', category: 'Raw', count: 0 },
      },
    },
    'Raw',
  );
  expect(rows).toHaveLength(2);
  expect(rows.find((m) => m.symbol === 'iron')).toMatchObject({
    count: null,
    low: null,
    needed: null,
  });
  expect(rows.find((m) => m.symbol === 'future')).toMatchObject({
    capacity: null,
    target: null,
    low: null,
  });
  expect(replenishmentRows(undefined, 'Encoded')).toEqual([]);
});
it('prioritizes depleted percentages and responds to replenishment without mutating records', () => {
  const c = {
    materials: {
      iron: { name: 'iron', category: 'Raw', count: 20 },
      selenium: { name: 'selenium', category: 'Raw', count: 37 },
    },
  };
  const before = structuredClone(c);
  expect(replenishmentRows(c, 'Raw').map((m) => m.symbol)).toEqual(['iron', 'selenium']);
  expect(c).toEqual(before);
  c.materials.selenium.count = 38;
  expect(replenishmentRows(c, 'Raw').find((m) => m.symbol === 'selenium')?.low).toBe(false);
});
