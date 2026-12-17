import type { BodyFacts } from './explorer';
import type { BiologyBodyRow } from './exobiology-intelligence';
import { describe, expect, it } from 'vitest';
import audit from '../../fixtures/exobiology-required-context.json';
import comparison from '../../fixtures/exobiology-od-comparison.json';
import rules from '../../data/exobiology-rules.json';
import { environmentPredictions, type PredictionContext } from './exobiology-predictions';
import { biologyBodies } from './exobiology-intelligence';
import { explorerIndex } from './explorer';
import type { Commander, ProviderResult } from './types';
import { organic } from '../test/arrival-fixtures';

// WHY: these bodies deliberately carry values the journal never writes (null, NaN, text in a number field) to
// check that the rules reject them, so they cannot be typed as well-formed bodies.
const malformed = (body: object) => body as BodyFacts;
const baselines = new Map(comparison.cases.map((c) => [c.name, c]));
const radialem = comparison.cases.find((c) => c.species === 'electricae_02' && c.expected)!;
const predict = (body: BodyFacts = radialem.body) =>
  environmentPredictions(body, { bodies: radialem.context, coords: radialem.coords }).find(
    (s) => s.id === 'electricae_02',
  );

describe('required environmental context across the audited species', () => {
  it('covers all 89 eligible species; the two documented disabled models remain withheld', () => {
    expect(new Set(audit.cases.map((c) => c.species)).size).toBe(89);
    expect(
      rules.rules
        .filter((r) => 'disabled' in r)
        .map((r) => r.species)
        .sort(),
    ).toEqual(['ingensradices_unicus', 'stratum_05']);
  });
  for (const spec of audit.cases) {
    it(`withholds incomplete ${spec.species} (${spec.baseline})`, () => {
      const c = baselines.get(spec.baseline)!;
      const context: PredictionContext = { bodies: c.context, coords: c.coords };
      const find = (body: BodyFacts, ctx = context) =>
        environmentPredictions(body, ctx).find((s) => s.id === spec.species);
      expect(find(c.body), 'fully specified recorded positive').toBeDefined();
      for (const field of spec.requiredBodyFields) {
        for (const value of [undefined, null])
          expect(
            find(malformed({ ...c.body, [field]: value })),
            `${field} unavailable`,
          ).toBeUndefined();
        if (typeof (c.body as Record<string, unknown>)[field] === 'number')
          for (const value of [-1, NaN, Infinity, 'unknown'])
            expect(
              find(malformed({ ...c.body, [field]: value })),
              `${field}: ${value}`,
            ).toBeUndefined();
      }
      if (spec.requireStars) expect(find(c.body, { ...context, bodies: [] })).toBeUndefined();
      if (spec.requireRegion)
        expect(find(c.body, { ...context, coords: undefined })).toBeUndefined();
    });
  }
});

describe('special restrictions and independent observation evidence', () => {
  it('does not assume missing nebula distance is zero or nearby', () => {
    for (const distance of [undefined, null, -1, NaN, Infinity, 500.001, 10000])
      expect(
        predict(malformed({ ...radialem.body, DistanceToNebula: distance })),
        String(distance),
      ).toBeUndefined();
    for (const distance of [0, 499.999, 500])
      expect(predict({ ...radialem.body, DistanceToNebula: distance })?.tentative).toBe(false);
  });
  it('requires a measured positive abundance for material-dependent variants', () => {
    const material = radialem.body.Materials[0].Name;
    for (const Percent of [undefined, null, -1, 0, NaN, Infinity, 101])
      expect(
        predict(malformed({ ...radialem.body, Materials: [{ Name: material, Percent }] })),
      ).toBeUndefined();
    expect(
      predict({ ...radialem.body, Materials: [{ Name: material, Percent: 0.01 }] }),
    ).toBeDefined();
  });
  it('keeps DSS genus, actual species and sourced sightings when environmental prediction is withheld', () => {
    const body: BiologyBodyRow = {
      ...radialem.body,
      key: '1:QA 1',
      body: 'QA 1',
      BodyID: 1,
      explorer_system_key: '1',
      DistanceToNebula: undefined,
      genuses: [{ Genus: '$Codex_Ent_Electricae_Genus_Name;', Genus_Localised: 'Electricae' }],
      signals: [{ Type: 'Biological', Count: 1 }],
    };
    const commander = {
      id: 'STRICT-QA:Live',
      surface_bodies: { '1:QA 1': body },
      explorer: { revision: 1, systems: {}, organics: {}, history: {}, sales: {} },
    } as unknown as Commander;
    const rows = () => biologyBodies([body], explorerIndex(commander), undefined, '1', true);
    expect(rows()[0].species.map((s) => s.status)).toEqual(['Signals Confirmed']);
    commander.explorer!.organics.r = organic({
      id: 'r',
      system_key: '1',
      body_id: 1,
      Genus: '$Codex_Ent_Electricae_Genus_Name;',
      Species: '$Codex_Ent_Electricae_02_Name;',
    });
    commander.explorer!.revision++;
    expect(rows()[0].species.map((s) => [s.name, s.status])).toEqual([
      ['Electricae Radialem', 'Species Confirmed'],
    ]);
    const report = {
      data: { bodies: [{ BodyID: 1, body: 'QA 1', reported_species: ['Electricae Radialem'] }] },
    } as unknown as ProviderResult;
    commander.explorer!.organics = {};
    commander.explorer!.revision++;
    expect(
      biologyBodies([body], explorerIndex(commander), report, '1', true)[0].species[0].status,
    ).toBe('Known from Community');
  });
});
