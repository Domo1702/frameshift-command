import { fixtureSnapshot, fixtureReport } from './dashboard-fixture.mjs';

/** A synthetic snapshot in the app's shape. @returns {import('../src/lib/types').Snapshot} */
export function hgeSnapshot() {
  const s = fixtureSnapshot(),
    c = s.state.commanders[s.state.active];
  c.name = 'SYNTHETIC HGE QA';
  c.companion = {};
  const make = (id, expiry, changes = {}) => ({
    event: 'FSSSignalDiscovered',
    SignalName: `$USS_Type_VeryValuableSalvage;${id}`,
    USSType: '$USS_Type_VeryValuableSalvage;',
    system: 'Karama',
    SystemAddress: 123,
    ThreatLevel: 0,
    SpawningFaction: 'Synthetic Independent Faction',
    timestamp: new Date().toISOString(),
    evidence: {
      provider: 'Journal',
      classification: 'LIVE_CONFIRMED',
      observed_at: new Date().toISOString(),
      ...(expiry ? { expires_at: new Date(Date.now() + expiry).toISOString() } : {}),
    },
    ...changes,
  });
  c.signals = {
    known: make('known', 1200000),
    unknown: make('unknown'),
    expired: make('expired', -60000),
    other: make('other', 1200000, { system: 'Elsewhere' }),
    encoded: make('encoded', 1200000, {
      USSType: '$USS_Type_ValuableSalvage;',
      SignalName: 'Encoded Emissions',
    }),
  };
  return s;
}
export function hgeReport(search) {
  const report = {
    provider: 'Spansh',
    source_id: 'Synthetic HGE QA only',
    classification: 'COMMUNITY_REPORTED',
    retrieved_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 3600000).toISOString(),
    data: { count: 112, results: [] },
  };
  if (search.kind !== 'hge' || search.category !== 'All')
    return { ...report, data: { count: 0, results: [] } };
  report.data.results = Array.from({ length: 12 }, (_, i) => ({
    name: `Synthetic Candidate ${search.page * 50 + i + 1}`,
    distance: 5 + i * 3,
    needs_permit: false,
    population: 100000 + i,
    updated_at: i === 3 ? undefined : new Date(Date.now() - i * 3600000).toISOString(),
    minor_faction_presences: [
      {
        name: 'Synthetic Independent Faction',
        allegiance: search.allegiances?.[0] || 'Independent',
        state: search.state || 'Outbreak',
        influence: 0.4,
      },
    ],
  }));
  return report;
}
export { fixtureReport };
