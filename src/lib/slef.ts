import { catalog, moduleById, journalSymbol, shipCatalogKey, shipJournalSymbol } from './catalog';
import {
  newBuild,
  slotsFor,
  compatible,
  refuseInvalid,
  validateBuild,
  type Assignment,
  type Build,
} from './builder';
import { record, scalar } from './source-row';
import { applicationVersion } from './build-info';
import { englishText, LocalizedError, type CatalogueText } from './localized-text';
const core = [
  'PowerPlant',
  'MainEngines',
  'FrameShiftDrive',
  'LifeSupport',
  'PowerDistributor',
  'Radar',
  'FuelTank',
];
const sizeNames = ['Tiny', 'Small', 'Medium', 'Large', 'Huge'];
const armourSuffixes = ['grade1', 'grade2', 'grade3', 'mirrored', 'reactive'];
export function journalSlots(ship: string) {
  const counters: Record<number, number> = {},
    internals: Record<string, number> = {};
  return new Map(
    slotsFor(ship).map((s) => {
      if (s.category === 'standard') return [core[Number(s.id.split(':')[1])].toLowerCase(), s.id];
      if (s.category === 'hardpoints') {
        counters[s.size] = (counters[s.size] ?? 0) + 1;
        return [`${sizeNames[s.size]}Hardpoint${counters[s.size]}`.toLowerCase(), s.id];
      }
      if (s.journalSlot) return [s.journalSlot.toLowerCase(), s.id];
      if (s.eligible?.pas) return ['planetaryapproachsuite', s.id];
      const family = s.eligible?.hr ? 'military' : 'slot';
      internals[family] = (internals[family] ?? 0) + 1;
      const name =
        family === 'military'
          ? `Military${String(internals[family]).padStart(2, '0')}`
          : `Slot${String(internals[family]).padStart(2, '0')}_Size${s.size}`;
      return [name.toLowerCase(), s.id];
    }),
  );
}
export function exportSlef(build: Build) {
  if (validateBuild(build).length || build.importWarnings?.length)
    throw new LocalizedError('commander:slef.error.incompleteAssignments');
  const reverse = new Map([...journalSlots(build.ship)].map(([name, id]) => [id, name]));
  const modules = Object.entries(build.modules).map(([slot, a]) => {
    const module = moduleById.get(a.moduleId);
    if (!module) throw new Error(`Unknown module ${a.moduleId}`); // validateBuild above refuses these.
    return {
      Slot: reverse.get(slot),
      Item: module.symbol,
      On: a.enabled,
      Priority: a.priority - 1,
      ...(a.blueprint
        ? {
            Engineering: {
              BlueprintName: a.blueprint,
              Level: a.grade,
              Quality: a.quality ?? 1,
              ExperimentalEffect: a.experimental ?? '',
            },
          }
        : {}),
    };
  });
  return [
    {
      header: {
        appName: 'FrameShift Command',
        appVersion: applicationVersion,
        appCustomProperties: { plannedFuel: build.fuel, plannedCargo: build.cargo },
      },
      data: {
        Ship: shipJournalSymbol(build.ship),
        ShipName: build.name,
        Modules: [
          {
            Slot: 'Armour',
            Item:
              catalog.ships[build.ship].bulkheads[build.bulkhead ?? 0]?.symbol?.toLowerCase() ??
              `${shipJournalSymbol(build.ship)}_armour_${armourSuffixes[build.bulkhead ?? 0]}`,
            On: true,
            Priority: 0,
          },
          ...modules,
        ],
      },
    },
  ];
}
/** A planned fuel or cargo amount from an imported file: a finite, non-negative number, otherwise 0. */
function plannedAmount(custom: unknown, key: 'plannedFuel' | 'plannedCargo'): number {
  const value = record(custom)?.[key];
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}
export function importSlef(raw: unknown): Build[] {
  if (!Array.isArray(raw) || !raw.length || raw.length > 50)
    throw new LocalizedError('commander:slef.error.loadoutCount', { min: 1, max: 50 });
  // A pasted or loaded file: every field is checked before it is used.
  const items: unknown[] = raw;
  return items.map((item) => {
    const entry = record(item),
      header = record(entry?.header),
      data = record(entry?.data),
      modules: unknown = data?.Modules;
    if (
      !header ||
      !data ||
      typeof header.appName !== 'string' ||
      typeof header.appVersion !== 'string' ||
      !Array.isArray(modules)
    )
      throw new LocalizedError('commander:slef.error.invalidEnvelope');
    const ship = shipCatalogKey(data.Ship);
    if (!ship)
      throw new LocalizedError('commander:slef.error.unsupportedHull', {
        hull: journalSymbol(data.Ship),
      });
    const build = newBuild(ship);
    build.name = (scalar(data.ShipName) || `${catalog.ships[ship].properties.name} imported`).slice(
      0,
      200,
    );
    if (header.appName === 'FrameShift Command') {
      const custom = header.appCustomProperties;
      build.fuel = plannedAmount(custom, 'plannedFuel');
      build.cargo = plannedAmount(custom, 'plannedCargo');
    }
    const mapping = journalSlots(ship),
      warnings: CatalogueText[] = [],
      seen = new Set<string>();
    const moduleRows: unknown[] = modules;
    for (const value of moduleRows) {
      const row = record(value);
      if (!row || typeof row.Item !== 'string' || typeof row.Slot !== 'string')
        throw new LocalizedError('commander:slef.error.moduleFields');
      const item = row.Item;
      const slotName = row.Slot.toLowerCase();
      if (seen.has(slotName))
        throw new LocalizedError('commander:slef.error.duplicateSlot', { slot: row.Slot });
      seen.add(slotName);
      if (slotName === 'cargohatch') {
        if (row.On === false)
          warnings.push({ key: 'commander:buildCheck.importWarning.cargoHatchPower' });
        continue;
      }
      if (slotName === 'armour') {
        const symbol = journalSymbol(item);
        const exact = catalog.ships[ship].bulkheads.findIndex(
          (b) => b.symbol && journalSymbol(b.symbol) === symbol,
        );
        const index =
          exact >= 0
            ? exact
            : catalog.ships[ship].bulkheads.findIndex((b, i) => {
                const suffix = b.symbol
                  ? journalSymbol(b.symbol).split('_armour_')[1]
                  : armourSuffixes[i];
                return (
                  suffix &&
                  (symbol === `${ship}_armour_${suffix}` ||
                    symbol === `${shipJournalSymbol(ship)}_armour_${suffix}`)
                );
              });
        if (index < 0 || row.Engineering)
          warnings.push({
            key: 'commander:buildCheck.importWarning.armourNotModelled',
            values: { item },
          });
        else build.bulkhead = index;
        continue;
      }
      const id = mapping.get(slotName),
        slot = slotsFor(ship).find((s) => s.id === id);
      const module = slot
        ? catalog.modules.find(
            (m) => m.symbol.toLowerCase() === item.toLowerCase() && compatible(slot, m),
          )
        : undefined;
      if (!id || !module || !slot || !compatible(slot, module)) {
        warnings.push({
          key: 'commander:buildCheck.importWarning.unsupportedAssignment',
          values: { slot: row.Slot, item },
        });
        continue;
      }
      const a: Assignment = {
        moduleId: module.id,
        enabled: row.On !== false,
        priority: row.Priority == null ? 1 : Number(row.Priority) + 1,
      };
      if (row.Engineering) {
        const e = record(row.Engineering);
        if (
          !e ||
          typeof e.BlueprintName !== 'string' ||
          typeof e.Level !== 'number' ||
          !Number.isInteger(e.Level) ||
          typeof e.Quality !== 'number' ||
          e.Quality < 0 ||
          e.Quality > 1 ||
          typeof e.ExperimentalEffect !== 'string'
        )
          throw new LocalizedError('commander:slef.error.invalidEngineering');
        a.blueprint = e.BlueprintName;
        a.grade = e.Level;
        a.quality = e.Quality;
        a.experimental = e.ExperimentalEffect || undefined;
        if (
          !catalog.engineeringModules[module.group]?.blueprints?.[a.blueprint]?.grades?.[
            String(a.grade)
          ] ||
          (a.experimental &&
            !catalog.engineeringModules[module.group]?.specials?.includes(a.experimental))
        ) {
          warnings.push({
            key: 'commander:buildCheck.importWarning.unsupportedEngineering',
            values: { slot: row.Slot },
          });
          continue;
        }
        if (e.Quality < 1)
          warnings.push({
            key: 'commander:buildCheck.importWarning.partialQuality',
            values: { slot: row.Slot },
          });
      }
      build.modules[id] = a;
    }
    // WHY: a build stores its import warnings in English (`importWarningMessage` reads them back for the screen).
    build.importWarnings = warnings.map(englishText);
    refuseInvalid(build);
    return build;
  });
}
