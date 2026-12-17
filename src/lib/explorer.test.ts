import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bodyEstimate,
  bodyValueNote,
  genusValueRange,
  discoveryValue,
  csv,
  earnings,
  exobiologyNavigation,
  explorerIndex,
  gameRoute,
  organicValue,
  parseCsv,
  predictOrganics,
  routeCsv,
  routeProgress,
  systemId,
} from './explorer';
import type { Commander } from './types';
import {
  explorerSystem,
  navigationRoute,
  observation,
  organic,
  sale,
  surfaceBody,
} from '../test/arrival-fixtures';

// A fixed clock: these checks compare against freshness windows, so they must not depend on when the run happens.
const fixedNow = Date.parse('2026-12-01T12:00:00Z');
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(fixedNow);
});
afterEach(() => {
  vi.useRealTimers();
});
let serial = 0;
it('discovery notification values require supported species or matching scanned body evidence', () => {
  const c = commander();
  expect(
    discoveryValue(
      c,
      observation({ event: 'ScanOrganic', species_id: '$Codex_Ent_Stratum_07_Name;' }),
    ),
  ).toEqual({ credits: 19010800, basis: 'organic' });
  expect(
    discoveryValue(c, observation({ event: 'ScanOrganic', species: 'Stratum Tectonicas' })),
  ).toBeUndefined();
  expect(
    discoveryValue(c, observation({ event: 'SAASignalsFound', biological_confirmed: true })),
  ).toBeUndefined();
  c.surface_bodies!['1:Alpha 1'] = surfaceBody({
    body: 'Alpha 1',
    system_address: 1,
    scanned_at: 'now',
    PlanetClass: 'Earthlike body',
    MassEM: 1,
    TerraformState: '',
  });
  expect(
    discoveryValue(c, observation({ event: 'Scan', body: 'Alpha 1', system_key: '1' })),
  ).toEqual({
    credits: 101520,
    basis: 'cartographic',
  });
  expect(
    discoveryValue(c, observation({ event: 'Scan', body: 'Alpha 1', system_key: '2' })),
  ).toBeUndefined();
});
function commander(): Commander {
  return {
    id: `EX${++serial}:Live`,
    name: 'Synthetic QA',
    mode: 'Live',
    system: { StarSystem: 'Alpha', SystemAddress: 1, StarPos: [0, 0, 0] },
    ships: {},
    materials: {},
    stored_modules: [],
    engineers: {},
    missions: {},
    signals: {},
    hotspots: {},
    cargo: null,
    backpack: null,
    ranks: null,
    reputation: null,
    companion: {},
    warnings: [],
    surface_bodies: {},
    explorer: {
      systems: { '1': explorerSystem({ name: 'Alpha', address: 1 }) },
      organics: {},
      sales: {},
      route: null,
      route_updated: '',
      revision: 1,
      current_system: '1',
    },
  };
}
describe('Explorer local route CSV', () => {
  it('handles BOM, quoted commas/newlines/quotes, optional columns and duplicate body targets', () => {
    const r = parseCsv(
      '\uFEFFSystem Name,Body Name,X,Y,Z,Notes\r\n"Alpha, Test",A 1,-1,2,3,"line one\nline ""two"""\r\n"Alpha, Test",A 1,-1,2,3,duplicate\r\nBeta,,,,,',
    );
    expect(r).toHaveLength(2);
    expect(r[0].system).toBe('Alpha, Test');
    expect(r[0].note).toContain('"two"');
    expect(r[0].coords).toEqual([-1, 2, 3]);
    expect(r[1].coords).toBeUndefined();
  });
  it('roundtrips negative coordinates and guards exported formulas', () => {
    const r = parseCsv(routeCsv([{ system: 'Alpha', coords: [-1, 2, -3] }]));
    expect(r[0].coords).toEqual([-1, 2, -3]);
    expect(csv([['=SUM(1,2)']])).toContain("'=SUM");
  });
  it.each([
    'X,Y,Z\n1,2,3',
    'System Name\n"unterminated',
    'System Name,X,Y,Z\nAlpha,1,,3',
    'System Name,X,Y,Z\nAlpha,x,2,3',
    'System Name\n',
    'System Name\n"Alpha"trailing',
  ])('rejects invalid inputs %s', (input) => expect(() => parseCsv(input)).toThrow());
  it('retains addresses as strings without numeric coercion', () =>
    expect(parseCsv('System,ID64\nAlpha,72057594037927935')[0].address).toBe('72057594037927935'));
});
describe('Explorer evidence and progress', () => {
  it('retains exact route addresses beyond JavaScript safe integers', () => {
    const c = commander();
    c.explorer!.current_system = '72057594037927935';
    c.explorer!.route = navigationRoute([
      {
        StarSystem: 'Alpha',
        SystemAddress: 72057594037927935,
        address_id: '72057594037927935',
        current: true,
      },
    ]);
    expect(systemId(c)).toBe('72057594037927935');
    expect(routeProgress(gameRoute(c), c).current).toBe(0);
  });
  it('does not turn bypassed waypoints into recorded visits', () => {
    const c = commander();
    c.explorer!.current_system = '3';
    c.system = { StarSystem: 'Gamma', SystemAddress: 3, StarPos: [0, 0, 0] };
    const r = [
      { system: 'Alpha', address: '1', visited: 't' },
      { system: 'Beta', address: '2' },
      { system: 'Gamma', address: '3', visited: 't' },
      { system: 'Delta', address: '4', coords: [10, 0, 0] as [number, number, number] },
    ];
    const p = routeProgress(r, c);
    expect(p.visited).toBe(2);
    expect(p.remaining).toBe(1);
    expect(p.distance).toBe(10);
    expect(r[1].visited).toBeUndefined();
  });
  it('uses Unknown when route coordinates or body evidence are absent', () => {
    const c = commander();
    expect(routeProgress([{ system: 'Beta' }], c).distance).toBeUndefined();
    expect(
      predictOrganics({ signals: [{ Type: 'Biological', Count: 4 }] }, [])[0].classification,
    ).toBe('UNKNOWN');
    expect(bodyEstimate({ PlanetClass: 'Earthlike body', MassEM: 1 })).toBeUndefined();
  });
  it('keeps genus confirmation distinct from documented environmental candidates', () => {
    const c = commander(),
      body = surfaceBody({
        system_address: 1,
        BodyID: 1,
        Landable: true,
        PlanetClass: 'High metal content body',
        AtmosphereType: 'CarbonDioxide',
        Atmosphere: 'Thin carbon dioxide atmosphere',
        SurfaceTemperature: 190,
        SurfaceGravity: 2,
        genuses: [{ Genus: '$Codex_Ent_Stratum_Genus_Name;', Genus_Localised: 'Stratum' }],
      });
    c.surface_bodies = {
      star: surfaceBody({ BodyID: 0, StarType: 'F', explorer_system_key: '1' }),
      '1:Alpha 1': body,
      '1:Alpha 2': { ...body, BodyID: 2, body: 'Alpha 2' },
    };
    c.explorer!.organics.r = organic({
      id: 'r',
      system_address: 1,
      body_id: 2,
      system: 'Alpha',
      body: 'Alpha 2',
      Genus: '$Codex_Ent_Stratum_Genus_Name;',
      Species: '$Codex_Ent_Stratum_07_Name;',
      first_recorded: '2026-10-23T10:00:00Z',
    });
    const index = explorerIndex(c);
    const predictions = predictOrganics(body, [], index);
    expect(predictions.find((p) => p.classification === 'CONFIRMED')?.species).toBeUndefined();
    expect(predictions.find((p) => p.classification === 'POSSIBLE')?.species).toBe(
      'Stratum Tectonicas',
    );
    expect(predictions.every((p) => !p.record)).toBe(true);
    expect(
      predictOrganics({ ...body, AtmosphereType: 'Helium' }, [], index).some(
        (p) => p.classification === 'POSSIBLE',
      ),
    ).toBe(false);
  });
  it('indexes once for frequent status snapshots and isolates live/replay', () => {
    const c = commander(),
      first = explorerIndex(c, 'live:' + c.id);
    expect(explorerIndex(structuredClone(c), 'live:' + c.id)).toBe(first);
    expect(explorerIndex(c, 'replay:' + c.id)).not.toBe(first);
  });
  it('never treats an estimate as a confirmed sale and excludes pre-sale estimates', () => {
    const c = commander();
    const r = organic({
      Species: '$Codex_Ent_Stratum_07_Name;',
      complete: true,
      completed_at: '2026-10-23T10:00:00Z',
      system_address: 1,
      body_id: 1,
    });
    c.explorer!.organics.r = r;
    expect(organicValue(r)).toBe(19010800);
    let e = earnings(explorerIndex(c));
    expect(e.organic).toBe(19010800);
    expect(e.organicPotentialBonus).toBe(76043200);
    expect(e.organicWithBonus).toBe(95054000);
    expect(e.organicSales).toBe(0);
    c.explorer!.sales.sale = sale({
      event: 'SellOrganicData',
      timestamp: '2026-10-23T11:00:00Z',
      total: 95054000,
    });
    c.explorer!.revision++;
    e = earnings(explorerIndex(c));
    expect(e.organic).toBe(0);
    expect(e.organicPotentialBonus).toBe(0);
    expect(e.organicWithBonus).toBe(0);
    expect(e.organicSales).toBe(95054000);
  });
  it('produces conservative cartographic estimates only with supporting fields', () => {
    const body = { PlanetClass: 'Water world', MassEM: 1, TerraformState: '', scanned_at: 't' };
    expect(bodyEstimate(body)).toBeGreaterThan(64000);
    expect(bodyEstimate({ ...body, mapped_at: 't' })).toBeGreaterThan(bodyEstimate(body)!);
    expect(bodyEstimate({ ...body, scan_type: 'NavBeaconDetail' })).toBeUndefined();
  });
  it('values a basic planet scan without optional terraform data and distinguishes belts from incomplete scans', () => {
    const basic = { PlanetClass: 'Icy body', MassEM: 0.190769, scanned_at: '2026-10-27T12:00:00Z' };
    expect(bodyEstimate(basic)).toBe(bodyEstimate({ ...basic, TerraformState: '' }));
    expect(bodyEstimate(basic)).toBeGreaterThan(0);
    expect(bodyValueNote(basic)).toBe('explorerSimpleOverview.valueNote.lowerBound');
    const belt = { body: 'Synthetic A Belt Cluster 1', scanned_at: basic.scanned_at };
    expect(bodyEstimate(belt)).toBe(0);
    expect(bodyValueNote(belt)).toBe('explorerSimpleOverview.valueNote.beltCluster');
    expect(
      bodyEstimate({ body: 'Synthetic A 1', signals: [{ Type: 'Biological', Count: 1 }] }),
    ).toBeUndefined();
    expect(bodyValueNote({ body: 'Synthetic A 1' })).toBe(
      'explorerSimpleOverview.valueNote.awaitingScan',
    );
    expect(genusValueRange('bacterial')).toEqual({ min: 1000000, max: 8418000 });
    expect(genusValueRange('unsupported')).toBeUndefined();
  });
  it('keeps collected base estimates separate by sale type and excludes partial samples, losses and unsupported values', () => {
    const c = commander();
    const timestamp = '2026-10-27T10:00:00Z';
    c.surface_bodies!.body = surfaceBody({
      system_address: 1,
      scanned_at: timestamp,
      PlanetClass: 'Water world',
      MassEM: 1,
      TerraformState: '',
    });
    c.explorer!.organics.known = organic({
      system_address: 1,
      body_id: 1,
      Species: '$Codex_Ent_Stratum_07_Name;',
      complete: true,
      completed_at: timestamp,
    });
    c.explorer!.organics.partial = organic({
      system_address: 1,
      body_id: 2,
      Species: '$Codex_Ent_Stratum_07_Name;',
      complete: false,
      progress: 2,
    });
    c.explorer!.organics.unknown = organic({
      system_address: 1,
      body_id: 3,
      Species: '$unknown;',
      complete: true,
      completed_at: timestamp,
    });
    let totals = earnings(explorerIndex(c));
    expect(totals).toMatchObject({
      organic: 19010800,
      organicCount: 2,
      organicUnknown: 1,
      cartographicCount: 1,
      cartographicUnknown: 0,
      unknown: 1,
    });
    const carto = totals.cartographic;
    c.explorer!.sales.organic = sale({
      event: 'SellOrganicData',
      timestamp: '2026-10-27T11:00:00Z',
      total: 95054000,
    });
    c.explorer!.revision++;
    expect(earnings(explorerIndex(c))).toMatchObject({
      organic: 0,
      organicCount: 0,
      cartographic: carto,
      organicSales: 95054000,
    });
    delete c.explorer!.sales.organic;
    c.explorer!.sales.carto = sale({
      event: 'MultiSellExplorationData',
      timestamp: '2026-10-27T11:00:00Z',
      total: 123456,
    });
    c.explorer!.revision++;
    expect(earnings(explorerIndex(c))).toMatchObject({
      organic: 19010800,
      cartographic: 0,
      cartographicCount: 0,
    });
    c.explorer!.last_death = '2026-10-27T12:00:00Z';
    c.explorer!.revision++;
    totals = earnings(explorerIndex(c));
    expect(totals).toMatchObject({ organic: 0, cartographic: 0, unknown: 0 });
    c.explorer!.organics.new = organic({
      ...c.explorer!.organics.known,
      body_id: 4,
      completed_at: '2026-10-27T13:00:00Z',
    });
    c.explorer!.revision++;
    expect(earnings(explorerIndex(c))).toMatchObject({ organic: 19010800, organicCount: 1 });
  });
});
describe('Exobiology shared surface navigation', () => {
  function setup() {
    const c = commander(),
      now = Date.now();
    c.companion.Status = {
      timestamp: new Date(now).toISOString(),
      BodyName: 'Alpha 1',
      Latitude: 0,
      Longitude: -179.9,
      Heading: 90,
      PlanetRadius: 1000000,
      Flags: 2097152,
      frameshift_available: true,
      frameshift_commander_id: c.id,
      frameshift_system: 'Alpha',
    };
    const r = organic({
      id: 'r',
      system: 'Alpha',
      body: 'Alpha 1',
      Genus: '$Codex_Ent_Stratum_Genus_Name;',
      samples: [{ latitude: 0, longitude: 179.9, radius: null, timestamp: '' }],
    });
    return { c, r, now };
  }
  it('handles longitude wrapping and verified diversity distance', () => {
    const { c, r, now } = setup();
    const n = exobiologyNavigation(r, c, c.id, true, now);
    expect(n.distance).toBeCloseTo(3490.6585, 2);
    expect(n.threshold).toBe(500);
    expect(n.sufficient).toBe(true);
  });
  it('uses nearest of all recorded samples, not only the last one', () => {
    const { c, r, now } = setup();
    r.samples.push({ latitude: 0, longitude: -179.901, radius: null, timestamp: '' });
    const n = exobiologyNavigation(r, c, c.id, true, now);
    expect(n.distance).toBeLessThan(20);
    expect(n.sufficient).toBe(false);
  });
  it('refuses wrong body, stale data, missing radius and wrong Commander', () => {
    const { c, r, now } = setup();
    c.companion.Status!.BodyName = 'Alpha 2';
    expect(exobiologyNavigation(r, c, c.id, true, now).distance).toBeUndefined();
    c.companion.Status!.BodyName = 'Alpha 1';
    delete c.companion.Status!.PlanetRadius;
    expect(exobiologyNavigation(r, c, c.id, true, now).sufficient).toBeUndefined();
    expect(exobiologyNavigation(r, c, 'Other', true, now).status).toBe('lost');
    expect(exobiologyNavigation(r, c, c.id, true, now + 61000).distance).toBeUndefined();
  });
  it('does not fabricate missing sample locations', () => {
    const { c, r, now } = setup();
    r.samples = [];
    const nav = exobiologyNavigation(r, c, c.id, true, now);
    expect(nav.sufficient).toBeUndefined();
    expect(nav.message).toContain('Distance unavailable');
  });
});
