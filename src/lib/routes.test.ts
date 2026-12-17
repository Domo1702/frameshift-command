import { describe, expect, it } from 'vitest';
import { coordinates, orderMissionStops, type Stop } from './routes';
import { proposalDraft, evaluate } from './builder';
import { engineerReferences, engineerRankCheck, engineerKey } from './engineers';
import type { Commander } from './types';
describe('Routes, access evidence and reviewed drafts', () => {
  it('reads XYZ by axis and rejects incomplete coordinates', () => {
    expect(coordinates({ z: 3, x: 1, y: 2 })).toEqual([1, 2, 3]);
    expect(coordinates({ x: 1, y: 2 })).toBeNull();
    expect(coordinates([0, Infinity, 1])).toBeNull();
  });
  it('orders an open route deterministically without changing stops', () => {
    const stops = [
      {
        system: 'Far',
        coords: [20, 0, 0] as [number, number, number],
        source: 'fixture',
        missionCount: 1,
      },
      {
        system: 'Near',
        coords: [10, 0, 0] as [number, number, number],
        source: 'fixture',
        missionCount: 2,
      },
    ];
    const before = structuredClone(stops),
      route = orderMissionStops([0, 0, 0], stops);
    expect(route.stops.map((s) => s.system)).toEqual(['Near', 'Far']);
    expect(route.distance).toBe(20);
    expect(stops).toEqual(before);
    expect(() => orderMissionStops([0, 0, 0], new Array<Stop>(21).fill(stops[0]))).toThrow(
      '20 stops',
    );
  });
  it('requires observed rank and does not equate it to engineer unlock', () => {
    const ref = engineerReferences.find((r) => r.name === 'Felicity Farseer')!;
    expect(engineerRankCheck(undefined, ref)).toBeNull();
    expect(
      engineerRankCheck(
        { ranks: { Rank: { Explore: 1 }, Promotion: { Explore: 2 } } } as unknown as Commander,
        ref,
      ),
    ).toBe(true);
    expect(engineerKey('Felicty Farseer')).toBe(engineerKey('Felicity Farseer'));
  });
  it('constructs a compatible review draft and rejects forged proposals', () => {
    const b = proposalDraft({
      status: 'PROPOSAL_ONLY',
      requires_review: true,
      ship: 'python',
      role: 'Exploration',
      name: 'Research draft',
    });
    expect(evaluate(b).errors).toEqual([]);
    expect(b.name).toBe('Research draft');
    expect(() =>
      proposalDraft({
        ship: 'fake',
        role: 'Combat',
        name: 'Draft',
        status: 'PROPOSAL_ONLY',
        requires_review: true,
      }),
    ).toThrow();
    expect(() =>
      proposalDraft({
        ship: 'python',
        role: 'Combat',
        name: 'Draft',
        status: 'APPLY',
        requires_review: false,
      }),
    ).toThrow();
  });
});
