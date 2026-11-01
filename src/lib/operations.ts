import type { Commander, JournalRecord } from './types';
import { componentName, moduleBySymbol, journalSymbol, shipName } from './catalog';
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
};
export type OperationSession = {
  started: string | null;
  ended: string | null;
  floor: number;
  paused: boolean;
  counts: Record<string, number>;
  refined: Record<string, number>;
  collected: Record<string, number>;
};
export type OperationRecord = {
  id: string;
  event: string;
  kind: OperationKind;
  timestamp: string;
  system: string;
  ship: string;
  historical: boolean;
  data: JournalRecord;
};
export type Operations = {
  mining_settings: CockpitPreferences;
  combat_settings: CockpitPreferences;
  mining: OperationSession;
  combat: OperationSession;
  sessions: JournalRecord[];
  recent: OperationRecord[];
  targets: JournalRecord[];
  prospector: JournalRecord | null;
  target: JournalRecord | null;
  hull: JournalRecord | null;
  shields: JournalRecord | null;
  warning: JournalRecord | null;
  context: string;
  body: string | null;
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
export const observedTime = (r?: JournalRecord | null) => r?.timestamp ?? r?.evidence?.observed_at;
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
      available && Number.isInteger(raw.FireGroup) && raw.FireGroup >= 0 ? raw.FireGroup + 1 : null,
    fuel: available && numeric(raw?.Fuel?.FuelMain) ? raw.Fuel.FuelMain : null,
    cargo: available && numeric(raw.Cargo) ? raw.Cargo : null,
    shields: available ? bit(3) : null,
    hardpoints: available ? bit(6) : null,
    overheating: available ? bit(20) : null,
    lowFuel: available ? bit(19) : null,
    danger: available ? bit(22) : null,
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
  const modules = (Array.isArray(ship?.Modules) ? ship.Modules : []) as JournalRecord[];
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
  return cargo.Inventory.filter((r: JournalRecord) => numeric(r.Count)).map((r: JournalRecord) => ({
    symbol: String(r.Name).toLowerCase(),
    name: commodityName(r.Name, r.Name_Localised),
    count: r.Count as number,
  }));
}
export function valuation(c: Commander | undefined, session: OperationSession, now = Date.now()) {
  const market = c?.companion?.Market,
    rows = Array.isArray(market?.Items) ? market.Items : [];
  const stamp = observedTime(market);
  const fresh = ageMs(stamp, now) <= 86400000;
  const price = (symbol: string) =>
    rows.find((r: JournalRecord) => String(r.Name ?? '').toLowerCase() === symbol)?.SellPrice;
  const total = (entries: { symbol: string; count: number }[] | null) => {
    if (!fresh || !entries?.length) return null;
    let result = 0;
    for (const e of entries) {
      const p = price(e.symbol);
      if (!numeric(p)) return null;
      result += p * e.count;
    }
    return result;
  };
  const cargo = total(operationCargo(c));
  const refined = total(
    Object.entries(session.refined).map(([symbol, count]) => ({ symbol, count })),
  );
  const elapsed = session.started
    ? ((session.ended ? Date.parse(session.ended) : now) - Date.parse(session.started)) / 3600000
    : 0;
  return {
    cargo,
    refined,
    perHour: refined !== null && elapsed >= 1 / 60 ? refined / elapsed : null,
    stamp,
    source: market
      ? String(market.StationName ?? `Recorded market ${market.MarketID ?? ''}`)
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
      ((r.body ?? r.BodyName) === body ||
        (!!body &&
          Array.isArray(r.rings) &&
          r.rings.some((ring: JournalRecord) => ring.Name === body))) &&
      String(r.system_address ?? r.SystemAddress) === String(c?.system?.SystemAddress),
  );
  const reserve = row?.reserve_level ?? row?.ReserveLevel_Localised ?? row?.ReserveLevel;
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
