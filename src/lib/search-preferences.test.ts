import { describe, expect, it } from 'vitest';
import {
  compareNearbyReports,
  normalizeSearchRadius,
  reportAgePenalty,
  reportRecency,
  searchRadii,
} from './search-preferences';
import { nearestHgeCandidate } from './hge-candidates';
import { hgeRules } from './intelligence';
import type { ProviderResult } from './types';

const now = Date.parse('2026-10-12T12:00:00Z');
describe('nearby search range and source recency', () => {
  it('defaults unsupported preferences to 100 and preserves the five range choices', () => {
    expect(searchRadii).toEqual([100, 250, 500, 1000, 5000]);
    expect(normalizeSearchRadius(undefined)).toBe(100);
    expect(normalizeSearchRadius(300)).toBe(100);
    expect(normalizeSearchRadius(1000)).toBe(1000);
  });
  it('prefers nearby fresh reports over similarly close stale records without favouring distant fresh ones', () => {
    const recent = '2026-10-12T11:00:00Z',
      old = '2026-09-01T12:00:00Z';
    expect(compareNearbyReports({ distance: 20 }, { distance: 10 }, recent, old, now)).toBeLessThan(
      0,
    );
    expect(
      compareNearbyReports({ distance: 1000 }, { distance: 10 }, recent, old, now),
    ).toBeGreaterThan(0);
    expect(reportAgePenalty(undefined, now)).toBe(50);
    expect(reportAgePenalty('2026-10-13T12:00:00Z', now)).toBe(50);
    expect(reportRecency(undefined, now)).toBe('Age unknown');
  });
  it('ranks matching HGE conditions by record age and respects the selected radius', () => {
    const rule = hgeRules[5];
    const system = (name: string, distance: number, updated_at: string) => ({
      name,
      distance,
      updated_at,
      needs_permit: false,
      minor_faction_presences: [{ state: 'Outbreak', allegiance: 'Independent' }],
    });
    const result = {
      data: {
        results: [
          system('Old nearby', 5, '2026-09-01'),
          system('Recent nearby', 15, '2026-10-12T11:00:00Z'),
          system('Outside', 150, '2026-10-12T11:00:00Z'),
        ],
      },
    } as unknown as ProviderResult;
    expect(nearestHgeCandidate(result, rule, 100, now)?.name).toBe('Recent nearby');
    expect(nearestHgeCandidate(result, rule, 10, now)?.name).toBe('Old nearby');
  });
});
