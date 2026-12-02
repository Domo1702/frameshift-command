import { expect, it } from 'vitest';
import { observation } from '../test/arrival-fixtures';
import type { Commander } from './types';
import { scanSpecies, scanSpeciesKey } from './scan-species';
import { normalizeNotificationSettings } from './notification-core';

const row = observation({
  event: 'FSSBodySignals',
  system_key: '1',
  system: 'Synthetic A',
  body_id: 1,
  body: 'Synthetic A AB 1 e',
  biological_confirmed: true,
});
it('uses the same supported species as Explorer, abbreviates the correct body and respects predictions off', () => {
  const c = {
    id: 'scan-species-test',
    system: { StarSystem: 'Synthetic A' },
    explorer: { revision: 1, systems: {}, organics: {} },
    surface_bodies: {
      planet: {
        body: row.body,
        BodyID: 1,
        explorer_system_key: '1',
        Landable: true,
        PlanetClass: 'High metal content body',
        Atmosphere: 'Thin carbon dioxide atmosphere',
        AtmosphereType: 'CarbonDioxide',
        SurfaceTemperature: 180,
        SurfaceGravity: 2,
        Volcanism: '',
        signals: [{ Type: 'Biological', Count: 1 }],
        genuses: [{ Genus: '$Codex_Ent_Stratum_Genus_Name;' }],
      },
      star: { BodyID: 0, StarType: 'F', explorer_system_key: '1' },
      other: { BodyID: 2, body: 'Synthetic A 2', explorer_system_key: '1' },
    },
  } as unknown as Commander;
  expect(scanSpecies(c, row, true)).toEqual({ body: 'AB 1 e', species: ['Stratum Tectonicas'] });
  expect(scanSpecies(c, row, false)).toEqual({ body: 'AB 1 e', species: [] });
  expect(scanSpecies(c, { ...row, event: 'ScanOrganic' }, true)).toBeUndefined();
  expect(scanSpecies(c, { ...row, body_id: 2, biological_confirmed: false }, true)).toBeUndefined();
});
it('shows unknown instead of guessing when conditions are missing', () => {
  expect(scanSpecies(undefined, row, true)).toEqual({ body: 'AB 1 e', species: [] });
  expect(
    scanSpecies(
      undefined,
      {
        ...row,
        exobiology: {
          species_id: 'stratum_07',
          species: 'Stratum Tectonicas',
          confirmed: false,
          body: '',
          signature: '',
        },
      },
      true,
    )?.species,
  ).toEqual(['Stratum Tectonicas']);
});
it('allows the DSS refinement and changes to the species list without repeating identical reports', () => {
  const scan = { body: 'AB 1 e', species: ['Stratum Tectonicas', 'Bacterium Acies'] };
  expect(scanSpeciesKey(row, scan)).not.toBe(
    scanSpeciesKey({ ...row, event: 'SAASignalsFound' }, scan),
  );
  expect(scanSpeciesKey({ ...row, event: 'SAASignalsFound' }, scan)).toBe(
    scanSpeciesKey({ ...row, event: 'SAAScanComplete' }, scan),
  );
  expect(scanSpeciesKey(row, scan)).not.toBe(
    scanSpeciesKey(row, { ...scan, species: ['Bacterium Acies'] }),
  );
});
it('retains 3/5/10 seconds and migrates the removed 8-second setting to 10', () => {
  for (const duration of [3, 5, 10] as const)
    expect(normalizeNotificationSettings({ duration }).duration).toBe(duration);
  expect(normalizeNotificationSettings({ duration: 8 as 10 }).duration).toBe(10);
});
