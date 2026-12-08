import type { SourceRow } from './source-row';
import { catalog, moduleById, shipCatalogKey, shipJournalSymbol } from './catalog';
import { importBuild, type Build } from './builder';
import { recordedDraft, storedBase } from './ships-studio';
import type { Commander } from './types';

/**
 * What Elite Intel asks about ship builds by voice: which saved builds there are, and what one of them still needs
 * bought compared with a ship the commander owns. Elite Intel decides where to buy it; this only says what.
 * Protocol in Elite Intel's `docs/integration/FrameShiftIntegration.md`.
 */

/** A saved build as Elite Intel lists it; `shipId` is set only for a build made from that ship's loadout. */
export type VoiceBuild = {
  id: string;
  name: string;
  hull: string;
  shipId?: number;
  updatedAt?: string;
};

/** Sold under conditions of its own: Guardian modules after an unlock, Powerplay ones at stronghold carriers. */
export type PartKind = 'standard' | 'guardian' | 'powerplay';

export type PartToBuy = {
  slot: string;
  /** The game's own module symbol, which Elite Intel matches outfitting listings on. */
  symbol: string;
  name: string;
  size: number;
  rating?: string;
  mount?: string;
  cost: number;
  kind: PartKind;
};

export type PartInStorage = { symbol: string; name: string; system?: string };

export type BuildParts = {
  build: { id: string; name: string; hull: string };
  hullOwned: boolean;
  toBuy: PartToBuy[];
  inStorage: PartInStorage[];
  /** Fitted modules that are the right base but not yet engineered as the build asks. */
  engineeringOnly: number;
};

export type Refusal = { ok: false; code: string; message: string };

/** At most this many builds are listed, so the overlay card and the reply stay small. */
export const maxVoiceBuilds = 40;

const armourSuffixes = ['Grade1', 'Grade2', 'Grade3', 'Mirrored', 'Reactive'];

/** The game account the commander key belongs to: FrameShift keys a commander `FID:mode`. */
export function commanderFid(commander: Commander): string {
  const separator = commander.id.lastIndexOf(':');
  return separator > 0 ? commander.id.slice(0, separator) : commander.id;
}

/** The saved builds that pass the schema check, newest first, optionally only one hull. */
export function voiceBuilds(saved: readonly unknown[], hull?: string): VoiceBuild[] {
  const wantedHull = hull ? shipCatalogKey(hull) : null;
  if (hull && !wantedHull) return [];
  const builds: VoiceBuild[] = [];
  for (const raw of saved) {
    let build: Build;
    try {
      build = importBuild(raw);
    } catch {
      continue;
    }
    if (wantedHull && build.ship !== wantedHull) continue;
    const shipId = Number(build.recordedSource?.ShipID);
    builds.push({
      id: build.id,
      name: build.name,
      hull: build.ship,
      ...(Number.isInteger(shipId) && shipId >= 0 ? { shipId } : {}),
      ...(build.updatedAt ? { updatedAt: build.updatedAt } : {}),
    });
  }
  builds.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  return builds.slice(0, maxVoiceBuilds);
}

function kindOf(symbol: string, record: SourceRow): PartKind {
  if (symbol.toLowerCase().includes('guardian')) return 'guardian';
  return record.powerplay ? 'powerplay' : 'standard';
}

function bulkheadPart(hull: string, index: number): PartToBuy {
  const bulkhead = catalog.ships[hull].bulkheads[index] ?? {};
  const symbol =
    typeof bulkhead.symbol === 'string'
      ? bulkhead.symbol
      : `${shipJournalSymbol(hull)}_Armour_${armourSuffixes[index] ?? armourSuffixes[0]}`;
  return {
    slot: 'armour',
    symbol,
    name: typeof bulkhead.name === 'string' ? bulkhead.name : 'Bulkheads',
    size: 1,
    cost: Number(bulkhead.cost ?? 0),
    kind: 'standard',
  };
}

/**
 * What `raw` still needs compared with ship `shipId` of `commander`: each module of the build that is neither
 * fitted on that ship (in any slot) nor in storage. With no ship, everything not in storage is to buy. A stored or
 * fitted module counts once, however many slots of the build want that module.
 */
export function buildParts(
  raw: unknown,
  commander: Commander,
  shipId: number | undefined,
): BuildParts | Refusal {
  let build: Build;
  try {
    build = importBuild(raw);
  } catch {
    return {
      ok: false,
      code: 'build_needs_review',
      message: 'The build no longer matches the catalog.',
    };
  }
  let fitted: Build | null = null;
  if (shipId !== undefined) {
    const ship = commander.ships[String(shipId)];
    if (!ship)
      return { ok: false, code: 'unknown_ship', message: 'That ship is not in the fleet.' };
    if (shipCatalogKey(ship.Ship) !== build.ship)
      return {
        ok: false,
        code: 'hull_mismatch',
        message: 'That ship is a different hull from the build.',
      };
    try {
      fitted = recordedDraft(ship);
    } catch {
      return {
        ok: false,
        code: 'loadout_unknown',
        message: 'No recorded loadout is available for that ship.',
      };
    }
  }
  const hullOwned = Object.values(commander.ships).some(
    (s) => shipCatalogKey(s.Ship) === build.ship,
  );

  const symbolOf = (moduleId: string) => moduleById.get(moduleId)?.symbol.toLowerCase();
  // Modules on the compared ship that its own slot in the build does not keep: they can move to another slot.
  const spareFitted = new Map<string, number>();
  const take = (pool: Map<string, number>, symbol: string) => {
    const left = pool.get(symbol) ?? 0;
    if (left <= 0) return false;
    pool.set(symbol, left - 1);
    return true;
  };
  for (const [slot, assignment] of Object.entries(fitted?.modules ?? {})) {
    const symbol = symbolOf(assignment.moduleId);
    if (symbol && symbolOf(build.modules[slot]?.moduleId ?? '') !== symbol)
      spareFitted.set(symbol, (spareFitted.get(symbol) ?? 0) + 1);
  }
  const stored: { symbol: string; record: SourceRow }[] = [];
  for (const record of commander.stored_modules ?? []) {
    const base = storedBase(record);
    if (base && !record.Hot) stored.push({ symbol: base.symbol.toLowerCase(), record });
  }

  const toBuy: PartToBuy[] = [];
  const inStorage: PartInStorage[] = [];
  let engineeringOnly = 0;
  for (const [slot, assignment] of Object.entries(build.modules)) {
    const module = moduleById.get(assignment.moduleId);
    if (!module) continue;
    const symbol = module.symbol.toLowerCase();
    const onShip = fitted?.modules[slot];
    if (onShip && symbolOf(onShip.moduleId) === symbol) {
      if (
        assignment.blueprint &&
        (onShip.blueprint !== assignment.blueprint || (onShip.grade ?? 0) < (assignment.grade ?? 0))
      )
        engineeringOnly++;
      continue;
    }
    if (take(spareFitted, symbol)) continue;
    const storedAt = stored.findIndex((s) => s.symbol === symbol);
    if (storedAt >= 0) {
      const [found] = stored.splice(storedAt, 1);
      inStorage.push({
        symbol: module.symbol,
        // WHY: the English name; the record's own name is in whatever language its journal was written in, and the
        // voice answer names parts in the language Elite Intel asks for.
        name: module.name,
        ...(typeof found.record.StarSystem === 'string' ? { system: found.record.StarSystem } : {}),
      });
      continue;
    }
    toBuy.push({
      slot,
      symbol: module.symbol,
      name: module.name,
      size: module.class,
      rating: module.rating,
      ...(typeof module.mount === 'string' ? { mount: module.mount } : {}),
      cost: Number(module.cost ?? 0),
      kind: kindOf(module.symbol, module),
    });
  }
  const wantedBulkhead = build.bulkhead ?? 0;
  if (fitted ? (fitted.bulkhead ?? 0) !== wantedBulkhead : wantedBulkhead > 0)
    toBuy.push(bulkheadPart(build.ship, wantedBulkhead));

  return {
    build: { id: build.id, name: build.name, hull: build.ship },
    hullOwned,
    toBuy,
    inStorage,
    engineeringOnly,
  };
}
