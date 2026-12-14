import {
  catalog,
  engineeringName,
  journalSymbol,
  materialByName,
  moduleById,
  moduleBySymbol,
  normalize,
  shipCatalogKey,
  type Material,
} from './catalog';
import { engineeringRequirements, importBuild, type Assignment, type Build } from './builder';
import type { Refusal } from './build-parts';
import { engineerServices, moduleNames } from './engineer-services';
import { engineerDistance } from './engineer-distances';
import { engineerReference } from './engineers';
import {
  accessStatus,
  engineerObservation,
  engineersFor,
  engineersOffering,
  recordedStock,
  type EngineerReference,
} from './engineer-planner';
import { planTrade, tradableMaterials } from './intelligence';
import { recordedDraft } from './ships-studio';
import { journalSlots } from './slef';
import { text as textValue, type SourceRow } from './source-row';
import type { Commander } from './types';
import engineerSystems from '../../data/engineer-systems.json';

/**
 * What Elite Intel asks about a saved build's engineering by voice: which of its modules are still to engineer
 * compared with a ship the commander owns, the engineer who can do each, the materials short and trades that cover
 * some. Elite Intel flies there; this only says what and who. Protocol in `docs/ELITE-INTEL.md`, "Build engineering"
 * and "Find an engineer".
 */

/** How far the commander has got with an engineer, the journal's `EngineerProgress` state in lower case. */
export type EngineerAccessCode =
  'unlocked' | 'acquainted' | 'invited' | 'known' | 'barred' | 'unknown';

export type EngineeringEngineer = {
  name: string;
  system: string;
  /** The system's address, as digits. */
  address?: string;
  station: string;
  access: EngineerAccessCode;
  /** The workshop grade the commander has unlocked with them, from the journal. */
  rank?: number;
  /** The highest grade this engineer offers for the module's kind. */
  maxGrade: number;
  /** Light years from the current system. */
  distance?: number;
};

export type EngineeringModule = {
  slot: string;
  /** The slot as the journal names it, lower case, which `EngineerCraft` is matched on. */
  journalSlot?: string;
  symbol: string;
  name: string;
  blueprint: string;
  blueprintName: string;
  grade: number;
  /** Only while the effect is still to apply. */
  experimental?: string;
  experimentalName?: string;
  fittedBlueprint?: string;
  fittedGrade?: number;
  engineer?: EngineeringEngineer;
  /** What this module's engineering still costs, at the rolls the build plans, by material symbol. */
  materials: ModuleMaterial[];
};

export type ModuleMaterial = { symbol: string; required: number };

export type MaterialCategory = 'raw' | 'manufactured' | 'encoded' | 'other';

export type ShortMaterial = {
  symbol: string;
  name: string;
  category: MaterialCategory;
  grade?: number;
  required: number;
  /** Absent when FrameShift does not know the count; `missing` is then absent too. */
  owned?: number;
  missing?: number;
};

export type SuggestedTrade = {
  category: MaterialCategory;
  from: string;
  fromName: string;
  give: number;
  to: string;
  toName: string;
  get: number;
};

export type BuildEngineering = {
  build: { id: string; name: string; hull: string };
  modules: EngineeringModule[];
  materials: ShortMaterial[];
  trades: SuggestedTrade[];
};

/** Names game things in the client language Elite Intel asked for; each answers `english` without a translation. */
export type EngineeringNames = {
  module: (symbol: string, english: string) => string;
  material: (symbol: string, english: string) => string;
  blueprint: (symbol: string, english: string) => string;
  experimental: (symbol: string, english: string) => string;
};

export const englishEngineeringNames: EngineeringNames = {
  module: (_, english) => english,
  material: (_, english) => english,
  blueprint: (_, english) => english,
  experimental: (_, english) => english,
};

/** Limits Elite Intel keeps; answering more would only be cut. */
export const maxEngineeringModules = 64;
export const maxShortMaterials = 64;
export const maxSuggestedTrades = 16;

const accessCodes: Readonly<Record<string, EngineerAccessCode>> = {
  Unlocked: 'unlocked',
  Acquainted: 'acquainted',
  Invited: 'invited',
  Known: 'known',
  Barred: 'barred',
};

const systemAddresses = new Map(
  engineerSystems.systems.map((s) => [s.name.trim().toLowerCase(), String(s.id64)]),
);

function categoryOf(material: Material | undefined): MaterialCategory {
  switch (material?.category) {
    case 'Raw':
      return 'raw';
    case 'Manufactured':
      return 'manufactured';
    case 'Encoded':
      return 'encoded';
    default:
      return 'other';
  }
}

function engineerFor(
  c: Commander,
  module: { readonly group: string },
  blueprint: string,
  grade: number,
): EngineeringEngineer | undefined {
  const [chosen] = engineersFor(c, module, blueprint, grade);
  return chosen ? engineeringEngineer(c, chosen, module, grade) : undefined;
}

/** An engineer as the protocol sends one; `maxGrade` is their grade for `module`, `fallbackGrade` when unlisted. */
function engineeringEngineer(
  c: Commander,
  chosen: EngineerReference,
  module: { readonly group: string },
  fallbackGrade: number,
): EngineeringEngineer {
  const reference = engineerReference(chosen.name);
  const maxGrade =
    engineerServices(chosen.name).find((s) => s.name === moduleNames[module.group])?.grade ??
    fallbackGrade;
  const rank = engineerObservation(c, chosen.name)?.Rank;
  const distance = engineerDistance(c, chosen.name).distance;
  const address = systemAddresses.get(chosen.system.trim().toLowerCase());
  return {
    name: chosen.name,
    system: chosen.system,
    ...(address ? { address } : {}),
    station: reference?.base ?? chosen.base,
    access: accessCodes[accessStatus(c, chosen.name)] ?? 'unknown',
    ...(typeof rank === 'number' && Number.isInteger(rank) ? { rank } : {}),
    maxGrade,
    ...(distance != null && Number.isFinite(distance)
      ? { distance: Math.round(distance * 10) / 10 }
      : {}),
  };
}

/**
 * What is left of an assignment's engineering after what `fitted` already has: the planned rolls of the grades above
 * the fitted one on the same blueprint, and the experimental effect unless it is fitted. Null when nothing is left.
 */
function remaining(assignment: Assignment, fitted: Assignment | undefined) {
  const { blueprint, grade } = assignment;
  if (!blueprint || !grade) return null;
  const fittedGrade = fitted?.blueprint === blueprint ? (fitted.grade ?? 0) : 0;
  const experimentalDone =
    !assignment.experimental ||
    (fitted?.blueprint === blueprint &&
      (fitted.appliedExperimental ?? fitted.experimental) === assignment.experimental);
  if (fittedGrade >= grade && experimentalDone) return null;
  const rolls = assignment.rollsByGrade ?? { [String(grade)]: assignment.rolls ?? 1 };
  const left = Object.fromEntries(
    Object.entries(rolls).filter(([level]) => Number(level) > fittedGrade),
  );
  return {
    effective: {
      ...assignment,
      rollsByGrade: left,
      appliedExperimental: experimentalDone ? assignment.experimental : undefined,
    } satisfies Assignment,
    experimentalDone,
  };
}

/**
 * The last `EngineerCraft` on ship `shipId`'s slot `journalSlot` (lower case), when it is newer than the ship's
 * recorded `Loadout`. The game writes no `Loadout` after crafting, so until the next one the craft is what is fitted:
 * the same rule `goalModuleProgress` follows.
 */
function craftSinceLoadout(
  c: Commander,
  shipId: number,
  journalSlot: string | undefined,
): SourceRow | undefined {
  if (!journalSlot) return undefined;
  const prefix = `EngineerCraft:${shipId}:`;
  const key = Object.keys(c.companion).find(
    (k) => k.startsWith(prefix) && k.slice(prefix.length).toLowerCase() === journalSlot,
  ) as `EngineerCraft:${string}` | undefined;
  const craft = key ? c.companion[key] : undefined;
  if (!craft) return undefined;
  const crafted = Date.parse(textValue(craft.timestamp) ?? '');
  const loadout = Date.parse(c.ships[String(shipId)]?.timestamp ?? '');
  return Number.isFinite(crafted) && (!Number.isFinite(loadout) || crafted > loadout)
    ? craft
    : undefined;
}

/** The engineering `craft` left on the build's base module; undefined when it was made on another module. */
function craftedAssignment(
  craft: SourceRow,
  module: { readonly id: string; readonly symbol: string },
): Assignment | undefined {
  if (journalSymbol(craft.Module) !== module.symbol.toLowerCase()) return undefined;
  const blueprint = textValue(craft.BlueprintName);
  const level = craft.Level;
  if (!blueprint || typeof level !== 'number' || !Number.isInteger(level)) return undefined;
  const experimental = textValue(craft.ExperimentalEffect) || undefined;
  return {
    moduleId: module.id,
    enabled: true,
    priority: 1,
    blueprint,
    grade: level,
    ...(experimental ? { experimental, appliedExperimental: experimental } : {}),
  };
}

/** The commander's count of a material: the snapshot's, else none held when the journal has listed materials. */
function owned(c: Commander, name: string, material: Material | undefined): number | undefined {
  const recorded = recordedStock(c, name);
  if (recorded != null) return recorded;
  return material && categoryOf(material) !== 'other' && Object.keys(c.materials ?? {}).length
    ? 0
    : undefined;
}

/**
 * At most one trade per short material: from a material of the same kind the plan does not need, held in enough
 * quantity, giving up the fewest. A source is not spent twice.
 */
function suggestTrades(
  c: Commander,
  short: readonly ShortMaterial[],
  needed: ReadonlySet<string>,
  names: EngineeringNames,
): SuggestedTrade[] {
  const spent = new Map<string, number>();
  const trades: SuggestedTrade[] = [];
  for (const want of short) {
    if (trades.length === maxSuggestedTrades) break;
    const target = materialByName.get(normalize(want.name));
    // WHY: planTrade throws outside these: a tradable material wanted, a whole number from 1 to 1,000. Each source
    // below is tradable, of the target's category and not the target, so planTrade can always price the trade.
    if (
      !target ||
      !tradableMaterials.includes(target) ||
      want.missing == null ||
      !Number.isInteger(want.missing) ||
      want.missing < 1 ||
      want.missing > 1000
    )
      continue;
    let best: { from: Material; cost: number; gained: number } | undefined;
    for (const from of tradableMaterials) {
      if (from.category !== target.category || from.symbol === target.symbol) continue;
      if (needed.has(from.symbol)) continue;
      const held = (recordedStock(c, from.name) ?? 0) - (spent.get(from.symbol) ?? 0);
      if (held <= 0) continue;
      const trade = planTrade(from, target, want.missing, held, want.owned);
      if (!trade.affordable || trade.fits === false) continue;
      if (!best || trade.cost < best.cost) best = { from, cost: trade.cost, gained: trade.gained };
    }
    if (!best) continue;
    spent.set(best.from.symbol, (spent.get(best.from.symbol) ?? 0) + best.cost);
    trades.push({
      category: want.category,
      from: best.from.symbol,
      fromName: names.material(best.from.symbol, best.from.name),
      give: best.cost,
      to: target.symbol,
      toName: want.name,
      get: best.gained,
    });
  }
  return trades;
}

/**
 * What `raw` still needs engineered compared with ship `shipId` of `commander`, who can do each module, and the
 * materials it is short of. With no ship, every engineered module of the build is listed.
 */
export function buildEngineering(
  raw: unknown,
  commander: Commander,
  shipId: number | undefined,
  names: EngineeringNames = englishEngineeringNames,
): BuildEngineering | Refusal {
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
  const journalSlotOf = new Map(
    [...journalSlots(build.ship)].map(([journal, id]) => [id, journal]),
  );
  const symbolOf = (moduleId: string | undefined) =>
    moduleId ? moduleById.get(moduleId)?.symbol.toLowerCase() : undefined;

  const modules: EngineeringModule[] = [];
  const required: Record<string, number> = {};
  for (const [slot, assignment] of Object.entries(build.modules)) {
    const module = moduleById.get(assignment.moduleId);
    if (!module || !assignment.blueprint || !assignment.grade) continue;
    const craft =
      shipId !== undefined
        ? craftSinceLoadout(commander, shipId, journalSlotOf.get(slot))
        : undefined;
    const onShip = (craft && craftedAssignment(craft, module)) || fitted?.modules[slot];
    const sameBase = !!onShip && symbolOf(onShip.moduleId) === module.symbol.toLowerCase();
    const left = remaining(assignment, sameBase ? onShip : undefined);
    if (!left) continue;
    let cost: Record<string, number>;
    try {
      cost = engineeringRequirements(left.effective);
    } catch {
      return {
        ok: false,
        code: 'build_needs_review',
        message: 'The build asks for engineering the catalog no longer has.',
      };
    }
    // WHY: materials count the listed modules only, so the shortfall is what the modules Elite Intel is sent need.
    if (modules.length === maxEngineeringModules) continue;
    for (const [name, qty] of Object.entries(cost)) required[name] = (required[name] ?? 0) + qty;
    const special = left.experimentalDone ? undefined : assignment.experimental;
    const engineer = engineerFor(commander, module, assignment.blueprint, assignment.grade);
    const journalSlot = journalSlotOf.get(slot);
    modules.push({
      slot,
      ...(journalSlot ? { journalSlot } : {}),
      symbol: module.symbol,
      name: names.module(module.symbol, module.name),
      blueprint: assignment.blueprint,
      blueprintName: names.blueprint(assignment.blueprint, engineeringName(assignment.blueprint)),
      grade: assignment.grade,
      ...(special
        ? {
            experimental: special,
            experimentalName: names.experimental(
              special,
              String(catalog.specials[special]?.name ?? special),
            ),
          }
        : {}),
      ...(sameBase && onShip?.blueprint
        ? {
            fittedBlueprint: onShip.blueprint,
            ...(onShip.grade ? { fittedGrade: onShip.grade } : {}),
          }
        : {}),
      ...(engineer ? { engineer } : {}),
      materials: Object.entries(cost)
        .filter(([, qty]) => qty > 0)
        .map(([name, qty]) => ({
          symbol: materialByName.get(normalize(name))?.symbol ?? normalize(name),
          required: qty,
        })),
    });
  }

  const needed = new Set<string>();
  // In English first: trades look materials up by their English names, and are named after.
  const short: ShortMaterial[] = [];
  for (const [name, qty] of Object.entries(required)) {
    if (!(qty > 0)) continue;
    const material = materialByName.get(normalize(name));
    if (material) needed.add(material.symbol);
    const held = owned(commander, name, material);
    if ((held != null && held >= qty) || short.length === maxShortMaterials) continue;
    short.push({
      symbol: material?.symbol ?? normalize(name),
      name: material?.name ?? name,
      category: categoryOf(material),
      ...(material?.grade ? { grade: material.grade } : {}),
      required: qty,
      ...(held != null ? { owned: held, missing: qty - held } : {}),
    });
  }
  const materials = short.map((m) => ({ ...m, name: names.material(m.symbol, m.name) }));
  const trades = suggestTrades(commander, short, needed, names).map((trade) => ({
    ...trade,
    toName: names.material(trade.to, trade.toName),
  }));

  return {
    build: { id: build.id, name: build.name, hull: build.ship },
    modules,
    materials,
    trades,
  };
}

/** At most this many engineers are listed for a module, so the overlay card and the reply stay small. */
export const maxFoundEngineers = 12;

export type FoundEngineers = {
  module: { symbol: string; name: string };
  engineers: EngineeringEngineer[];
};

/**
 * Who can engineer the module with journal `symbol` at `grade` or above (any grade without one): the ship engineers
 * whose services include its kind, unlocked first, then nearest. Refuses a symbol no module has, and a module no
 * engineer works on at all; an empty list means only that none offers that grade.
 */
export function findEngineers(
  c: Commander,
  symbol: string,
  grade: number | undefined,
  moduleName: (symbol: string, english: string) => string,
): FoundEngineers | Refusal {
  const key = symbol.toLowerCase();
  const module =
    moduleBySymbol.get(key) ?? catalog.modules.find((m) => m.symbol.toLowerCase() === key);
  if (!module) return { ok: false, code: 'unknown_module', message: 'No module has that symbol.' };
  if (!engineersOffering(c, module, 1).length)
    return { ok: false, code: 'not_engineerable', message: 'No engineer works on that module.' };
  const engineers = engineersOffering(c, module, grade ?? 1)
    .slice(0, maxFoundEngineers)
    .map((e) => engineeringEngineer(c, e, module, grade ?? 1));
  return {
    module: { symbol: module.symbol, name: moduleName(module.symbol, module.name) },
    engineers,
  };
}
