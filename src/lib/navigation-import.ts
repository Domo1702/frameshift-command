import { record } from './source-row';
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
  warnings: string[];
  chooseKind: boolean;
};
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
  if (new TextEncoder().encode(text).length > 2_000_000) throw Error('Import exceeds 2 MB');
  text = text.replace(/^\uFEFF/, '').trim();
  if (!text) throw Error('The route file is empty');
  // Each row is checked to be a record where it is read.
  let rows: unknown[],
    kind: NavigationKind = hint,
    chooseKind = false;
  const warnings: string[] = [];
  let format: NavigationImport['format'];
  if (/^[{[]/.test(text)) {
    let value: unknown;
    try {
      value = JSON.parse(exactAddresses(text));
    } catch {
      throw Error('Invalid JSON route file');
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
        throw Error(
          'This is a Galaxy Plotter export. Use a Neutron Plotter or Fleet Carrier export here.',
        );
      kind = 'carrier';
    } else
      throw Error(
        'No Spansh route found. Download the completed Neutron or Fleet Carrier route as JSON or English CSV.',
      );
    format = 'Spansh JSON';
  } else {
    const table = csvRows(text),
      header = table.shift()?.map(key) ?? [];
    if (new Set(header).size !== header.length) throw Error('CSV has duplicate column headings');
    if (!header.some((h) => ['system', 'systemname', 'starsystem'].includes(h)))
      throw Error(
        'Missing System Name column. Download JSON or set Spansh CSV exports to English.',
      );
    if (header.some((h) => ['body', 'bodyname', 'estimatedscanvalue'].includes(h)))
      throw Error('This is an exploration body list. Use a Neutron or Fleet Carrier route export.');
    if (header.some((h) => ['fuelremaining', 'fuelintank', 'inject', 'injection'].includes(h)))
      throw Error(
        'This is a Galaxy Plotter export. Use a Neutron Plotter or Fleet Carrier export here.',
      );
    if (header.some((h) => h.startsWith('tritium') || h.includes('restock'))) kind = 'carrier';
    else if (header.some((h) => ['neutronstar', 'neutron'].includes(h)) && header.includes('jumps'))
      kind = 'neutron';
    else chooseKind = true;
    if (hint === 'galaxy' && chooseKind) kind = 'neutron';
    rows = table.map((r, i) => {
      if (r.length !== header.length)
        throw Error(`CSV row ${i + 2} has a different number of fields from its header`);
      return Object.fromEntries(header.map((h, j) => [h, r[j]]));
    });
    format = 'Spansh CSV';
  }
  if (rows.length < 2 || rows.length > 2000)
    throw Error('Include 2–2,000 systems, starting with the origin');
  const waypoints = rows.map((raw, i): Waypoint => {
    const r = object(raw);
    if (!r) throw Error(`Invalid route row ${i + 1}`);
    const get = (...names: string[]) => {
      for (const n of names) if (r[n] != null) return r[n];
      return undefined;
    };
    const num = (value: unknown, field: string): number | null => {
      if (value == null || value === '') return null;
      const n =
        typeof value === 'number'
          ? value
          : typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim())
            ? Number(value)
            : NaN;
      if (!Number.isFinite(n) || n < 0) throw Error(`Row ${i + 1}: invalid ${field}`);
      return n;
    };
    const flag = (value: unknown, field: string) => {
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
      throw Error(`Row ${i + 1}: invalid ${field} flag; use JSON or English CSV`);
    };
    /** A flag that may be unknown: a missing column or blank cell stays null rather than reading as no. */
    const known = (value: unknown, field: string) =>
      value == null || value === '' ? null : flag(value, field);
    const system = get('system', 'name', 'systemname', 'starsystem');
    if (typeof system !== 'string') throw Error(`Row ${i + 1}: missing system name`);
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
      'leg distance',
    );
    if (i === 0 && leg != null && leg !== 0)
      throw Error(
        'The first row must be the route origin, with zero or blank previous-leg distance',
      );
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
    const jumps = num(get('jumps'), 'jump count');
    return {
      system,
      // WHY: the coordinates are passed on as read; `validatePlan` below refuses any that are not three finite numbers.
      coords: convertedCoords as Waypoint['coords'],
      address:
        typeof address === 'string' || typeof address === 'number' ? String(address) || null : null,
      distance: i ? leg : null,
      fuel:
        kind === 'carrier' && i
          ? num(get('fuel_used', 'fuelused', 'tritiumused'), 'per-jump Tritium estimate')
          : null,
      jumps: i && jumps != null ? jumps : null,
      neutron: flag(get('neutron_star', 'neutronstar', 'neutron'), 'neutron'),
      refuel: flag(get('must_restock', 'restocktritium', 'must_refuel', 'refuel'), 'refuel'),
      icy_ring: kind === 'carrier' ? known(get('has_icy_ring', 'icyring'), 'icy ring') : null,
      pristine:
        kind === 'carrier' ? known(get('is_system_pristine', 'pristine'), 'pristine') : null,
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
  warnings.push(
    'First row is the origin. Waypoints stay in file order; repeated systems are retained.',
  );
  if (kind === 'neutron')
    warnings.push(
      'Neutron entries are waypoints, not necessarily every jump. Verify boost and refuelling choices in Spansh.',
    );
  if (format === 'Spansh CSV')
    warnings.push(
      'JSON keeps system addresses and coordinates. CSV does not, and Elite Intel cannot fly a route without them.',
    );
  if (kind === 'carrier')
    warnings.push(
      suppliedFuel
        ? 'Tritium values are imported estimates, not current tank readings. Replot if carrier load changes. Calculation time is unknown; source date records file import time.'
        : 'This file has no per-jump Tritium estimates. Fuel requirements remain unknown.',
    );
  return { plan, format, chooseKind, warnings: [...new Set(warnings)] };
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
      if (field || closed) throw Error('Unexpected quote in CSV');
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
    } else if (closed && ch.trim()) throw Error('Unexpected text after quoted CSV field');
    else if (!closed) field += ch;
    if (rows.length > 2001) throw Error('Route exceeds 2,000 systems');
  }
  if (quoted) throw Error('Unterminated quoted CSV field');
  row.push(field.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}
