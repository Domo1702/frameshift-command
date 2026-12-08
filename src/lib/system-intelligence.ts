import type { Commander, ProviderResult } from './types';
import { record, rows, scalar, text, type SourceRow } from './source-row';
export type { SourceRow };
import { coordinates, distance, type Point } from './routes';
import { consoleLabel, knownNumber } from './console-details';
import { stationBackground, systemBackgrounds } from './console-artwork';
import { stationKind } from './station-location';
import { serviceDefinitions, serviceAliases } from './station-services';
import { englishText, type CatalogueKey } from './localized-text';
import { humanize } from './utils';

export const systemKey = (name: string) => name.trim().toLowerCase();
export type Origin = {
  provider: string;
  observed?: string;
  retrieved?: string;
  expires?: string;
  cached?: boolean;
};
export type Fact = { value: string | number | boolean | Point; origin: Origin };
export type StationIntel = {
  id: string;
  name: string;
  system: string;
  marketId?: string;
  type?: string;
  arrival?: number;
  distance?: number;
  pad?: 'S' | 'M' | 'L';
  planetary?: boolean;
  faction?: string;
  allegiance?: string;
  government?: string;
  economy?: string;
  security?: string;
  services: Record<string, 'reported' | 'observed' | 'absent'>;
  origin: Origin;
  serviceOrigins?: Record<string, Origin>;
  fieldOrigins?: Record<string, Origin>;
  otherOrigins?: Origin[];
};
export type FactionIntel = {
  name: string;
  influence?: number;
  state?: string;
  allegiance?: string;
  government?: string;
  controlling: boolean;
  origin: Origin;
};
export type BodyIntel = {
  id: string;
  name: string;
  type?: string;
  subtype?: string;
  arrival?: number;
  landable?: boolean;
  gravity?: number;
  atmosphere?: string;
  /** Rings as the source names them; `type` is its composition or ring class. */
  rings?: { name?: string; type?: string }[];
  materials?: { name?: string }[];
  /** The body's parents as the source writes them, such as `{ Planet: 3 }`. */
  parents?: SourceRow[];
  origin: Origin;
  fieldOrigins?: Record<string, Origin>;
  otherOrigins?: Origin[];
};
export type SystemIntel = {
  id: string;
  name: string;
  coords?: Point;
  powers?: string[];
  distance?: number;
  facts: Record<string, Fact>;
  origin: Origin;
  stations: StationIntel[];
  factions: FactionIntel[];
  bodies: BodyIntel[];
  surveyCount?: number;
  coverage?: string;
};
const traderSearchServices = [
  { id: 'materialtrader', labelKey: 'common:stationServices.label.materialTrader' },
  { id: 'raw', labelKey: 'common:stationServices.label.rawTrader' },
  { id: 'manufactured', labelKey: 'common:stationServices.label.manufacturedTrader' },
  { id: 'encoded', labelKey: 'common:stationServices.label.encodedTrader' },
  { id: 'techbroker', labelKey: 'common:stationServices.label.techBroker' },
] as const satisfies readonly { id: string; labelKey: CatalogueKey }[];
/** The services a system search filters by; `labelKey` is the screen's name, `label` the English master's. */
export const searchServices = [
  ...traderSearchServices.map((s) => ({ ...s, label: englishText({ key: s.labelKey }) })),
  ...serviceDefinitions.filter((s) =>
    [
      'repair',
      'refuel',
      'rearm',
      'shipyard',
      'outfitting',
      'commodities',
      'facilitator',
      'exploration',
      'missions',
    ].includes(s.id),
  ),
];
/** The catalogue name of a service id, when FrameShift knows the service. */
export const serviceLabelKey = (id: string): CatalogueKey | undefined =>
  searchServices.find((s) => s.id === id)?.labelKey ??
  serviceDefinitions.find((s) => s.id === id)?.labelKey;
export const serviceLabel = (id: string) => {
  const key = serviceLabelKey(id);
  return key ? englishText({ key }) : humanize(id);
};
const strings = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const number = (v: unknown) => (knownNumber(v) ? v : undefined);
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined);
const stamp = (v: unknown) => {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return new Date(v * 1000).toISOString();
  return typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : undefined;
};
export function originOf(report?: ProviderResult, row: SourceRow = {}): Origin {
  const e = record(row.evidence);
  return {
    provider: text(e?.provider) ?? report?.provider ?? 'Journal',
    observed: stamp(
      e?.observed_at ??
        row.timestamp ??
        row.lastUpdate ??
        row.updated_at ??
        record(row.updateTime)?.information,
    ),
    retrieved: stamp(e?.retrieved_at ?? report?.retrieved_at),
    expires: stamp(e?.expires_at ?? report?.expires_at),
    cached: report?.classification === 'CACHED',
  };
}
export function sourceLabel(origin: Origin) {
  const stale = origin.expires && Date.parse(origin.expires) < Date.now();
  return `${origin.provider}${origin.provider === 'Journal' ? ' observation' : origin.provider === 'Simulated' ? ' fixture' : ' report'}${origin.cached ? ' · cached' : ''}${stale ? ' · stale' : ''}`;
}
export function sourceDescription(origin: Origin) {
  return `${sourceLabel(origin)} · Observed: ${origin.observed ?? 'Unknown'} · Retrieved: ${origin.retrieved ?? 'Unknown'}`;
}
const cleanService = (v: string) =>
  v
    .toLowerCase()
    .replace(/^\$stationservice_/, '')
    .replace(/[^a-z]/g, '');
export function stationIntel(
  row: SourceRow,
  system: string,
  report?: ProviderResult,
): StationIntel | null {
  const name = strings(row.StationName ?? row.name);
  const explicitSystem = strings(row.StarSystem ?? row.system_name);
  if (
    !name ||
    !strings(system) ||
    (explicitSystem && systemKey(explicitSystem) !== systemKey(system))
  )
    return null;
  const origin = originOf(report, row),
    journal = origin.provider === 'Journal' || origin.provider === 'Simulated';
  const services: StationIntel['services'] = {};
  const values = row.StationServices ?? row.otherServices ?? row.services;
  const aliases = {
    ...serviceAliases,
    market: 'commodities',
    restock: 'rearm',
    interstellarfactorscontact: 'facilitator',
  };
  const aliasOf: Record<string, string | undefined> = aliases;
  const items: unknown[] = Array.isArray(values) ? values : [];
  for (const item of items) {
    const label = strings(typeof item === 'string' ? item : record(item)?.name);
    if (label) {
      const id = cleanService(label);
      services[aliasOf[id] ?? id] = journal ? 'observed' : 'reported';
    }
  }
  for (const [id, flag] of [
    ['commodities', row.haveMarket ?? row.has_market],
    ['shipyard', row.haveShipyard ?? row.has_shipyard],
    ['outfitting', row.haveOutfitting ?? row.has_outfitting],
  ] as const) {
    if (typeof flag === 'boolean')
      services[id] = flag ? (journal ? 'observed' : 'reported') : 'absent';
  }
  const trader = (text(row.materialTraderType ?? row.material_trader) ?? '').toLowerCase();
  if (['raw', 'manufactured', 'encoded'].includes(trader)) {
    services[trader] = 'reported';
    services.materialtrader = 'reported';
  }
  if (['Human', 'Guardian'].includes(text(row.technologyBrokerType ?? row.technology_broker) ?? ''))
    services.techbroker = 'reported';
  const size = text(row.maxLandingPadSize) ?? '';
  const pads = record(row.LandingPads);
  const pad =
    ['L', 'Large'].includes(size) ||
    row.has_large_pad === true ||
    (number(pads?.Large ?? row.large_pads) ?? 0) > 0
      ? 'L'
      : ['M', 'Medium'].includes(size) || (number(pads?.Medium ?? row.medium_pads) ?? 0) > 0
        ? 'M'
        : ['S', 'Small'].includes(size) || (number(pads?.Small ?? row.small_pads) ?? 0) > 0
          ? 'S'
          : undefined;
  const type = strings(row.StationType ?? row.type);
  const marketId = scalar(row.MarketID ?? row.marketId ?? row.market_id);
  return {
    id: `${systemKey(system)}:${marketId != null ? `market:${marketId}` : `name:${systemKey(name)}`}`,
    name,
    system,
    marketId,
    type,
    pad,
    arrival: number(row.DistFromStarLS ?? row.distanceToArrival ?? row.distance_to_arrival),
    distance: number(row.distance),
    planetary:
      bool(row.isPlanetary ?? row.is_planetary) ??
      (stationKind(type) === 'surface'
        ? true
        : stationKind(type) === 'orbital'
          ? false
          : undefined),
    faction: strings(
      record(row.StationFaction)?.Name ??
        record(row.controllingFaction)?.name ??
        row.controlling_minor_faction,
    ),
    allegiance: strings(row.StationAllegiance ?? row.allegiance),
    government: strings(row.StationGovernment_Localised ?? row.government),
    economy: strings(row.StationEconomy_Localised ?? row.economy ?? row.primary_economy),
    security: strings(row.security),
    services,
    origin,
  };
}
export function systemIntel(row: SourceRow, report?: ProviderResult): SystemIntel | null {
  const name = strings(row.StarSystem ?? row.name);
  if (!name) return null;
  const origin = originOf(report, row),
    facts: SystemIntel['facts'] = {},
    info = record(row.information) ?? row;
  const fields: Record<string, unknown> = {
    Allegiance: row.SystemAllegiance ?? info.allegiance,
    Government: row.SystemGovernment_Localised ?? row.SystemGovernment ?? info.government,
    'Primary economy':
      row.SystemEconomy_Localised ?? row.SystemEconomy ?? info.economy ?? info.primary_economy,
    'Secondary economy':
      row.SystemSecondEconomy_Localised ??
      row.SystemSecondEconomy ??
      info.secondEconomy ??
      info.secondary_economy,
    Security: row.SystemSecurity_Localised ?? row.SystemSecurity ?? info.security,
    Population: row.Population ?? info.population,
    'Controlling faction':
      record(row.SystemFaction)?.Name ??
      info.faction ??
      record(info.controllingFaction)?.name ??
      row.controlling_minor_faction,
    'Permit required': row.requirePermit ?? row.needs_permit,
    'Primary star': record(row.primaryStar)?.type ?? record(row.primaryStar)?.name,
  };
  const rawPowers = row.Powers ?? row.power;
  const powers = Array.isArray(rawPowers)
    ? rawPowers.filter((p: unknown): p is string => typeof p === 'string')
    : typeof rawPowers === 'string'
      ? [rawPowers]
      : undefined;
  if (powers) fields['Power presence'] = powers.length ? powers.join(', ') : 'None reported';
  const coords =
    coordinates(row.StarPos ?? row.coords) ??
    coordinates({ x: row.x, y: row.y, z: row.z }) ??
    undefined;
  if (coords) fields.Coordinates = coords;
  for (const [key, value] of Object.entries(fields)) {
    const fact =
      typeof value === 'boolean' || knownNumber(value)
        ? value
        : typeof value === 'string' && value.trim()
          ? consoleLabel(value)
          : key === 'Coordinates' && coords
            ? coords
            : undefined;
    if (fact !== undefined) facts[key] = { value: fact, origin };
  }
  const controlling = text(fields['Controlling faction']) ?? '';
  const factions: FactionIntel[] = rows(row.Factions ?? row.minor_faction_presences).flatMap(
    (f) => {
      const n = strings(f.Name ?? f.name);
      if (!n) return [];
      const influence = number(f.Influence ?? f.influence);
      return [
        {
          name: n,
          influence: influence != null && influence <= 1 ? influence : undefined,
          state: strings(f.FactionState ?? f.state),
          allegiance: strings(f.Allegiance ?? f.allegiance),
          government: strings(f.Government ?? f.government),
          controlling: systemKey(n) === systemKey(controlling),
          origin: originOf(report, { ...f, evidence: row.evidence ?? f.evidence }),
        },
      ];
    },
  );
  return {
    id: scalar(row.SystemAddress ?? row.id64) ?? systemKey(name),
    name,
    coords,
    powers,
    distance: number(row.distance),
    facts,
    origin,
    stations: rows(row.stations).flatMap((s) => {
      const r = stationIntel(s, name, report);
      return r ? [r] : [];
    }),
    factions,
    bodies: rows(row.bodies).flatMap((r) => {
      const b = bodyIntel(r, report);
      return b ? [b] : [];
    }),
  };
}
export function bodyIntel(row: SourceRow, report?: ProviderResult): BodyIntel | null {
  const optionalRows = (v: unknown) => (v == null ? undefined : rows(v));
  const named = <T>(v: unknown, read: (r: SourceRow) => T) => optionalRows(v)?.map(read);
  const surfaceGravity = row.surface_gravity ?? row.SurfaceGravity;
  const name = strings(row.name ?? row.BodyName ?? row.body);
  if (!name) return null;
  return {
    id: scalar(row.id ?? row.BodyID) ?? name,
    name,
    type: strings(
      row.type ??
        (row.StarType
          ? 'Star'
          : row.PlanetClass || row.landable === true || row.Landable === true
            ? 'Planet'
            : undefined),
    ),
    subtype: strings(row.subType ?? row.subtype ?? row.PlanetClass ?? row.StarType),
    arrival: number(row.distanceToArrival ?? row.DistanceFromArrivalLS ?? row.distance_to_arrival),
    landable: bool(row.isLandable ?? row.Landable ?? row.landable),
    gravity:
      number(row.gravity ?? row.gravity_g) ??
      (knownNumber(surfaceGravity) ? surfaceGravity / 9.80665 : undefined),
    atmosphere: strings(row.atmosphereType ?? row.Atmosphere),
    rings: named(row.rings ?? row.Rings, (r) => ({
      name: text(r.name ?? r.Name),
      type: text(r.type ?? r.RingClass),
    })),
    materials: named(row.materials ?? row.Materials, (m) => ({ name: text(m.name ?? m.Name) })),
    parents: optionalRows(row.parents ?? row.Parents),
    origin: originOf(report, {
      ...row,
      evidence:
        row.evidence ??
        row.body_evidence ??
        row.composition_evidence ??
        row.ring_evidence ??
        row.signal_evidence,
    }),
  };
}
export function localSystems(c?: Commander): SystemIntel[] {
  const map = new Map<string, SystemIntel>();
  for (const row of Object.values(c?.known_systems ?? {})) {
    const r = systemIntel(row);
    if (r) map.set(systemKey(r.name), r);
  }
  const current = c?.system && systemIntel(c.system);
  if (current) map.set(systemKey(current.name), current);
  return [...map.values()];
}
const journalIndexes = new WeakMap<
  Commander,
  { sources: unknown[]; systems: Map<string, SystemIntel> }
>();
const emptyJournalIndex: ReadonlyMap<string, SystemIntel> = new Map();

// Snapshots replace journal records. Reuse their index across tab mounts while
// invalidating it whenever any of the relevant journal sources changes.
export function localIntelligenceIndex(c?: Commander): ReadonlyMap<string, SystemIntel> {
  if (!c) return emptyJournalIndex;
  const sources = [
    c.known_systems,
    c.system,
    c.surface_bodies,
    c.companion?.LastDockedLocation,
    c.companion?.StationLocation,
    c.companion?.SystemSurvey,
  ];
  const cached = journalIndexes.get(c);
  if (cached && sources.every((source, i) => source === cached.sources[i])) return cached.systems;
  const systems = new Map(
    localSystems(c).map((s) => [
      systemKey(s.name),
      {
        ...s,
        bodies: new Array<BodyIntel>(),
        coverage: 'Known journal observations; incomplete survey',
      },
    ]),
  );
  for (const row of [c?.companion?.LastDockedLocation, c?.companion?.StationLocation, c?.system]) {
    if (!row || !row.StationName) continue;
    const base = systems.get(systemKey(row.StarSystem ?? ''));
    if (!base) continue;
    const station = stationIntel(
      {
        ...row,
        evidence: ('station_evidence' in row ? row.station_evidence : undefined) ?? row.evidence,
      },
      base.name,
    );
    if (station) base.stations = mergeStations(base.stations, [station]);
  }
  for (const row of Object.values(c.surface_bodies ?? {})) {
    const base = systems.get(systemKey(row.system ?? ''));
    if (!base) continue;
    const body = bodyIntel(row);
    if (body) base.bodies.push(body);
  }
  const survey = c?.companion?.SystemSurvey?.[String(c?.system?.SystemAddress)];
  const current = systems.get(systemKey(c.system?.StarSystem ?? ''));
  if (current && knownNumber(survey?.BodyCount)) current.surveyCount = survey.BodyCount;
  journalIndexes.set(c, { sources, systems });
  return systems;
}
export function localIntelligence(c: Commander | undefined, name: string) {
  return localIntelligenceIndex(c).get(systemKey(name)) ?? null;
}
export function mergeStations(a: StationIntel[], b: StationIntel[]) {
  const result = [...a];
  for (const row of b) {
    const index = result.findIndex(
      (old) =>
        systemKey(old.system) === systemKey(row.system) &&
        (old.marketId && row.marketId
          ? old.marketId === row.marketId
          : systemKey(old.name) === systemKey(row.name)),
    );
    if (index < 0) result.push(row);
    else {
      const previous = result[index];
      const serviceOrigins: Record<string, Origin> = {},
        fieldOrigins: Record<string, Origin> = {};
      const merged: StationIntel = {
        ...row,
        services: { ...previous.services, ...row.services },
        serviceOrigins,
        fieldOrigins,
        otherOrigins: [],
      };
      for (const id of Object.keys(merged.services))
        serviceOrigins[id] = Object.hasOwn(row.services, id)
          ? (row.serviceOrigins?.[id] ?? row.origin)
          : (previous.serviceOrigins?.[id] ?? previous.origin);
      for (const field of [
        'type',
        'arrival',
        'pad',
        'planetary',
        'faction',
        'allegiance',
        'government',
        'economy',
        'security',
      ] as const) {
        if (merged[field] == null && previous[field] != null)
          Object.assign(merged, { [field]: previous[field] });
        fieldOrigins[field] =
          row[field] != null
            ? (row.fieldOrigins?.[field] ?? row.origin)
            : (previous.fieldOrigins?.[field] ?? previous.origin);
      }
      merged.otherOrigins = [
        ...new Map(
          [...Object.values(serviceOrigins), ...Object.values(fieldOrigins)]
            .filter(
              (origin) =>
                origin.provider !== row.origin.provider || origin.observed !== row.origin.observed,
            )
            .map((origin) => [JSON.stringify(origin), origin]),
        ).values(),
      ];
      result[index] = merged;
    }
  }
  return result;
}
export function mergeIntelligence(
  base: SystemIntel,
  reports: Partial<Record<'system' | 'stations' | 'factions' | 'bodies', ProviderResult>>,
  local?: SystemIntel | null,
) {
  let result = structuredClone(base);
  const valid = (kind: keyof typeof reports) => {
    const report = reports[kind];
    return report && systemKey(text(report.data.name) ?? '') === systemKey(base.name)
      ? report
      : undefined;
  };
  const system = valid('system');
  if (system) {
    const parsed = systemIntel(system.data, system);
    if (parsed)
      result = {
        ...result,
        ...parsed,
        facts: { ...result.facts, ...parsed.facts },
        coords: parsed.coords ?? result.coords,
        powers: parsed.powers ?? result.powers,
        stations: result.stations,
        factions: result.factions,
        bodies: result.bodies,
      };
  }
  const stations = valid('stations');
  if (stations)
    result.stations = mergeStations(
      result.stations,
      rows(stations.data.stations).flatMap((r) => {
        const station = stationIntel(r, base.name, stations);
        return station ? [station] : [];
      }),
    );
  const factions = valid('factions');
  if (factions) {
    const parsed = systemIntel(
      { ...factions.data, minor_faction_presences: factions.data.factions },
      factions,
    );
    if (parsed) result.factions = parsed.factions;
    const controlling = record(factions.data.controllingFaction)?.name;
    if (typeof controlling === 'string') {
      result.facts['Controlling faction'] = { value: controlling, origin: originOf(factions) };
      result.factions = result.factions.map((f) => ({
        ...f,
        controlling: systemKey(f.name) === systemKey(controlling),
      }));
    }
  }
  const bodies = valid('bodies');
  if (bodies) {
    result.bodies = rows(bodies.data.bodies).flatMap((r) => {
      const b = bodyIntel(r, bodies);
      return b ? [b] : [];
    });
    result.coverage = 'Community body records; completeness unknown';
  }
  if (local && systemKey(local.name) === systemKey(base.name)) {
    result.facts = { ...result.facts, ...local.facts };
    result.coords = local.coords ?? result.coords;
    result.stations = mergeStations(result.stations, local.stations);
    if (local.factions.length) result.factions = local.factions;
    const merged = new Map(result.bodies.map((b) => [systemKey(b.name), b]));
    for (const body of local.bodies) {
      const previous = merged.get(systemKey(body.name));
      if (!previous) {
        merged.set(systemKey(body.name), body);
        continue;
      }
      const fieldOrigins: Record<string, Origin> = {};
      const next: BodyIntel = {
        ...previous,
        ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)),
        fieldOrigins,
        otherOrigins: [],
      };
      for (const field of [
        'type',
        'subtype',
        'arrival',
        'landable',
        'gravity',
        'atmosphere',
        'rings',
        'materials',
        'parents',
      ] as const)
        fieldOrigins[field] =
          body[field] != null
            ? (body.fieldOrigins?.[field] ?? body.origin)
            : (previous.fieldOrigins?.[field] ?? previous.origin);
      next.otherOrigins = [
        ...new Map(
          Object.values(fieldOrigins)
            .filter(
              (origin) =>
                origin.provider !== body.origin.provider ||
                origin.observed !== body.origin.observed,
            )
            .map((origin) => [JSON.stringify(origin), origin]),
        ).values(),
      ];
      merged.set(systemKey(body.name), next);
    }
    result.bodies = [...merged.values()];
    result.surveyCount = local.surveyCount ?? result.surveyCount;
  }
  return result;
}
export function systemArtwork(name: string) {
  const hash = [...systemKey(name)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0);
  return systemBackgrounds[hash % systemBackgrounds.length];
}
export function stationArtwork(station: StationIntel) {
  return (
    stationBackground(undefined, { StationType: station.type }) ?? systemArtwork(station.system)
  );
}
export function withDistance(row: SystemIntel, origin: Point | null, reference: string) {
  return {
    ...row,
    distance:
      systemKey(row.name) === systemKey(reference)
        ? 0
        : origin && row.coords
          ? distance(origin, row.coords)
          : row.distance,
  };
}
export type SearchFilters = {
  power: string;
  name: string;
  reference: string;
  radius: number;
  allegiance: string;
  economy: string;
  government: string;
  security: string;
  services: string[];
  serviceMatch: 'all' | 'any';
  pad: 'Any' | 'S' | 'M' | 'L';
  permit: 'Any' | 'Required' | 'Not required';
  minPopulation: string;
  maxPopulation: string;
  excludePlanetary: boolean;
  state: string;
  sort: 'distance' | 'name' | 'population';
  localOnly: boolean;
};
export const defaultSearchFilters = (): SearchFilters => ({
  power: 'Any',
  name: '',
  reference: '',
  radius: 100,
  allegiance: 'Any',
  economy: 'Any',
  government: 'Any',
  security: 'Any',
  services: [],
  serviceMatch: 'all',
  pad: 'Any',
  permit: 'Any',
  minPopulation: '',
  maxPopulation: '',
  excludePlanetary: false,
  state: 'All',
  sort: 'distance',
  localOnly: false,
});
export function stationMatches(s: StationIntel, f: SearchFilters) {
  if (f.excludePlanetary && s.planetary !== false) return false;
  if (f.pad !== 'Any' && (!s.pad || 'SML'.indexOf(s.pad) < 'SML'.indexOf(f.pad))) return false;
  const available = (id: string) => s.services[id] === 'reported' || s.services[id] === 'observed';
  return (
    !f.services.length ||
    (f.serviceMatch === 'all' ? f.services.every(available) : f.services.some(available))
  );
}
export function filterSystems(
  rows: SystemIntel[],
  f: SearchFilters,
  reference: string,
  origin: Point | null,
) {
  return rows
    .map((r) => withDistance(r, origin, reference))
    .filter((r) => {
      if (f.name && !systemKey(r.name).includes(systemKey(f.name))) return false;
      if (r.distance == null ? systemKey(r.name) !== systemKey(f.name) : r.distance > f.radius)
        return false;
      for (const [field, filter] of [
        ['Allegiance', f.allegiance],
        ['Primary economy', f.economy],
        ['Government', f.government],
        ['Security', f.security],
      ])
        if (
          filter !== 'Any' &&
          systemKey(String(r.facts[field]?.value ?? '')).replace(/ security$/, '') !==
            systemKey(filter).replace(/ security$/, '')
        )
          return false;
      if (f.permit !== 'Any' && r.facts['Permit required']?.value !== (f.permit === 'Required'))
        return false;
      const powerKey = (name: string) =>
        systemKey(name).replace(/^a\. lavigny-duval$/, 'arissa lavigny-duval');
      if (f.power && f.power !== 'Any' && !r.powers?.some((p) => powerKey(p) === powerKey(f.power)))
        return false;
      const population = r.facts.Population?.value;
      if (
        (f.minPopulation || f.maxPopulation) &&
        (typeof population !== 'number' ||
          (f.minPopulation && population < Number(f.minPopulation)) ||
          (f.maxPopulation && population > Number(f.maxPopulation)))
      )
        return false;
      if (f.state !== 'All' && !r.factions.some((v) => v.state === f.state)) return false;
      return (
        (!f.services.length && f.pad === 'Any' && !f.excludePlanetary) ||
        r.stations.some((s) => stationMatches(s, f))
      );
    })
    .sort((a, b) =>
      f.sort === 'name'
        ? a.name.localeCompare(b.name)
        : f.sort === 'population'
          ? Number(b.facts.Population?.value ?? -1) - Number(a.facts.Population?.value ?? -1)
          : (a.distance ?? Infinity) - (b.distance ?? Infinity),
    );
}
export function bodyCounts(bodies: BodyIntel[]) {
  return {
    Stars: bodies.filter((b) => b.type === 'Star').length,
    Planets: bodies.filter((b) => b.type === 'Planet').length,
    Landable: bodies.filter((b) => b.landable === true).length,
    Moons: bodies.filter((b) => b.parents?.some((p) => Object.hasOwn(p, 'Planet'))).length,
    Rings: bodies.reduce((n, b) => n + (b.rings?.length ?? 0), 0),
  };
}
export function filterServiceSystems(
  rows: SystemIntel[],
  f: SearchFilters,
  reference: string,
  origin: Point | null,
) {
  const withStations = rows
    .map((r) => ({
      ...r,
      stations: r.stations.filter(
        (station) =>
          stationMatches(station, f) &&
          (['allegiance', 'economy', 'government'] as const).every(
            (field) =>
              f[field] === 'Any' || systemKey(station[field] ?? '') === systemKey(f[field]),
          ),
      ),
    }))
    .filter((r) => r.stations.length);
  return filterSystems(
    withStations,
    {
      ...f,
      allegiance: 'Any',
      economy: 'Any',
      government: 'Any',
      security: 'Any',
      state: 'All',
      permit: 'Any',
    },
    reference,
    origin,
  );
}
