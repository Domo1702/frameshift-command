import commodityRows from '../../../data/commodities.json';
import rareRows from '../../../data/rare-commodities.json';
import miningRows from '../../../data/mining.json';
import bio from '../../../data/exobiology-reference.json';
import biologyRules from '../../../data/exobiology-rules.json';
import powers from '../../../data/powerplay-reference.json';
import {
  catalog,
  componentName,
  journalSymbol,
  materialTerminologyRows,
  moduleTerminologyRows,
  shipJournalSymbol,
  shipName,
  shipTerminologyRows,
} from '../../lib/catalog';
import { engineerKey, engineerReferences } from '../../lib/engineers';
import { englishLocale, type LocaleId } from '../locale-registry';
import { gameTermCategories, identity, type GameTermCategory } from './identity';
import eddi from './eddi.json';
import { starClassNames } from './star-classes';

export const terminologyVersion = eddi.version;
export const terminologySourceRevision = eddi.revision;

export type TermResourceName = {
  readonly text: string;
  readonly status: 'community' | 'official' | 'reviewed' | 'unverified';
  readonly source: string;
  readonly aliases?: readonly string[];
};
export type GameTerm = {
  readonly id: string;
  readonly english: string;
  readonly source: string;
  readonly aliases?: readonly string[];
  readonly deprecatedAliases?: readonly string[];
  readonly names?: Readonly<Partial<Record<LocaleId, TermResourceName>>>;
};

const categories = Object.fromEntries(
  gameTermCategories.map((category): [GameTermCategory, GameTerm[]] => [category, []]),
) as Record<GameTermCategory, GameTerm[]>;
const named = (id: string, english: string, source: string, aliases?: readonly string[]) => ({
  id,
  english,
  source,
  aliases: aliases && [...new Set(aliases.filter((alias) => alias && alias !== id))],
});

const shipKeys = new Map(Object.keys(catalog.ships).map((id) => [shipJournalSymbol(id), id]));
for (const { id, symbol, name } of shipTerminologyRows) {
  const key = shipKeys.get(journalSymbol(symbol));
  const catalogName = key ? shipName(key) : name;
  categories.ship.push(
    named(id, catalogName, 'fdev-shipyard', [symbol, ...(key ? [key, name] : [])]),
  );
}
const moduleSymbols = new Map<string, string>();
const fittingModules = new Map(
  catalog.modules
    .filter((row) => row.edID && !row.preEngineered)
    .map((row) => [String(row.edID), row]),
);
for (const { id, symbol, name } of moduleTerminologyRows) {
  moduleSymbols.set(id, symbol.toLowerCase());
  const fitting = fittingModules.get(id);
  categories.module.push(
    named(id, name, 'fdev-outfitting', [
      symbol,
      ...(fitting ? [fitting.id, componentName(fitting)] : []),
    ]),
  );
}
for (const { properties } of Object.values(catalog.ships)) {
  const { manufacturer } = properties;
  if (
    typeof manufacturer === 'string' &&
    !categories.manufacturer.some((term) => term.id === manufacturer)
  ) {
    categories.manufacturer.push(named(manufacturer, manufacturer, 'fitting'));
  }
}
for (const row of [...commodityRows, ...rareRows]) {
  categories.commodity.push(named(String(row.id), row.name, 'fdev-commodity', [row.symbol]));
}
const commodityNames = new Set(categories.commodity.map((row) => row.english.toLowerCase()));
for (const row of miningRows.commodities) {
  if (!commodityNames.has(row.name.toLowerCase())) {
    categories.miningResource.push(named(row.name, row.name, 'mining-reference'));
  }
}
categories.miningMethod.push(
  ...Object.entries({
    laser: 'Laser',
    core: 'Core',
    surface: 'Surface',
    subsurface: 'Subsurface',
    materials: 'Materials',
    generic: 'Generic',
  }).map(([id, name]) => named(id, name, 'mining-method')),
);
for (const row of materialTerminologyRows) {
  categories.material.push(named(row.id, row.name, 'fdev-material', [row.symbol]));
}
for (const row of engineerReferences) {
  categories.engineer.push(named(engineerKey(row.name), row.name, 'engineering-reference'));
}
for (const [id, row] of Object.entries(catalog.blueprints)) {
  categories.blueprint.push(named(id, row.name, 'fitting'));
}
for (const row of Object.values(catalog.specials)) {
  categories.experimental.push(named(row.edname, row.name, 'fitting'));
}
for (const row of bio.species) {
  categories.species.push(named(row.id, row.name, 'exobiology-reference'));
}
// Some journal genera have opaque names (for example "vents"). Only bind genus
// IDs whose display names were independently established by the reference notes.
for (const [id, name] of Object.entries({
  aleoids: 'Aleoida',
  bacterial: 'Bacterium',
  cactoid: 'Cactoida',
  clypeus: 'Clypeus',
  conchas: 'Concha',
  electricae: 'Electricae',
  fonticulus: 'Fonticulua',
  shrubs: 'Frutexa',
  fumerolas: 'Fumerola',
  fungoids: 'Fungoida',
  osseus: 'Osseus',
  recepta: 'Recepta',
  stratum: 'Stratum',
  tubus: 'Tubus',
  tussocks: 'Tussock',
})) {
  if (bio.genera.some((row) => row.id === id)) {
    categories.genus.push(named(id, name, 'exobiology-reference'));
  }
}
// The spectral letters read as the class the game shows; every other journal star type has a name of its own.
for (const id of ['O', 'B', 'A', 'F', 'G', 'K', 'M', 'L', 'T', 'Y']) {
  categories.starClass.push(named(id, id, 'journal-manual'));
}
for (const [id, star] of Object.entries(starClassNames)) {
  categories.starClass.push({
    ...named(id, star.english, 'journal-manual', star.spansh ? [star.spansh] : undefined),
    names: Object.fromEntries(
      Object.entries(star.names).map(([locale, text]) => [
        locale,
        { text, status: 'community', source: 'journal-manual' } satisfies TermResourceName,
      ]),
    ),
  });
}
for (const id of new Set(biologyRules.rules.flatMap((rule) => rule.volcanism ?? []))) {
  const label = id.replace(/_volcanism$/, '').replaceAll('_', ' ');
  categories.volcanism.push(named(id, label, 'exobiology-rules'));
}
for (const name of ['Biological', 'Geological', 'Human', 'Guardian', 'Thargoid']) {
  categories.signal.push(named(name, name, 'journal-manual', ['SAA_SignalType_' + name]));
}
for (const name of ['Thermal', 'Kinetic', 'Explosive', 'Absolute', 'Anti-xeno']) {
  categories.damage.push(named(name, name, 'fitting'));
}
for (const power of powers.powers) {
  categories.power.push(named(power.name, power.name, 'powerplay-reference'));
}

const importedAliases: Partial<Record<GameTermCategory, Record<string, readonly string[]>>> = {
  combatRank: {
    Harmless: ['0'],
    MostlyHarmless: ['1'],
    Novice: ['2'],
    Competent: ['3'],
    Expert: ['4'],
    Master: ['5'],
    Dangerous: ['6'],
    Deadly: ['7'],
    Elite: ['8'],
    EliteI: ['9', 'Elite I'],
    EliteII: ['10', 'Elite II'],
    EliteIII: ['11', 'Elite III'],
    EliteIV: ['12', 'Elite IV'],
    EliteV: ['13', 'Elite V'],
  },
  planetClass: {
    EarthLikeBody: ['Earthlike body'],
    GasGiantWithAmmoniaBasedLife: ['Gas giant with ammonia-based life'],
    GasGiantWithWaterBasedLife: ['Gas giant with water-based life'],
    HeliumRichGasGiant: ['Helium rich gas giant'],
    HighMetalContentBody: ['High metal content body'],
    MetalRichBody: ['Metal rich body'],
    RockyIceBody: ['Rocky ice body'],
  },
  security: { None: ['SYSTEM_SECURITY_none'] },
  ring: { MetalRich: ['Metal-rich'] },
};

const blueprintStandIns: Readonly<Record<string, string>> = {
  PowerDistributor_PriorityEngines: 'PowerDistributorPriorityEngine',
  PowerDistributor_PrioritySystems: 'PowerDistributorPrioritySystem',
  PowerDistributor_PriorityWeapons: 'PowerDistributorPriorityWeapon',
  Misc_ChaffCapacity: 'ChaffLauncherChaffCapacity',
  Misc_HeatSinkCapacity: 'HeatSinkLauncherHeatSinkCapacity',
  Misc_PointDefenseCapacity: 'PointDefencePointDefenceCapacity',
  MC_Overcharged: 'MulticannonOvercharged',
};

for (const category of gameTermCategories) {
  if (!Object.hasOwn(eddi.categories, category)) continue;
  const resource = eddi.categories[category as keyof typeof eddi.categories];
  const existing = new Map<string, number>();
  const ambiguous = new Set<string>();
  categories[category].forEach((term, index) => {
    for (const alias of [term.id, ...(term.aliases ?? [])]) {
      const key = identity(category, alias);
      if (existing.has(key) && existing.get(key) !== index) ambiguous.add(key);
      else existing.set(key, index);
    }
  });
  // EDDI names a module by its kind, shared by every size and class of it: each module takes its kind's names.
  if ('symbols' in resource) {
    const kinds: Record<string, { english: string; names: Record<string, string> }> =
      resource.entries;
    const symbols: Record<string, string> = resource.symbols;
    // A module EDDI's symbol list misses (the Auto Field-Maintenance Unit) takes the kind of the same English name.
    const byEnglish = new Map(Object.values(kinds).map((row) => [row.english.toLowerCase(), row]));
    categories[category] = categories[category].map((term) => {
      const symbol = moduleSymbols.get(term.id);
      const row =
        symbol === undefined
          ? undefined
          : (kinds[symbols[symbol]] ?? byEnglish.get(term.english.toLowerCase()));
      return row ? { ...term, names: resourceNames(row, resource.family) } : term;
    });
    continue;
  }
  // EDDI names a blueprint by its journal name without underscores (FSD_LongRange is FSDLongRange). Where FrameShift's
  // generic blueprint has only module-specific EDDI names, the one for its module stands in.
  if (category === 'blueprint') {
    const flat = (id: string) => id.toLowerCase().replace(/[^a-z0-9]/g, '');
    const rows = new Map(Object.entries(resource.entries).map(([id, row]) => [flat(id), row]));
    categories[category] = categories[category].map((term) => {
      const row = rows.get(flat(blueprintStandIns[term.id] ?? term.id));
      return row ? { ...term, names: resourceNames(row, resource.family) } : term;
    });
    continue;
  }
  for (const [id, row] of Object.entries(resource.entries)) {
    if (category === 'stationType' && id === 'Bernal') continue;
    const key = identity(category, id);
    if (ambiguous.has(key)) continue;
    const names = resourceNames(row, resource.family);
    const index = existing.get(key);
    if (category === 'commodity' || category === 'material') {
      if (index !== undefined)
        categories[category][index] = { ...categories[category][index], names };
    } else {
      categories[category].push({
        ...named(id, row.english, 'eddi:' + resource.family, importedAliases[category]?.[id]),
        names,
        ...(category === 'stationType' && id === 'Ocellus' && { deprecatedAliases: ['Bernal'] }),
      });
    }
  }
}

function resourceNames(row: { english: string; names: Record<string, string> }, family: string) {
  const names: Partial<Record<LocaleId, TermResourceName>> = {};
  for (const [locale, text] of Object.entries(row.names)) {
    if (!text) continue;
    names[locale as LocaleId] = {
      text,
      status: text === row.english ? 'unverified' : 'community',
      source: 'eddi:' + family,
    };
  }
  return names;
}

export function gameTerms(category: GameTermCategory): readonly GameTerm[] {
  return categories[category];
}

export function approvedName(term: GameTerm, locale: LocaleId) {
  if (locale === englishLocale) return undefined;
  const resource = term.names?.[locale];
  return resource?.status === 'unverified' ? undefined : resource;
}
