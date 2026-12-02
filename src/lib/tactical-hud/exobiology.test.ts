import { describe, expect, it } from 'vitest';
import { surfaceDistance } from './exobiology';

describe('surface distances on the HUD', () => {
  it('shows metres below a kilometre, kilometres from there or when chosen', () => {
    expect(surfaceDistance(149.6, 'metric')).toBe('150 m');
    expect(surfaceDistance(999.4, 'metric')).toBe('999 m');
    expect(surfaceDistance(1000, 'metric')).toBe('1.00 km');
    expect(surfaceDistance(150, 'kilometres')).toBe('0.15 km');
  });
  it('says so when the distance is not known', () => {
    for (const v of [null, undefined, NaN, Infinity])
      expect(surfaceDistance(v, 'metric')).toBe('Unavailable');
  });
});
