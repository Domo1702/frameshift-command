import type { Commander, ProviderResult } from '../lib/types';
export const now = Date.parse('2026-10-12T12:00:00Z');
export const iso = (offset: number) => new Date(now + offset).toISOString();
export const evidence = {
  provider: 'Journal',
  classification: 'LIVE_CONFIRMED',
  observed_at: iso(-1000),
  source_id: 'live:1',
  expires_at: iso(600000),
};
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
        system: c.system!.StarSystem,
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
      body: {
        system: c.system!.StarSystem,
        system_address: c.system!.SystemAddress,
        rings: [{ Name: 'Test A Ring' }],
        reserve_level: 'PristineResources',
        ring_evidence: evidence,
      },
    },
    hotspots: {
      spot: {
        system: c.system!.StarSystem,
        system_address: c.system!.SystemAddress,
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
