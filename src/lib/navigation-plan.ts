import type { Commander, JournalRecord } from './types';
export type NavigationKind = 'carrier' | 'neutron' | 'galaxy';
export type Waypoint = {
  system: string;
  address?: string | null;
  coords?: [number, number, number] | null;
  distance?: number | null;
  fuel?: number | null;
  neutron: boolean;
  refuel: boolean;
  jumps?: number | null;
  /** Spansh's has_icy_ring / "Icy Ring" (carrier routes): where tritium can be mined. Absent is unknown, not no. */
  icy_ring?: boolean | null;
  /** Spansh's is_system_pristine / "Pristine" (carrier routes). Absent is unknown, not no. */
  pristine?: boolean | null;
};
export type RoutePlan = {
  id: string;
  name: string;
  kind: NavigationKind;
  source: string;
  source_at: string;
  fuel_basis: string;
  waypoints: Waypoint[];
  granularity: 'jumps' | 'waypoints';
  range: number | null;
  ship_id?: string | null;
  carrier_id?: string | null;
  next: number;
  completed: { index: number; method: string; at: string; source: string }[];
  status: string;
  activated: string;
  reviewed: boolean;
  observed_jumps: number;
};
export const navigationEvents = [
  'calculated',
  'waypoint',
  'boost',
  'refuel',
  'fsd',
  'scheduled',
  'approaching',
  'arrival',
  'fuel',
  'completed',
  'deviated',
] as const;
export type NavigationEvent = (typeof navigationEvents)[number];
export type NavigationSettings = {
  network: boolean;
  carrier_range: number;
  ship_range: number | null;
  ship_reserve: number | null;
  tank: number | null;
  cargo_tritium: number | null;
  cargo_load: number | null;
  reserve: number;
  manual_carrier_location: string;
  manual_ship_location: string;
  values_at: string;
  preparation_minutes: number;
  transit_minutes: number;
  cooldown_minutes: number;
  ship_seconds: number;
  notifications: Partial<Record<NavigationEvent, boolean>>;
  game: Partial<Record<NavigationEvent, boolean>>;
  voice: Partial<Record<NavigationEvent, boolean>>;
  fsd_threshold: number;
  reminders: boolean;
};
export type NavigationState = {
  routes: RoutePlan[];
  active: string | null;
  settings: NavigationSettings;
  telemetry: JournalRecord | null;
  history: JournalRecord[];
  notices: JournalRecord[];
};
export const navigationDefaults = (): NavigationSettings => ({
  network: false,
  carrier_range: 500,
  ship_range: null,
  ship_reserve: null,
  tank: null,
  cargo_tritium: null,
  cargo_load: null,
  reserve: 100,
  manual_carrier_location: '',
  manual_ship_location: '',
  values_at: '',
  preparation_minutes: 15,
  transit_minutes: 1,
  cooldown_minutes: 5,
  ship_seconds: 60,
  notifications: {},
  game: {},
  voice: {},
  fsd_threshold: 0.8,
  reminders: false,
});
export const emptyNavigation = (): NavigationState => ({
  routes: [],
  active: null,
  settings: navigationDefaults(),
  telemetry: null,
  history: [],
  notices: [],
});
export const currentRoute = (n?: NavigationState) => n?.routes.find((r) => r.id === n.active);
const numeric = (v: unknown, max = 200000): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
const label = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !/[\x00-\x1f\x7f]/.test(v);
export function validatePlan(value: unknown): RoutePlan {
  if (!value || typeof value !== 'object') throw Error('Expected a route object');
  const r = value as RoutePlan;
  if (
    !label(r.name, 120) ||
    !label(r.source, 160) ||
    !['carrier', 'neutron', 'galaxy'].includes(r.kind) ||
    !['jumps', 'waypoints'].includes(r.granularity)
  )
    throw Error('Invalid route name, source, type or detail level');
  if (!Array.isArray(r.waypoints) || r.waypoints.length < 2 || r.waypoints.length > 2000)
    throw Error('Include 2–2,000 systems, starting with the origin');
  if (r.kind === 'carrier' && r.granularity !== 'jumps')
    throw Error('Carrier plans must list every planned jump');
  if (r.range != null && (!numeric(r.range, r.kind === 'carrier' ? 500 : 10000) || r.range === 0))
    throw Error('Invalid jump range');
  const waypoints = r.waypoints.map((w, i) => {
    if (!w || !label(w.system, 200) || (w.address != null && !/^\d{1,20}$/.test(w.address)))
      throw Error(`Invalid system at row ${i + 1}`);
    if (
      w.coords != null &&
      (!Array.isArray(w.coords) ||
        w.coords.length !== 3 ||
        w.coords.some((x) => typeof x !== 'number' || !Number.isFinite(x) || Math.abs(x) > 200000))
    )
      throw Error(`Invalid coordinates at row ${i + 1}`);
    if (
      (w.distance != null && !numeric(w.distance)) ||
      (w.fuel != null && !numeric(w.fuel)) ||
      (w.jumps != null && (!Number.isInteger(w.jumps) || w.jumps < 1 || w.jumps > 100000))
    )
      throw Error(`Invalid distance, fuel or jumps at row ${i + 1}`);
    if (
      (w.neutron != null && typeof w.neutron !== 'boolean') ||
      (w.refuel != null && typeof w.refuel !== 'boolean') ||
      (w.icy_ring != null && typeof w.icy_ring !== 'boolean') ||
      (w.pristine != null && typeof w.pristine !== 'boolean')
    )
      throw Error('Neutron, refuel, icy ring and pristine flags must be booleans');
    return {
      system: w.system.trim(),
      address: w.address,
      coords: w.coords,
      distance: w.distance,
      fuel: w.fuel,
      neutron: !!w.neutron,
      refuel: !!w.refuel,
      jumps: w.jumps,
      icy_ring: w.icy_ring ?? null,
      pristine: w.pristine ?? null,
    };
  });
  if (
    waypoints.some((w) => w.fuel != null) &&
    (!label(r.fuel_basis, 300) || !Number.isFinite(Date.parse(r.source_at)))
  )
    throw Error('Fuel estimates require a dated source and calculation basis');
  return {
    id: crypto.randomUUID(),
    name: r.name.trim(),
    kind: r.kind,
    source: r.source,
    source_at: r.source_at ?? '',
    fuel_basis: r.fuel_basis ?? '',
    range: r.range ?? null,
    waypoints,
    granularity: r.granularity,
    next: 1,
    completed: [],
    status: 'draft',
    activated: '',
    reviewed: r.reviewed === true,
    observed_jumps: 0,
  };
}
export function exportPlan(r: RoutePlan) {
  return JSON.stringify({ format: 'frameshift-navigation', version: 1, route: r }, null, 2);
}
export function importPlan(text: string) {
  if (text.length > 2_000_000) throw Error('Import exceeds 2 MB');
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    throw Error('Choose a FrameShift Navigation JSON file');
  }
  const data = v as { format?: unknown; version?: unknown; route?: unknown };
  if (data?.format !== 'frameshift-navigation' || data.version !== 1)
    throw Error('Unsupported navigation format or version');
  return { ...validatePlan(data.route), reviewed: false };
}
export function distance(a: Waypoint, b: Waypoint): number | null {
  return a.coords && b.coords
    ? Math.hypot(...a.coords.map((x, i) => x - b.coords![i]))
    : (b.distance ?? null);
}
export function routeTotals(r: RoutePlan, s: NavigationSettings) {
  const legs = r.waypoints.slice(Math.max(1, r.next)).map((w, i) => ({
    distance: distance(r.waypoints[Math.max(1, r.next) + i - 1], w),
    fuel: w.fuel,
    jumps: r.granularity === 'jumps' ? 1 : w.jumps,
  }));
  const sum = (values: (number | null | undefined)[]) =>
    values.every((v) => typeof v === 'number')
      ? values.reduce<number>((a, b) => a + (b ?? 0), 0)
      : null;
  const jumps = sum(legs.map((l) => l.jumps));
  return {
    distance: sum(legs.map((l) => l.distance)),
    fuel: sum(legs.map((l) => l.fuel)),
    jumps,
    stops: legs.length,
    minutes:
      r.kind === 'carrier'
        ? legs.length * (s.preparation_minutes + s.transit_minutes) +
          Math.max(0, legs.length - 1) * s.cooldown_minutes
        : jumps == null
          ? null
          : (jumps * s.ship_seconds) / 60,
  };
}
export function tritiumBudget(
  required: number | null,
  tank: number | null,
  cargo: number | null,
  reserve: number,
) {
  const total = tank != null && cargo != null ? tank + cargo : null;
  return {
    total,
    margin: required != null && total != null ? total - required - reserve : null,
    deficit: required != null && total != null ? Math.max(0, required + reserve - total) : null,
    transfer: required != null && tank != null ? Math.max(0, required + reserve - tank) : null,
  };
}
export function scheduleStatus(n: NavigationState, r: RoutePlan | undefined, now = Date.now()) {
  const schedule = n.telemetry?.schedule;
  if (
    !r ||
    r.kind !== 'carrier' ||
    r.status !== 'scheduled' ||
    !schedule ||
    schedule.carrier !== r.carrier_id
  )
    return null;
  const time = Date.parse(schedule.departure);
  if (!Number.isFinite(time)) return { label: 'Scheduled · departure time unknown', seconds: null };
  const seconds = Math.ceil((time - now) / 1000);
  return {
    label:
      seconds > 0
        ? `Departure in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} · UTC ${new Date(time).toISOString().slice(11, 16)}`
        : 'Pending verification · scheduled departure has passed',
    seconds: Math.max(0, seconds),
  };
}
export function manualPlan(
  name: string,
  kind: NavigationKind,
  systems: string[],
  c?: Commander,
  range: number | null = null,
): RoutePlan {
  const known = Object.values(c?.known_systems ?? {});
  return validatePlan({
    name,
    kind,
    source: 'Manual ordered plan',
    granularity: kind === 'neutron' ? 'waypoints' : 'jumps',
    range,
    waypoints: systems.map((system) => {
      const k = known.find(
        (k) => String(k.StarSystem ?? k.name ?? '').toLowerCase() === system.trim().toLowerCase(),
      );
      return {
        system,
        coords: k?.StarPos,
        address: k?.SystemAddress != null ? String(k.SystemAddress) : null,
        neutron: false,
        refuel: false,
      };
    }),
    reviewed: false,
  });
}
export function carrierFuel(n: NavigationState, now = Date.now()) {
  const observed = n.telemetry?.carrier_fuel;
  const manual = n.settings.tank;
  const manualNew =
    manual != null &&
    (!observed || Date.parse(n.settings.values_at) > Date.parse(observed.timestamp));
  const at = manualNew ? n.settings.values_at : observed?.timestamp;
  return {
    tank: manualNew ? manual : numeric(observed?.tank, 100000) ? observed.tank : manual,
    source: manualNew || !observed ? 'Manual' : 'Carrier journal',
    at,
    stale:
      !Number.isFinite(Date.parse(at ?? '')) ||
      now - Date.parse(at) > 86400000 ||
      Date.parse(at) > now + 5000,
  };
}
export function downloadPlan(r: RoutePlan) {
  const url = URL.createObjectURL(new Blob([exportPlan(r)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${r.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.navigation.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
