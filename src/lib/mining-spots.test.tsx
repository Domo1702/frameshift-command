import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryWrapper } from '../test/query-wrapper';
import {
  mappedMiningSpots,
  miningTargets,
  nearestMiningSpot,
  useMiningSpots,
} from './mining-spots';
import { queuedSpansh } from './spansh-queue';
import { spanshRows, type SpanshSignal } from './spansh';
import { useApp } from './store';
import type { Commander, KnownSystem, ProviderResult } from './types';
import { journalEvidence, surfaceBody } from '../test/arrival-fixtures';
vi.mock('./spansh-queue', () => ({ queuedSpansh: vi.fn() }));
const now = Date.parse('2026-10-13T12:00:00Z');
const c = {
  id: 'TEST',
  system: {
    StarSystem: 'Sol',
    SystemAddress: 1,
    StarPos: [0, 0, 0],
    evidence: {
      provider: 'Journal',
      source_id: 'test',
      retrieved_at: '2026-10-13T11:00:00Z',
      observed_at: '2026-10-13T11:00:00Z',
      classification: 'LIVE_CONFIRMED',
    },
  },
  hotspots: {},
  known_systems: {},
} as unknown as Commander;
function report(mineral = 'Platinum', system = 'Nearby', ly = 10): ProviderResult {
  return {
    provider: 'Spansh',
    classification: 'COMMUNITY_REPORTED',
    source_id: 'test',
    retrieved_at: '2026-10-13T12:00:00Z',
    expires_at: '2099-01-01',
    data: {
      count: 1,
      results: [
        {
          name: system + ' 1',
          system_name: system,
          distance: ly,
          reserve_level: 'Pristine',
          rings: [
            {
              name: system + ' 1 A Ring',
              type: 'Metallic',
              signals_updated_at: '2026-10-13T11:00:00Z',
              signals: [{ name: mineral, count: 2 }],
            },
          ],
        },
      ],
    },
  };
}
const nearby: KnownSystem = { name: 'Nearby', coords: [3, 4, 0], evidence: journalEvidence() };
function mapped(system = 'Sol', material = 'Platinum') {
  return {
    system,
    system_address: system === 'Sol' ? 1 : 2,
    body: system + ' 1 A Ring',
    type: material,
    count: 1,
    evidence: journalEvidence({ observed_at: '2026-10-10T12:00:00Z', classification: 'CACHED' }),
  };
}
beforeEach(() => {
  vi.mocked(queuedSpansh).mockReset();
  useApp.setState({ searchRadii: { hge: 100, mining: 100 } });
});
afterEach(cleanup);
describe('Nearby dashboard mining', () => {
  it('covers all 30 indexed commodities without market-only or planetary guesses', () => {
    expect(miningTargets).toHaveLength(30);
    expect(new Set(miningTargets).size).toBe(30);
    expect(miningTargets[0]).toBe('Platinum');
    expect(miningTargets).not.toContain('Gold');
    expect(miningTargets).not.toContain('Selenium');
  });
  it('selects one nearby recent actual ring signal and excludes composition, invalid counts and distances', () => {
    const result = report();
    // The same rows the result holds, so changing them changes the result.
    const bodies = spanshRows(result);
    const old = {
      ...bodies[0],
      system_name: 'Old',
      distance: 1,
      rings: [{ ...bodies[0].rings![0], signals_updated_at: '2020-01-01' }],
    };
    bodies.push(
      old,
      { ...old, system_name: 'Outside', distance: 101 },
      { ...old, system_name: 'Negative', distance: -1 },
      { ...old, system_name: 'Missing', distance: NaN },
    );
    expect(nearestMiningSpot(result, 'Platinum', c, 100, false, true, now)).toMatchObject({
      system: 'Nearby',
      ring: 'Nearby 1 A Ring',
      source: 'Reported',
      distance: 10,
      count: 2,
      reserve: 'Pristine',
    });
    expect(nearestMiningSpot(result, 'Painite', c, 100, false, true, now)).toBeUndefined();
    // A count Spansh wrote as text is not a count.
    bodies[0].rings![0].signals = [{ name: 'Platinum', count: '2' } as unknown as SpanshSignal];
    bodies.splice(1);
    expect(nearestMiningSpot(result, 'Platinum', c, 100, false, true, now)).toBeUndefined();
    bodies[0].rings![0].signals = [];
    expect(nearestMiningSpot(result, 'Platinum', c, 100, false, true, now)).toBeUndefined();
  });
  it('prioritizes the current mapped ring offline, resolves recorded nearby systems and keeps unknown reserves unknown', () => {
    const commander = {
      ...c,
      hotspots: {
        here: mapped(),
        near: mapped('Nearby', 'Painite'),
        unknown: mapped('Unknown', 'Tritium'),
      },
      known_systems: {
        Nearby: nearby,
      },
    };
    expect(
      nearestMiningSpot(report(), 'Platinum', commander, 100, false, false, now),
    ).toMatchObject({ system: 'Sol', distance: 0, source: 'Mapped' });
    expect(
      nearestMiningSpot(report(), 'Platinum', commander, 100, false, false, now)?.reserve,
    ).toBeUndefined();
    expect(mappedMiningSpots(commander, 'Painite', 100, false, now)[0].distance).toBe(5);
    expect(mappedMiningSpots(commander, 'Tritium', 100, false, now)).toEqual([]);
    expect(
      mappedMiningSpots(
        { ...commander, hotspots: { wrong: { ...mapped(), system_address: 999 } } },
        'Platinum',
        100,
        false,
        now,
      ),
    ).toEqual([]);
  });
  it('labels pristine only when parent ring metadata matches the system, ring and source', () => {
    const commander = {
      ...c,
      hotspots: { here: mapped() },
      surface_bodies: {
        parent: surfaceBody({
          system: 'Sol',
          system_address: 1,
          ReserveLevel: 'PristineResources',
          Rings: [{ Name: 'Sol 1 A Ring' }],
          ring_evidence: journalEvidence({
            observed_at: '2026-10-10T12:00:00Z',
            classification: 'CACHED',
          }),
        }),
      },
    };
    expect(mappedMiningSpots(commander, 'Platinum', 100, false, now)[0].reserve).toBe(
      'PristineResources',
    );
    commander.surface_bodies.parent.system_address = 3;
    expect(mappedMiningSpots(commander, 'Platinum', 100, false, now)[0].reserve).toBeUndefined();
  });
  it('reads a long history once for all materials and renders, and reads a changed map again', () => {
    let reads = 0;
    const counted = <Row extends object>(row: Row, field: keyof Row) => {
      const value = row[field];
      return Object.defineProperty(row, field, { enumerable: true, get: () => (reads++, value) });
    };
    const rows = 200;
    const names = Array.from({ length: rows }, (_, i) => `System ${i}`);
    const systems = () =>
      Object.fromEntries(
        names.map((name) => [name, counted<KnownSystem>({ ...nearby, name }, 'name')]),
      );
    const commander = {
      ...c,
      hotspots: Object.fromEntries(names.map((name) => [name, mapped(name)])),
      known_systems: systems(),
      surface_bodies: Object.fromEntries(
        names.map((system) => [system, counted(surfaceBody({ system }), 'system')]),
      ),
    };
    for (let render = 0; render < 3; render++)
      expect(mappedMiningSpots({ ...commander }, 'Platinum', 100, false, now)).toHaveLength(rows);
    expect(reads).toBe(2 * rows);
    const moved = { ...commander, known_systems: { ...systems(), 'System 0': nearby } };
    expect(mappedMiningSpots(moved, 'Platinum', 100, false, now)).toHaveLength(rows - 1);
  });
  it('makes no requests without consent, during replay or without a location and hides community data', () => {
    const view = renderHook(
      ({ demo, enabled, commander }) => useMiningSpots(commander, demo, enabled),
      { wrapper: QueryWrapper, initialProps: { demo: false, enabled: false, commander: c } },
    );
    view.rerender({ demo: true, enabled: true, commander: c });
    view.rerender({ demo: false, enabled: true, commander: { ...c, system: null } });
    expect(queuedSpansh).not.toHaveBeenCalled();
    expect(nearestMiningSpot(report(), 'Platinum', c, 100, false, false, now)).toBeUndefined();
    expect(nearestMiningSpot(report(), 'Platinum', c, 100, true, true, now)).toBeUndefined();
  });
  it('scans every material and rescans for each saved range without changing the HGE radius', async () => {
    vi.mocked(queuedSpansh).mockImplementation((q) => Promise.resolve(report(q.mineral)));
    const view = renderHook(() => useMiningSpots(c, false, true), { wrapper: QueryWrapper });
    await waitFor(() => expect(view.result.current.rows.every((row) => row.spot)).toBe(true));
    expect(queuedSpansh).toHaveBeenCalledTimes(30);
    for (const radius of [250, 500, 1000, 5000]) {
      act(() => useApp.getState().setSearchRadius('mining', radius));
      await waitFor(() => expect(view.result.current.rows.every((row) => row.queried)).toBe(true));
      expect(view.result.current.radius).toBe(radius);
      expect(
        vi
          .mocked(queuedSpansh)
          .mock.calls.slice(-30)
          .every(([q]) => q.radius === radius && q.system === 'Sol' && q.kind === 'hotspots'),
      ).toBe(true);
    }
    expect(useApp.getState().searchRadii.hge).toBe(100);
    act(() => view.result.current.refresh());
    await waitFor(() => expect(queuedSpansh).toHaveBeenCalledTimes(180));
  });
  it('cancels old jump requests and never displays an old system after departure', async () => {
    const old: Array<() => void> = [],
      signals: AbortSignal[] = [];
    vi.mocked(queuedSpansh).mockImplementation((q, signal) => {
      signals.push(signal);
      return q.system === 'Sol'
        ? new Promise((resolve) => old.push(() => resolve(report(q.mineral, 'Old Sol'))))
        : Promise.resolve(report(q.mineral, 'New Deciat'));
    });
    const view = renderHook(({ commander }) => useMiningSpots(commander, false, true), {
      wrapper: QueryWrapper,
      initialProps: { commander: c },
    });
    await waitFor(() => expect(old).toHaveLength(30));
    view.rerender({
      commander: {
        ...c,
        system: {
          StarSystem: 'Deciat',
          SystemAddress: 2,
          evidence: {
            provider: 'Journal',
            source_id: 'test',
            retrieved_at: '2026-10-13T12:10:00Z',
            observed_at: '2026-10-13T12:10:00Z',
            classification: 'LIVE_CONFIRMED',
          },
        },
      },
    });
    await waitFor(() =>
      expect(view.result.current.rows.every((row) => row.spot?.system === 'New Deciat')).toBe(true),
    );
    expect(signals.slice(0, 30).every((signal) => signal.aborted)).toBe(true);
    old.forEach((resolve) => resolve());
    expect(view.result.current.rows.every((row) => row.spot?.system === 'New Deciat')).toBe(true);
  });
});
