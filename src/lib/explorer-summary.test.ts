import { expect, it } from 'vitest';
import { explorerIndex, type Waypoint } from './explorer';
import { routeSummary, waypointBody, waypointDiscovery } from './explorer-summary';
import type { Commander } from './types';

it('marks a system route only from its recorded arrival star, without borrowing a planet or companion star flag', () => {
  const index = {
    ...explorerIndex(),
    systems: new Map([['1', { id: '1' }]]),
    bodies: new Map([
      [
        '1',
        [
          { body: 'Alpha 1', WasDiscovered: false },
          { body: 'Alpha B', StarType: 'M', DistanceFromArrivalLS: 500, WasDiscovered: true },
          { body: 'Alpha A', StarType: 'G', DistanceFromArrivalLS: 0, WasDiscovered: false },
        ],
      ],
    ]),
  };
  expect(waypointDiscovery({ system: 'Alpha', address: '1' }, index)?.body).toBe('Alpha A');
  expect(waypointDiscovery({ system: 'Alpha', address: '1', body: '1' }, index)?.body).toBe(
    'Alpha 1',
  );
  expect(waypointDiscovery({ system: 'Missing', address: '2' }, index)).toBeUndefined();
  index.bodies.get('1')!.pop();
  expect(waypointDiscovery({ system: 'Alpha', address: '1' }, index)).toBeUndefined();
});

it('resolves Exobiology route bodies only inside their recorded system', () => {
  const index = {
    ...explorerIndex(),
    systems: new Map([
      ['1', { id: '1' }],
      ['2', { id: '2' }],
    ]),
    bodies: new Map([
      ['1', [{ body: 'Alpha A 1', WasDiscovered: false }]],
      ['2', [{ body: 'Beta A 1', WasDiscovered: true }]],
    ]),
  };
  expect(waypointBody({ system: 'Alpha', address: '1', body: 'A 1' }, index)?.WasDiscovered).toBe(
    false,
  );
  expect(
    waypointBody({ system: 'Beta', address: '2', body: 'Beta A 1' }, index)?.WasDiscovered,
  ).toBe(true);
  expect(waypointBody({ system: 'Unobserved', address: '3', body: 'A 1' }, index)).toBeUndefined();
  expect(waypointBody({ system: 'Alpha', address: '1' }, index)).toBeUndefined();
  const [missing] = routeSummary(
    [{ system: 'Alpha', address: '1', body: 'A 999' }],
    undefined,
    index,
  );
  expect(missing).toMatchObject({ scanned: false, value: undefined });
});

it('shows only upcoming stops and measures consecutive route legs without inventing survey values', () => {
  const c = {
    system: { StarSystem: 'A', SystemAddress: 1, StarPos: [0, 0, 0] },
  } as unknown as Commander;
  const route: Waypoint[] = [
    { system: 'A', address: '1', coords: [0, 0, 0] },
    { system: 'B', address: '2', coords: [3, 0, 0] },
    { system: 'C', address: '3', coords: [3, 4, 0] },
  ];
  const rows = routeSummary(route, c, explorerIndex());
  expect(rows.map((r) => [r.waypoint.system, r.leg, r.value, r.scanned, r.next])).toEqual([
    ['B', 3, undefined, false, true],
    ['C', 4, undefined, false, false],
  ]);
});
it('keeps missing coordinates unknown and marks incomplete recorded value subtotals', () => {
  const index = explorerIndex();
  // Each call gets an isolated fixture rather than mutating the cached empty index.
  const own = {
    ...index,
    systems: new Map([['2', { id: '2' }]]),
    bodies: new Map([
      [
        '2',
        [
          { scanned_at: 'now', StarType: 'M', StellarMass: 1 },
          { scanned_at: 'now', PlanetClass: 'Unsupported' },
        ],
      ],
    ]),
  };
  const [row] = routeSummary([{ system: 'B', address: '2' }], undefined, own);
  expect(row).toMatchObject({ leg: undefined, scanned: true, partial: true });
  expect(row.value).toBeGreaterThan(0);
});
it('bounds the overview while preserving route positions for the full planner and ends a completed route', () => {
  const route = Array.from({ length: 5000 }, (_, i) => ({
    system: `S${i}`,
    visited: i < 12 ? 'recorded' : undefined,
  }));
  const rows = routeSummary(route, undefined, explorerIndex());
  expect(rows).toHaveLength(50);
  expect(rows[0]).toMatchObject({ position: 12, waypoint: { system: 'S12' } });
  expect(
    routeSummary(
      route.map((r) => ({ ...r, visited: 'recorded' })),
      undefined,
      explorerIndex(),
    ),
  ).toEqual([]);
});
