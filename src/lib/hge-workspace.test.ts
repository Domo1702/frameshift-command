import { beforeEach, describe, expect, it } from 'vitest';
import { spanshRows } from './spansh';
import {
  defaultHgeFilters,
  hgePayload,
  hgeRows,
  observationAge,
  reportStatus,
  useHgeWorkspace,
  type HgeSearch,
} from './hge-workspace';
import { hgeRules } from './intelligence';
import { englishText } from './localized-text';

const now = Date.parse('2026-10-17T12:00:00Z');
const row = (name: string, distance: number, updated_at?: string) => ({
  name,
  distance,
  updated_at,
  needs_permit: false,
  minor_faction_presences: [
    { name: 'Synthetic faction', allegiance: 'Independent', state: 'Outbreak' },
  ],
});
const search = (rows: ReturnType<typeof row>[]): HgeSearch => ({
  query: { ...defaultHgeFilters(), system: 'Synthetic reference', radius: 100, page: 0 },
  report: {
    provider: 'Spansh',
    source_id: 'Synthetic only',
    classification: 'COMMUNITY_REPORTED',
    retrieved_at: new Date(now).toISOString(),
    expires_at: new Date(now + 3600000).toISOString(),
    data: { count: rows.length, results: rows },
  },
});
describe('HGE operations evidence and workspace', () => {
  beforeEach(() => useHgeWorkspace.setState({ entries: {} }));
  it('uses the existing material rules without broadening state or allegiance', () => {
    for (const r of hgeRules)
      for (const state of r.states) {
        const payload = hgePayload({
          ...defaultHgeFilters(),
          material: r.material,
          state,
          system: 'Sol',
          radius: 5000,
          page: 19,
        });
        expect(payload.allegiances).toEqual(r.allegiances);
        expect(payload).toMatchObject({
          kind: 'hge',
          category: 'All',
          mineral: r.material,
          state,
          radius: 5000,
          page: 19,
        });
      }
    expect(() => hgePayload({ ...search([]).query, state: 'Invented' })).toThrow();
  });
  it('requires conditions on the same faction and bounded valid reported destinations', () => {
    const split = {
      ...row('Split', 2),
      minor_faction_presences: [
        { allegiance: 'Empire', state: 'Outbreak' },
        { allegiance: 'Independent', state: 'Boom' },
      ],
    };
    const report = search([
      row('Good', 10),
      split as ReturnType<typeof row>,
      { ...row('Permit', 2), needs_permit: true },
      row('Outside', 101),
      row('Invalid', NaN),
      row('', 1),
    ]);
    expect(hgeRows(report, 'nearby', now).map((r) => r.name)).toEqual(['Good']);
    expect(
      hgeRows(search(Array.from({ length: 60 }, (_, i) => row(`Row ${i}`, 1))), 'nearby', now),
    ).toHaveLength(50);
  });
  it('preserves nearby/recent ranking and makes explicit sorts honest', () => {
    const report = search([
      row('Unknown', 1),
      row('Recent', 10, new Date(now).toISOString()),
      row('Old', 2, '2026-08-01T00:00:00Z'),
    ]);
    expect(hgeRows(report, 'nearby', now)[0].name).toBe('Recent');
    expect(hgeRows(report, 'distance', now).map((r) => r.name)).toEqual([
      'Unknown',
      'Old',
      'Recent',
    ]);
    expect(hgeRows(report, 'age', now).map((r) => r.name)).toEqual(['Recent', 'Old', 'Unknown']);
  });
  it('keeps unknown/future observations separate from retrieval and stale TTL', () => {
    expect(englishText(observationAge(undefined, now))).toBe('Observation age unknown');
    expect(englishText(observationAge('broken', now))).toBe('Observation age unknown');
    expect(englishText(observationAge(new Date(now + 600000).toISOString(), now))).toBe(
      'Observation age unknown',
    );
    expect(englishText(observationAge('2026-10-17T10:00:00Z', now))).toBe('Observed 2h ago');
    expect(englishText(reportStatus(search([]).report, now))).toBe('Community report');
    expect(englishText(reportStatus({ ...search([]).report, classification: 'CACHED' }, now))).toBe(
      'Cached report',
    );
    expect(englishText(reportStatus(search([]).report, now + 3600001))).toBe('Stale cache');
    expect(
      englishText(reportStatus({ ...search([]).report, classification: 'UNKNOWN' }, now)),
    ).toBe('Source classification unknown');
  });
  it('persists filters and reports without leaking to another commander or replay', async () => {
    useHgeWorkspace
      .getState()
      .filter('live:A', { reference: 'Sol', material: 'Imperial Shielding' });
    useHgeWorkspace.getState().update('live:A', { last: search([row('Candidate', 3)]) });
    expect(useHgeWorkspace.getState().entries['live:B']).toBeUndefined();
    expect(useHgeWorkspace.getState().entries['replay:A']).toBeUndefined();
    // An explicit storage round-trip, as a new WebView loads it.
    const stored = localStorage.getItem('frameshift-hge-operations-v1')!;
    useHgeWorkspace.setState({ entries: {} });
    localStorage.setItem('frameshift-hge-operations-v1', stored);
    await useHgeWorkspace.persist.rehydrate();
    expect(useHgeWorkspace.getState().entries['live:A'].filters.reference).toBe('Sol');
    expect(spanshRows(useHgeWorkspace.getState().entries['live:A'].last?.report)[0]?.name).toBe(
      'Candidate',
    );
    expect(useHgeWorkspace.getState().entries['replay:A']).toBeUndefined();
  });
});
