import type { Commander, Evidence, ProviderResult, SurfaceBody } from '../lib/types';
export const now = Date.parse('2026-10-12T12:00:00Z');
export const iso = (offset: number) => new Date(now + offset).toISOString();
/** Complete journal evidence for tests, with the fields a test cares about overridden. */
export function journalEvidence(fields: Partial<Evidence> = {}): Evidence {
  return {
    provider: 'Journal',
    source_id: 'test',
    retrieved_at: iso(-1000),
    observed_at: iso(-1000),
    classification: 'LIVE_CONFIRMED',
    expires_at: null,
    ...fields,
  };
}
/** A complete surface body row for tests, with the fields a test cares about. */
export function surfaceBody(fields: Partial<SurfaceBody> = {}): SurfaceBody {
  return { body: '', system: null, system_address: null, ...fields };
}
export const evidence = journalEvidence({ source_id: 'live:1', expires_at: iso(600000) });
export function commander(system = 'Sol', event = 'Location'): Commander {
  return {
    id: 'F1:Live',
    system: { StarSystem: system, SystemAddress: system === 'Sol' ? 1 : 2, event, evidence },
    signals: {},
    hotspots: {},
    surface_bodies: {},
  } as unknown as Commander;
}
export function withHge(c: Commander): Commander {
  return {
    ...c,
    signals: {
      hge: {
        system: c.system!.StarSystem ?? null,
        SystemAddress: c.system!.SystemAddress,
        USSType: '$USS_Type_VeryValuableSalvage;',
        evidence,
      },
    },
  };
}
export function withMining(c: Commander): Commander {
  return {
    ...c,
    surface_bodies: {
      body: surfaceBody({
        system: c.system!.StarSystem ?? null,
        system_address: c.system!.SystemAddress ?? null,
        rings: [{ Name: 'Test A Ring' }],
        reserve_level: 'PristineResources',
        ring_evidence: evidence,
      }),
    },
    hotspots: {
      spot: {
        system: c.system!.StarSystem ?? null,
        system_address: c.system!.SystemAddress ?? null,
        body: 'Test A Ring',
        type: 'Platinum',
        count: 2,
        evidence,
      },
    },
  };
}
export function report(system = 'Sirius'): ProviderResult {
  return {
    provider: 'Spansh',
    classification: 'COMMUNITY_REPORTED',
    expires_at: iso(600000),
    retrieved_at: iso(-1000),
    source_id: 'https://spansh.co.uk/api/bodies/search',
    data: {
      count: 1,
      results: [
        {
          system_name: system,
          distance: 0,
          reserve_level: 'Pristine',
          rings: [{ name: 'Test A Ring', signals: [{ name: 'Platinum', count: 2 }] }],
        },
      ],
    },
  };
}
