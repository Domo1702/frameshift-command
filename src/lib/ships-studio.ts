import { useTranslation } from 'react-i18next';
import { isOneOf } from './closed-sets';
import { record } from './source-row';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { settingsStorage } from './settings-storage';
import {
  catalog,
  componentName,
  componentTypeText,
  engineeringName,
  journalSlotText,
  journalSymbol,
  moduleBySymbol,
  shipCatalogKey,
  shipJournalSymbol,
  materialByName,
  normalize,
  spelledOut,
  type Module,
} from './catalog';
import {
  buildMessageText,
  importBuild,
  newBuild,
  type Build,
  type Assignment,
  type BuildMessage,
  type Slot,
} from './builder';
import {
  englishText,
  LocalizedError,
  localizedText,
  type CatalogueKey,
  type CatalogueText,
} from './localized-text';
import { useModuleNames } from './module-names';
import { importSlef } from './slef';
import type { Commander, StoredModule } from './types';
import type { Ship } from './generated/Ship';

export const studioTabs = ['My Fleet', 'Stored Modules', 'Build Planner', 'Saved Builds'] as const;
/** The tab buttons' names (`commander` namespace); the tabs themselves stay English, as Elite Intel opens them by id. */
export const studioTabLabels = {
  'My Fleet': 'shipStudio.tab.myFleet',
  'Stored Modules': 'shipStudio.tab.storedModules',
  'Build Planner': 'shipStudio.tab.buildPlanner',
  'Saved Builds': 'shipStudio.tab.savedBuilds',
} as const satisfies Record<(typeof studioTabs)[number], string>;
export type StudioTab = (typeof studioTabs)[number];
export type StudioSession = {
  draft: Build;
  baseline: string;
  tab: StudioTab;
  fleet?: string;
  editor?: { slot: string; assignment?: Assignment };
};
export const studioScope = (c: Commander | undefined, demo: boolean) =>
  `${demo ? 'simulated' : 'local'}:${c?.id ?? 'unassigned'}`;
export const fingerprint = (b: Build) => JSON.stringify(b);
export const freshSession = (hull = 'python'): StudioSession => {
  const draft = newBuild(catalog.ships[hull] ? hull : 'python');
  return { draft, baseline: fingerprint(draft), tab: 'My Fleet' };
};
export const useShipsStudio = create<{
  sessions: Record<string, StudioSession>;
  update: (scope: string, value: StudioSession) => void;
}>()(
  persist(
    (set) => ({
      sessions: {},
      update: (scope, value) => set((s) => ({ sessions: { ...s.sessions, [scope]: value } })),
    }),
    {
      name: 'frameshift-ships-studio-v1',
      storage: createJSONStorage(() => settingsStorage),
      partialize: (s) => ({ sessions: s.sessions }),
      merge: (raw, current) => {
        const sessions: Record<string, StudioSession> = {};
        const saved = record(record(raw)?.sessions) ?? {};
        for (const [key, stored] of Object.entries(saved)) {
          const value = record(stored) ?? {};
          try {
            const draft = importBuild(value.draft);
            sessions[key] = {
              draft,
              baseline: typeof value.baseline === 'string' ? value.baseline : fingerprint(draft),
              tab: isOneOf(studioTabs, value.tab) ? value.tab : 'My Fleet',
              fleet: typeof value.fleet === 'string' ? value.fleet : undefined,
              editor: undefined,
            };
          } catch {
            // WHY: Invalid recovered drafts do not replace valid saved builds.
          }
        }
        return { ...current, sessions };
      },
    },
  ),
);

export function recordedDraft(ship: Ship): Build {
  if (!shipCatalogKey(ship.Ship))
    throw new LocalizedError('commander:fleetView.error.unsupportedHull');
  if (!Array.isArray(ship.Modules))
    throw new LocalizedError('commander:fleetView.error.noRecordedLoadout');
  const incompleteEngineering: string[] = [];
  const modules = ship.Modules.map((row) => {
    const copy = structuredClone(row);
    if (copy.Engineering) {
      const e = copy.Engineering;
      if (
        typeof e.Quality !== 'number' ||
        typeof e.Level !== 'number' ||
        !Number.isInteger(e.Level) ||
        typeof e.BlueprintName !== 'string'
      ) {
        incompleteEngineering.push(
          englishText({
            key: 'commander:buildCheck.importWarning.incompleteObservedEngineering',
            values: { slot: String(row.Slot) },
          }),
        );
        delete copy.Engineering;
      } else copy.Engineering.ExperimentalEffect ??= '';
    }
    return copy;
  });
  const draft = importSlef([
    {
      header: { appName: 'Journal observation', appVersion: '1' },
      data: { ...ship, Modules: modules },
    },
  ])[0];
  draft.name = `${ship.ShipName || catalog.ships[draft.ship].properties.name} recorded draft`;
  const warnings = [...(draft.importWarnings ?? []), ...incompleteEngineering];
  for (const assignment of Object.values(draft.modules)) {
    if (assignment.blueprint && assignment.quality === 1 && assignment.grade)
      assignment.rollsByGrade = { [String(assignment.grade)]: 0 };
    if (assignment.experimental) assignment.appliedExperimental = assignment.experimental;
  }
  if (/changed|incomplete/i.test(ship.loadout_status ?? ''))
    warnings.push(englishText({ key: 'commander:buildCheck.importWarning.loadoutChanged' }));
  if (modules.some((m) => m.Engineering))
    warnings.push(englishText({ key: 'commander:buildCheck.importWarning.observedEngineering' }));
  draft.recordedSource = structuredClone({
    Ship: ship.Ship,
    ShipID: ship.ShipID,
    timestamp: ship.timestamp,
    Modules: ship.Modules,
  });
  draft.importWarnings = [...new Set(warnings)];
  return draft;
}

/** The catalog module for a stored module (`Name`) or a fitted one (`Item`). */
export function storedBase(record: { Name?: string; Item?: string }) {
  return moduleBySymbol.get(journalSymbol(record.Name ?? record.Item));
}
/** A stored module's engineering, as StoredModules reports it (no experimental effect is reported). */
export function storedEngineering(record: StoredModule) {
  return {
    engineered: !!record.EngineerModifications || (record.Level ?? 0) > 0,
    blueprint: record.EngineerModifications,
    grade: record.Level,
  };
}
/**
 * A stored module's details as copied to the clipboard: its name, where it is stored, and its engineering. `text`
 * words what is unknown and `blueprint` names the recorded blueprint; by default in English, the blueprint as recorded.
 */
export function moduleInformation(
  record: StoredModule,
  name: (record: StoredModule) => string = componentName,
  text: (t: CatalogueText) => string = englishText,
  blueprint: (id: string) => string = (id) => id,
) {
  const e = storedEngineering(record);
  const system =
    record.StarSystem || text({ key: 'commander:storedModulesView.information.systemUnknown' });
  const station =
    record.StationName || text({ key: 'commander:storedModulesView.text.stationUnknown' });
  const engineering = e.blueprint
    ? blueprint(e.blueprint)
    : text({ key: 'commander:storedModulesView.information.engineeringUnknown' });
  return `${name(record)}\n${system} · ${station}\n${engineering}${e.grade ? ` G${e.grade}` : ''}`;
}

/** The suffix of each hull's bulkheads' journal symbol, in the catalogue's order. */
const bulkheadSuffixes = ['grade1', 'grade2', 'grade3', 'mirrored', 'reactive'];
/** Placeholders the catalogue has for a module the game did not name, by module group. */
const unrecognisedModules: Readonly<Record<string, CatalogueKey>> = {
  pp: 'commander:studioModule.unrecognised.powerPlant',
  t: 'commander:studioModule.unrecognised.thrusters',
  fsd: 'commander:studioModule.unrecognised.frameShiftDrive',
  ls: 'commander:studioModule.unrecognised.lifeSupport',
  pd: 'commander:studioModule.unrecognised.powerDistributor',
  s: 'commander:studioModule.unrecognised.sensors',
  ft: 'commander:studioModule.unrecognised.fuelTank',
  mm: 'commander:studioModule.unrecognised.module',
};
/** The catalogue's placeholder for a module the game did not name, as worded in the catalogue. */
export function unrecognisedModuleText(module: Pick<Module, 'symbol' | 'group'>) {
  const key = /^int_missing_/i.test(module.symbol) ? unrecognisedModules[module.group] : undefined;
  return key ? { key } : undefined;
}

/**
 * Words the Ships & Builds screens show in the display language: slots, builder findings, blueprints, experimental
 * effects, module names and types, and bulkheads. English keeps the words the libraries give.
 */
export function useStudioText() {
  const { i18n } = useTranslation();
  const moduleNames = useModuleNames();
  const text = (t: CatalogueText) => localizedText(i18n, t);
  return {
    text,
    moduleNames,
    /** A builder finding. */
    message: (m: BuildMessage) => buildMessageText(m, text),
    /** A planner slot's name. */
    slot: (slot: Slot) => text(slot.text),
    /** A journal slot's name (`Slot03_Size6`). */
    journalSlot: (value: unknown) => text(journalSlotText(value)),
    /** An engineering blueprint, by its id or the journal's blueprint name. */
    blueprint: (id: string | undefined) => moduleNames.blueprint(id, engineeringName(id)),
    /** An experimental effect, by its catalogue id. */
    experimental: (id: string) =>
      moduleNames.experimental(id, catalog.specials[id]?.name ?? spelledOut(id)),
    /** A catalogue module's bare name, the catalogue's placeholders included. */
    moduleName: (module: Module) => {
      const placeholder = unrecognisedModuleText(module);
      return placeholder ? text(placeholder) : moduleNames.name(module);
    },
    /** A module type from `componentType`, with the symbol of a module of that type. */
    moduleType: (type: string, symbol: string) => {
      const own = componentTypeText(type);
      return own ? text(own) : moduleNames.name({ symbol, name: type });
    },
    /** A hull's bulkhead option, by its index in the catalogue. */
    bulkhead: (ship: string, index: number) => {
      const bulkhead = catalog.ships[ship]?.bulkheads[index];
      if (!bulkhead) return '';
      const symbol =
        bulkhead.symbol ?? `${shipJournalSymbol(ship)}_armour_${bulkheadSuffixes[index] ?? ''}`;
      const label = moduleNames.label(symbol);
      // The armour's own name unless the display language has a translation of it.
      return label === componentName(symbol) ? bulkhead.name : label;
    },
  };
}

export function materialShortages(requirements: Record<string, number>, c?: Commander) {
  return Object.entries(requirements).map(([name, need]) => {
    const m = materialByName.get(normalize(name));
    const owned = m ? c?.materials[m.symbol]?.count : undefined;
    return {
      name,
      symbol: m?.symbol,
      need,
      owned,
      missing: typeof owned === 'number' ? Math.max(0, need - owned) : null,
    };
  });
}
