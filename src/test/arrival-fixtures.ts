import type { NearbySearch } from '../lib/generated/NearbySearch';
import type {
  Commander,
  Evidence,
  ExplorerSystem,
  NavigationRoute,
  Observation,
  Organic,
  ProviderResult,
  Sale,
  SurfaceBody,
} from '../lib/types';
import type { RouteStop } from '../lib/generated/RouteStop';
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
/** Complete Explorer records for tests, with the fields a test cares about. */
export function organic(fields: Partial<Organic> = {}): Organic {
  return {
    id: '',
    system: '',
    system_key: '',
    system_address: null,
    body: '',
    progress: null,
    complete: false,
    samples: [],
    ...fields,
  };
}
export function observation(fields: Partial<Observation> = {}): Observation {
  return {
    id: '',
    event: '',
    timestamp: '',
    system: '',
    system_key: '',
    body: '',
    body_id: null,
    species: '',
    species_id: null,
    name: '',
    region: '',
    scan_type: null,
    biological_confirmed: false,
    ...fields,
  };
}
/** A Spansh search; fields left out take the backend's defaults. */
export function nearbySearch(fields: Partial<NearbySearch> = {}): NearbySearch {
  return { kind: 'hotspots', system: 'Sol', radius: 100, ...fields };
}
export function sale(fields: Partial<Sale> = {}): Sale {
  return {
    id: '',
    event: '',
    timestamp: '',
    total: null,
    BioData: null,
    Systems: null,
    Discovered: null,
    ...fields,
  };
}
export function explorerSystem(fields: Partial<ExplorerSystem> = {}): ExplorerSystem {
  return { name: '', address: null, body_keys: {}, body_ids: {}, ...fields };
}
export function navigationRoute(stops: Partial<RouteStop>[]): NavigationRoute {
  return {
    Route: stops.map((stop) => ({ StarSystem: '', ...stop })),
    timestamp: '',
    current_index: null,
  };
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
        Rings: [{ Name: 'Test A Ring' }],
        ReserveLevel: 'PristineResources',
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
