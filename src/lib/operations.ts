import { saleEstimate } from './markets';
import type { SourceRow } from './source-row';
import type { OperationSession } from './generated/OperationSession';
import type { OperationFields } from './generated/OperationFields';
import type { CollectorLaunch } from './generated/CollectorLaunch';
import type { SessionSummary } from './generated/SessionSummary';
import type { HullReading } from './generated/HullReading';
import type { ShieldReading } from './generated/ShieldReading';
import type { OperationWarning } from './generated/OperationWarning';
import type { Commander } from './types';
import { componentName, moduleBySymbol, journalSymbol, shipName } from './catalog';
import { spelledOut } from '../localization/game-text';
import collectorReference from '../../data/collector-reference.json';
/** Collector limpet controllers by module symbol; most symbols have no entry. */
const collectorControllers: Record<string, { capacity: number; lifetime: number } | undefined> =
  collectorReference.controllers;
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
/** A percentage the journal reported (0 to 100), or null when the value is not one. */
export const reportedPercent = (n: unknown) => (numeric(n) && n <= 100 ? n : null);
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
      ? raw.Pips.map((n: number) => n / 2)
      : null;
  const labelKey: CatalogueKey = demo
    ? 'combat:telemetry.simulated'
    : !watching
      ? 'combat:telemetry.disconnected'
      : !scoped
        ? 'combat:telemetry.unavailable'
        : !ownShip
          ? 'combat:telemetry.notOwnShip'
          : !fresh
            ? 'combat:telemetry.stale'
            : 'combat:telemetry.live';
  return {
    raw,
    available,
    fresh,
    ownShip,
    stamp: raw?.timestamp,
    labelKey,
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
export function composition(report: OperationFields | null) {
  return (report?.Materials ?? [])
    .map((r) => ({
      symbol: r.Name,
      name: commodityName(r.Name, r.Name_Localised),
      percent: numeric(r.Proportion) && r.Proportion <= 100 ? r.Proportion : null,
    }))
    .sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1));
}
// Commodity catalogue/localisation, never arbitrary percentage-derived entries.
import { findCommodity } from './markets';
import type { CatalogueKey } from './localized-text';
export function commodityName(symbol: unknown, localized?: unknown): string {
  if (typeof localized === 'string' && localized.trim()) return localized;
  const key = (typeof symbol === 'string' ? symbol : '')
    .replace(/^\$/, '')
    .replace(/_name;$/i, '')
    .toLowerCase();
  const aliases: Record<string, string> = {
    voidopals: 'opal',
    lowtemperaturediamonds: 'lowtemperaturediamond',
  };
  const match = findCommodity(aliases[key] ?? key);
  if (match) return match.name;
  // WHY: a good the catalogue does not know yet is shown as words, never as the journal's symbol.
  return spelledOut(typeof symbol === 'string' ? symbol : '') || 'Unknown commodity';
}
/** @param moduleName how a fitted module is named: the English label unless a screen names it in its language */
export function shipOperational(
  c?: Commander,
  moduleName: (record: SourceRow) => string = componentName,
) {
  const ship = c?.current_ship ? c.ships[c.current_ship] : undefined;
  const modules = ship?.Modules ?? [];
  const configured = modules
    .filter((r) => typeof r.Item === 'string' && !/^(null|empty|int_none)$/i.test(r.Item))
    .map((r) => {
      const m = moduleBySymbol.get(journalSymbol(r.Item));
      return {
        record: r,
        name: moduleName(r),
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
/** Where a mining estimate's price came from; the screen words it. */
export type PriceReference = {
  /** A stored quote, the recorded market's sell price, or its galactic average. */
  kind: 'quote' | 'sell' | 'average';
  /** The quote's own source, or the recorded market's station name. */
  source?: string;
  /** When the price was observed (ISO 8601). */
  at: string;
  /** Older than a day. */
  historical: boolean;
};
export function valuation(c: Commander | undefined, session: OperationSession, now = Date.now()) {
  const market = c?.companion?.Market,
    rows = Array.isArray(market?.Items) ? market.Items : [];
  const stamp = observedTime(market);
  const missing = new Set<string>(),
    references = new Map<string, PriceReference>();
  const refer = (reference: PriceReference) => references.set(JSON.stringify(reference), reference);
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
      refer({
        kind: 'quote',
        source: quote.source,
        at: quote.timestamp,
        historical: ageMs(quote.timestamp, now) > 86400000,
      });
      return { price: quote.price, demand: undefined };
    }
    const item = rows.find((r) => commodityKey(r.Name) === key);
    if (stamp && ageMs(stamp, now) <= 30 * 86400000 && item) {
      const sell = numeric(item.SellPrice) && item.SellPrice > 0;
      const p = sell ? item.SellPrice : item.MeanPrice;
      if (numeric(p) && p > 0) {
        refer({
          kind: sell ? 'sell' : 'average',
          source: market?.StationName,
          at: stamp,
          historical: ageMs(stamp, now) > 86400000,
        });
        return { price: p, demand: sell ? item.Demand : undefined };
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
      const quote = price(e.symbol);
      const offer = quote && saleEstimate(quote.price, e.count, quote.demand ?? e.count);
      if (!offer || !Number.isSafeInteger(result + offer.revenue)) {
        missing.add(commodityName(e.symbol));
        partial = true;
        continue;
      }
      result += offer.revenue;
      partial ||= offer.partial;
      priced++;
    }
    return { value: priced ? result : null, partial };
  };
  const restricted = new Set(
    c?.cargo?.Inventory?.filter((r) => r.MissionID || Number(r.Stolen) > 0).map((r) =>
      commodityKey(r.Name),
    ),
  );
  const cargo = total(
    operationCargo(c)?.filter((r) => !restricted.has(commodityKey(r.symbol))) ?? null,
  );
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
    sources: [...references.values()],
    missing: [...missing],
    partial: missing.size > 0 || cargo.partial || refined.partial,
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
  const lifetimes: number[] = [];
  let capacity = 0,
    unknownCapacity = false,
    unknownLifetime = false;
  for (const m of modules) {
    const key = journalSymbol(m.record.Item),
      known = moduleBySymbol.get(key),
      ref = collectorControllers[key];
    const max = ref?.capacity ?? known?.maximum,
      seconds = ref?.lifetime ?? known?.time;
    if (numeric(max) && max > 0) capacity += max;
    else unknownCapacity = true;
    const override = m.record.Engineering?.Modifiers?.find((r) =>
      ['DroneLifeTime', 'LimpetLifeTime'].includes(r.Label ?? ''),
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
            lifetime,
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
/** Combat awards in each of the last ten two-minute windows up to `now`, oldest first, for the session chart. */
export function combatActivityBuckets(rows: readonly OperationRecord[], now: number) {
  return Array.from({ length: 10 }, (_, i) => {
    const end = now - (9 - i) * 120000;
    const events = rows.filter(
      (r) => Date.parse(r.timestamp) > end - 120000 && Date.parse(r.timestamp) <= end,
    );
    return {
      bounty: events.filter((r) => r.event === 'Bounty').length,
      bond: events.filter((r) => ['FactionKillBond', 'CapShipBond'].includes(r.event)).length,
      pvp: events.filter((r) => r.event === 'PVPKill').length,
    };
  });
}
export function activeTarget(
  ops: Operations,
  now = Date.now(),
): (OperationFields & { stale: boolean }) | null {
  const target = ops.target;
  if (!target || target.TargetLocked !== true) return null;
  return { ...target, stale: ageMs(target.timestamp, now) > 120000 };
}
/** The prospector's material content, or null when the report does not give one. */
export function contentClass(report: OperationFields | null): 'high' | 'medium' | 'low' | null {
  const raw = report?.Content_Localised ?? report?.Content;
  if (typeof raw !== 'string') return null;
  return /\bhigh\b|_high/i.test(raw)
    ? 'high'
    : /\bmedium\b|_medium/i.test(raw)
      ? 'medium'
      : /\blow\b|_low/i.test(raw)
        ? 'low'
        : null;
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
    body: body ?? null,
    reserve: typeof reserve === 'string' ? reserve.replace(/Resources$/, '') : null,
  };
}
/** The `source` stored with a price the commander typed in themselves. */
export const manualEstimateSource = 'Manual estimate';
/** A warning for the cockpit banner: catalogue keys, and the event's time for a recorded event. */
export type CockpitWarning = {
  titleKey: CatalogueKey;
  detailKey: CatalogueKey;
  /** When the recorded event happened (ISO 8601); absent for a live status flag. */
  at?: string;
  critical: boolean;
};
export function operationWarning(
  ops: Operations,
  status: ReturnType<typeof statusTelemetry>,
  now = Date.now(),
): CockpitWarning | null {
  if (status.overheating)
    return {
      titleKey: 'combat:operationWarning.title.overheating',
      detailKey: 'combat:operationWarning.detail.overheating',
      critical: true,
    };
  const w = ops.warning;
  if (w && numeric(w.expires) && now < w.expires && ageMs(w.timestamp, now) < 15000) {
    const titles: Record<string, CatalogueKey> = {
      UnderAttack: 'combat:operationWarning.title.underAttack',
      ShieldState: w.data?.ShieldsUp
        ? 'combat:operationWarning.title.shieldsRestored'
        : 'combat:operationWarning.title.shieldsDown',
      HullDamage: 'combat:operationWarning.title.hullDamage',
      HeatWarning: 'combat:operationWarning.title.heatWarning',
      HeatDamage: 'combat:operationWarning.title.heatDamage',
      Interdicted: 'combat:operationWarning.title.interdiction',
      Interdiction: 'combat:operationWarning.title.interdiction',
      Died: 'combat:operationWarning.title.shipLoss',
    };
    return {
      titleKey: titles[w.event] ?? 'combat:operationWarning.title.combatEvent',
      detailKey: 'combat:operationWarning.detail.recordedEvent',
      at: w.timestamp,
      critical: w.event !== 'ShieldState' || !w.data?.ShieldsUp,
    };
  }
  if (status.danger)
    return {
      titleKey: 'combat:operationWarning.title.danger',
      detailKey: 'combat:operationWarning.detail.danger',
      critical: true,
    };
  return null;
}
