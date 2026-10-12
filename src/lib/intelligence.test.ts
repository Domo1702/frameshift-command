import { describe, expect, it } from 'vitest';
import { materialBySymbol } from './catalog';
import {
  matchingFactions,
  reportedHotspots,
  marketFreshness,
  tradeRatio,
  planTrade,
} from './intelligence';
const material = (name: string) => materialBySymbol.get(name)!;
describe('Community intelligence and integer trade planning', () => {
  it('matches active states on the same faction and excludes pending/recovering conditions', () => {
    const system = {
      minor_faction_presences: [
        {
          name: 'Active',
          allegiance: 'Independent',
          state: 'Boom',
          active_states: ['Boom', 'Outbreak'],
        },
        { name: 'Pending', allegiance: 'Independent', state: 'None', pending_states: ['Outbreak'] },
        { name: 'Wrong allegiance', allegiance: 'Empire', state: 'Outbreak' },
      ],
    };
    expect(matchingFactions(system, 'Outbreak', ['Independent']).map((f) => f.name)).toEqual([
      'Active',
    ]);
  });
  it('does not infer hotspots from composition or body observation dates', () => {
    const rows = [
      {
        system_name: 'Sol',
        name: 'A',
        distance: 0,
        updated_at: '2026-10-11',
        rings: [
          { name: 'A Ring', type: 'Metallic' },
          { name: 'B Ring', type: 'Metal Rich', signals: [{ name: 'Platinum', count: 2 }] },
        ],
      },
    ];
    expect(reportedHotspots(rows, 'Platinum')).toEqual([
      expect.objectContaining({ ring: 'B Ring', count: 2, observed: null }),
    ]);
  });
  it('excludes unknown, stale and future market observations', () => {
    const now = Date.parse('2026-10-11T12:00:00Z');
    expect(marketFreshness('2026-10-11T11:00:00Z', 2, now)).toBe(true);
    expect(marketFreshness('2026-10-10T11:00:00Z', 2, now)).toBe(false);
    expect(marketFreshness(undefined, 24, now)).toBe(false);
    expect(marketFreshness('2026-10-12T12:00:00Z', 24, now)).toBe(false);
  });
  it('calculates same-family up/down and cross-family bundle rates', () => {
    expect(tradeRatio(material('iron'), material('zinc'))).toEqual({ pay: 6, receive: 1 });
    expect(tradeRatio(material('tin'), material('iron'))).toEqual({ pay: 1, receive: 9 });
    expect(tradeRatio(material('iron'), material('nickel'))).toEqual({ pay: 6, receive: 1 });
    expect(tradeRatio(material('zinc'), material('nickel'))).toEqual({ pay: 2, receive: 1 });
    expect(() => tradeRatio(material('iron'), material('dataminedwake'))).toThrow();
  });
  it('rounds whole bundles, checks capacity and preserves unknown stock', () => {
    const p = planTrade(material('tin'), material('iron'), 10, 2, 295);
    expect(p.cost).toBe(2);
    expect(p.gained).toBe(18);
    expect(p.fits).toBe(false);
    expect(planTrade(material('iron'), material('zinc'), 2, 5, 0).affordable).toBe(false);
    expect(planTrade(material('iron'), material('zinc'), 2).affordable).toBeNull();
    expect(() => planTrade(material('iron'), material('zinc'), NaN)).toThrow();
  });
});
