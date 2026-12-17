import { expect, it } from 'vitest';
import { spanshRows } from './spansh';
import { commander, journalEvidence } from '../test/arrival-fixtures';
import {
  localMiningRows,
  communityMiningRows,
  filterMiningRows,
  miningFilters,
  miningEvidenceKind,
  reserveLevelText,
} from './mining-console';
import { createTranslator } from '../localization/i18n';
import type { ProviderResult } from './types';
const stamp = new Date().toISOString();
const evidence = journalEvidence({ observed_at: stamp, classification: 'CACHED' });
function observed() {
  const c = commander();
  c.system = { StarSystem: 'Sol', SystemAddress: 1, StarPos: [0, 0, 0] };
  c.known_systems = { other: { name: 'Other', coords: [3, 4, 0], evidence: journalEvidence() } };
  c.hotspots = {
    a: {
      system: 'Sol',
      system_address: 1,
      body: 'Sol A 1 A Ring',
      type: 'Platinum',
      count: 2,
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
      body: 'Sol A 2',
      Landable: true,
      SurfaceGravity: 9.80665,
      PlanetClass: 'Metal rich body',
      DistanceFromArrivalLS: 120,
      signals: [{ Type: '$SAA_SignalType_PlanetaryMining;', Count: 3 }],
      signal_evidence: evidence,
    },
  };
  return c;
}
it('requires matching journal ring evidence before claiming pristine and scopes addresses/radius', () => {
  const c = observed();
  const rows = localMiningRows(
    c,
    false,
    'Asteroid Mining',
    'Reported Sites',
    'Platinum',
    'Sol',
    100,
  );
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    reserve: 'Pristine',
    composition: 'Metallic',
    count: 2,
    distance: 0,
  });
  expect(miningEvidenceKind(rows[0])).toBe('journal');
  c.surface_bodies!.a.Rings![0].Name = 'Different Ring';
  expect(
    localMiningRows(c, false, 'Asteroid Mining', 'Reported Sites', 'Platinum', 'Sol', 100)[0]
      .reserve,
  ).toBeUndefined();
  c.hotspots.a.system_address = 2;
  expect(
    localMiningRows(c, false, 'Asteroid Mining', 'Reported Sites', 'Platinum', 'Sol', 100),
  ).toEqual([]);
});
it('ring composition is only a prospect and Rhino observations never identify ore', () => {
  const c = observed();
  const rings = localMiningRows(
    c,
    false,
    'Asteroid Mining',
    'Prospect Locations',
    'Osmium',
    'Other',
    100,
  );
  expect(rings[0]).toMatchObject({ distance: 5, prospect: true, resource: 'Osmium' });
  expect(rings[0].count).toBeUndefined();
  expect(miningEvidenceKind(rings[0])).toBe('prospect');
  const rhino = localMiningRows(c, false, 'Rhino Surface Mining', 'Reported Sites', '', 'Sol', 100);
  expect(rhino).toHaveLength(1);
  expect(rhino[0]).toMatchObject({ count: 3, gravity: 1 });
  expect(rhino[0].resource).toBeUndefined();
  expect(
    localMiningRows(c, false, 'Rhino Surface Mining', 'Prospect Locations', '', 'Sol', 100),
  ).toEqual([]);
  c.surface_bodies!.b.signals = [{ Type: 'Geological', Count: 9 }];
  expect(
    localMiningRows(c, false, 'Rhino Surface Mining', 'Reported Sites', '', 'Sol', 100),
  ).toEqual([]);
});
it('keeps signal observation dates separate from retrieval and rejects unsupported community claims', () => {
  const old = '2020-01-01T00:00:00Z';
  const report: ProviderResult = {
    provider: 'Spansh',
    classification: 'CACHED',
    retrieved_at: stamp,
    expires_at: stamp,
    source_id: 'synthetic',
    data: {
      results: [
        {
          system_name: 'Other',
          name: 'Other 1',
          distance: 5,
          reserve_level: 'Pristine',
          rings: [
            {
              name: 'Other 1 A Ring',
              type: 'Metallic',
              signals_updated_at: old,
              signals: [{ name: 'Platinum', count: 2 }],
            },
          ],
        },
      ],
    },
  };
  const rows = communityMiningRows(report, 'Asteroid Mining', 'Reported Sites', 'Platinum', 100);
  expect(rows[0]).toMatchObject({ source: 'Spansh', observed: old, retrieved: stamp });
  expect(miningEvidenceKind(rows[0])).toBe('stale');
  expect(filterMiningRows(rows, miningFilters({ freshness: 7 }), [], 'Sol')).toEqual([]);
  expect(communityMiningRows(report, 'Asteroid Mining', 'Reported Sites', 'Painite', 100)).toEqual(
    [],
  );
  expect(communityMiningRows(report, 'Asteroid Mining', 'Reported Sites', 'Platinum', 1)).toEqual(
    [],
  );
  spanshRows(report)[0].rings![0].signals![0].count = 1.5;
  expect(communityMiningRows(report, 'Asteroid Mining', 'Reported Sites', 'Platinum', 100)).toEqual(
    [],
  );
});
it('local simulation cannot be labelled journal confirmed and filtering does not invent evidence', () => {
  const c = observed();
  c.hotspots.a.evidence = { ...c.hotspots.a.evidence, provider: 'Simulated' };
  expect(
    localMiningRows(c, false, 'Asteroid Mining', 'Reported Sites', 'Platinum', 'Sol', 100),
  ).toEqual([]);
  const rows = localMiningRows(
    c,
    true,
    'Asteroid Mining',
    'Reported Sites',
    'Platinum',
    'Sol',
    100,
  );
  expect(miningEvidenceKind(rows[0])).toBe('simulated');
  expect(rows[0].reserve).toBeUndefined();
  expect(filterMiningRows(rows, miningFilters({ reserve: 'Pristine' }), [], 'Sol')).toEqual([]);
  expect(
    filterMiningRows(rows, miningFilters({ favoritesOnly: true }), [rows[0].id], 'Sol'),
  ).toHaveLength(1);
});
it('describes journal bodies from their scan: type, gravity, landability and arrival distance', () => {
  const c = observed();
  const [row] = localMiningRows(
    c,
    false,
    'Rhino Surface Mining',
    'Reported Sites',
    'Platinum',
    'Sol',
    100,
  );
  expect(row).toMatchObject({
    body: 'Sol A 2',
    bodyType: 'Metal rich body',
    landable: true,
    gravity: 1,
    arrival: 120,
  });
});

it('names reserve levels in the display language and leaves unknown ones to the caller', async () => {
  const translation = createTranslator(() => {});
  await translation.initialize('de-DE');
  expect(reserveLevelText(translation.engine, 'PristineResources')).toBe('Unberührt');
  expect(reserveLevelText(translation.engine, 'major')).toBe('Groß');
  expect(reserveLevelText(translation.engine, 'Abundant')).toBeUndefined();
  expect(reserveLevelText(translation.engine, null)).toBeUndefined();
});
