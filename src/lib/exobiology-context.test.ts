import { describe, expect, it } from 'vitest';
import cases from '../../fixtures/exobiology-prediction-cases.json';
import { environmentPredictions } from './exobiology-predictions';
import { galacticRegion } from './galactic-region';
import { speciesContext } from './exobiology-context';

const comparison = cases.find((c) => c.name.startsWith('Elysian Shore'))!;
const stars = [{ BodyID: 1, StarType: 'F' }];
describe('Exobiology contextual exclusions', () => {
  it('finds Elysian Shore and Inner Orion Spur offline, with bounded invalid inputs', () => {
    expect(galacticRegion([-5000, 1000, -6500])?.id).toBe(33);
    expect(galacticRegion([0, 0, 0])?.id).toBe(18);
    for (const v of [undefined, [], [0, 0], [Infinity, 0, 0], [-1e9, 0, 0], [0, 0, 1e9]])
      expect(galacticRegion(v)).toBeUndefined();
  });
  it('retains six alternatives for three observed signals and labels the Cornibus temperature exception', () => {
    const rows = environmentPredictions(comparison.body, {
      bodies: comparison.context,
      coords: comparison.coords,
    });
    expect(rows.map((r) => r.id).sort()).toEqual(comparison.expected);
    expect(rows.find((r) => r.id === 'osseus_05')?.tentative).toBe(true);
    expect(rows.find((r) => r.id === 'osseus_05')?.evidence.join(' ')).toContain(
      'Outside published temperature band',
    );
    expect(rows.filter((r) => r.tentative).map((r) => r.id)).toEqual(['osseus_05']);
  });
  it('uses Pa-to-atm conversion and excludes incompatible pressure or composition', () => {
    const body = comparison.body;
    expect(speciesContext('conchas_03', body, stars, comparison.coords).excluded).toBe(false);
    expect(
      speciesContext('conchas_03', { ...body, SurfacePressure: 100 }, stars, comparison.coords)
        .excluded,
    ).toBe(true);
    expect(
      speciesContext(
        'conchas_03',
        {
          ...body,
          AtmosphereComposition: [
            { Name: 'CarbonDioxide', Percent: 99 },
            { Name: 'SulphurDioxide', Percent: 0.5 },
          ],
        },
        stars,
        comparison.coords,
      ).excluded,
    ).toBe(true);
    expect(
      speciesContext(
        'conchas_03',
        { ...body, AtmosphereComposition: undefined },
        stars,
        comparison.coords,
      ).missing,
    ).toContain('Atmospheric composition unavailable');
  });
  it('changes regional candidates with coordinates and keeps missing region uncertain', () => {
    expect(speciesContext('shrubs_02', comparison.body, stars, comparison.coords).excluded).toBe(
      true,
    );
    expect(speciesContext('shrubs_02', comparison.body, stars, [0, 0, 0]).excluded).toBe(false);
    expect(speciesContext('shrubs_02', comparison.body, stars).missing).toContain(
      'Galactic region unavailable',
    );
  });
  it('checks eligible star and material variants without asserting a colour', () => {
    expect(
      speciesContext('osseus_05', comparison.body, [{ StarType: 'M' }], comparison.coords).excluded,
    ).toBe(true);
    expect(speciesContext('osseus_05', comparison.body, [], comparison.coords).missing).toContain(
      'Parent star class unavailable',
    );
    expect(
      speciesContext('bacterial_04', { SurfaceGravity: 3, Materials: [{ Name: 'Iron' }] }, stars)
        .excluded,
    ).toBe(true);
    expect(
      speciesContext(
        'bacterial_04',
        { SurfaceGravity: 3, Materials: [{ Name: 'Polonium' }] },
        stars,
      ).excluded,
    ).toBe(false);
  });
  it('does not use the advisory Cornibus exception without verified non-temperature context', () => {
    const rows = environmentPredictions(
      { ...comparison.body, AtmosphereComposition: undefined },
      { bodies: comparison.context, coords: comparison.coords },
    );
    expect(rows.some((r) => r.id === 'osseus_05')).toBe(false);
    expect(
      speciesContext(
        'osseus_05',
        { ...comparison.body, Volcanism: 'water geysers volcanism' },
        stars,
        comparison.coords,
      ).excluded,
    ).toBe(true);
  });
});
