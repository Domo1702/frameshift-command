import { describe, expect, it } from 'vitest';
import { engineerDistance, engineerDistanceBand, groupEngineers } from './engineer-distances';
import { engineerReferences } from './engineers';
import systems from '../../data/engineer-systems.json';
import type { Commander } from './types';
const commander = (system: string, coords?: unknown) =>
  ({ system: { StarSystem: system, StarPos: coords } }) as unknown as Commander;
describe('Engineer distances from live journal position', () => {
  it('pins finite coordinates for every referenced home system without guessing missing positions', () => {
    for (const engineer of engineerReferences)
      expect(systems.systems.find((s) => s.name === engineer.system)?.coords).toEqual({
        x: expect.any(Number) as unknown,
        y: expect.any(Number) as unknown,
        z: expect.any(Number) as unknown,
      });
    expect(engineerDistance(commander('Unknown origin'), 'Felicity Farseer').distance).toBeNull();
    expect(
      engineerDistance(commander('Unknown origin', [0, 0, NaN]), 'Felicity Farseer').distance,
    ).toBeNull();
    expect(engineerDistance(commander('Sol', [0, 0, 0]), 'Unknown engineer').distance).toBeNull();
    expect(engineerDistance(commander('Deciat'), 'Felicty Farseer').distance).toBe(0);
  });
  it('calculates Euclidean LY, updates after jumps, and groups nearest first with unknowns last', () => {
    const fromSol = commander('Sol', [0, 0, 0]);
    const expected = Math.hypot(122.625, -0.8125, -47.28125);
    expect(engineerDistance(fromSol, 'Felicity Farseer').distance).toBeCloseTo(expected);
    expect(
      engineerDistance(commander('Deciat', [122.625, -0.8125, -47.28125]), 'Felicity Farseer')
        .distance,
    ).toBe(0);
    const names = ['Felicity Farseer', 'Unknown engineer', 'The Dweller', 'Colonel Bris Dekker'];
    const groups = groupEngineers(fromSol, names, (n) => n);
    expect(groups[0].rows[0].name).toBe('Colonel Bris Dekker');
    expect(groups.at(-1)?.label).toBe('Distance unavailable');
    const distances = groups.flatMap((g) => g.rows.map((r) => r.distance ?? Infinity));
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(engineerDistanceBand(100)).toBe('100–500 LY');
    expect(engineerDistanceBand(500)).toBe('500–1,000 LY');
    expect(engineerDistanceBand(1000)).toBe('1,000+ LY');
  });
});
