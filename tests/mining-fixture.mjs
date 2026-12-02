import { consoleSnapshot } from './console-fixture.mjs';
/** A synthetic snapshot in the app's shape. @returns {import('../src/lib/types').Snapshot} */
export function miningSnapshot() {
  const snapshot = consoleSnapshot(),
    c = snapshot.state.commanders[snapshot.state.active],
    stamp = new Date().toISOString();
  snapshot.demo = false;
  c.name = 'SYNTHETIC MINING QA';
  c.system = { ...c.system, StarSystem: 'Sol', SystemAddress: 1, StarPos: [0, 0, 0] };
  const evidence = {
    provider: 'Journal',
    classification: 'LIVE_CONFIRMED',
    observed_at: stamp,
    retrieved_at: stamp,
    source_id: 'synthetic-only',
  };
  c.hotspots = {
    a: {
      system: 'Sol',
      system_address: 1,
      body: 'Sol A 1 A Ring',
      type: 'Platinum',
      count: 3,
      evidence,
    },
  };
  c.surface_bodies = {
    a: {
      system: 'Sol',
      system_address: 1,
      body: 'Sol A 1',
      Rings: [{ Name: 'Sol A 1 A Ring', RingClass: 'eRingClass_Metalic' }],
      ReserveLevel: 'PristineResources',
      ring_evidence: evidence,
    },
    b: {
      system: 'Sol',
      system_address: 1,
      body: 'Sol B 2',
      Landable: true,
      SurfaceGravity: 2.94,
      signals: [{ Type_Localised: 'Planetary Mining Location', Count: 4 }],
      signal_evidence: evidence,
    },
  };
  c.cargo = { Vessel: 'Ship', Inventory: [{ Name: 'platinum', Count: 37 }] };
  return snapshot;
}
export function miningReport(search) {
  const stamp = new Date().toISOString();
  const body = {
    id: 9,
    system_name: 'Synthetic Nearby',
    name: 'Synthetic Nearby A 1',
    distance: 12.5,
    distance_to_arrival: 422,
    is_landable: true,
    gravity: 0.4,
    subtype: 'Rocky body',
    reserve_level: 'Major',
    updated_at: stamp,
    signals_updated_at: stamp,
    signals: [{ name: 'Planetary Mining Location', count: 2 }],
    rings: [
      {
        name: 'Synthetic Nearby A 1 A Ring',
        type: 'Metallic',
        signals_updated_at: stamp,
        signals: [{ name: 'Platinum', count: 2 }],
      },
    ],
  };
  return {
    provider: 'Spansh',
    classification: 'COMMUNITY_REPORTED',
    source_id: 'synthetic-report',
    retrieved_at: stamp,
    expires_at: new Date(Date.now() + 3600000).toISOString(),
    data: { page: search.page ?? 0, count: 60, results: [body] },
  };
}
