import type { OperationSession } from './generated/OperationSession';
import type { OperationFields } from './generated/OperationFields';
import type { CollectorLaunch } from './generated/CollectorLaunch';
import type { SessionSummary } from './generated/SessionSummary';
import type { HullReading } from './generated/HullReading';
import type { ShieldReading } from './generated/ShieldReading';
import type { OperationWarning } from './generated/OperationWarning';
import type { Commander, JournalRecord } from './types';
import { componentName, moduleBySymbol, journalSymbol, shipName } from './catalog';
import collectorReference from '../../data/collector-reference.json';
import { commodityKey } from './markets';
export type MiningPriceQuote = { price: number; source: string; timestamp: string };
export type OperationKind = 'mining' | 'combat';
export type CockpitPreferences = {
  auto_start: boolean;
  notifications: boolean;
  speech: boolean;
  compact: boolean;
  animations: boolean;
  estimates: boolean;
  retention: number;
  hidden: string[];
  price_quotes?: Record<string, MiningPriceQuote>;
  collector_capacity?: number | null;
  collector_lifetime?: number | null;
};
export type { OperationSession };
export type OperationRecord = {
  id: string;
  event: string;
  kind: OperationKind;
  timestamp: string;
  system: string;
  ship: string;
  historical: boolean;
  data: OperationFields;
};
export type Operations = {
  collector_launches?: CollectorLaunch[];
  collector_floor?: number;
  mining_settings: CockpitPreferences;
  combat_settings: CockpitPreferences;
  mining: OperationSession;
  combat: OperationSession;
  sessions: SessionSummary[];
  recent: OperationRecord[];
  targets: OperationFields[];
  prospector: OperationFields | null;
  target: OperationFields | null;
  hull: HullReading | null;
  shields: ShieldReading | null;
  warning: OperationWarning | null;
  context: string;
  body: string | null;
  /** Alerts the backend decided, newest first. */
  alerts?: import('./operations-alerts').OperationAlert[];
};
export const cockpitDefaults = (): CockpitPreferences => ({
  auto_start: true,
  notifications: false,
  speech: false,
  compact: true,
  animations: false,
  estimates: false,
  retention: 100,
  hidden: [],
});
export const emptySession = (): OperationSession => ({
  started: null,
  ended: null,
  floor: 0,
  paused: false,
  counts: {},
  refined: {},
  collected: {},
});
export const emptyOperations = (): Operations => ({
  mining_settings: cockpitDefaults(),
  combat_settings: cockpitDefaults(),
  mining: emptySession(),
  combat: emptySession(),
  sessions: [],
  recent: [],
  targets: [],
  prospector: null,
  target: null,
  hull: null,
  shields: null,
  warning: null,
  context: '',
  body: null,
});
/** When a record was observed: its own timestamp, or its evidence's. */
export const observedTime = (
  r?: { timestamp?: string | null; evidence?: { observed_at?: string } | null } | null,
): string | undefined => r?.timestamp ?? r?.evidence?.observed_at ?? undefined;
export function ageMs(stamp: unknown, now = Date.now()) {
  const t = typeof stamp === 'string' ? Date.parse(stamp) : NaN;
  return Number.isFinite(t) && t <= now + 5000 ? Math.max(0, now - t) : Infinity;
}
export const numeric = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0;
export function statusTelemetry(
  c: Commander | undefined,
  watching: boolean,
  demo: boolean,
  now = Date.now(),
) {
  const raw = c?.companion?.Status;
  const scoped =
    raw &&
    raw.frameshift_available !== false &&
    raw.frameshift_commander_id === c?.id &&
    String(raw.frameshift_ship_id) === String(c?.current_ship) &&
    raw.frameshift_system === c?.system?.StarSystem;
  const fresh = !!scoped && watching && !demo && ageMs(raw.timestamp, now) < 120000;
  const bit = (n: number) =>
    numeric(raw?.Flags) ? Math.floor(raw.Flags / 2 ** n) % 2 === 1 : null;
  const onFoot = numeric(raw?.Flags2) && raw.Flags2 % 8 !== 0;
  const ownShip = !!scoped && bit(24) === true && bit(25) !== true && bit(26) !== true && !onFoot;
  const available = !!ownShip && fresh;
  const pips =
    available &&
    Array.isArray(raw.Pips) &&
    raw.Pips.length === 3 &&
    raw.Pips.every((n: unknown) => numeric(n) && n <= 8)
      ? (raw.Pips.map((n: number) => n / 2) as number[])
      : null;
  return {
    raw,
    available,
    fresh,
    ownShip,
    stamp: raw?.timestamp,
    label: demo
      ? 'Simulated replay'
      : !watching
        ? 'Disconnected'
        : !scoped
          ? 'Telemetry unavailable'
          : !ownShip
            ? 'Not in own ship'
            : !fresh
              ? 'Last reported · stale'
              : 'Live status',
    pips,
    firegroup:
      available && raw.FireGroup != null && Number.isInteger(raw.FireGroup) && raw.FireGroup >= 0
        ? raw.FireGroup + 1
        : null,
    fuel: available && numeric(raw?.Fuel?.FuelMain) ? raw.Fuel.FuelMain : null,
    cargo: available && numeric(raw.Cargo) ? raw.Cargo : null,
    shields: available ? bit(3) : null,
    hardpoints: available ? bit(6) : null,
    overheating: available ? bit(20) : null,
    lowFuel: available ? bit(19) : null,
    danger: available ? bit(22) : null,
    flightAssist: available && bit(5) !== null ? !bit(5) : null,
    silentRunning: available ? bit(10) : null,
    massLocked: available ? bit(16) : null,
  };
}
export function composition(report: JournalRecord | null) {
  return (Array.isArray(report?.Materials) ? report.Materials : [])
    .map((r: JournalRecord) => ({
      symbol: String(r.Name ?? ''),
      name: commodityName(r.Name, r.Name_Localised),
      percent: numeric(r.Proportion) && r.Proportion <= 100 ? r.Proportion : null,
    }))
    .sort(
      (a: { percent: number | null }, b: { percent: number | null }) =>
        (b.percent ?? -1) - (a.percent ?? -1),
    );
}
// Commodity catalogue/localisation, never arbitrary percentage-derived entries.
import { findCommodity } from './markets';
export function commodityName(symbol: unknown, localized?: unknown): string {
  if (typeof localized === 'string' && localized.trim()) return localized;
  const key = String(symbol ?? '')
    .replace(/^\$/, '')
    .replace(/_name;$/i, '')
    .toLowerCase();
  const aliases: Record<string, string> = {
    voidopals: 'opal',
    lowtemperaturediamonds: 'lowtemperaturediamond',
  };
  const match = findCommodity(aliases[key] ?? key);
  return match?.name ?? (key ? key.replace(/([a-z])([A-Z])/g, '$1 $2') : 'Unknown commodity');
}
export function shipOperational(c?: Commander) {
  const ship = c?.current_ship ? c.ships[c.current_ship] : undefined;
  const modules = ship?.Modules ?? [];
  const configured = modules
    .filter((r) => typeof r.Item === 'string' && !/^(null|empty|int_none)$/i.test(r.Item))
    .map((r) => {
      const m = moduleBySymbol.get(journalSymbol(r.Item));
      return {
        record: r,
        name: componentName(r),
        slot: String(r.Slot ?? 'Unknown slot'),
        group: m?.group,
        size: m?.class,
        engineering: r.Engineering?.BlueprintName ?? null,
        enabled: r.On !== false,
        mining:
          /mining|abrasion|subsurfac|seismic|prospector|collector|refinery|multidrone|dronecontrol/i.test(
            r.Item,
          ),
        combat:
          /hardpoint/i.test(r.Slot ?? '') ||
          /shieldcell|chaff|heatsink|pointdefence|ecm|shieldbooster/i.test(r.Item),
      };
    });
  return {
    ship,
    type: ship ? shipName(ship.Ship) : 'Ship unavailable',
    name: ship?.ShipName || '',
    modules: configured,
    capacity: numeric(ship?.CargoCapacity) ? ship.CargoCapacity : null,
    fuelCapacity: numeric(ship?.FuelCapacity?.Main) ? ship.FuelCapacity.Main : null,
    stale:
      typeof ship?.loadout_status === 'string' && /changed|incomplete/i.test(ship.loadout_status),
  };
}
export function operationCargo(c?: Commander) {
  const cargo = c?.cargo;
  if (
    !cargo ||
    String(cargo.frameshift_ship_id) !== String(c?.current_ship) ||
    cargo.Vessel === 'SRV' ||
    !Array.isArray(cargo.Inventory)
  )
    return null;
  return cargo.Inventory.filter((r) => numeric(r.Count)).map((r) => ({
    symbol: r.Name.toLowerCase(),
    name: commodityName(r.Name, r.Name_Localised),
    count: r.Count,
  }));
}
export function valuation(c: Commander | undefined, session: OperationSession, now = Date.now()) {
  const market = c?.companion?.Market,
    rows = Array.isArray(market?.Items) ? market.Items : [];
  const stamp = observedTime(market);
  const missing = new Set<string>(),
    references = new Set<string>();
  const quotes = c?.operations?.mining_settings.price_quotes ?? {};
  const price = (symbol: string) => {
    const key = commodityKey(symbol),
      quote = quotes[key];
    if (
      quote &&
      numeric(quote.price) &&
      quote.price > 0 &&
      ageMs(quote.timestamp, now) <= 30 * 86400000
    ) {
      references.add(
        `${ageMs(quote.timestamp, now) > 86400000 ? 'Historical ' : ''}${quote.source} · ${new Date(quote.timestamp).toLocaleDateString()}`,
      );
      return quote.price;
    }
    const item = rows.find((r: JournalRecord) => commodityKey(String(r.Name ?? '')) === key);
    if (ageMs(stamp, now) <= 30 * 86400000 && item) {
      const sell = numeric(item.SellPrice) && item.SellPrice > 0;
      const p = sell ? item.SellPrice : item.MeanPrice;
      if (numeric(p) && p > 0) {
        references.add(
          `${ageMs(stamp, now) > 86400000 ? 'Historical ' : ''}${sell ? 'sell price' : 'galactic average'} · ${market?.StationName ?? 'recorded market'} · ${new Date(stamp!).toLocaleDateString()}`,
        );
        return p;
      }
    }
    missing.add(commodityName(symbol));
    return null;
  };
  const total = (entries: { symbol: string; count: number }[] | null) => {
    if (!entries?.length) return { value: null, partial: false };
    let result = 0,
      priced = 0,
      partial = false;
    for (const e of entries) {
      if (isLimpet(e.symbol) || e.count <= 0) continue;
      const p = price(e.symbol);
      if (!numeric(p)) {
        partial = true;
        continue;
      }
      result += p * e.count;
      priced++;
    }
    return { value: priced ? result : null, partial };
  };
  const cargo = total(operationCargo(c));
  const refined = total(
    Object.entries(session.refined).map(([symbol, count]) => ({ symbol, count })),
  );
  const elapsed = session.started
    ? ((session.ended ? Date.parse(session.ended) : now) - Date.parse(session.started)) / 3600000
    : 0;
  return {
    cargo: cargo.value,
    refined: refined.value,
    cargoPartial: cargo.partial,
    refinedPartial: refined.partial,
    perHour: refined.value !== null && elapsed >= 1 / 60 ? refined.value / elapsed : null,
    stamp,
    source: references.size ? [...references].join('; ') : null,
    missing: [...missing],
    partial: missing.size > 0,
  };
}
export const isLimpet = (symbol: string) =>
  ['drones', 'limpet', 'limpets'].includes(commodityKey(symbol));
export function collectorEstimate(c: Commander | undefined, now = Date.now(), live = true) {
  const p = c?.operations?.mining_settings;
  const modules = shipOperational(c).modules.filter(
    (m) =>
      m.enabled &&
      (/dronecontrol_collection/i.test(m.record.Item) ||
        /multidronecontrol_(mining|operations|universal)/i.test(m.record.Item)),
  );
  let capacity = 0,
    lifetimes: number[] = [],
    unknownCapacity = false,
    unknownLifetime = false;
  for (const m of modules) {
    const key = journalSymbol(m.record.Item),
      known = moduleBySymbol.get(key),
      ref = collectorReference.controllers[key as keyof typeof collectorReference.controllers];
    const max = ref?.capacity ?? known?.maximum,
      seconds = ref?.lifetime ?? known?.time;
    if (numeric(max) && max > 0) capacity += max;
    else unknownCapacity = true;
    const override = m.record.Engineering?.Modifiers?.find((r: JournalRecord) =>
      ['DroneLifeTime', 'LimpetLifeTime'].includes(r.Label),
    )?.Value;
    const duration = numeric(override) && override > 0 ? override : seconds;
    if (numeric(duration) && duration > 0 && duration <= 3600) lifetimes.push(duration);
    else unknownLifetime = true;
  }
  const cap = p?.collector_capacity ?? (unknownCapacity ? null : capacity),
    lifetime =
      p?.collector_lifetime ??
      (!unknownLifetime && lifetimes.length ? Math.min(...lifetimes) : null);
  const rows = (c?.operations?.collector_launches ?? [])
    .filter(
      (r) =>
        String(r.ship) === String(c?.current_ship) &&
        r.system === c?.system?.StarSystem &&
        ageMs(r.timestamp, now) >= 0 &&
        lifetime != null &&
        ageMs(r.timestamp, now) < lifetime * 1000,
    )
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, cap ?? 0);
  return {
    capacity: cap,
    lifetime,
    count: live && cap != null && lifetime != null ? rows.length : null,
    nextExpiry:
      live && rows.length && lifetime != null
        ? Math.min(
            lifetime!,
            Math.max(
              0,
              Math.ceil(
                (Math.min(...rows.map((r) => Date.parse(r.timestamp))) + lifetime * 1000 - now) /
                  1000,
              ),
            ),
          )
        : null,
  };
}
export function activeTarget(
  ops: Operations,
  now = Date.now(),
): (JournalRecord & { stale: boolean }) | null {
  const target = ops.target;
  if (!target || target.TargetLocked !== true) return null;
  return { ...target, stale: ageMs(target.timestamp, now) > 120000 };
}
export function contentClass(report: JournalRecord | null) {
  const raw = report?.Content_Localised ?? report?.Content;
  if (typeof raw !== 'string') return 'Not reported';
  return /\bhigh\b|_high/i.test(raw)
    ? 'High'
    : /\bmedium\b|_medium/i.test(raw)
      ? 'Medium'
      : /\blow\b|_low/i.test(raw)
        ? 'Low'
        : 'Not reported';
}
export function miningLocation(c?: Commander) {
  const body = c?.operations?.body;
  const row = Object.values(c?.surface_bodies ?? {}).find(
    (r) =>
      (r.body === body || (!!body && (r.Rings ?? []).some((ring) => ring.Name === body))) &&
      String(r.system_address) === String(c?.system?.SystemAddress),
  );
  const reserve = row?.ReserveLevel ?? row?.ReserveLevel;
  return {
    body: body ?? 'Not reported',
    reserve: typeof reserve === 'string' ? reserve.replace(/Resources$/, '') : 'Unknown',
  };
}
export function operationWarning(
  ops: Operations,
  status: ReturnType<typeof statusTelemetry>,
  now = Date.now(),
) {
  if (status.overheating)
    return { title: 'OVERHEATING', detail: 'Overheat warning is active', critical: true };
  const w = ops.warning;
  if (w && numeric(w.expires) && now < w.expires && ageMs(w.timestamp, now) < 15000) {
    const labels: Record<string, string> = {
      UnderAttack: 'UNDER ATTACK',
      ShieldState: w.data?.ShieldsUp ? 'SHIELDS RESTORED' : 'SHIELDS DOWN',
      HullDamage: 'HULL DAMAGE REPORTED',
      HeatWarning: 'HEAT WARNING',
      HeatDamage: 'HEAT DAMAGE RECORDED',
      Interdicted: 'INTERDICTION REPORTED',
      Interdiction: 'INTERDICTION REPORTED',
      Died: 'SHIP LOSS RECORDED',
    };
    return {
      title: labels[w.event] ?? 'COMBAT EVENT',
      detail: 'Recorded event · ' + new Date(w.timestamp).toLocaleTimeString(),
      critical: w.event !== 'ShieldState' || !w.data?.ShieldsUp,
    };
  }
  if (status.danger)
    return { title: 'DANGER FLAG', detail: 'Current ship status reports danger', critical: true };
  return null;
}
