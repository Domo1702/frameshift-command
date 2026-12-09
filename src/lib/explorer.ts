import type { Commander, ExplorerSystem, Observation, Organic, Sale, SurfaceBody } from './types';
import { coordinates, distance, type Point } from './routes';
import { sphericalNavigation, surfaceNavigation, type SurfaceTarget } from './surface-navigation';
import reference from '../../data/exobiology-reference.json';
import { environmentPredictions, biologyRuleVersion } from './exobiology-predictions';
import { displayLocale } from './utils';

export const predictionVersion = biologyRuleVersion;
export const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const text = (v: unknown) => (typeof v === 'string' ? v : '');
export const normalize = (v: unknown) => text(v).trim().toLowerCase();
export const symbol = (v: unknown) =>
  normalize(v)
    .replace(/^\$codex_ent_/, '')
    .replace(/_(?:genus_)?name;$/, '');
export const known = (v: unknown, suffix = '') =>
  finite(v)
    ? `${v.toLocaleString(displayLocale(), { maximumFractionDigits: 2 })}${suffix}`
    : 'Unknown';
/** The names an organism record carries (all optional: a sighting or sale may lack any of them). */
export type OrganismNames = {
  Genus?: string | null;
  Genus_Localised?: string | null;
  Species?: string | null;
  Species_Localised?: string | null;
  Variant_Localised?: string | null;
};
/** A body as the helpers read it: a stored body, or a body-shaped row from elsewhere with any of its facts. */
/** A body's facts as the exobiology rules read them. `SystemAddress` comes from raw journal rows; `DistanceToNebula` is
 * added by the prediction context, like the Rust engine does (exobiology_intelligence.rs). */
export type BodyFacts = Partial<SurfaceBody> & {
  BodyName?: string;
  SystemAddress?: number;
  DistanceToNebula?: number;
};
export function organicName(row: OrganismNames) {
  const localized = text(row.Variant_Localised || row.Species_Localised || row.Genus_Localised);
  return localized && !localized.startsWith('$')
    ? localized
    : (speciesReference.get(symbol(row.Species))?.name ??
        symbol(row.Species || row.Genus).replace(/_/g, ' ')) ||
        'Unidentified organism';
}
export const speciesReference = new Map(reference.species.map((r) => [r.id, r]));
export const separationReference = new Map(reference.genera.map((r) => [r.id, r.distance]));
export function organicValue(row: { Species?: string | null }): number | undefined {
  return speciesReference.get(symbol(row.Species))?.value;
}
/** Reference rewards within a recorded genus, not a species prediction. */
export function genusValueRange(genus: string) {
  const values = [...speciesReference.values()]
    .filter((s) => s.genus === symbol(genus))
    .map((s) => s.value);
  return values.length ? { min: Math.min(...values), max: Math.max(...values) } : undefined;
}
export function beltCluster(body: BodyFacts) {
  return (
    !body.StarType &&
    !body.PlanetClass &&
    /\bbelt cluster\b/i.test(text(body.body || body.BodyName))
  );
}
export function separationDistance(row: { Genus?: string | null }): number | undefined {
  return separationReference.get(symbol(row.Genus));
}
export function biologicalSignals(body?: BodyFacts, category = 'biological'): number | undefined {
  const rows = body?.signals ?? [];
  const matches = rows.filter((r) => normalize(r.Type).includes(category));
  return matches.length && matches.every((r) => finite(r.Count) && r.Count >= 0)
    ? matches.reduce((n, r) => n + r.Count, 0)
    : undefined;
}
export function bodyEstimate(body: BodyFacts): number | undefined {
  // Conservative standard scan/mapping baseline. No inferred first discovery,
  // first mapping or first-footfall multipliers. See source audit for assumptions.
  if (!body.scanned_at || /navbeacon/i.test(text(body.scan_type))) return undefined;
  if (beltCluster(body)) return 0;
  if (body.StarType) {
    if (
      !finite(body.StellarMass) ||
      !['O', 'B', 'A', 'F', 'G', 'K', 'M', 'L', 'T', 'Y', 'TTS', 'AeBe'].includes(body.StarType)
    )
      return undefined;
    return Math.round(1200 * (1 + body.StellarMass / 66.25));
  }
  if (!finite(body.MassEM) || body.MassEM < 0 || !body.PlanetClass) return undefined;
  const kind = normalize(body.PlanetClass).replace(/[^a-z]/g, '');
  let k = kind.includes('ammonia')
    ? 96932
    : /earthlike|waterworld/.test(kind)
      ? 64831
      : kind.includes('metalrich')
        ? 21790
        : kind.includes('highmetal') || kind.includes('classiigas')
          ? 9654
          : kind.includes('classigas')
            ? 1656
            : 300;
  if (['terraformable', 'terraformed'].includes(normalize(body.TerraformState)))
    k += /water|earthlike/.test(kind) ? 116295 : kind.includes('highmetal') ? 100677 : 93328;
  let estimate = k * (1 + 0.56591828 * body.MassEM ** 0.2);
  if (body.mapped_at) {
    estimate *= 10 / 3;
    if (
      finite(body.ProbesUsed) &&
      finite(body.EfficiencyTarget) &&
      body.ProbesUsed <= body.EfficiencyTarget
    )
      estimate *= 1.25;
  }
  return Math.round(Math.max(500, estimate));
}
type ExplorationKey = import('i18next').ParseKeys<'exploration'>;
/** The catalogue key explaining a body's estimate; translated where it is shown. */
export function bodyValueNote(body: BodyFacts): ExplorationKey {
  if (!body.scanned_at) return 'explorerSimpleOverview.valueNote.awaitingScan';
  if (/navbeacon/i.test(text(body.scan_type))) return 'explorerSimpleOverview.valueNote.navBeacon';
  if (beltCluster(body)) return 'explorerSimpleOverview.valueNote.beltCluster';
  if (bodyEstimate(body) == null)
    return body.StarType
      ? 'explorerSimpleOverview.valueNote.starUnsupported'
      : 'explorerSimpleOverview.valueNote.bodyUnavailable';
  return !body.StarType && typeof body.TerraformState !== 'string'
    ? 'explorerSimpleOverview.valueNote.lowerBound'
    : 'explorerSimpleOverview.valueNote.estimated';
}
export function discoveryValue(
  c: Commander | undefined,
  row: Observation,
): { credits: number; basis: 'organic' | 'cartographic' } | undefined {
  if (row.event === 'ScanOrganic') {
    const credits = organicValue({ Species: row.species_id });
    return credits == null ? undefined : { credits, basis: 'organic' };
  }
  if (!['Scan', 'SAAScanComplete'].includes(row.event)) return undefined;
  const body = Object.values(c?.surface_bodies ?? {}).find(
    (b) => b.body === row.body && String(b.system_address) === row.system_key,
  );
  const credits = body && bodyEstimate(body);
  return credits == null ? undefined : { credits, basis: 'cartographic' };
}
/** A system in the index: an Explorer system, or one known only from a scanned body (name and address). */
export type IndexedSystem = Partial<Omit<ExplorerSystem, 'name' | 'address'>> & {
  id: string;
  name: string | null;
  address: number | null;
};
/** A scanned body in the index, with its `surface_bodies` key. */
export type IndexedBody = SurfaceBody & { key: string };
export type ExplorerIndex = {
  systems: Map<string, IndexedSystem>;
  byName: Map<string, IndexedSystem>;
  bodies: Map<string, IndexedBody[]>;
  organics: Map<string, Organic[]>;
  sales: Sale[];
  /** When the commander last died (empty when never recorded). */
  lastDeath: string;
};
const indexes = new Map<string, { fingerprint: string; index: ExplorerIndex }>();
const emptyIndex: ExplorerIndex = {
  systems: new Map(),
  byName: new Map(),
  bodies: new Map(),
  organics: new Map(),
  sales: [],
  lastDeath: '',
};
export function explorerIndex(c?: Commander, scope?: string): ExplorerIndex {
  if (!c) return emptyIndex;
  const token = scope ?? c.id;
  const fingerprint = `${c.explorer?.revision}:${c.explorer?.latest_id}:${c.explorer?.route_updated}`;
  const cached = indexes.get(token);
  if (c.explorer && cached?.fingerprint === fingerprint) return cached.index;
  const systems = new Map<string, IndexedSystem>();
  for (const [id, row] of Object.entries(c.explorer?.systems ?? {}))
    systems.set(id, { ...row, id });
  const bodies = new Map<string, IndexedBody[]>(),
    organics = new Map<string, Organic[]>();
  for (const [key, body] of Object.entries(c.surface_bodies ?? {})) {
    const system = String(
      body.explorer_system_key ?? body.system_address ?? `name:${normalize(body.system)}`,
    );
    const row = { ...body, key };
    const list = bodies.get(system) ?? [];
    list.push(row);
    bodies.set(system, list);
    if (!systems.has(system))
      systems.set(system, { id: system, name: body.system, address: body.system_address });
  }
  for (const row of Object.values(c.explorer?.organics ?? {})) {
    const key = `${row.system_key ?? row.system_address}:${row.body_id}`;
    const list = organics.get(key) ?? [];
    list.push(row);
    organics.set(key, list);
  }
  const index = {
    systems,
    byName: new Map([...systems.values()].map((s) => [normalize(s.name), s])),
    bodies,
    organics,
    lastDeath: c.explorer?.last_death ?? '',
    sales: Object.values(c.explorer?.sales ?? {}).sort((a, b) =>
      text(b.timestamp).localeCompare(text(a.timestamp)),
    ),
  };
  const oldest = indexes.keys().next();
  if (indexes.size > 8 && !oldest.done) indexes.delete(oldest.value);
  indexes.set(token, { fingerprint, index });
  return index;
}
export function systemId(c?: Commander) {
  return (
    c?.explorer?.current_system ||
    String(c?.system?.SystemAddress ?? `name:${normalize(c?.system?.StarSystem)}`)
  );
}
export function bodyOrganics(index: ExplorerIndex, body: BodyFacts) {
  return (
    index.organics.get(`${body.explorer_system_key ?? body.system_address}:${body.BodyID}`) ?? []
  );
}
export type Prediction = {
  id: string;
  genus: string;
  species?: string;
  classification: 'CONFIRMED' | 'POSSIBLE' | 'UNKNOWN';
  evidence: string;
  value?: number;
  record?: Organic;
  model: string;
};
export function predictOrganics(
  body: BodyFacts,
  records: Organic[],
  index?: ExplorerIndex,
): Prediction[] {
  const rows: Prediction[] = records.map((r) => ({
    id: r.id,
    genus: text(r.Genus_Localised || r.Genus),
    species: organicName(r),
    classification: 'CONFIRMED',
    evidence: `ScanOrganic · ${r.last_recorded}. Species observed; global discovery and bonus unknown.`,
    value: organicValue(r),
    record: r,
    model: predictionVersion,
  }));
  for (const genus of body.genuses ?? []) {
    if (records.some((r) => symbol(r.Genus) === symbol(genus.Genus))) continue;
    rows.push({
      id: genus.Genus,
      genus: genus.Genus_Localised || genus.Genus,
      classification: 'CONFIRMED',
      evidence: 'SAASignalsFound confirms genus only. Species and variant unknown.',
      model: predictionVersion,
    });
  }
  // Shared documented occurrence rules, also used by the system intelligence table.
  for (const candidate of environmentPredictions(body, {
    bodies: index?.bodies.get(String(body.explorer_system_key ?? body.system_address)),
    coords: index?.systems.get(String(body.explorer_system_key ?? body.system_address))?.coords,
  })) {
    if (records.some((r) => symbol(r.Genus) === candidate.genus)) continue;
    const signals = biologicalSignals(body);
    if (signals != null && records.length >= signals) continue;
    rows.push({
      id: `environment:${candidate.id}`,
      genus: candidate.name.split(' ')[0],
      species: candidate.name,
      classification: 'POSSIBLE',
      value: candidate.value,
      evidence: `${candidate.evidence.join('. ')}. Source: ${candidate.source}. No variant or occurrence probability inferred.`,
      model: candidate.model,
    });
  }
  // A journal biological count cannot establish an exact genus or species.
  if (!rows.length)
    rows.push({
      id: 'unknown',
      genus: 'Unidentified biology',
      classification: 'UNKNOWN',
      evidence: biologicalSignals(body)
        ? 'Biological signals recorded; genus and species not yet identified.'
        : 'Insufficient recorded biological evidence.',
      model: predictionVersion,
    });
  return rows;
}
export type Waypoint = {
  addedAt?: string;
  system: string;
  address?: string;
  coords?: Point;
  starClass?: string;
  body?: string;
  note?: string;
  visited?: string;
  current?: boolean;
};
export function gameRoute(c?: Commander): Waypoint[] {
  const route = c?.explorer?.route;
  return (route?.Route ?? []).map((r) => ({
    system: r.StarSystem,
    address: r.address_id ?? (r.SystemAddress == null ? undefined : String(r.SystemAddress)),
    coords: coordinates(r.StarPos) ?? undefined,
    starClass: r.StarClass,
    visited: r.visited_at,
    current: r.current === true,
  }));
}
export function matchesWaypoint(w: Waypoint, c?: Commander) {
  return w.address && c?.system?.SystemAddress != null
    ? w.address === systemId(c)
    : normalize(w.system) === normalize(c?.system?.StarSystem);
}
export function routeProgress(route: Waypoint[], c?: Commander) {
  const current = route.findIndex((w) => matchesWaypoint(w, c));
  const next = route[current >= 0 ? current + 1 : route.findIndex((w) => !w.visited)];
  const remaining =
    current >= 0 ? route.length - current - 1 : route.filter((w) => !w.visited).length;
  const visited = route.filter((w) => w.visited).length;
  let length: number | undefined = 0;
  let last = coordinates(c?.system?.StarPos);
  for (const w of route.slice(current >= 0 ? current + 1 : 0)) {
    if (!last || !w.coords) {
      length = undefined;
      break;
    }
    length += distance(last, w.coords);
    last = w.coords;
  }
  return { current, next, remaining, visited, distance: length, final: route.at(-1) };
}
/** A route file the parser refused: `key` and `values` are its catalogue message, `message` the English for logs. */
export class CsvRouteError extends Error {
  constructor(
    message: string,
    readonly key: ExplorationKey,
    readonly values?: { row: number },
  ) {
    super(message);
    this.name = 'CsvRouteError';
  }
}
export function parseCsv(input: string): Waypoint[] {
  if (input.length > 5_000_000)
    throw new CsvRouteError(
      'CSV exceeds 5 MB. Split the route into smaller files.',
      'explorerRoute.message.csvTooLarge',
    );
  const rows: string[][] = [];
  let row: string[] = [],
    field = '',
    quote = false,
    closed = false;
  input = input.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quote = false;
          closed = true;
        }
      } else field += ch;
    } else if (ch === '"') {
      if (field || closed)
        throw new CsvRouteError(
          'Unexpected quote in CSV.',
          'explorerRoute.message.unexpectedQuote',
        );
      quote = true;
    } else if (ch === ',' || ch === '\n' || ch === '\r') {
      row.push(field.trim());
      field = '';
      closed = false;
      if (ch !== ',') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
        if (ch === '\r' && input[i + 1] === '\n') i++;
      }
    } else if (closed && ch.trim())
      throw new CsvRouteError(
        'Unexpected text after a quoted CSV field.',
        'explorerRoute.message.textAfterQuote',
      );
    else if (!closed) field += ch;
    if (rows.length > 20000)
      throw new CsvRouteError(
        'CSV contains more than 20,000 rows.',
        'explorerRoute.message.tooManyRows',
      );
  }
  if (quote)
    throw new CsvRouteError(
      'CSV contains an unterminated quoted field.',
      'explorerRoute.message.unterminatedQuote',
    );
  row.push(field.trim());
  if (row.some(Boolean)) rows.push(row);
  const header = rows.shift()?.map((s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')) ?? [];
  const find = (...names: string[]) =>
    names.map((n) => header.indexOf(n)).find((i) => i >= 0) ?? -1;
  const system = find('system', 'systemname', 'starsystem');
  if (system < 0)
    throw new CsvRouteError(
      'Missing System Name column. Use a Spansh CSV with System, System Name or Star System.',
      'explorerRoute.message.missingSystemColumn',
    );
  const cols = {
    x: find('x', 'systemx'),
    y: find('y', 'systemy'),
    z: find('z', 'systemz'),
    address: find('systemaddress', 'id64'),
    star: find('starclass', 'startype'),
    body: find('body', 'bodyname'),
    note: find('notes', 'note'),
  };
  const seen = new Set<string>();
  const route: Waypoint[] = [];
  for (const [i, r] of rows.entries()) {
    if (!r[system] || r[system].length > 250)
      throw new CsvRouteError(
        `Row ${i + 2}: missing or invalid system name.`,
        'explorerRoute.message.invalidSystemName',
        { row: i + 2 },
      );
    const raw = [r[cols.x], r[cols.y], r[cols.z]];
    if (raw.some(Boolean) && (!raw.every(Boolean) || raw.some((n) => !Number.isFinite(Number(n)))))
      throw new CsvRouteError(
        `Row ${i + 2}: invalid or incomplete coordinates.`,
        'explorerRoute.message.invalidCoordinates',
        { row: i + 2 },
      );
    const coords: Point | undefined = raw.every(Boolean)
      ? [Number(raw[0]), Number(raw[1]), Number(raw[2])]
      : undefined;
    const key = JSON.stringify([normalize(r[system]), normalize(r[cols.body])]);
    if (seen.has(key)) continue;
    seen.add(key);
    route.push({
      system: r[system],
      coords,
      address: r[cols.address] || undefined,
      starClass: r[cols.star] || undefined,
      body: r[cols.body] || undefined,
      note: r[cols.note] || undefined,
    });
  }
  if (!route.length)
    throw new CsvRouteError('CSV contains no route systems.', 'explorerRoute.message.noSystems');
  return route;
}
/** A CSV cell: text and numbers as written, anything structured as JSON. */
export type CsvCell = string | number | boolean | object | null | undefined;
export function csv(rows: CsvCell[][]) {
  return rows
    .map((row) =>
      row
        .map((v) => {
          const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
          return `"${typeof v === 'string' && /^[=+\-@\t\r]/.test(s) ? "'" : ''}${s.replace(/"/g, '""')}"`;
        })
        .join(','),
    )
    .join('\r\n');
}
export function routeCsv(route: Waypoint[]) {
  return csv([
    ['System Name', 'System Address', 'X', 'Y', 'Z', 'Star Class', 'Body Name', 'Notes'],
    ...route.map((w) => [
      w.system,
      w.address,
      ...(w.coords ?? ['', '', '']),
      w.starClass,
      w.body,
      w.note,
    ]),
  ]);
}
export function exobiologyNavigation(
  record: Organic | undefined,
  c: Commander | undefined,
  activeId: string | null | undefined,
  connected: boolean,
  now = Date.now(),
) {
  const sample = record?.samples.at(-1);
  const target: SurfaceTarget | null = record
    ? {
        id: record.id,
        materialId: 'exobiology',
        systemName: record.system,
        bodyName: record.body,
        siteName: organicName(record),
        latitude: sample?.latitude ?? 0,
        longitude: sample?.longitude ?? 0,
      }
    : null;
  const nav = surfaceNavigation(target, c, { now, activeId, connected });
  const valid = nav.status === 'active' || nav.status === 'arrived';
  const radius = c?.companion?.Status?.PlanetRadius;
  const samples = record?.samples ?? [];
  const { latitude, longitude } = nav;
  const distances =
    valid && finite(radius) && radius > 0 && finite(latitude) && finite(longitude)
      ? samples
          .filter((p) => finite(p.latitude) && finite(p.longitude))
          .map(
            (p) =>
              sphericalNavigation(latitude, longitude, p.latitude, p.longitude, radius).distance,
          )
          .filter(finite)
      : [];
  const nearest = distances.length ? Math.min(...distances) : undefined;
  const threshold = record ? separationDistance(record) : undefined;
  return {
    ...nav,
    distance: nearest,
    threshold,
    sufficient: nearest != null && threshold != null ? nearest >= threshold : undefined,
    message: !valid
      ? nav.message
      : nearest == null || threshold == null
        ? 'Distance unavailable — check in-game sampler.'
        : nearest >= threshold
          ? 'Minimum recorded separation reached — check in-game sampler.'
          : 'Travel farther from recorded samples.',
  };
}
export function earnings(index: ExplorerIndex) {
  const saleTime = (event: string) =>
    index.sales.find((s) =>
      event === 'organic' ? s.event === 'SellOrganicData' : s.event !== 'SellOrganicData',
    )?.timestamp ?? '';
  const death = index.lastDeath;
  const organicCutoff = [saleTime('organic'), death].sort().at(-1) ?? '';
  const cartoCutoff = [saleTime('cartographic'), death].sort().at(-1) ?? '';
  let organic = 0,
    cartographic = 0,
    organicUnknown = 0,
    cartographicUnknown = 0,
    organicCount = 0,
    cartographicCount = 0;
  for (const records of index.organics.values())
    for (const r of records)
      if (r.complete && text(r.completed_at) > organicCutoff) {
        organicCount++;
        const v = organicValue(r);
        if (v == null) organicUnknown++;
        else organic += v;
      }
  for (const records of index.bodies.values())
    for (const b of records)
      if (!beltCluster(b) && text(b.mapped_at || b.scanned_at) > cartoCutoff) {
        cartographicCount++;
        const v = bodyEstimate(b);
        if (v == null) cartographicUnknown++;
        else cartographic += v;
      }
  return {
    organic,
    // Hypothetical first-logged scenario, not an eligibility determination.
    organicPotentialBonus: organic * 4,
    organicWithBonus: organic * 5,
    cartographic,
    unknown: organicUnknown + cartographicUnknown,
    organicUnknown,
    cartographicUnknown,
    organicCount,
    cartographicCount,
    organicSales: index.sales
      .filter((s) => s.event === 'SellOrganicData')
      .reduce((n, r) => n + (finite(r.total) ? r.total : 0), 0),
    cartographicSales: index.sales
      .filter((s) => s.event !== 'SellOrganicData')
      .reduce((n, r) => n + (finite(r.total) ? r.total : 0), 0),
  };
}
