import { describe, expect, it } from 'vitest';
import { observation } from '../test/arrival-fixtures';
import { environmentPredictions } from './exobiology-predictions';
import { predictionCases } from '../test/prediction-cases';
import { biologyBodies, biologyFindings, recommendedBiology } from './exobiology-intelligence';
import { explorerIndex } from './explorer';
import { exobiologyOpportunity } from './exobiology-opportunity';
import { defaultIntelligencePreferences, intelligencePreferences } from './exobiology-prefs';
import type { Commander, Organic, ProviderResult } from './types';
import type { CommunityBody } from './generated/CommunityBody';
import type { BiologyBodyRow } from './exobiology-intelligence';
import { englishText } from './localized-text';
let sequence = 0;
function sample(bodyPatch: BiologyBodyRow = {}, records: Partial<Organic>[] = []) {
  const body = {
    key: '1:A 1',
    body: 'A 1',
    system: 'A',
    explorer_system_key: '1',
    system_address: 1,
    BodyID: 1,
    PlanetClass: 'High metal content body',
    Landable: true,
    AtmosphereType: 'CarbonDioxide',
    Atmosphere: 'Thin carbon dioxide atmosphere',
    SurfaceTemperature: 180,
    SurfaceGravity: 2,
    Volcanism: '',
    signals: [{ Type: '$SAA_SignalType_Biological;', Count: 1 }],
    genuses: [{ Genus: '$Codex_Ent_Stratum_Genus_Name;', Genus_Localised: 'Stratum' }],
    ...bodyPatch,
  };
  const c = {
    id: `QA${++sequence}:Live`,
    surface_bodies: {
      [body.key]: body,
      star: { BodyID: 0, StarType: 'F', explorer_system_key: '1' },
    },
    explorer: {
      revision: 1,
      systems: {},
      organics: Object.fromEntries(
        records.map((r, i) => [i, { id: `r${i}`, system_key: '1', body_id: 1, ...r }]),
      ),
      sales: {},
      history: {},
    },
  } as unknown as Commander;
  return { body, c, index: explorerIndex(c) };
}
const organic = { Species: '$Codex_Ent_Stratum_07_Name;', Genus: '$Codex_Ent_Stratum_Genus_Name;' };
const report = (bodies: Partial<CommunityBody>[]) =>
  ({
    provider: 'Canonn',
    classification: 'COMMUNITY_REPORTED',
    retrieved_at: '2026-10-24T12:00:00Z',
    expires_at: '2026-10-24T18:00:00Z',
    source_id: 'Synthetic Canonn fixture',
    data: { bodies },
  }) as ProviderResult;

describe('documented biological conditions', () => {
  for (const example of predictionCases)
    it(example.name, () => {
      expect(
        environmentPredictions(example.body, {
          bodies: example.context,
          coords: example.coords,
        })
          .map((s) => s.id)
          .sort(),
      ).toEqual(example.expected);
    });
  it('matches supported conditions without turning a genus into a species confirmation', () => {
    const { body, index } = sample();
    const result = environmentPredictions(body, { bodies: index.bodies.get('1') });
    expect(result.map((r) => r.id)).toEqual(['stratum_07']);
    expect(result[0].confidence).toBe('Supported');
    expect(result[0].source).toContain('WarmedxMints/OD-Explorer');
    expect(
      environmentPredictions(
        { ...body, SurfaceTemperature: 165 },
        { bodies: index.bodies.get('1') },
      ).map((r) => r.id),
    ).toEqual(['stratum_07']);
    expect(environmentPredictions({ ...body, SurfaceTemperature: undefined })).toEqual([]);
    expect(environmentPredictions({ ...body, Atmosphere: '', AtmosphereType: 'None' })).toEqual([]);
    expect(environmentPredictions({ ...body, Landable: false })).toEqual([]);
    expect(
      environmentPredictions({ ...body, signals: [{ Type: 'Biological', Count: 0 }] }),
    ).toEqual([]);
    const osseus = environmentPredictions({
      ...body,
      genuses: [{ Genus: '$Codex_Ent_Osseus_Genus_Name;' }],
    });
    expect(osseus).toEqual([]);
  });
  it('honours gravity, arrival and body requirements and leaves unsupported regional species unknown', () => {
    const { body } = sample({
      PlanetClass: 'Icy body',
      AtmosphereType: 'Oxygen',
      Atmosphere: 'Thin oxygen atmosphere',
      genuses: [],
      SurfaceGravity: 0.25 * 9.80665,
      AtmosphereComposition: [{ Name: 'Oxygen', Percent: 100 }],
      SurfacePressure: 0.02 * 101325,
    });
    const context = { bodies: [{ BodyID: 0, StarType: 'F' }] };
    expect(environmentPredictions(body, context).some((r) => r.name === 'Fonticulua Fluctus')).toBe(
      true,
    );
    expect(
      environmentPredictions({ ...body, SurfaceGravity: 0.2756 * 9.80665 }, context).some(
        (r) => r.name === 'Fonticulua Fluctus',
      ),
    ).toBe(false);
    const base = {
      ...body,
      PlanetClass: 'Rocky body',
      AtmosphereType: 'CarbonDioxide',
      Atmosphere: 'Thin carbon dioxide atmosphere',
      SurfaceTemperature: 192,
      SurfaceGravity: 0.05 * 9.80665,
      SurfacePressure: 0.06 * 101325,
      AtmosphereComposition: [{ Name: 'CarbonDioxide', Percent: 100 }],
      DistanceFromArrivalLS: 2499,
    };
    expect(environmentPredictions(base).some((r) => r.name === 'Clypeus Speculumi')).toBe(false);
    expect(
      environmentPredictions({ ...base, DistanceFromArrivalLS: 2501 }, context).some(
        (r) => r.name === 'Clypeus Speculumi',
      ),
    ).toBe(true);
    expect(
      environmentPredictions({ ...body, AtmosphereType: 'Helium' }).some((r) =>
        r.name.includes('Electricae'),
      ),
    ).toBe(false);
  });
});
describe('signal-aware supported body value ranges', () => {
  it('shows a one-signal FSS range, narrows at DSS and retains actual identification', () => {
    const { body, index } = sample({ genuses: [], SurfaceGravity: 4.5, SurfaceTemperature: 230 });
    const [fss] = biologyBodies([body], index, undefined, '1', true);
    expect(fss.surveyStage).toBe('FSS');
    expect(fss.valueRange).toEqual({ min: 1000000, max: 19010800, incomplete: false });
    const mapped = { ...body, genuses: [{ Genus: '$Codex_Ent_Bacterial_Genus_Name;' }] };
    const [dss] = biologyBodies([mapped], index, undefined, '1', true);
    expect(dss.surveyStage).toBe('DSS');
    expect(dss.valueRange).toEqual({ min: 1000000, max: 1000000, incomplete: false });
    const observed = sample({ genuses: [], SurfaceGravity: 4.5, SurfaceTemperature: 230 }, [
      {
        Species: '$Codex_Ent_Bacterial_01_Name;',
        Genus: '$Codex_Ent_Bacterial_Genus_Name;',
        progress: 1,
      },
    ]);
    const [identified] = biologyBodies([observed.body], observed.index, undefined, '1', true);
    expect(identified.surveyStage).toBe('Identified');
    expect(identified.species).toHaveLength(1);
    expect(identified.species[0].status).toBe('Species Confirmed');
    expect(identified.completed).toBe(0);
    expect(identified.valueRange).toEqual({ min: 1000000, max: 1000000, incomplete: false });
  });
  it('adds distinct signal genera but never adds alternative species in one genus', () => {
    const { body, index } = sample({
      SurfaceGravity: 4.5,
      SurfaceTemperature: 230,
      signals: [{ Type: 'Biological', Count: 2 }],
      genuses: [
        { Genus: '$Codex_Ent_Bacterial_Genus_Name;' },
        { Genus: '$Codex_Ent_Stratum_Genus_Name;' },
      ],
    });
    expect(biologyBodies([body], index, undefined, '1', true)[0].valueRange).toEqual({
      min: 20010800,
      max: 20010800,
      incomplete: false,
    });
    const rocky = {
      ...body,
      PlanetClass: 'Rocky body',
      SurfaceTemperature: 200,
      signals: [{ Type: 'Biological', Count: 1 }],
      genuses: [{ Genus: '$Codex_Ent_Stratum_Genus_Name;' }],
    };
    const [row] = biologyBodies([rocky], index, undefined, '1', true);
    // Regional alternatives are withheld until coordinates are known.
    expect(row.species.filter((s) => s.status === 'Predicted').map((s) => s.id)).toEqual([
      'stratum_02',
    ]);
    expect(row.valueRange).toEqual({ min: 1362000, max: 1362000, incomplete: false });
  });
  it('marks missing signal slots and genus reference bounds incomplete; never turns an unknown price into zero', () => {
    const missing = sample({ signals: [{ Type: 'Biological', Count: 3 }] });
    const [partial] = biologyBodies([missing.body], missing.index, undefined, '1', true);
    expect(partial.valueRange).toEqual({ min: 19010800, max: 19010800, incomplete: true });
    const unsupported = sample({
      AtmosphereType: 'Unsupported',
      genuses: [{ Genus: '$Codex_Ent_Bacterial_Genus_Name;' }],
    });
    expect(
      biologyBodies([unsupported.body], unsupported.index, undefined, '1', true)[0].valueRange
        .incomplete,
    ).toBe(true);
    const unknown = sample({ genuses: [] }, [
      { Species: '$Codex_Ent_Unsupported_Name;', Genus: '$Codex_Ent_Unsupported_Genus_Name;' },
    ]);
    expect(
      biologyBodies([unknown.body], unknown.index, undefined, '1', true)[0].valueRange,
    ).toEqual({ incomplete: true });
  });
  it('keeps a contrary community genus from overriding the local DSS survey', () => {
    const { body, index } = sample({ genuses: [{ Genus: '$Codex_Ent_Bacterial_Genus_Name;' }] });
    const remote = report([
      { BodyID: 1, body: 'A 1', reported_species: ['Stratum Tectonicas - Lime'] },
    ]);
    const [row] = biologyBodies([body], index, remote, '1', true);
    expect(row.species.map((s) => s.genus)).toEqual(['bacterial']);
    expect(row.surveyStage).toBe('DSS');
  });
});
describe('body-specific findings evidence', () => {
  it('keeps environmental-only worlds out of findings without disabling potential-world predictions', () => {
    const { body, index } = sample({ signals: [], genuses: [] });
    const rows = biologyBodies([body], index, undefined, '1', true);
    expect(rows[0].species.length).toBeGreaterThan(0);
    expect(biologyFindings(rows)).toEqual([]);
    expect(recommendedBiology(rows)).toBeDefined();
  });
  it('groups two species possibilities under one recorded signal and updates after a zero survey', () => {
    const { body, index } = sample({ genuses: [], SurfaceGravity: 4.5 });
    const rows = biologyBodies([body], index, undefined, '1', true);
    const groups = biologyFindings(rows);
    expect(groups).toHaveLength(1);
    expect(groups[0].row.signals).toBe(1);
    expect(groups[0].possibilities).toBe(2);
    expect(groups[0].species).toHaveLength(2);
    expect(
      biologyFindings(
        biologyBodies(
          [{ ...body, signals: [{ Type: 'Biological', Count: 0 }] }],
          index,
          undefined,
          '1',
          true,
        ),
      ),
    ).toEqual([]);
    expect(rows[0].species.map((s) => s.id).sort()).toEqual(['bacterial_01', 'stratum_07']);
  });
  it('keeps personal species, recorded genera and signals-only bodies when physical scans or counts are missing', () => {
    const local = sample({ signals: [], genuses: [] }, [organic]);
    expect(
      biologyFindings(biologyBodies([local.body], local.index, undefined, '1', true)),
    ).toHaveLength(1);
    const genus = sample({ signals: [], AtmosphereType: 'Unsupported' });
    expect(
      biologyFindings(biologyBodies([genus.body], genus.index, undefined, '1', true)),
    ).toHaveLength(1);
    const signal = sample({ genuses: [], Landable: undefined, Atmosphere: undefined });
    const [group] = biologyFindings(
      biologyBodies([signal.body], signal.index, undefined, '1', true),
    );
    expect(group.row.signals).toBe(1);
    expect(group.species).toEqual([]);
    expect(group.possibilities).toBe(0);
  });
  it('keeps sourced community sightings and signal reports but excludes physical metadata alone', () => {
    const { index } = sample();
    const remote = report([
      { BodyID: 2, body: 'A 2', Landable: true, reported_species: ['Bacterium Aurasus'] },
      { BodyID: 3, body: 'A 3', Landable: true, reported_signals: 1 },
      {
        BodyID: 4,
        body: 'A 4',
        Landable: true,
        Atmosphere: 'Thin carbon dioxide atmosphere',
        AtmosphereType: 'CarbonDioxide',
        PlanetClass: 'High metal content body',
        SurfaceTemperature: 180,
        SurfaceGravity: 2,
      },
    ]);
    const groups = biologyFindings(biologyBodies([], index, remote, '1', true));
    expect(groups.map((g) => g.row.body.BodyID)).toEqual([2, 3]);
    expect(groups[0].species[0].status).toBe('Known from Community');
    expect(groups[1].row.signals).toBeUndefined();
    expect(groups[1].row.reportedSignals).toBe(1);
  });
});
describe('evidence, earnings and recommendations', () => {
  it('keeps a confirmed signal or genus separate from a confirmed species and unknown payouts', () => {
    const { body, index } = sample({
      AtmosphereType: 'Unsupported',
      genuses: [{ Genus: '$Codex_Ent_Osseus_Genus_Name;', Genus_Localised: 'Osseus' }],
    });
    const [row] = biologyBodies([body], index, undefined, '1', true);
    expect(row.status).toBe('Signals Confirmed');
    expect(row.species[0].name).toContain('species unknown');
    expect(row.estimate).toBeUndefined();
    expect(row.firstFootfall).toBe('Unverified');
  });
  it('values identified organisms, separates completed work and never assumes a first-footfall bonus', () => {
    const { body, index } = sample({}, [{ ...organic, complete: false }]);
    const [row] = biologyBodies([body], index, undefined, '1', true);
    expect(row.status).toBe('Species Confirmed');
    expect(row).toMatchObject({
      estimate: 19010800,
      remaining: 19010800,
      completed: 0,
      bonus: 76043200,
      firstFootfall: 'Unverified',
    });
    const done = sample({}, [{ ...organic, complete: true }]);
    const [completed] = biologyBodies([done.body], done.index, undefined, '1', true);
    expect(completed.completed).toBe(19010800);
    expect(completed.remaining).toBe(0);
    expect(recommendedBiology([completed, row])?.key).toBe(row.key);
  });
  it('merges community metadata without overwriting journal facts or promoting sightings to local confirmation', () => {
    const { body, index } = sample({ SurfaceTemperature: 177 });
    const remote = report([
      {
        BodyID: 1,
        body: 'A 1',
        SurfaceTemperature: 300,
        reported_species: ['Stratum Tectonicas - Lime', 'Stratum Tectonicas - Red'],
        reported_signals: 9,
      },
    ]);
    const [row] = biologyBodies([body], index, remote, '1', true);
    expect(row.status).toBe('Known from Community');
    expect(row.body.SurfaceTemperature).toBe(177);
    expect(row.signals).toBe(1);
    expect(row.reportedSignals).toBe(9);
    const community = row.species.filter((s) => s.status === 'Known from Community');
    expect(community).toHaveLength(1);
    expect(community[0].evidence.map((e) => ('key' in e ? englishText(e) : e))).toEqual([
      'Previously reported on this body; retrieved 2026-10-24T12:00:00Z',
      'Not confirmed by this Commander; discovery/first-footfall status unverified',
      'DSS confirms this genus only; the species uses the separately labelled evidence.',
    ]);
    expect(row.estimate).toBe(19010800);
    expect(row.firstFootfall).toBe('Unverified');
    expect(biologyBodies([body], index, undefined, '1', false)[0].status).toBe('Signals Confirmed');
  });
  it('does not multiply alternative organisms by signal count or sell geological Codex entries as genetic samples', () => {
    const { body, index } = sample({ genuses: [], signals: [{ Type: 'Biological', Count: 1 }] });
    const remote = report([
      {
        BodyID: 1,
        body: 'A 1',
        reported_species: ['Stratum Tectonicas - Lime', 'Bacterium Aurasus - Red'],
      },
    ]);
    expect(biologyBodies([body], index, remote, '1', true)[0].estimate).toBe(19010800);
    const legacy = report([{ BodyID: 2, body: 'A 2', reported_species: ['Crystalline Shards'] }]);
    const row = biologyBodies([], index, legacy, '1', true)[0];
    expect(row.status).toBe('Known from Community');
    expect(row.estimate).toBeUndefined();
  });
  it('prefers uncompleted journal-confirmed species to higher-value predictions', () => {
    const first = sample({}, [{ ...organic, complete: false }]);
    const second = sample({
      key: '1:A 2',
      BodyID: 2,
      body: 'A 2',
      PlanetClass: 'Icy body',
      genuses: [],
      AtmosphereType: 'Oxygen',
      Atmosphere: 'Thin oxygen atmosphere',
      SurfaceGravity: 0.2 * 9.80665,
    });
    const rows = [
      ...biologyBodies([first.body], first.index, undefined, '1', true),
      ...biologyBodies([second.body], second.index, undefined, '1', true),
    ];
    expect(recommendedBiology(rows)?.status).toBe('Species Confirmed');
  });
});
it('clamps settings and uses the configured minimum for both notification strengths', () => {
  const prefs = intelligencePreferences({ minimumValue: -1 });
  expect(prefs.minimumValue).toBe(0);
  const candidate = {
    species_id: 'stratum_07',
    confirmed: false,
    signature: '1:2:stratum_07:predicted',
    value: 19010800,
    species: 'Stratum Tectonicas',
    body: 'A 1',
  };
  const row = observation({ exobiology: candidate });
  expect(exobiologyOpportunity(row, defaultIntelligencePreferences)?.kind).toBe(
    'exobiology-potential',
  );
  expect(
    exobiologyOpportunity(
      { ...row, exobiology: { ...candidate, confirmed: true } },
      defaultIntelligencePreferences,
    )?.kind,
  ).toBe('exobiology-high');
  expect(
    exobiologyOpportunity(row, { ...defaultIntelligencePreferences, minimumValue: 20_000_000 }),
  ).toBeUndefined();
  expect(
    exobiologyOpportunity(row, { ...defaultIntelligencePreferences, predictions: false }),
  ).toBeUndefined();
  expect(
    exobiologyOpportunity(row, { ...defaultIntelligencePreferences, notifications: false }),
  ).toBeUndefined();
});
