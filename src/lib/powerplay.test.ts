import { describe, expect, it } from 'vitest';
import {
  cycleBounds,
  defaultPowerFilters,
  emptyPowerplay,
  filterPowerSystems,
  freshness,
  powerMeta,
  rankProgress,
  rankThreshold,
  scenario,
  supportNetwork,
  targetReason,
  unavailableGalaxyProvider,
  type PowerSystem,
} from './powerplay';
const now = Date.parse('2026-10-23T12:00:00Z');
function row(id: string, x: number, state = 'Exploited', power = 'Aisling Duval'): PowerSystem {
  return {
    id,
    name: `SYNTHETIC ${id}`,
    coords: [x, 0, 0],
    power,
    powers: [power],
    state,
    conflicts: {},
    observed_at: '2026-10-23T10:00:00Z',
    model: 'powerplay-2',
    evidence: {
      provider: 'Journal',
      source_id: id,
      observed_at: '2026-10-23T10:00:00Z',
      retrieved_at: '2026-10-23T10:00:01Z',
      classification: 'LIVE_CONFIRMED',
    },
  };
}
describe('Powerplay reference progression', () => {
  it.each([
    [1, 0],
    [2, 2000],
    [3, 5000],
    [4, 9000],
    [5, 15000],
    [6, 23000],
    [34, 247000],
    [100, 775000],
    [101, 783000],
  ])('rank %i has reference threshold %i', (r, n) => expect(rankThreshold(r)).toBe(n));
  it('does not invent rank from merits or convert legacy ranks', () => {
    expect(
      rankProgress({ ...emptyPowerplay, rank: 4, merits: 10000, model: 'legacy' }),
    ).toBeUndefined();
    expect(
      rankProgress({ ...emptyPowerplay, rank: 0, merits: 50000, model: 'powerplay-2' }),
    ).toMatchObject({ gate: true });
    expect(
      rankProgress({ ...emptyPowerplay, rank: 34, merits: 250000, model: 'powerplay-2' }),
    ).toMatchObject({ next: 255000, remaining: 5000 });
    expect(rankThreshold(NaN)).toBeUndefined();
  });
});
it('uses UTC weekly boundaries without erasing personal merits or inventing cycle numbers', () => {
  expect(new Date(cycleBounds(now).start).toISOString()).toBe('2026-10-22T07:00:00.000Z');
  expect(new Date(cycleBounds(Date.parse('2026-10-22T06:59:00Z')).next).toISOString()).toBe(
    '2026-10-22T07:00:00.000Z',
  );
  expect(freshness({ ...row('old', 0), observed_at: '2026-10-21T10:00:00Z' }, now)).toBe(
    'Before current cycle',
  );
  expect(freshness({ ...row('future', 0), observed_at: '2026-10-30T10:00:00Z' }, now)).toBe(
    'Unknown date',
  );
});
it('filters only the controlling power, validates 3D distances and retains saved unknown coordinates explicitly', () => {
  const a = row('a', 10),
    b = row('b', 20, 'Stronghold', 'Jerome Archer');
  b.powers = ['Aisling Duval'];
  expect(
    filterPowerSystems(
      [a, b],
      { ...defaultPowerFilters(), power: 'Aisling Duval' },
      [0, 0, 0],
      now,
    ).map((r) => r.id),
  ).toEqual(['a']);
  expect(
    filterPowerSystems([a, b], { ...defaultPowerFilters(), radius: 15 }, [0, 0, 0], now),
  ).toHaveLength(1);
  expect(filterPowerSystems([a], defaultPowerFilters(), null, now)).toHaveLength(0);
  expect(
    filterPowerSystems(
      [{ ...a, coords: null }],
      { ...defaultPowerFilters(), radius: Infinity },
      null,
      now,
    ),
  ).toHaveLength(1);
  expect(powerMeta('arissa lavigny duval')?.allegiance).toBe('Empire');
  expect(powerMeta('Zachary Hudson')).toBeUndefined();
});
it('creates support links only for same-power current-cycle coordinates within the actual support sphere', () => {
  const anchor = row('anchor', 0, 'Fortified');
  const other = row('rival', 0, 'Stronghold', 'Jerome Archer');
  const exactly = row('edge', 20),
    outside = row('outside', 20.001),
    z = { ...row('z', 0), coords: [0, 0, 21] as [number, number, number] };
  const old = { ...row('old', 1), observed_at: '2026-10-20T10:00:00Z' },
    legacy = { ...row('legacy', 1), model: 'legacy' };
  const links = supportNetwork([anchor, other, exactly, outside, z, old, legacy], now);
  expect(links.map((l) => l.to)).toEqual(['edge']);
  expect(links[0].distance).toBe(20);
});
it('models support loss and alternatives without declaring a system will fall', () => {
  const a = row('a', 0, 'Stronghold'),
    b = row('b', 20, 'Fortified'),
    dependent = row('dependent', 25);
  expect(scenario([a, dependent], 'a', 'remove', now).affected.map((r) => r.id)).toEqual([
    'dependent',
  ]);
  expect(scenario([a, b, dependent], 'a', 'remove', now).affected).toHaveLength(0);
  expect(scenario([a, dependent], 'a', 'Fortified', now).affected).toHaveLength(1);
  expect(scenario([{ ...a, state: 'Headquarters' }, dependent], 'a', 'remove', now).blocked).toBe(
    true,
  );
  expect(scenario([{ ...a, name: 'Cubeo' }, dependent], 'a', 'remove', now).blocked).toBe(true);
  expect(
    scenario([{ ...a, model: 'outdated-unsupported' }, dependent], 'a', 'remove', now).blocked,
  ).toBe(true);
});
it('classifies transparent local candidates while preserving uncertainty and provider limitations', () => {
  const a = row('a', 0, 'Stronghold'),
    free = row('free', 25, 'Unoccupied', ''),
    rival = row('rival', 10, 'Fortified', 'Jerome Archer');
  expect(targetReason(free, [a, free], 'Aisling Duval', 'Acquisition', now)).toBe(
    'powerplayOperations.reason.withinSupport',
  );
  expect(targetReason(rival, [a, rival], 'Aisling Duval', 'Undermining', now)).toBe(
    'powerplayOperations.reason.rivalHolding',
  );
  expect(targetReason(a, [a], 'Aisling Duval', 'Reinforcement', now)).toBe(
    'powerplayOperations.reason.alliedHolding',
  );
  expect(
    targetReason({ ...free, coords: [40, 0, 0] }, [a], 'Aisling Duval', 'Acquisition', now),
  ).toBeUndefined();
  expect(unavailableGalaxyProvider.enabled).toBe(false);
  expect(unavailableGalaxyProvider.records()).toEqual([]);
});
