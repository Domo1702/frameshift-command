import { record } from './source-row';
import type { english } from '../localization/catalogues';
import { LocalizedError, type CatalogueText, type CatalogueValues } from './localized-text';
import {
  importPlan,
  validatePlan,
  type NavigationKind,
  type RoutePlan,
  type Waypoint,
} from './navigation-plan';

export type NavigationImport = {
  plan: RoutePlan;
  format: 'FrameShift JSON' | 'Spansh JSON' | 'Spansh CSV';
  warnings: CatalogueText[];
  chooseKind: boolean;
};
type RoutePlanCopy = (typeof english)['navigation']['routePlan'];
/** A file the import refuses, for a reason in the navigation catalogue's `routePlan.importError`. */
const refuse = (reason: keyof RoutePlanCopy['importError'], values?: CatalogueValues) =>
  new LocalizedError(`navigation:routePlan.importError.${reason}`, values);
/** A column named in a row's refusal. */
const column = (name: keyof RoutePlanCopy['importField']): CatalogueText => ({
  key: `navigation:routePlan.importField.${name}`,
});
const warning = (name: keyof RoutePlanCopy['importWarning']): CatalogueText => ({
  key: `navigation:routePlan.importWarning.${name}`,
});
const maxSystems = 2000;
type Row = Record<string, unknown>;
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const object = (v: unknown): Row | null => record(v) ?? null;
/** The row fields a system address is read from, and the only fields `exactAddresses` quotes. */
const addressFields = ['id64', 'systemaddress'] as const;
/**
 * Spansh writes `id64` as a JSON number, and one above 2^53 loses digits in `JSON.parse`. Quoting the digits of every
 * address field first keeps them exact; the row reader takes the string as it stands.
 * WHY: this is a textual pre-pass over the whole file, so `"id64": 123` written inside a JSON string value would
 * be rewritten too. Spansh route exports never contain one; do not reuse this on free text.
 */
const numericAddress = new RegExp(
  `("(?:${addressFields.join('|')})"\\s*:\\s*)(\\d+)(?=\\s*[,}\\]])`,
  'g',
);
const exactAddresses = (text: string) => text.replace(numericAddress, '$1"$2"');
/** Spansh Fleet Carrier rows carry these; Galaxy Plotter rows carry `fuel_in_tank` without any of them. */
const carrierRow = (r: Row | null) =>
  r != null &&
  (r.must_restock != null ||
    r.has_icy_ring != null ||
    r.is_system_pristine != null ||
    r.tritium_in_market != null);

/** Local file conversion only. Never submits a route or calls provider endpoints. */
export function importNavigationFile(
  text: string,
  hint: NavigationKind = 'neutron',
  importedAt = new Date().toISOString(),
): NavigationImport {
  if (new TextEncoder().encode(text).length > 2_000_000)
    throw new LocalizedError('navigation:routePlan.error.tooLarge', {
      size: { key: 'common:units.megabytes', values: { value: 2 } },
    });
  text = text.replace(/^\uFEFF/, '').trim();
  if (!text) throw refuse('empty');
  // Each row is checked to be a record where it is read.
  let rows: unknown[],
    kind: NavigationKind = hint,
    chooseKind = false;
  const warnings: CatalogueText[] = [];
  let format: NavigationImport['format'];
  if (/^[{[]/.test(text)) {
    let value: unknown;
    try {
      value = JSON.parse(exactAddresses(text));
    } catch {
      throw refuse('invalidJson');
    }
    const root = object(value);
    if (root?.format === 'frameshift-navigation')
      return { plan: importPlan(text), warnings, format: 'FrameShift JSON', chooseKind: false };
    const result = object(root?.result) ?? root;
    if (Array.isArray(result?.system_jumps)) {
      kind = 'neutron';
      rows = result.system_jumps;
    } else if (Array.isArray(result?.jumps)) {
      rows = result.jumps;
      if (
        rows.some(
          (r) =>
            (object(r)?.fuel_in_tank != null && !carrierRow(object(r))) ||
            object(r)?.must_inject != null ||
            object(r)?.has_neutron != null,
        )
      )
        throw refuse('galaxyPlotter');
      kind = 'carrier';
    } else throw refuse('noSpanshRoute');
    format = 'Spansh JSON';
  } else {
    const table = csvRows(text),
      header = table.shift()?.map(key) ?? [];
    if (new Set(header).size !== header.length) throw refuse('duplicateHeadings');
    if (!header.some((h) => ['system', 'systemname', 'starsystem'].includes(h)))
      throw refuse('missingSystemColumn');
    if (header.some((h) => ['body', 'bodyname', 'estimatedscanvalue'].includes(h)))
      throw refuse('bodyList');
    if (header.some((h) => ['fuelremaining', 'fuelintank', 'inject', 'injection'].includes(h)))
      throw refuse('galaxyPlotter');
    if (header.some((h) => h.startsWith('tritium') || h.includes('restock'))) kind = 'carrier';
    else if (header.some((h) => ['neutronstar', 'neutron'].includes(h)) && header.includes('jumps'))
      kind = 'neutron';
    else chooseKind = true;
    if (hint === 'galaxy' && chooseKind) kind = 'neutron';
    rows = table.map((r, i) => {
      if (r.length !== header.length) throw refuse('fieldCount', { row: i + 2 });
      return Object.fromEntries(header.map((h, j) => [h, r[j]]));
    });
    format = 'Spansh CSV';
  }
  if (rows.length < 2 || rows.length > maxSystems)
    throw new LocalizedError('navigation:routePlan.error.systemCount', { min: 2, max: maxSystems });
  const waypoints = rows.map((raw, i): Waypoint => {
    const r = object(raw);
    if (!r) throw refuse('invalidRow', { row: i + 1 });
    const get = (...names: string[]) => {
      for (const n of names) if (r[n] != null) return r[n];
      return undefined;
    };
    const num = (value: unknown, name: CatalogueText): number | null => {
      if (value == null || value === '') return null;
      const n =
        typeof value === 'number'
          ? value
          : typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim())
            ? Number(value)
            : NaN;
      if (!Number.isFinite(n) || n < 0) throw refuse('invalidNumber', { row: i + 1, field: name });
      return n;
    };
    const flag = (value: unknown, name: CatalogueText) => {
      if (value == null || value === '') return false;
      if (
        value === true ||
        value === 1 ||
        (typeof value === 'string' && ['1', 'yes', 'true'].includes(value.toLowerCase()))
      )
        return true;
      if (
        value === false ||
        value === 0 ||
        (typeof value === 'string' && ['0', 'no', 'false'].includes(value.toLowerCase()))
      )
        return false;
      throw refuse('invalidFlag', { row: i + 1, field: name });
    };
    /** A flag that may be unknown: a missing column or blank cell stays null rather than reading as no. */
    const known = (value: unknown, name: CatalogueText) =>
      value == null || value === '' ? null : flag(value, name);
    const system = get('system', 'name', 'systemname', 'starsystem');
    if (typeof system !== 'string') throw refuse('missingSystem', { row: i + 1 });
    const leg = num(
      get(
        'distance_jumped',
        'distancejumped',
        'distance',
        'distancefromprevious',
        'distancefrompreviously',
        'distancetravelled',
        'distancetravelledly',
        'distancely',
      ),
      column('legDistance'),
    );
    if (i === 0 && leg != null && leg !== 0) throw refuse('originLeg');
    const rawCoords =
      get('coords') ??
      (['x', 'y', 'z'].some((axis) => get(axis) != null && get(axis) !== '')
        ? [r.x, r.y, r.z]
        : null);
    const axes = object(rawCoords);
    const coords = axes ? [axes.x, axes.y, axes.z] : rawCoords;
    const convertedCoords = Array.isArray(coords)
      ? coords.map((v: unknown) =>
          typeof v === 'string' && /^[-+]?\d+(?:\.\d+)?$/.test(v.trim()) ? Number(v) : v,
        )
      : coords;
    // Never an imprecise number: exactAddresses quoted JSON addresses, and CSV cells are strings.
    const address = get(...addressFields);
    const jumps = num(get('jumps'), column('jumpCount'));
    return {
      system,
      // WHY: the coordinates are passed on as read; `validatePlan` below refuses any that are not three finite numbers.
      coords: convertedCoords as Waypoint['coords'],
      address:
        typeof address === 'string' || typeof address === 'number' ? String(address) || null : null,
      distance: i ? leg : null,
      fuel:
        kind === 'carrier' && i
          ? num(get('fuel_used', 'fuelused', 'tritiumused'), column('tritiumEstimate'))
          : null,
      jumps: i && jumps != null ? jumps : null,
      neutron: flag(get('neutron_star', 'neutronstar', 'neutron'), column('neutron')),
      refuel: flag(
        get('must_restock', 'restocktritium', 'must_refuel', 'refuel'),
        column('refuel'),
      ),
      icy_ring:
        kind === 'carrier' ? known(get('has_icy_ring', 'icyring'), column('icyRing')) : null,
      pristine:
        kind === 'carrier'
          ? known(get('is_system_pristine', 'pristine'), column('pristine'))
          : null,
    };
  });
  const suppliedFuel = waypoints.some((w) => w.fuel != null);
  const plan = validatePlan({
    name: `Spansh ${kind === 'carrier' ? 'carrier' : 'neutron'} route`,
    kind,
    source: format,
    source_at: importedAt,
    fuel_basis: suppliedFuel
      ? 'Spansh per-jump fuel_used from imported file; source date is import time, calculation date unknown'
      : '',
    range: null,
    granularity: kind === 'carrier' ? 'jumps' : 'waypoints',
    waypoints,
    reviewed: false,
  });
  warnings.push(warning('origin'));
  if (kind === 'neutron') warnings.push(warning('neutronWaypoints'));
  if (format === 'Spansh CSV') warnings.push(warning('csvNoAddresses'));
  if (kind === 'carrier') warnings.push(warning(suppliedFuel ? 'tritiumEstimates' : 'noTritium'));
  return { plan, format, chooseKind, warnings };
}

function csvRows(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    field = '',
    quoted = false,
    closed = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
        closed = true;
      } else field += ch;
    } else if (ch === '"') {
      if (field || closed) throw refuse('unexpectedQuote');
      quoted = true;
    } else if (ch === ',' || ch === '\n' || ch === '\r') {
      row.push(field.trim());
      field = '';
      closed = false;
      if (ch !== ',') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
        if (ch === '\r' && input[i + 1] === '\n') i++;
      }
    } else if (closed && ch.trim()) throw refuse('textAfterQuote');
    else if (!closed) field += ch;
    // WHY: the header row is counted too.
    if (rows.length > maxSystems + 1) throw refuse('routeTooLong', { max: maxSystems });
  }
  if (quoted) throw refuse('unterminatedQuote');
  row.push(field.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}
