import raw from '../../data/catalog.json';
import outfittingText from '../../data/outfitting.csv?raw';
import shipyardText from '../../data/shipyard.csv?raw';
import type { JournalRecord } from './types';
export type Module = JournalRecord & {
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
  bulkheads: JournalRecord[];
  defaults: JournalRecord;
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
export const catalog = raw as unknown as {
  version: string;
  retrieved: string;
  source: string;
  ships: Record<string, ShipCatalog>;
  modules: Module[];
  materials: Material[];
  blueprints: Record<string, Blueprint>;
  engineeringModules: Record<string, EngineeringModule>;
  specials: JournalRecord;
  modifications: JournalRecord;
};
export const moduleById = new Map(catalog.modules.map((m) => [m.id, m]));
export const moduleBySymbol = new Map(
  catalog.modules.filter((m) => !m.preEngineered).map((m) => [m.symbol.toLowerCase(), m]),
);
export const materialBySymbol = new Map(catalog.materials.map((m) => [m.symbol, m]));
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
for (const row of csvRows(outfittingText)) {
  const key = row[1].toLowerCase();
  const previous = componentNames.get(key);
  // Reward variants can share a journal symbol with regular modules. A symbol alone
  // does not establish that variant; localized game names can still identify it.
  if (!previous || (previous[2] === 'mercgear' && row[2] !== 'mercgear'))
    componentNames.set(key, row);
}
const shipyardRows = csvRows(shipyardText);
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
const outfittingIds = new Map(csvRows(outfittingText).map((r) => [Number(r[0]), r]));
export function hasOutfittingIdentity(module: Module): boolean {
  const reference = outfittingIds.get(module.edID);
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
const readableIdentifier = (value: string) =>
  value
    .trim()
    .replace(/^\$/, '')
    .replace(/;$/, '')
    .replace(/_name$/i, '')
    .replace(/^(?:int|hpt)_/i, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
const isReadable = (value: unknown): value is string =>
  typeof value === 'string' &&
  !!value.trim() &&
  !/^\$|;$|_name$/i.test(value.trim()) &&
  !/^(?:int|hpt)_|_armou?r_/i.test(value.trim());
export function componentName(value?: string | JournalRecord | null): string {
  const record = typeof value === 'object' && value ? value : {};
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
  if (isReadable(record.name)) return record.name.trim();
  const fallback = symbols.find((s) => typeof s === 'string' && s.trim());
  return fallback ? readableIdentifier(fallback) : 'Unknown component';
}
export function componentType(value?: string | JournalRecord | null): string {
  const record = typeof value === 'object' && value ? value : {};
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
export function componentSize(value?: string | JournalRecord | null): number | 'hull' | null {
  const record = typeof value === 'object' && value ? value : {};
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
export const componentSizeLabel = (size: ReturnType<typeof componentSize>) =>
  size === 'hull'
    ? 'Hull-specific'
    : size == null
      ? 'Unknown size'
      : size === 0
        ? '0 (utility)'
        : String(size);
export const shipName = (symbol?: string) => {
  const key = journalSymbol(symbol);
  const hull = shipCatalogKey(symbol);
  return key
    ? ((hull && catalog.ships[hull].properties.name) ??
        shipNames.get(key) ??
        readableIdentifier(symbol!))
    : 'Unknown ship';
};
export function journalSlotName(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return 'Unknown slot';
  const core: Record<string, string> = {
    armour: 'Armour',
    powerplant: 'Power plant',
    mainengines: 'Thrusters',
    frameshiftdrive: 'Frame shift drive',
    lifesupport: 'Life support',
    powerdistributor: 'Power distributor',
    radar: 'Sensors',
    fueltank: 'Fuel tank',
    cargohatch: 'Cargo hatch',
  };
  const key = journalSymbol(value);
  if (core[key]) return core[key];
  const optional = key.match(/^slot(\d+)_size(\d+)$/);
  if (optional) return `Optional internal ${Number(optional[1])} (class ${optional[2]})`;
  const hardpoint = key.match(/^(tiny|small|medium|large|huge)hardpoint(\d+)$/);
  if (hardpoint)
    return hardpoint[1] === 'tiny'
      ? `Utility mount ${hardpoint[2]}`
      : `${readableIdentifier(hardpoint[1])} hardpoint ${hardpoint[2]}`;
  const military = key.match(/^military(\d+)$/);
  return military ? `Military internal ${Number(military[1])}` : readableIdentifier(value);
}
export const engineeringName = (value: unknown) => {
  const name = typeof value === 'string' ? value : '';
  const blueprint = Object.entries(catalog.blueprints).find(
    ([id]) => journalSymbol(id) === journalSymbol(name),
  )?.[1];
  return blueprint?.name ?? (readableIdentifier(name) || 'Unknown engineering');
};
