import { describe, expect, it } from 'vitest';
import comparison from '../../fixtures/exobiology-od-comparison.json';
import { environmentPredictions } from './exobiology-predictions';

describe('independent OD API comparison corpus', () => {
  it('covers every catalogued species with anonymous synthetic inputs', () => {
    expect(new Set(comparison.cases.map((c) => c.species)).size).toBe(91);
    expect(comparison.testedCalls).toBe(10609);
  });
  it('matches recorded API eligibility and labels the explicit missing-composition exceptions', () => {
    for (const c of comparison.cases) {
      const result = environmentPredictions(c.body, { bodies: c.context, coords: c.coords }).find(
        (r) => r.id === c.species,
      );
      if ('allowTentative' in c && c.allowTentative) {
        expect(result?.tentative, c.name).toBe(true);
        expect(result?.evidence, c.name).toContain('Atmospheric composition unavailable');
      } else expect(!!result, c.name).toBe(c.expected);
    }
  });
});
