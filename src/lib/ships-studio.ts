import { isOneOf } from './closed-sets';
import { record } from './source-row';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { settingsStorage } from './settings-storage';
import {
  catalog,
  componentName,
  engineeringName,
  journalSymbol,
  moduleBySymbol,
  shipCatalogKey,
  materialByName,
  normalize,
  type Module,
} from './catalog';
import { importBuild, newBuild, type Build, type Assignment } from './builder';
import {
  englishText,
  LocalizedError,
  type CatalogueKey,
  type CatalogueText,
} from './localized-text';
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
 * words what is unknown and `blueprint` names the recorded blueprint; by default in English.
 */
export function moduleInformation(
  record: StoredModule,
  name: (record: StoredModule) => string = componentName,
  text: (t: CatalogueText) => string = englishText,
  blueprint: (id: string) => string = engineeringName,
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
