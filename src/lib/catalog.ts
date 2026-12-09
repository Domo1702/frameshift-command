import type { SourceRow } from './source-row';
import {
  englishText,
  type CatalogueKey,
  type CatalogueText,
  type CatalogueValues,
} from './localized-text';
import eddi from '../localization/terminology/eddi.json';
import raw from '../../data/catalog.json';
import outfittingText from '../../data/outfitting.csv?raw';
import shipyardText from '../../data/shipyard.csv?raw';
/**
 * A fittable module from the bundled catalogue. Modules carry many optional stats besides these (damage, range,
 * optimal mass…), read by name; their values must be checked where they are read.
 */
export type Module = {
  [stat: string]: unknown;
  id: string;
  symbol: string;
  name: string;
  category: 'standard' | 'internal' | 'hardpoints';
  group: string;
  class: number;
  rating: string;
  mass?: number;
  cost?: number;
  power?: number;
  pgen?: number;
  cargo?: number;
  fuel?: number;
  // Stats some modules have, always numbers in the bundled catalogue.
  activepower?: number;
  ammo?: number;
  ammocost?: number;
  angle?: number;
  bays?: number;
  bins?: number;
  boot?: number;
  boottime?: number;
  breachdmg?: number;
  breachmax?: number;
  breachmin?: number;
  brokenregen?: number;
  burst?: number;
  burstrof?: number;
  causres?: number;
  charge?: number;
  chargetime?: number;
  chargeup?: number;
  clip?: number;
  cooldown?: number;
  damage?: number;
  distdraw?: number;
  drain?: number;
  duration?: number;
  eddbID?: number;
  eff?: number;
  engcap?: number;
  engrate?: number;
  eps?: number;
  explres?: number;
  facinglimit?: number;
  falloff?: number;
  fightercost?: number;
  fireint?: number;
  fuelmul?: number;
  fuelpower?: number;
  hacktime?: number;
  hps?: number;
  hullreinforcement?: number;
  integrity?: number;
  jitter?: number;
  jumpboost?: number;
  kinres?: number;
  maxangle?: number;
  maxfuel?: number;
  maximum?: number;
  maxmass?: number;
  maxmul?: number;
  maxmulacceleration?: number;
  maxmulrotation?: number;
  maxmulspeed?: number;
  minmass?: number;
  minmul?: number;
  minmulacceleration?: number;
  minmulrotation?: number;
  minmulspeed?: number;
  optmass?: number;
  optmul?: number;
  optmulacceleration?: number;
  optmulrotation?: number;
  optmulspeed?: number;
  passengers?: number;
  passive?: number;
  piercing?: number;
  proberadius?: number;
  protection?: number;
  range?: number;
  ranget?: number;
  rate?: number;
  rebuildsperbay?: number;
  regen?: number;
  reload?: number;
  repair?: number;
  roundspershot?: number;
  scanrange?: number;
  scantime?: number;
  shieldaddition?: number;
  shieldboost?: number;
  shieldreinforcement?: number;
  shotspeed?: number;
  spinup?: number;
  syscap?: number;
  sysrate?: number;
  thermload?: number;
  thermres?: number;
  time?: number;
  wepcap?: number;
  weprate?: number;
  /** Damage share by type (T thermal, K kinetic, X explosive, A absolute, E anti-xeno), for weapons. */
  damagedist?: Record<string, number>;
  // Text facts some modules have.
  grp?: string;
  info?: string;
  missile?: string;
  powerplay?: string;
  pp?: string;
  rechargerating?: string;
  restrictedToSlot?: string;
  restriction?: string;
  ship?: string;
  special?: string;
  type?: string;
  ukDiscript?: string;
  ukName?: string;
  upstreamId?: string;
  experimental?: boolean;
  /** The game's numeric module id; missing for a few catalogue-only entries. */
  edID?: number | null;
  mount?: string;
  /** Set on modules that come already engineered (rewards); they cannot be re-engineered here. */
  preEngineered?: {
    reengineerable: boolean;
    gradeChangeable: boolean;
    blueprints: string[];
    grade: number;
    canApplyExperimental: boolean;
    description?: string;
  };
};
/** A hull's armour option, with its resistances and hull boost (fractions). */
export type Bulkhead = {
  id: string;
  edID: number;
  eddbID?: number;
  grp: string;
  name: string;
  cost: number;
  mass: number;
  causres: number;
  explres: number;
  kinres: number;
  thermres: number;
  axres?: number;
  hullboost: number;
  /** The journal symbol, where it differs from the hull's usual pattern. */
  symbol?: string;
};
/** An experimental effect: its name and the materials it costs. */
export type Special = {
  id: number;
  edname: string;
  name: string;
  description?: string;
  uuid: string;
  components?: Record<string, number>;
};
/** How a modifier is shown and applied. */
export type Modification = {
  id: number;
  name: string;
  type: string;
  method: string;
  higherbetter?: boolean;
  hidden?: boolean;
  aggregated?: boolean;
};
export type ShipCatalog = {
  properties: {
    name: string;
    hullMass: number;
    hullCost: number;
    reserveFuelCapacity: number;
    [key: string]: number | string;
  };
  slots: {
    standard: number[];
    internal: (
      | number
      | {
          class: number;
          name: string;
          eligible: Record<string, number>;
          journalSlot?: string;
          restriction?: string;
        }
    )[];
    hardpoints: (number | { class: number; name: string; eligible: Record<string, number> })[];
    hardpointAllowances?: Record<string, string[]>;
  };
  bulkheads: Bulkhead[];
  /** The stock fit: module ids (or 0 for empty) per slot. */
  defaults: {
    standard: string[];
    hardpoints: (number | string)[];
    internal: (number | string)[];
  };
};
export type Material = {
  symbol: string;
  name: string;
  grade: number;
  category: string;
  family: string;
  capacity: number | null;
};
/** One grade of a blueprint: the materials it costs and the modifier ranges it gives (minimum, maximum). */
export type BlueprintGrade = {
  components: Record<string, number>;
  features: Record<string, number[]>;
  uuid: string;
};
export type Blueprint = {
  id: number;
  fdname: string;
  name: string;
  modulename: string[];
  grades: Record<string, BlueprintGrade>;
};
/** What a module group can be engineered with: blueprints (with the engineers offering each grade) and experimental
 * effects. `specials_S` and `specials_D` hold the experimentals for a module's variants. */
export type EngineeringModule = {
  blueprints: Record<string, { grades: Record<string, { engineers: string[] }> }>;
  modifications: string[];
  specials?: string[];
  specials_S?: string[];
  specials_D?: string[];
};
// WHY: the JSON import's inferred type widens unions (such as `category`) to string and mixes the per-module stat
// fields, so it is read as the catalogue type. The file is bundled; catalog.test.ts checks its modules and engineering
// blueprints against that type.
export const catalog = raw as unknown as {
  version: string;
  retrieved: string;
  source: string;
  ships: Record<string, ShipCatalog>;
  modules: Module[];
  materials: Material[];
  blueprints: Record<string, Blueprint>;
  engineeringModules: Record<string, EngineeringModule>;
  specials: Record<string, Special>;
  modifications: Record<string, Modification>;
};
export const moduleById = new Map(catalog.modules.map((m) => [m.id, m]));
export const moduleBySymbol = new Map(
  catalog.modules.filter((m) => !m.preEngineered).map((m) => [m.symbol.toLowerCase(), m]),
);
export const materialBySymbol = new Map(catalog.materials.map((m) => [m.symbol, m]));
export const materialTerminologyRows = raw.materials;
export const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
export const materialByName = new Map(catalog.materials.map((m) => [normalize(m.name), m]));
// FDevIDs includes journal aliases and armour that the bounded fitting catalog does not.
const csvRows = (text: string) =>
  text
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) =>
      [...line.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)].map((m) =>
        m[1].replace(/^"|"$/g, '').replaceAll('""', '"'),
      ),
    );
export const journalSymbol = (value: unknown) =>
  typeof value === 'string'
    ? value
        .trim()
        .replace(/^\$/, '')
        .replace(/;$/, '')
        .replace(/_name$/i, '')
        .toLowerCase()
    : '';
const componentNames = new Map<string, string[]>();
const outfittingRows = csvRows(outfittingText);
for (const row of outfittingRows) {
  const key = row[1].toLowerCase();
  const previous = componentNames.get(key);
  // Reward variants can share a journal symbol with regular modules. A symbol alone
  // does not establish that variant; localized game names can still identify it.
  if (!previous || (previous[2] === 'mercgear' && row[2] !== 'mercgear'))
    componentNames.set(key, row);
}
// EDDI names a module by its kind, which every size and class shares: a size the game data lacks takes a sibling's.
const sizeAndClass = /_size\d+_class\d+$/;
const moduleKinds = new Map<string, string>();
for (const [id, symbol, category] of outfittingRows) {
  const kind = symbol.toLowerCase().replace(sizeAndClass, '');
  if (kind !== symbol.toLowerCase() && category !== 'mercgear' && !moduleKinds.has(kind))
    moduleKinds.set(kind, id);
}
const shipyardRows = csvRows(shipyardText);
export const shipTerminologyRows = shipyardRows.map(([id, symbol, name]) => ({ id, symbol, name }));
export const moduleTerminologyRows = outfittingRows.map(([id, symbol, , name]) => ({
  id,
  symbol,
  name,
}));
const shipNames = new Map(shipyardRows.map((r) => [journalSymbol(r[1]), r[2]]));
// FDevIDs journal identifiers differ from Coriolis hull keys. Resolve only exact
// identities/names; keep unknown ships unsupported rather than guessing a hull.
const hullsByName = new Map(
  Object.entries(catalog.ships).map(([key, hull]) => [normalize(hull.properties.name), key]),
);
// Coriolis calls this hull "Type-7 Transport", FDevIDs "Type-7 Transporter".
const shipKeyOverrides: Record<string, string> = { type7: 'type_7_transport' };
const shipKeys = new Map<string, string>();
const journalShips = new Map<string, string>();
for (const [, symbol, name] of shipyardRows) {
  const journal = journalSymbol(symbol);
  const key = Object.hasOwn(catalog.ships, journal)
    ? journal
    : (shipKeyOverrides[journal] ?? hullsByName.get(normalize(name)));
  if (key && catalog.ships[key]) {
    shipKeys.set(journal, key);
    journalShips.set(key, journal);
  }
}
export function shipCatalogKey(value: unknown): string | null {
  const key = journalSymbol(value);
  return Object.hasOwn(catalog.ships, key) ? key : (shipKeys.get(key) ?? null);
}
export function shipJournalSymbol(value: unknown): string {
  const key = shipCatalogKey(value);
  return (key && journalShips.get(key)) || journalSymbol(value);
}
const outfittingIds = new Map(outfittingRows.map((r) => [Number(r[0]), r]));
export function hasOutfittingIdentity(module: Module): boolean {
  const reference = module.edID == null ? undefined : outfittingIds.get(module.edID);
  return (
    !module.preEngineered &&
    !!reference &&
    reference[2] !== 'mercgear' &&
    reference[1].toLowerCase() === module.symbol.toLowerCase()
  );
}
const armourNames: Record<string, string> = {
  grade1: 'Lightweight Alloy',
  grade1_default: 'Lightweight Alloy',
  grade2: 'Reinforced Alloy',
  grade3: 'Military Grade Composite',
  mirrored: 'Mirrored Surface Composite',
  reactive: 'Reactive Surface Composite',
};
const armourPattern = /_armou?r_(grade[123]|grade1_default|mirrored|reactive)$/;
const hullArmour = (key: string) => {
  const hull = shipCatalogKey(key.replace(armourPattern, ''));
  return hull
    ? catalog.ships[hull].bulkheads.find((b) => journalSymbol(b.symbol) === key)
    : undefined;
};
/**
 * An identifier the game or a backend sent (`UnknownFutureHull`, `Weapon_LongRange`) spelled out as words, for the
 * open-ended sets no catalogue lists: `Unknown future hull`. Text that already reads as words is kept as it is.
 */
export function spelledOut(value: string): string {
  const text = value
    .trim()
    .replace(/^\$/, '')
    .replace(/;$/, '')
    .replace(/_name$/i, '')
    .replace(/^(?:int|hpt)_/i, '');
  if (!/_|[a-z][A-Z]/.test(text)) return text;
  const words = text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
/** A name the journal sent, as against a symbol: no localisation syntax, module prefix or snake_case token. */
const isReadable = (value: unknown): value is string =>
  typeof value === 'string' &&
  !!value.trim() &&
  !/^\$|;$|_name$/i.test(value.trim()) &&
  !/^(?:int|hpt)_|_armou?r_/i.test(value.trim()) &&
  !/^[a-z0-9]+(?:_[a-z0-9]+)+$/i.test(value.trim());
/**
 * Words for a component the outfitting data does not list, with terms the screen translates into them. `terms` names
 * catalogue words to put in `values` first, such as a weapon colour's colour.
 */
export type ComponentWords = CatalogueText & {
  readonly terms?: Readonly<Record<string, CatalogueKey>>;
};
/** {@link ComponentWords} as text, each term translated by `translate` first. */
export function componentWordsText(
  words: ComponentWords,
  translate: (text: CatalogueText) => string,
): string {
  const values: CatalogueValues = { ...words.values };
  for (const [name, key] of Object.entries(words.terms ?? {})) values[name] = translate({ key });
  return translate({ key: words.key, values });
}
const cosmeticColours = {
  red: 'commander:shipTerms.colour.red',
  orange: 'commander:shipTerms.colour.orange',
  yellow: 'commander:shipTerms.colour.yellow',
  green: 'commander:shipTerms.colour.green',
  cyan: 'commander:shipTerms.colour.cyan',
  blue: 'commander:shipTerms.colour.blue',
  purple: 'commander:shipTerms.colour.purple',
  pink: 'commander:shipTerms.colour.pink',
  white: 'commander:shipTerms.colour.white',
  black: 'commander:shipTerms.colour.black',
} as const satisfies Record<string, CatalogueKey>;
const shipKitParts = {
  spoiler: 'commander:shipTerms.cosmetic.shipKitSpoiler',
  wings: 'commander:shipTerms.cosmetic.shipKitWings',
  tail: 'commander:shipTerms.cosmetic.shipKitTail',
  bumper: 'commander:shipTerms.cosmetic.shipKitBumper',
} as const satisfies Record<string, CatalogueKey>;
/** A colour customisation (`weaponcustomisation_red`): the kind, with its colour where it is one FrameShift knows. */
function colourWords(colour: string, plain: CatalogueKey, named: CatalogueKey): ComponentWords {
  return Object.hasOwn(cosmeticColours, colour)
    ? { key: named, terms: { colour: cosmeticColours[colour as keyof typeof cosmeticColours] } }
    : { key: plain };
}
/** Cosmetics and other journal items the fitting data leaves out, by their symbol's family. */
function cosmeticWords(key: string): ComponentWords | undefined {
  if (key.startsWith('paintjob_')) return { key: 'commander:shipTerms.cosmetic.paintJob' };
  if (key.startsWith('decal_')) return { key: 'commander:shipTerms.cosmetic.decal' };
  if (key.startsWith('nameplate_shipid')) return { key: 'commander:shipTerms.cosmetic.idPlate' };
  if (key.startsWith('nameplate_')) return { key: 'commander:shipTerms.cosmetic.nameplate' };
  if (key.startsWith('bobble_')) return { key: 'commander:shipTerms.cosmetic.bobblehead' };
  if (/^string_?lights?/.test(key)) return { key: 'commander:shipTerms.cosmetic.stringLights' };
  const weapon = key.match(/^weaponcustomisation_([a-z]+)/);
  if (weapon)
    return colourWords(
      weapon[1],
      'commander:shipTerms.cosmetic.weaponColour',
      'commander:shipTerms.cosmetic.weaponColourNamed',
    );
  const engine = key.match(/^enginecustomisation_([a-z]+)/);
  if (engine)
    return colourWords(
      engine[1],
      'commander:shipTerms.cosmetic.engineColour',
      'commander:shipTerms.cosmetic.engineColourNamed',
    );
  const voice = key.match(/^voicepack_([a-z]+)$/);
  if (voice)
    // A voice pack is named after its COVAS voice, a name the game shows as it is.
    return {
      key: 'commander:shipTerms.cosmetic.voicePackNamed',
      values: { name: voice[1].charAt(0).toUpperCase() + voice[1].slice(1) },
    };
  if (key.startsWith('voicepack_')) return { key: 'commander:shipTerms.cosmetic.voicePack' };
  if (/_shipkit/.test(key)) {
    const part = key.match(/_(spoiler|wings|tail|bumper)\d*$/)?.[1];
    return {
      key: part
        ? shipKitParts[part as keyof typeof shipKitParts]
        : 'commander:shipTerms.cosmetic.shipKit',
    };
  }
  return undefined;
}
/** EDDI's module kinds, by the symbols it lists, for the journal items FDevIDs' outfitting data leaves out. */
const eddiModules: {
  readonly entries: Readonly<Record<string, { readonly english: string }>>;
  readonly symbols: Readonly<Record<string, string>>;
} = eddi.categories.module;
/** The EDDI module kind of a symbol the outfitting data does not list: cockpits, fighter armour, the cargo hatch. */
export function extraModuleKind(value: unknown): string | undefined {
  const key = journalSymbol(value);
  if (!key || componentNames.has(key) || moduleBySymbol.has(key)) return undefined;
  const kind =
    eddiModules.symbols[key] ??
    (key.endsWith('_cockpit') ? eddiModules.symbols.cockpit : undefined) ??
    (/_fighter_armour_/.test(key) ? 'FighterArmour' : undefined);
  return kind && Object.hasOwn(eddiModules.entries, kind) ? kind : undefined;
}
/**
 * Words for a component no catalogue names: a cosmetic by its kind (`Paint job`, `Weapon colour: red`), else a module
 * by the part of the ship it fits. Undefined for a component a catalogue names.
 */
export function componentWords(value?: string | SourceRow | null): ComponentWords | undefined {
  const record: SourceRow = typeof value === 'object' && value ? value : {};
  const symbols = [
    typeof value === 'string' ? value : undefined,
    record.Item,
    record.Name,
    record.symbol,
  ]
    .map(journalSymbol)
    .filter(Boolean);
  for (const key of symbols) {
    if (componentNames.has(key) || moduleBySymbol.has(key) || armourPattern.test(key))
      return undefined;
    if (extraModuleKind(key)) return undefined;
    const cosmetic = cosmeticWords(key);
    if (cosmetic) return cosmetic;
  }
  const key = symbols[0];
  if (!key) return undefined;
  if (key.startsWith('hpt_')) return { key: 'commander:shipTerms.module.hardpoint' };
  if (key.startsWith('int_')) return { key: 'commander:shipTerms.module.internal' };
  return { key: 'commander:shipTerms.module.unknown' };
}
export function componentName(value?: string | SourceRow | null): string {
  const record: SourceRow = typeof value === 'object' && value ? value : {};
  const localized = [
    record.Item_Localised,
    record.Name_Localised,
    record.LocalisedName,
    record.display_name,
  ].find(isReadable);
  const symbols = [
    typeof value === 'string' ? value : undefined,
    record.Item,
    record.Name,
    record.symbol,
  ];
  let designation = '';
  for (const symbol of symbols) {
    const key = journalSymbol(symbol);
    if (armourPattern.test(key)) break;
    const reference = componentNames.get(key);
    const module = moduleBySymbol.get(key);
    const size = reference?.[7]?.trim() ? Number(reference[7]) : module?.class;
    const rating = reference?.[8] || module?.rating;
    if (
      size != null &&
      Number.isSafeInteger(size) &&
      size >= 0 &&
      rating &&
      /^[a-i]$/i.test(rating)
    ) {
      designation = `${size}${rating.toUpperCase()}`;
      break;
    }
  }
  if (localized) {
    const name = localized.trim();
    return designation ? `${designation} ${name.replace(/^\d+\s*[a-i]\s+/i, '')}` : name;
  }
  for (const symbol of symbols) {
    const key = journalSymbol(symbol);
    if (!key) continue;
    const bulkhead = hullArmour(key);
    if (bulkhead) return bulkhead.name;
    const reference = componentNames.get(key);
    if (reference) {
      const [, , , name, mount, , , size, rating] = reference;
      return key.includes('_armour_')
        ? name
        : `${size}${rating} ${name}${mount ? ` (${mount})` : ''}`.trim();
    }
    const armour = key.match(armourPattern)?.[1];
    if (armour) return armourNames[armour];
    const module =
      moduleBySymbol.get(key) ?? catalog.modules.find((m) => m.symbol.toLowerCase() === key);
    if (module) return `${module.class}${module.rating} ${module.name}`;
  }
  for (const symbol of symbols) {
    const kind = extraModuleKind(symbol);
    if (kind) return eddiModules.entries[kind].english;
  }
  if (isReadable(record.name)) return record.name.trim();
  return componentWordsText(
    componentWords(value) ?? { key: 'commander:shipTerms.module.unknown' },
    englishText,
  );
}
/**
 * The pieces of a module's label a translated name is put between: the module term to name it by, its size and class
 * (`5A`), and its mount as FDevIDs spells it (`Gimballed`). A symbol a reward variant shares with a regular module
 * names the regular one, as {@link componentName} does. Undefined for a symbol no catalogue knows.
 */
export function componentParts(
  value?: string | SourceRow | null,
): { termId: string; designation: string; mount?: string } | undefined {
  const record: SourceRow = typeof value === 'object' && value ? value : {};
  for (const symbol of [
    typeof value === 'string' ? value : undefined,
    record.Item,
    record.Name,
    record.symbol,
  ]) {
    const key = journalSymbol(symbol);
    if (!key) continue;
    if (armourPattern.test(key)) return { termId: key, designation: '' };
    const reference = componentNames.get(key);
    if (reference) {
      const [id, , , , mount, , , size, rating] = reference;
      return {
        termId: id,
        designation: size?.trim() && rating ? `${size}${rating.toUpperCase()}` : '',
        mount: mount || undefined,
      };
    }
    const module = moduleBySymbol.get(key);
    if (module)
      return { termId: moduleTermId(key), designation: `${module.class}${module.rating}` };
  }
  return undefined;
}
/**
 * The module term a symbol names: the regular module where a reward variant shares its symbol, and a module of the
 * same kind where the game data lacks this size or class. Anything else is returned as it is.
 */
export function moduleTermId(id: string): string {
  const key = journalSymbol(id);
  return componentNames.get(key)?.[0] ?? moduleKinds.get(key.replace(sizeAndClass, '')) ?? id;
}
/** The module types {@link componentType} names itself rather than by a module, with their words in the catalogue. */
const ownModuleTypes = {
  'Armour / bulkheads': 'commander:moduleType.armour',
  'Frame shift drives (FSD)': 'commander:moduleType.frameShiftDrives',
  'Cargo racks': 'commander:moduleType.cargoRacks',
  'Unknown type': 'commander:moduleType.unknown',
} as const satisfies Record<string, CatalogueKey>;
/**
 * A stored or catalogue module's type, as the module-type filters group them. The type is also the filter's value, so
 * it stays English: a screen shows {@link componentTypeText}'s words for one of its own types, and a module's name
 * translated otherwise.
 */
export function componentType(value?: string | SourceRow | null): string {
  const record: SourceRow = typeof value === 'object' && value ? value : {};
  for (const symbol of [
    typeof value === 'string' ? value : undefined,
    record.Name,
    record.Item,
    record.symbol,
  ]) {
    const key = journalSymbol(symbol);
    if (!key) continue;
    if (armourPattern.test(key)) return 'Armour / bulkheads';
    const module = moduleBySymbol.get(key);
    const name = componentNames.get(key)?.[3] ?? module?.name;
    if (module?.group === 'fsd' || name?.startsWith('Frame Shift Drive'))
      return 'Frame shift drives (FSD)';
    if (['cr', 'crl'].includes(module?.group ?? '') || name?.includes('Cargo Rack'))
      return 'Cargo racks';
    if (name) return name;
  }
  return 'Unknown type';
}
/** The words for a {@link componentType} that is not a module's name; undefined for a module's name. */
export function componentTypeText(type: string): CatalogueText | undefined {
  return Object.hasOwn(ownModuleTypes, type)
    ? { key: ownModuleTypes[type as keyof typeof ownModuleTypes] }
    : undefined;
}
export function componentSize(value?: string | SourceRow | null): number | 'hull' | null {
  const record: SourceRow = typeof value === 'object' && value ? value : {};
  for (const symbol of [
    typeof value === 'string' ? value : undefined,
    record.Name,
    record.Item,
    record.symbol,
  ]) {
    const key = journalSymbol(symbol);
    if (!key) continue;
    // Armour grades are finishes, not interchangeable optional-internal sizes.
    if (armourPattern.test(key)) return 'hull';
    const reference = componentNames.get(key);
    const size = reference?.[7]?.trim()
      ? Number(reference[7])
      : (moduleBySymbol.get(key)?.class ?? NaN);
    if (Number.isSafeInteger(size) && size >= 0) return size;
  }
  return null;
}
/** SRVs and ship-launched fighters, which the shipyard data does not list, by the names the game shows. */
const vehicleNames: Readonly<Record<string, string>> = {
  testbuggy: 'SRV Scarab',
  combat_multicrew_srv_01: 'SRV Scorpion',
  independent_fighter: 'Taipan',
  empire_fighter: 'GU-97',
  federation_fighter: 'F63 Condor',
  gdn_hybrid_fighter_v1: 'XG7 Trident',
  gdn_hybrid_fighter_v2: 'XG8 Javelin',
  gdn_hybrid_fighter_v3: 'XG9 Lance',
};
export const shipName = (symbol?: string) => {
  const key = journalSymbol(symbol);
  const hull = shipCatalogKey(symbol);
  // `key` is empty unless `symbol` is text.
  return key && symbol
    ? ((hull && catalog.ships[hull].properties.name) ??
        shipNames.get(key) ??
        vehicleNames[key] ??
        spelledOut(symbol))
    : 'Unknown ship';
};
/** The core slots' words in the catalogue, by the journal's slot name. */
const coreJournalSlots = {
  armour: 'commander:shipSlot.core.armour',
  powerplant: 'commander:shipSlot.core.powerPlant',
  mainengines: 'commander:shipSlot.core.thrusters',
  frameshiftdrive: 'commander:shipSlot.core.frameShiftDrive',
  lifesupport: 'commander:shipSlot.core.lifeSupport',
  powerdistributor: 'commander:shipSlot.core.powerDistributor',
  radar: 'commander:shipSlot.core.sensors',
  fueltank: 'commander:shipSlot.core.fuelTank',
  cargohatch: 'commander:shipSlot.core.cargoHatch',
} as const satisfies Record<string, CatalogueKey>;
const sizedHardpoints = {
  small: 'commander:shipSlot.sizedHardpoint.small',
  medium: 'commander:shipSlot.sizedHardpoint.medium',
  large: 'commander:shipSlot.sizedHardpoint.large',
  huge: 'commander:shipSlot.sizedHardpoint.huge',
} as const satisfies Record<string, CatalogueKey>;
/** A journal slot (`Slot03_Size6`, `TinyHardpoint2`) named for the screen to translate. */
export function journalSlotText(value: unknown): CatalogueText {
  if (typeof value !== 'string' || !value.trim()) return { key: 'commander:shipSlot.unknown' };
  const key = journalSymbol(value);
  if (Object.hasOwn(coreJournalSlots, key))
    return { key: coreJournalSlots[key as keyof typeof coreJournalSlots] };
  const optional = key.match(/^slot(\d+)_size(\d+)$/);
  if (optional)
    return {
      key: 'commander:shipSlot.optionalInternalClass',
      values: { number: Number(optional[1]), size: optional[2] },
    };
  const hardpoint = key.match(/^(tiny|small|medium|large|huge)hardpoint(\d+)$/);
  if (hardpoint)
    return hardpoint[1] === 'tiny'
      ? { key: 'commander:shipSlot.utilityMount', values: { number: hardpoint[2] } }
      : {
          key: sizedHardpoints[hardpoint[1] as keyof typeof sizedHardpoints],
          values: { number: hardpoint[2] },
        };
  const military = key.match(/^military(\d+)$/);
  return military
    ? { key: 'commander:shipSlot.militaryInternal', values: { number: Number(military[1]) } }
    : (otherJournalSlot(key) ?? {
        key: 'commander:shipSlot.other',
        values: { name: spelledOut(value) },
      });
}
/** The slots besides core, optional and hardpoint ones: cosmetics and the fixed scanners. */
const fixedJournalSlots = {
  paintjob: 'commander:shipTerms.slot.paintJob',
  weaponcolour: 'commander:shipTerms.slot.weaponColour',
  enginecolour: 'commander:shipTerms.slot.engineColour',
  vesselvoice: 'commander:shipTerms.slot.voicePack',
  stringlights: 'commander:shipTerms.slot.stringLights',
  shipkitspoiler: 'commander:shipTerms.slot.shipKitSpoiler',
  shipkitwings: 'commander:shipTerms.slot.shipKitWings',
  shipkittail: 'commander:shipTerms.slot.shipKitTail',
  shipkitbumper: 'commander:shipTerms.slot.shipKitBumper',
  datalinkscanner: 'commander:shipTerms.slot.dataLinkScanner',
  codexscanner: 'commander:shipTerms.slot.compositionScanner',
  discoveryscanner: 'commander:shipTerms.slot.discoveryScanner',
  planetaryapproachsuite: 'commander:shipTerms.slot.planetaryApproachSuite',
  shipcockpit: 'commander:shipTerms.slot.cockpit',
  colonisationsuite: 'commander:shipTerms.slot.colonisationSuite',
} as const satisfies Record<string, CatalogueKey>;
function otherJournalSlot(key: string): CatalogueText | undefined {
  if (Object.hasOwn(fixedJournalSlots, key))
    return { key: fixedJournalSlots[key as keyof typeof fixedJournalSlots] };
  const numbered = key.match(/^(decal|shipname|shipid|bobble)(\d+)$/);
  if (!numbered) return undefined;
  const number = Number(numbered[2]);
  // Nameplates count from 0 in the journal, decals and bobbleheads from 1.
  const shown = numbered[1] === 'shipname' || numbered[1] === 'shipid' ? number + 1 : number;
  const slot = {
    decal: 'commander:shipTerms.slot.decal',
    shipname: 'commander:shipTerms.slot.nameplate',
    shipid: 'commander:shipTerms.slot.idPlate',
    bobble: 'commander:shipTerms.slot.bobblehead',
  } as const satisfies Record<string, CatalogueKey>;
  return { key: slot[numbered[1] as keyof typeof slot], values: { number: shown } };
}
/** A journal slot's English name: `Optional internal 3 (class 6)`. */
export const journalSlotName = (value: unknown): string => englishText(journalSlotText(value));
export const engineeringName = (value: unknown) => {
  const name = typeof value === 'string' ? value : '';
  const blueprint = Object.entries(catalog.blueprints).find(
    ([id]) => journalSymbol(id) === journalSymbol(name),
  )?.[1];
  return blueprint?.name ?? (spelledOut(name) || 'Unknown engineering');
};
