import { catalog, moduleById, type Module, type ShipCatalog } from './catalog';
import { english } from '../localization/catalogues';
import {
  englishText,
  LocalizedError,
  type CatalogueKey,
  type CatalogueText,
  type CatalogueValues,
} from './localized-text';
export type Slot = {
  id: string;
  /** The slot's English name; {@link Slot.text} has it for the screen to translate. */
  name: string;
  text: CatalogueText;
  category: Module['category'];
  size: number;
  group?: string;
  eligible?: Record<string, number>;
  ship?: string;
  journalSlot?: string;
  restriction?: string;
  allows?: string[];
};
export type Assignment = {
  moduleId: string;
  enabled: boolean;
  priority: number;
  blueprint?: string;
  grade?: number;
  rolls?: number;
  experimental?: string;
  // Only journal-imported drafts can carry evidence of an already fitted effect.
  appliedExperimental?: string;
  quality?: number;
  rollsByGrade?: Record<string, number>;
};
export type Build = {
  schema: 1;
  catalogVersion: string;
  id: string;
  name: string;
  ship: string;
  modules: Record<string, Assignment>;
  cargo: number;
  fuel: number;
  commanderId?: string;
  bulkhead?: number;
  importWarnings?: string[];
  updatedAt?: string;
  createdAt?: string;
  role?: string;
  notes?: string;
  recordedSource?: Record<string, unknown>;
};
const coreGroups = ['pp', 't', 'fsd', 'ls', 'pd', 's', 'ft'];
const coreSlots = [
  'commander:shipSlot.core.powerPlant',
  'commander:shipSlot.core.thrusters',
  'commander:shipSlot.core.frameShiftDrive',
  'commander:shipSlot.core.lifeSupport',
  'commander:shipSlot.core.powerDistributor',
  'commander:shipSlot.core.sensors',
  'commander:shipSlot.core.fuelTank',
] as const satisfies readonly CatalogueKey[];
/** The catalogue's dedicated compartments, by the name it gives them. */
const compartments: Readonly<Record<string, CatalogueKey>> = {
  PlanetaryApproachSuite: 'commander:shipSlot.compartment.planetaryApproachSuite',
  Military: 'commander:shipSlot.compartment.military',
  Cargo: 'commander:shipSlot.compartment.cargo',
  Limpets: 'commander:shipSlot.compartment.limpets',
  Fighter: 'commander:shipSlot.compartment.fighter',
  'Cargo compartment': 'commander:shipSlot.compartment.cargoCompartment',
  'Military compartment 1': 'commander:shipSlot.compartment.militaryCompartment1',
  'Military compartment 2': 'commander:shipSlot.compartment.militaryCompartment2',
};
const hardpointText = (
  size: ShipCatalog['slots']['hardpoints'][number],
  number: number,
): CatalogueText =>
  typeof size === 'number'
    ? {
        key: size === 0 ? 'commander:shipSlot.utilityMount' : 'commander:shipSlot.hardpoint',
        values: { number },
      }
    : size.name === 'Mining'
      ? { key: 'commander:shipSlot.miningHardpoint', values: { number } }
      : { key: 'commander:shipSlot.other', values: { name: `${size.name} hardpoint ${number}` } };
const internalText = (
  size: ShipCatalog['slots']['internal'][number],
  number: number,
): CatalogueText =>
  typeof size === 'number'
    ? { key: 'commander:shipSlot.optionalInternal', values: { number } }
    : Object.hasOwn(compartments, size.name)
      ? { key: compartments[size.name] }
      : { key: 'commander:shipSlot.other', values: { name: size.name } };
const named = (text: CatalogueText) => ({ name: englishText(text), text });
function hullSlots(ship: string): Slot[] {
  const s = catalog.ships[ship];
  if (!s) return [];
  return [
    ...s.slots.standard.map((size, i) => ({
      id: `core:${i}`,
      ...named({ key: coreSlots[i] }),
      category: 'standard' as const,
      size,
      group: coreGroups[i],
      ship,
    })),
    ...s.slots.hardpoints.map((size, i) => ({
      id: `hardpoint:${i}`,
      ...named(hardpointText(size, i + 1)),
      category: 'hardpoints' as const,
      size: typeof size === 'number' ? size : size.class,
      eligible: typeof size === 'number' ? undefined : size.eligible,
      restriction: typeof size === 'number' ? undefined : size.name.toLowerCase(),
      allows: s.slots.hardpointAllowances?.[String(i)],
      ship,
    })),
    ...s.slots.internal.map((size, i) => ({
      id: `internal:${i}`,
      ...named(internalText(size, i + 1)),
      category: 'internal' as const,
      size: typeof size === 'number' ? size : size.class,
      eligible: typeof size === 'number' ? undefined : size.eligible,
      journalSlot: typeof size === 'number' ? undefined : size.journalSlot,
      restriction:
        typeof size === 'number' ? undefined : (size.restriction ?? size.name.toLowerCase()),
      ship,
    })),
  ];
}
/** Each hull's slots, built once: their English names are read from the catalogue. */
const slotCache = new Map<string, readonly Slot[]>();
export function slotsFor(ship: string): Slot[] {
  if (!Object.hasOwn(catalog.ships, ship)) return [];
  let slots = slotCache.get(ship);
  if (!slots) slotCache.set(ship, (slots = hullSlots(ship)));
  return slots.map((slot) => ({ ...slot }));
}
export function compatible(slot: Slot, m: Module) {
  if (m.preEngineered) return false; // Combined factory engineering requires a separately validated modifier model.
  if (slot.category !== m.category || m.class > slot.size) return false;
  if (slot.category === 'hardpoints' && (slot.size === 0) !== (m.class === 0)) return false;
  if (slot.group && m.group !== slot.group) return false;
  if (Array.isArray(m.restrictedToShips) && !m.restrictedToShips.includes(slot.ship)) return false;
  if (
    m.restrictedToSlot &&
    slot.restriction !== m.restrictedToSlot &&
    !slot.allows?.includes(m.restrictedToSlot)
  )
    return false;
  if (slot.eligible && !slot.eligible[m.group]) return false;
  if (!slot.eligible && ['pas', 'pcq', 'crl'].includes(m.group)) return false; // Reserved modules require their dedicated compartment.
  return true;
}
export function newBuild(ship = 'python'): Build {
  return {
    schema: 1,
    catalogVersion: catalog.version,
    id: crypto.randomUUID(),
    name: `${catalog.ships[ship]?.properties.name ?? ship} draft`,
    ship,
    modules: {},
    cargo: 0,
    fuel: 0,
  };
}
/**
 * A finding about a build, for the screen to translate. `names` are put into its text as they read in the screen's
 * language: a slot's name, or several joined by commas.
 */
export type BuildMessage = CatalogueText & {
  readonly names?: Readonly<Record<string, CatalogueText | readonly CatalogueText[]>>;
};
/** A {@link BuildMessage}'s words, each catalogue text put in words by `text`. */
export function buildMessageText(message: BuildMessage, text: (t: CatalogueText) => string) {
  const values: CatalogueValues = { ...message.values };
  for (const [name, value] of Object.entries(message.names ?? {}))
    values[name] = 'key' in value ? text(value) : value.map(text).join(', ');
  return text({ key: message.key, values });
}
const englishMessage = (message: BuildMessage) => buildMessageText(message, englishText);
const inSlot = (key: CatalogueKey, slot: Slot): BuildMessage => ({
  key,
  names: { slot: slot.text },
});
/** The module families a ship may carry only one of, each with its own message (never the catalogue's group code). */
const singletonMessages = {
  gfsb: 'commander:buildCheck.error.onlyOneGuardianBooster',
  dc: 'commander:buildCheck.error.onlyOneDockingComputer',
  sua: 'commander:buildCheck.error.onlyOneSupercruiseAssist',
  ss: 'commander:buildCheck.error.onlyOneSurfaceScanner',
} as const satisfies Record<string, CatalogueKey>;
/** The problems that make a build invalid, for the screen to translate; {@link validateBuild} words them in English. */
export function validateBuildMessages(build: Build): BuildMessage[] {
  const errors: BuildMessage[] = [];
  const slots = slotsFor(build.ship);
  if (!slots.length) return [{ key: 'commander:buildCheck.error.unknownShip' }];
  const singleton = new Set<string>();
  if (
    build.bulkhead != null &&
    (!Number.isInteger(build.bulkhead) || !catalog.ships[build.ship].bulkheads[build.bulkhead])
  )
    errors.push({ key: 'commander:buildCheck.error.unknownBulkhead' });
  for (const [key, assignment] of Object.entries(build.modules)) {
    const slot = slots.find((s) => s.id === key);
    const module = moduleById.get(assignment.moduleId);
    if (!slot || !module || !compatible(slot, module)) {
      errors.push(
        slot
          ? inSlot('commander:buildCheck.error.incompatibleModule', slot)
          : { key: 'commander:buildCheck.error.moduleInUnknownSlot' },
      );
      continue;
    }
    if (['sg', 'bsg', 'psg', 'gfsb', 'dc', 'sua', 'ss'].includes(module.group)) {
      const family = ['sg', 'bsg', 'psg'].includes(module.group) ? 'shield' : module.group;
      if (singleton.has(family))
        errors.push(
          family === 'shield'
            ? { key: 'commander:buildCheck.error.onlyOneShield' }
            : { key: singletonMessages[family as keyof typeof singletonMessages] },
        );
      singleton.add(family);
    }
    if (
      module.group === 'fh' &&
      !(
        catalog.ships[build.ship].properties.fighterHangar ||
        catalog.ships[build.ship].properties.fighterHangars
      )
    )
      errors.push({ key: 'commander:buildCheck.error.fighterHangar' });
    if (
      assignment.blueprint &&
      !catalog.engineeringModules[module.group]?.blueprints?.[assignment.blueprint]?.grades?.[
        String(assignment.grade)
      ]
    )
      errors.push(inSlot('commander:buildCheck.error.unsupportedBlueprint', slot));
    if (
      assignment.experimental &&
      !catalog.engineeringModules[module.group]?.specials?.includes(assignment.experimental)
    )
      errors.push(inSlot('commander:buildCheck.error.unsupportedExperimental', slot));
    if (
      !Number.isInteger(assignment.priority) ||
      assignment.priority < 1 ||
      assignment.priority > 5
    )
      errors.push(inSlot('commander:buildCheck.error.invalidPriority', slot));
    if (
      assignment.rolls != null &&
      (!Number.isInteger(assignment.rolls) || assignment.rolls < 1 || assignment.rolls > 100)
    )
      errors.push(inSlot('commander:buildCheck.error.invalidRolls', slot));
    if (
      assignment.quality != null &&
      (!Number.isFinite(assignment.quality) || assignment.quality < 0 || assignment.quality > 1)
    )
      errors.push(inSlot('commander:buildCheck.error.invalidQuality', slot));
    if (
      assignment.rollsByGrade &&
      (!assignment.blueprint ||
        Object.entries(assignment.rollsByGrade).some(
          ([g, n]) =>
            !/^[1-5]$/.test(g) ||
            Number(g) > (assignment.grade ?? 0) ||
            !Number.isInteger(n) ||
            n < 0 ||
            n > 100 ||
            !assignment.blueprint ||
            !catalog.blueprints[assignment.blueprint]?.grades?.[g],
        ))
    )
      errors.push(inSlot('commander:buildCheck.error.invalidProgression', slot));
  }
  if (
    !Number.isFinite(build.cargo) ||
    !Number.isFinite(build.fuel) ||
    build.cargo < 0 ||
    build.fuel < 0
  )
    errors.push({ key: 'commander:buildCheck.error.invalidLoad' });
  return errors;
}
/** The problems that make a build invalid, in English. */
export function validateBuild(build: Build): string[] {
  return validateBuildMessages(build).map(englishMessage);
}
/** The warnings an import stores with a build (`importWarnings`), in English, by their catalogue key. */
const importWarnings = english.commander.buildCheck.importWarning;
const importWarningPatterns = Object.entries(importWarnings).map(([name, template]) => {
  const names: string[] = [];
  const source = template
    .split(/\{\{\s*(\w+)\s*\}\}/)
    .map((part, i) => {
      if (i % 2 === 0) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      names.push(part);
      return '(.+?)';
    })
    .join('');
  return {
    key: `commander:buildCheck.importWarning.${name}` as CatalogueKey,
    names,
    pattern: new RegExp(`^${source}$`),
  };
});
/**
 * A warning an import stored with a build, for the screen to translate. The build keeps it in English, so it is
 * matched against the English wording; a warning worded otherwise is shown as it is.
 */
export function importWarningMessage(text: string): BuildMessage {
  for (const { key, names, pattern } of importWarningPatterns) {
    const match = pattern.exec(text);
    if (match)
      return { key, values: Object.fromEntries(names.map((name, i) => [name, match[i + 1]])) };
  }
  return { key: 'commander:buildCheck.verbatim', values: { text } };
}
export function engineered(module: Module, a: Assignment): Module {
  const output = { ...module };
  if (!a.blueprint) return output;
  const grade = catalog.blueprints[a.blueprint]?.grades?.[String(a.grade)];
  for (const [stat, bounds] of Object.entries(grade?.features ?? {})) {
    // Only independently modeled multiplicative quantities enter derived statistics.
    if (
      !['mass', 'power', 'pgen', 'optmass', 'maxfuel'].includes(stat) ||
      !Array.isArray(bounds) ||
      typeof output[stat] !== 'number'
    )
      continue;
    output[stat] *= 1 + Number(bounds[1]);
  }
  return output;
}
export function progressionBudget(target: number, completedGrade = 0): Record<string, number> {
  if (
    !Number.isInteger(target) ||
    target < 1 ||
    target > 5 ||
    !Number.isInteger(completedGrade) ||
    completedGrade < 0 ||
    completedGrade > target
  )
    throw new Error('Invalid grade progression');
  return Object.fromEntries(
    Array.from({ length: target }, (_, i) => [String(i + 1), i + 1 > completedGrade ? i + 1 : 0]),
  );
}
const positive = (n: number | undefined): n is number =>
  n !== undefined && Number.isFinite(n) && n > 0;
/** Jump range in light years; 0 when a drive stat, the mass or the fuel is missing or not positive. */
export function jumpRange(
  fsd: Pick<Module, 'maxfuel' | 'fuelmul' | 'fuelpower' | 'optmass'>,
  mass: number,
  fuel: number,
  boost = 0,
) {
  const { maxfuel, fuelmul, fuelpower, optmass } = fsd;
  if (
    !positive(maxfuel) ||
    !positive(fuelmul) ||
    !positive(fuelpower) ||
    !positive(optmass) ||
    !positive(mass) ||
    !positive(fuel)
  )
    return 0;
  return ((Math.min(fuel, maxfuel) / fuelmul) ** (1 / fuelpower) * optmass) / mass + boost;
}
// One recipe calculation for both ship builds and individual upgrade goals.
export function engineeringRequirements(a: Assignment) {
  const requirements: Record<string, number> = {};
  if (a.blueprint) {
    const rolls = a.rollsByGrade ?? { [String(a.grade)]: a.rolls ?? 1 };
    for (const [grade, count] of Object.entries(rolls)) {
      if (!Number.isInteger(count) || count < 0 || count > 100)
        throw new LocalizedError('commander:buildPlanner.error.invalidRollBudget');
      if (!catalog.blueprints[a.blueprint]?.grades?.[grade])
        throw new LocalizedError('commander:buildPlanner.error.recipeUnavailable');
      if (count === 0) continue;
      for (const [name, qty] of Object.entries(
        catalog.blueprints[a.blueprint].grades[grade].components ?? {},
      ))
        requirements[name] = (requirements[name] ?? 0) + Number(qty) * count;
    }
  }
  if (a.experimental && a.experimental !== a.appliedExperimental) {
    if (!catalog.specials[a.experimental])
      throw new LocalizedError('commander:buildPlanner.error.experimentalUnavailable');
    for (const [name, qty] of Object.entries(catalog.specials[a.experimental].components ?? {}))
      requirements[name] = (requirements[name] ?? 0) + Number(qty);
  }
  return requirements;
}
export function evaluate(build: Build) {
  const s = catalog.ships[build.ship];
  const errorMessages = validateBuildMessages(build);
  const requirements: Record<string, number> = {};
  let mass = Number(s?.properties.hullMass ?? 0),
    power = 0,
    availablePower = 0,
    cost = Number(s?.properties.hullCost ?? 0),
    cargoCapacity = 0,
    fuelCapacity = 0,
    boost = 0;
  let fsd: Module | undefined;
  const priorities = [0, 0, 0, 0, 0];
  const warningMessages: BuildMessage[] = (build.importWarnings ?? []).map(importWarningMessage);
  const bulkhead = s?.bulkheads[build.bulkhead ?? 0];
  mass += Number(bulkhead?.mass ?? 0);
  cost += Number(bulkhead?.cost ?? 0);
  for (const a of Object.values(build.modules)) {
    const base = moduleById.get(a.moduleId);
    if (!base) continue;
    const m = engineered(base, a);
    mass += Number(m.mass ?? 0);
    cost += Number(m.cost ?? 0);
    cargoCapacity += Number(m.cargo ?? 0);
    fuelCapacity += Number(m.fuel ?? 0);
    if (m.group === 'pp' && a.enabled) availablePower += Number(m.pgen ?? 0);
    if (a.enabled) {
      const draw = Number(m.power ?? 0);
      power += draw;
      if (a.priority >= 1 && a.priority <= 5) priorities[a.priority - 1] += draw;
    }
    if (m.group === 'fsd' && a.enabled) fsd = m;
    if (m.group === 'gfsb' && a.enabled) boost += Number(m.jumpboost ?? 0);
    // Invalid imported assignments are reported by validateBuild; keep evaluation safe.
    if (a.blueprint || a.experimental) {
      try {
        for (const [name, qty] of Object.entries(engineeringRequirements(a)))
          requirements[name] = (requirements[name] ?? 0) + qty;
      } catch {
        warningMessages.push({ key: 'commander:buildCheck.warning.recipeUnavailable' });
      }
    }
    if (a.experimental) {
      warningMessages.push({ key: 'commander:buildCheck.warning.experimentalNotModelled' });
    }
  }
  const missingCore = slotsFor(build.ship).filter(
    (s) => s.category === 'standard' && !build.modules[s.id],
  );
  if (missingCore.length)
    warningMessages.push({
      key: 'commander:buildCheck.warning.incompleteCore',
      names: { slots: missingCore.map((s) => s.text) },
    });
  if (build.cargo > cargoCapacity)
    errorMessages.push({ key: 'commander:buildCheck.error.cargoExceedsCapacity' });
  if (build.fuel > fuelCapacity)
    errorMessages.push({ key: 'commander:buildCheck.error.fuelExceedsCapacity' });
  const errors = errorMessages.map(englishMessage);
  // One message per wording, as the build shows them.
  const warnings = new Map(warningMessages.map((m) => [englishMessage(m), m]));
  const reserve = Number(s?.properties.reserveFuelCapacity ?? 0);
  const ladenMass = mass + build.cargo + build.fuel + reserve;
  const range =
    fsd &&
    !errors.length &&
    !missingCore.length &&
    !Object.values(build.modules).some((a) => a.blueprint && a.quality != null && a.quality < 1) &&
    !build.importWarnings?.length
      ? jumpRange(fsd, ladenMass, build.fuel, boost)
      : null;
  let cumulative = 0;
  const poweredPriorities = priorities.map((draw, i) => {
    cumulative += draw;
    return { priority: i + 1, draw, cumulative, powered: cumulative <= availablePower };
  });
  return {
    mass,
    ladenMass,
    power,
    availablePower,
    cost,
    cargoCapacity,
    fuelCapacity,
    range,
    requirements,
    poweredPriorities,
    errors,
    warnings: [...warnings.keys()],
    /** {@link errors} and {@link warnings} for the screen to translate. */
    messages: { errors: errorMessages, warnings: [...warnings.values()] },
  };
}
export function importBuild(raw: unknown): Build {
  if (!raw || typeof raw !== 'object')
    throw new LocalizedError('commander:buildFile.error.invalid');
  // WHY: an imported file is read as a build and then checked field by field below, including every module through
  // `validateBuild`; anything that does not match is refused.
  const b = raw as Build;
  if (
    b.schema !== 1 ||
    typeof b.id !== 'string' ||
    typeof b.name !== 'string' ||
    !b.modules ||
    !Object.hasOwn(catalog.ships, b.ship) ||
    typeof b.catalogVersion !== 'string'
  )
    throw new LocalizedError('commander:buildFile.error.unsupportedSchema');
  for (const key of ['updatedAt', 'createdAt', 'role', 'notes', 'commanderId'] as const) {
    if (b[key] != null && (typeof b[key] !== 'string' || b[key].length > 2000))
      throw new LocalizedError('commander:buildFile.error.invalidMetadata', { field: key });
  }
  if (
    b.importWarnings &&
    (!Array.isArray(b.importWarnings) || b.importWarnings.some((w) => typeof w !== 'string'))
  )
    throw new LocalizedError('commander:buildFile.error.invalidWarnings');
  if (
    Object.values(b.modules).some(
      (a) => !a || typeof a.moduleId !== 'string' || typeof a.enabled !== 'boolean',
    )
  )
    throw new LocalizedError('commander:buildFile.error.malformedModule');
  const errors = validateBuild(b);
  if (errors.length) throw new Error(errors.join('; '));
  return b;
}

export function optimizeJumpFit(build: Build, maxCost: number, minCargo: number) {
  if (!Number.isFinite(maxCost) || maxCost <= 0 || !Number.isFinite(minCargo) || minCargo < 0)
    throw new LocalizedError('commander:buildPlanner.error.invalidBudget');
  const slots = slotsFor(build.ship),
    fsdSlot = slots.find((s) => s.group === 'fsd'),
    plantSlot = slots.find((s) => s.group === 'pp');
  if (!fsdSlot || !plantSlot) throw new LocalizedError('commander:buildPlanner.error.noCoreSlots');
  const drives = catalog.modules.filter((m) => compatible(fsdSlot, m) && m.group === 'fsd'),
    plants = catalog.modules.filter((m) => compatible(plantSlot, m) && m.group === 'pp');
  let best: Build | null = null,
    bestRange = -1,
    bestCost = Infinity;
  for (const fsd of drives)
    for (const plant of plants) {
      const candidate = {
        ...build,
        modules: {
          ...build.modules,
          [fsdSlot.id]: { moduleId: fsd.id, enabled: true, priority: 1 },
          [plantSlot.id]: { moduleId: plant.id, enabled: true, priority: 1 },
        },
      };
      const stats = evaluate(candidate);
      if (
        stats.errors.length ||
        stats.range == null ||
        stats.power > stats.availablePower ||
        stats.cost > maxCost ||
        stats.cargoCapacity < minCargo
      )
        continue;
      if (stats.range > bestRange || (stats.range === bestRange && stats.cost < bestCost)) {
        best = candidate;
        bestRange = stats.range;
        bestCost = stats.cost;
      }
    }
  return best;
}
export function proposalDraft(value: unknown): Build {
  if (!value || typeof value !== 'object')
    throw new LocalizedError('commander:buildPlanner.error.invalidProposal');
  // WHY: the assistant's proposal is read in its expected shape and every field is checked just below.
  const p = value as {
    ship: string;
    role: string;
    name: string;
    status: string;
    requires_review: boolean;
  };
  if (
    p.status !== 'PROPOSAL_ONLY' ||
    p.requires_review !== true ||
    !catalog.ships[p.ship] ||
    ![
      'Combat',
      'Exploration',
      'Trading',
      'Laser mining',
      'Core mining',
      'Material farming',
      'AX combat',
      'General-purpose',
    ].includes(p.role) ||
    typeof p.name !== 'string' ||
    !p.name.trim() ||
    p.name.length > 200
  )
    throw new LocalizedError('commander:buildPlanner.error.unsupportedProposal');
  const build = preset(newBuild(p.ship), p.role);
  build.name = p.name;
  return build;
}
export function preset(build: Build, role: string): Build {
  const modules: Build['modules'] = {};
  const result = { ...build, modules };
  for (const slot of slotsFor(build.ship)) {
    let group = slot.group;
    if (slot.category === 'internal')
      group = slot.eligible?.pas
        ? 'pas'
        : slot.eligible?.crl
          ? 'crl'
          : slot.eligible
            ? 'hr'
            : role === 'Exploration' && slot.id === 'internal:0'
              ? 'fs'
              : ['Combat', 'AX combat'].includes(role) && slot.id === 'internal:0'
                ? 'sg'
                : 'cr';
    if (slot.category === 'hardpoints')
      group =
        slot.size === 0
          ? 'hs'
          : role === 'Laser mining'
            ? 'ml'
            : role === 'Core mining'
              ? 'abl'
              : role === 'AX combat'
                ? 'axmce'
                : 'mc';
    const matches = catalog.modules.filter((m) => compatible(slot, m) && m.group === group);
    const preferredRating = role === 'Exploration' && group !== 'fsd' ? 'D' : 'A';
    const best = matches.sort(
      (a, b) =>
        b.class - a.class ||
        Number(b.rating === preferredRating) - Number(a.rating === preferredRating) ||
        Number(a.cost ?? 0) - Number(b.cost ?? 0) ||
        a.id.localeCompare(b.id),
    )[0];
    if (best)
      result.modules[slot.id] = {
        moduleId: best.id,
        enabled: true,
        priority: slot.category === 'standard' ? 1 : 2,
      };
  }
  result.fuel = evaluate({ ...result, fuel: 0, cargo: 0 }).fuelCapacity;
  result.cargo = 0;
  return result;
}
