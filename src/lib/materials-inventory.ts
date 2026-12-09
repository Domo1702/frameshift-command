import { isOneOf } from './closed-sets';
import { record } from './source-row';
import { catalog, journalSymbol, materialByName, normalize, type Material } from './catalog';
import { evaluate, engineeringRequirements, type Build } from './builder';
import {
  goalCopy,
  personalRecipes,
  type EngineeringGoal,
  type PlannerValue,
} from './engineer-planner';
import type { Commander } from './types';
import type { CatalogueKey, CatalogueText } from './localized-text';
export const materialCategories = ['Raw', 'Manufactured', 'Encoded'] as const;
export type MaterialCategory = (typeof materialCategories)[number];
const categoryKeys = {
  Raw: 'engineering:materials.tab.raw',
  Manufactured: 'engineering:materials.tab.manufactured',
  Encoded: 'engineering:materials.tab.encoded',
} as const satisfies Record<MaterialCategory, CatalogueKey>;
/** A material category (the journal's `Raw`, `Manufactured`, `Encoded`) in words for the screen to translate. */
export function materialCategoryText(category: string | null | undefined): CatalogueText {
  return {
    key: isOneOf(materialCategories, category)
      ? categoryKeys[category]
      : 'engineering:materialTerms.category.unknown',
  };
}
export type InventoryMaterial = Omit<Material, 'grade'> & {
  /** Journal-only materials have no verified catalogue grade. */
  grade: number | null;
  owned: number | null;
  required: number;
  missing: number | null;
};
export type MaterialFilters = {
  query: string;
  grade: number | null;
  owned: boolean;
  missing: boolean;
  favorites: boolean;
  family: string;
  sort: 'trader' | 'alphabetical';
};
export const defaultMaterialFilters = (): MaterialFilters => ({
  query: '',
  grade: null,
  owned: false,
  missing: false,
  favorites: false,
  family: 'All',
  sort: 'trader',
});
/** Display grouping only: keep the catalogue's non-tradable family/capacity semantics. */
export function materialDisplayFamily(m: Pick<Material, 'family' | 'symbol'>) {
  if (!['None', '0'].includes(m.family)) return m.family;
  if (/^(guardian_|ancient)/i.test(m.symbol)) return 'Guardian';
  if (/^(tg_|unknown)/i.test(m.symbol)) return 'Thargoid';
  return 'Special';
}
export function parseMaterialView(raw: unknown) {
  const saved = record(raw) ?? {};
  const category: MaterialCategory = isOneOf(materialCategories, saved.category)
    ? saved.category
    : 'Raw';
  const f = record(saved.filter) ?? {};
  const filter = defaultMaterialFilters();
  if (typeof f.query === 'string') filter.query = f.query.slice(0, 200);
  if (
    typeof f.grade === 'number' &&
    Number.isInteger(f.grade) &&
    f.grade >= 1 &&
    f.grade <= (category === 'Raw' ? 4 : 5)
  )
    filter.grade = f.grade;
  for (const key of ['owned', 'missing', 'favorites'] as const) filter[key] = f[key] === true;
  if (
    typeof f.family === 'string' &&
    (f.family === 'All' ||
      f.family === 'None' ||
      f.family === 'Special' ||
      materialFamilies(category).includes(f.family))
  )
    filter.family = f.family;
  if (f.sort === 'alphabetical') filter.sort = 'alphabetical';
  return { category, filter };
}
const families: Record<MaterialCategory, string[]> = {
  Raw: ['1', '2', '3', '4', '5', '6', '7'],
  Manufactured: [
    'Chemical',
    'Thermic',
    'Heat',
    'Conductive',
    'Mechanical Components',
    'Capacitors',
    'Shielding',
    'Composite',
    'Crystals',
    'Alloys',
  ],
  Encoded: [
    'Emission Data',
    'Wake Scans',
    'Shield Data',
    'Encryption Files',
    'Data Archives',
    'Encoded Firmware',
  ],
};
export const familyName = (category: string, family: string) =>
  category === 'Raw'
    ? ({
        '1': 'Carbon',
        '2': 'Phosphorus',
        '3': 'Sulphur',
        '4': 'Iron',
        '5': 'Nickel',
        '6': 'Rhenium',
        '7': 'Lead',
      }[family] ?? family)
    : family === 'None' || family === '0'
      ? 'Special / non-tradable'
      : family;
/** What needs a material: a saved build by its name, or an engineering goal by its name as planner copy. */
export type MaterialDemandSource = { readonly build: string } | { readonly goal: PlannerValue };
export function materialDemand(builds: Build[], goals: EngineeringGoal[] = []) {
  const rows: { materialId: string; required: number; source: MaterialDemandSource }[] = [];
  const add = (cost: Record<string, number>, source: MaterialDemandSource) => {
    for (const [name, qty] of Object.entries(cost)) {
      const m = materialByName.get(normalize(name));
      if (m && qty > 0) rows.push({ materialId: m.symbol, required: qty, source });
    }
  };
  for (const build of builds) add(evaluate(build).requirements, { build: build.name });
  for (const goal of goals.filter(
    (g) => g.state === 'active' && !builds.some((b) => b.id === g.buildId),
  )) {
    const cost =
      goal.personalRecipe != null
        ? personalRecipes[goal.personalRecipe]?.components
        : goal.assignment
          ? engineeringRequirements(goal.assignment)
          : {};
    add(cost ?? {}, { goal: goalCopy(goal).name });
  }
  return rows;
}
export function materialInventory(
  c: Commander | undefined,
  builds: Build[],
  goals: EngineeringGoal[] = [],
): InventoryMaterial[] {
  const required: Record<string, number> = {};
  const records = new Map<string, Commander['materials'][string]>(
    Object.entries(c?.materials ?? {}).map(([key, r]) => [
      normalize(journalSymbol(r.name || key)),
      { ...r, name: journalSymbol(r.name || key) },
    ]),
  );
  for (const row of materialDemand(builds, goals))
    required[row.materialId] = (required[row.materialId] ?? 0) + row.required;
  const items: InventoryMaterial[] = catalog.materials.map((m) => {
    const record = records.get(normalize(m.symbol));
    const owned =
      typeof record?.count === 'number' && Number.isInteger(record.count) && record.count >= 0
        ? record.count
        : !record && c?.companion.MaterialsSnapshot?.categories?.includes(m.category)
          ? 0
          : null;
    return {
      ...m,
      capacity: m.family === 'None' || m.family === '0' ? null : m.capacity,
      owned,
      required: required[m.symbol] ?? 0,
      missing: owned == null ? null : Math.max(0, (required[m.symbol] ?? 0) - owned),
    };
  });
  // A catalogue update must not be required to see newly introduced inventory items.
  const catalogSymbols = new Set(items.map((m) => normalize(m.symbol)));
  for (const [key, record] of records) {
    if (!key || catalogSymbols.has(key)) continue;
    const category = materialCategories.find(
      (value) => value.toLowerCase() === String(record.category ?? '').toLowerCase(),
    );
    if (!category) continue;
    const symbol = journalSymbol(record.name || key);
    const displayName = typeof record.display_name === 'string' ? record.display_name.trim() : '';
    items.push({
      symbol,
      name:
        displayName && !displayName.startsWith('$') ? displayName : `Recorded material (${symbol})`,
      category,
      family: 'None',
      grade: null,
      capacity: null,
      owned: Number.isInteger(record.count) && record.count >= 0 ? record.count : null,
      required: 0,
      missing: Number.isInteger(record.count) && record.count >= 0 ? 0 : null,
    });
  }
  return items;
}
export function materialRows(
  items: InventoryMaterial[],
  category: MaterialCategory,
  filter: MaterialFilters,
  favorites: string[],
  matchesLocalized?: (material: InventoryMaterial) => boolean,
) {
  const search = normalize(filter.query);
  const rows = items.filter(
    (m) =>
      m.category === category &&
      (filter.grade == null || m.grade === filter.grade) &&
      (!filter.owned || (m.owned ?? 0) > 0) &&
      (!filter.missing || (m.required > 0 && (m.owned == null || (m.missing ?? 0) > 0))) &&
      (!filter.favorites || favorites.includes(m.symbol)) &&
      (filter.family === 'All' ||
        m.family === filter.family ||
        materialDisplayFamily(m) === filter.family) &&
      (!filter.query.trim() ||
        (!!search && normalize(m.name + ' ' + m.symbol).includes(search)) ||
        matchesLocalized?.(m)),
  );
  const order = families[category];
  rows.sort((a, b) =>
    filter.sort === 'alphabetical'
      ? a.name.localeCompare(b.name)
      : (order.includes(materialDisplayFamily(a)) ? order.indexOf(materialDisplayFamily(a)) : 99) -
          (order.includes(materialDisplayFamily(b))
            ? order.indexOf(materialDisplayFamily(b))
            : 99) ||
        materialDisplayFamily(a).localeCompare(materialDisplayFamily(b)) ||
        (a.grade ?? 99) - (b.grade ?? 99) ||
        a.name.localeCompare(b.name),
  );
  return rows;
}
export function materialFamilies(
  category: MaterialCategory,
  items: Pick<Material, 'category' | 'family' | 'symbol'>[] = catalog.materials,
) {
  return [...new Set(items.filter((m) => m.category === category).map(materialDisplayFamily))].sort(
    (a, b) =>
      (families[category].indexOf(a) < 0 ? 99 : families[category].indexOf(a)) -
      (families[category].indexOf(b) < 0 ? 99 : families[category].indexOf(b)),
  );
}
