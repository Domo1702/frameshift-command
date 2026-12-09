import { describe, expect, it, beforeEach } from 'vitest';
import {
  bodyCounts,
  bodyIntel,
  defaultSearchFilters,
  filterSystems,
  filterServiceSystems,
  localIntelligence,
  localIntelligenceIndex,
  mergeIntelligence,
  stationIntel,
  stationMatches,
  systemArtwork,
  systemIntel,
} from './system-intelligence';
import { destinationId, systemScope, useSystemWorkspace } from './system-workspace';
import type { Commander, ProviderResult } from './types';

const report = (name: string, data: Record<string, unknown>): ProviderResult => ({
  provider: 'EDSM',
  source_id: 'Synthetic QA',
  retrieved_at: '2026-10-16T12:00:00Z',
  expires_at: '2026-10-16T18:00:00Z',
  classification: 'CACHED',
  data: { name, ...data },
});
const sol = () =>
  systemIntel(
    {
      name: 'Sol',
      coords: { x: 0, y: 0, z: 0 },
      information: {
        population: 1000,
        allegiance: 'Federation',
        security: 'High',
        economy: 'High Tech',
      },
    },
    report('Sol', {}),
  )!;
describe('system intelligence evidence boundaries', () => {
  it('indexes large journal histories once and refreshes changed observations without crossing profiles', () => {
    const c = {
      known_systems: Object.fromEntries(
        Array.from({ length: 1000 }, (_, i) => [
          `Visited ${i}`,
          { name: `Visited ${i}`, coords: [i, 0, 0] },
        ]),
      ),
      system: { StarSystem: 'Sol', StarPos: [0, 0, 0], SystemAddress: 1, Population: 100 },
      surface_bodies: {
        sol: { body: 'Sol 1', system: 'Sol', landable: true },
        elsewhere: { body: 'Visited 1 A', system: 'Visited 1', landable: false },
      },
      companion: {
        StationLocation: { StarSystem: 'Sol', StationName: 'Sol Port' },
        SystemSurvey: { '1': { BodyCount: 4 } },
      },
    } as unknown as Commander;
    const first = localIntelligenceIndex(c);
    expect(first.size).toBe(1001);
    expect(localIntelligenceIndex(c)).toBe(first);
    expect(localIntelligence(c, 'SOL')?.stations[0].name).toBe('Sol Port');
    expect(localIntelligence(c, 'Sol')?.bodies.map((b) => b.name)).toEqual(['Sol 1']);
    expect(localIntelligence(c, 'Visited 1')?.bodies.map((b) => b.name)).toEqual(['Visited 1 A']);
    expect(localIntelligence(c, 'Sol')?.surveyCount).toBe(4);
    c.system = { ...c.system, Population: 200 };
    expect(localIntelligenceIndex(c)).not.toBe(first);
    expect(localIntelligence(c, 'Sol')?.facts.Population.value).toBe(200);
    c.surface_bodies = {};
    c.companion = { StationLocation: { StarSystem: 'Visited 1', StationName: 'Other Port' } };
    expect(localIntelligence(c, 'Sol')?.bodies).toEqual([]);
    expect(localIntelligence(c, 'Sol')?.stations).toEqual([]);
    expect(localIntelligence(c, 'Visited 1')?.stations[0].name).toBe('Other Port');
    const other = {
      ...c,
      known_systems: {},
      system: { StarSystem: 'Sirius' },
      companion: {},
    } as Commander;
    expect(localIntelligence(other, 'Sol')).toBeNull();
    expect(localIntelligence(c, 'Sol')).not.toBeNull();
    const nextSnapshot = { ...c, system: { StarSystem: 'Sol', Population: 300 } } as Commander;
    expect(localIntelligence(nextSnapshot, 'Sol')?.facts.Population.value).toBe(300);
  });
  it('retains body-specific journal evidence and community scan fields with separate origins', () => {
    const external = sol();
    external.bodies = [
      bodyIntel(
        { name: 'Sol 1', type: 'Planet', subType: 'Rocky body', gravity: 1 },
        report('Sol', {}),
      )!,
    ];
    const local = sol();
    local.bodies = [
      bodyIntel({
        body: 'Sol 1',
        landable: true,
        surface_gravity: 4.903325,
        body_evidence: { provider: 'Journal', observed_at: '2026-10-16T13:00:00Z' },
      })!,
    ];
    const merged = mergeIntelligence(external, {}, local);
    expect(merged.bodies[0].subtype).toBe('Rocky body');
    expect(merged.bodies[0].gravity).toBeCloseTo(0.5);
    expect(merged.bodies[0].origin.observed).toBe('2026-10-16T13:00:00Z');
    expect(merged.bodies[0].fieldOrigins?.subtype.provider).toBe('EDSM');
  });
  it('filters station allegiance independently of system allegiance and system Power independently of Commander pledge', () => {
    const system = sol();
    system.stations = [
      stationIntel(
        {
          name: 'Independent Port',
          allegiance: 'Independent',
          services: ['Repair'],
          large_pads: 1,
        },
        'Sol',
      )!,
    ];
    expect(
      filterServiceSystems(
        [system],
        { ...defaultSearchFilters(), allegiance: 'Independent', services: ['repair'] },
        'Sol',
        [0, 0, 0],
      ),
    ).toHaveLength(1);
    expect(
      filterServiceSystems(
        [system],
        { ...defaultSearchFilters(), allegiance: 'Empire' },
        'Sol',
        [0, 0, 0],
      ),
    ).toHaveLength(0);
    const powerSystem = systemIntel({ name: 'Sol', Powers: ['Arissa Lavigny-Duval'] })!;
    expect(
      filterSystems(
        [powerSystem],
        { ...defaultSearchFilters(), power: 'A. Lavigny-Duval' },
        'Sol',
        [0, 0, 0],
      ),
    ).toHaveLength(1);
    const unclaimed = systemIntel({ name: 'Sol', Powers: [] })!;
    expect(unclaimed.powers).toEqual([]);
    expect(unclaimed.facts['Power presence']?.value).toBe('');
  });
  it('rejects cross-system station and detail joins and never borrows missing source dates', () => {
    expect(stationIntel({ name: 'Wrong Port', system_name: 'Sirius' }, 'Sol')).toBeNull();
    const merged = mergeIntelligence(sol(), {
      stations: report('Sirius', { stations: [{ name: 'Wrong Port' }] }),
      factions: report('Sirius', { factions: [{ name: 'Wrong Faction', state: 'War' }] }),
    });
    expect(merged.stations).toEqual([]);
    expect(merged.factions).toEqual([]);
    expect(merged.origin.observed).toBeUndefined();
    expect(merged.origin.retrieved).toBe('2026-10-16T12:00:00Z');
  });
  it('keeps generic trader flags unknown and explicit negative service reports distinct from unreported services', () => {
    const station = stationIntel(
      { name: 'Port', otherServices: ['Material Trader'], haveMarket: false },
      'Sol',
      report('Sol', {}),
    )!;
    expect(station.services.materialtrader).toBe('reported');
    expect(station.services.raw).toBeUndefined();
    expect(station.services.commodities).toBe('absent');
    expect(station.services.outfitting).toBeUndefined();
    expect(stationMatches(station, { ...defaultSearchFilters(), services: ['raw'] })).toBe(false);
  });
  it('requires all services at the same station, handles inclusive pad compatibility, and retains observation age', () => {
    const raw = stationIntel(
      {
        name: 'Port',
        material_trader: 'Raw',
        large_pads: 1,
        services: [{ name: 'Repair' }],
        updated_at: '2024-01-01',
      },
      'Sol',
      report('Sol', {}),
    )!;
    expect(
      stationMatches(raw, { ...defaultSearchFilters(), services: ['raw', 'repair'], pad: 'M' }),
    ).toBe(true);
    expect(
      stationMatches(raw, { ...defaultSearchFilters(), services: ['encoded', 'repair'] }),
    ).toBe(false);
    expect(
      stationMatches(raw, {
        ...defaultSearchFilters(),
        services: ['encoded', 'repair'],
        serviceMatch: 'any',
      }),
    ).toBe(true);
    expect(raw.origin.observed).toContain('2024-01-01');
  });
  it('prefers matching journal facts without overwriting community provenance on other fields', () => {
    const journal = systemIntel({
      StarSystem: 'Sol',
      Population: 2000,
      evidence: { provider: 'Journal', observed_at: '2026-10-16T13:00:00Z' },
    })!;
    const merged = mergeIntelligence(sol(), {}, journal);
    expect(merged.facts.Population.value).toBe(2000);
    expect(merged.facts.Population.origin.provider).toBe('Journal');
    expect(merged.facts.Allegiance.origin.provider).toBe('EDSM');
  });
  it('does not merge equally named stations with conflicting stable market identities', () => {
    const base = sol();
    base.stations = [
      stationIntel({ name: 'Port', marketId: 1, haveOutfitting: true }, 'Sol', report('Sol', {}))!,
    ];
    const merged = mergeIntelligence(base, {
      stations: report('Sol', { stations: [{ name: 'Port', marketId: 2, haveMarket: true }] }),
    });
    expect(merged.stations).toHaveLength(2);
    expect(merged.stations[0].services.commodities).toBeUndefined();
  });
  it('filters known facts strictly, bounds distances, sorts population and permits unknown-distance exact inspection', () => {
    const second = systemIntel({
      name: 'Sirius',
      distance: 10,
      population: 2000,
      needs_permit: true,
    })!;
    expect(
      filterSystems(
        [sol(), second],
        { ...defaultSearchFilters(), radius: 5 },
        'Sol',
        [0, 0, 0],
      ).map((s) => s.name),
    ).toEqual(['Sol']);
    expect(
      filterSystems(
        [sol(), second],
        { ...defaultSearchFilters(), permit: 'Not required' },
        'Sol',
        [0, 0, 0],
      ),
    ).toEqual([]);
    expect(
      filterSystems(
        [sol(), second],
        { ...defaultSearchFilters(), sort: 'population' },
        'Sol',
        [0, 0, 0],
      )[0].name,
    ).toBe('Sirius');
    const unknown = systemIntel({ name: 'Remote' })!;
    expect(
      filterSystems(
        [unknown],
        { ...defaultSearchFilters(), name: 'Remote', allegiance: 'Empire' },
        'Sol',
        null,
      ),
    ).toEqual([]);
  });
  it('counts known bodies and moons without claiming a complete survey, and artwork is stable', () => {
    const bodies = [
      bodyIntel({ name: 'Sol', type: 'Star' })!,
      bodyIntel({ name: 'Earth', type: 'Planet', isLandable: false, rings: [] })!,
      bodyIntel({ name: 'Moon', type: 'Planet', parents: [{ Planet: 3 }], isLandable: true })!,
    ];
    expect(bodyCounts(bodies)).toEqual({ Stars: 1, Planets: 2, Landable: 1, Moons: 1, Rings: 0 });
    expect(systemArtwork(' Sol ')).toBe(systemArtwork('sol'));
  });
});
describe('scoped destinations and search preferences', () => {
  beforeEach(() => useSystemWorkspace.setState({ entries: {} }));
  it('retains bookmarks and notes after result disappearance, separates station/system destinations and replay ownership', () => {
    const c = { id: 'QA:Live' } as Commander,
      scope = systemScope(c, false),
      replay = systemScope(c, true);
    const api = useSystemWorkspace.getState(),
      record = sol(),
      station = stationIntel({ name: 'Port' }, 'Sol')!;
    api.bookmark(scope, record);
    api.bookmark(scope, record, station);
    api.note(scope, destinationId('Sol'), 'Return for outfitting');
    api.update(scope, { results: [] });
    api.filter(scope, { radius: 25 });
    expect(useSystemWorkspace.getState().entries[scope].destinations).toHaveLength(2);
    expect(useSystemWorkspace.getState().entries[scope].destinations[0].note).toContain(
      'outfitting',
    );
    expect(useSystemWorkspace.getState().entries[replay]).toBeUndefined();
    api.route(scope, record);
    api.route(scope, record);
    expect(useSystemWorkspace.getState().entries[scope].itinerary).toHaveLength(1);
    const persisted = JSON.parse(localStorage.getItem('frameshift-system-intelligence-v1')!) as {
      state: { entries: Record<string, { filters: { radius: number } }> };
      version: number;
    };
    expect(persisted.state.entries[scope].filters.radius).toBe(25);
    expect(persisted.version).toBe(1);
    api.remove(scope, station.id);
    expect(useSystemWorkspace.getState().entries[scope].destinations).toHaveLength(1);
  });
});
