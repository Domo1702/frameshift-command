import { isOneOf } from './closed-sets';
import { record } from './source-row';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { settingsStorage } from './settings-storage';
import {
  catalog,
  componentName,
  journalSymbol,
  moduleBySymbol,
  shipCatalogKey,
  materialByName,
  normalize,
} from './catalog';
import { importBuild, newBuild, type Build, type Assignment } from './builder';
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
  if (!shipCatalogKey(ship.Ship)) throw Error('This hull is not supported by the bundled catalog.');
  if (!Array.isArray(ship.Modules)) throw Error('No recorded loadout is available for this ship.');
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
          `Incomplete observed engineering for ${row.Slot}; copied catalog base fitting only.`,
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
    warnings.push('Recorded loadout changed after its snapshot; review before planning.');
  if (modules.some((m) => m.Engineering))
    warnings.push(
      'Observed engineering is retained with the imported loadout; draft statistics use the supported target-grade model, not exact observed modifier values.',
    );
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
export function moduleInformation(
  record: StoredModule,
  name: (record: StoredModule) => string = componentName,
) {
  const e = storedEngineering(record);
  return `${name(record)}\n${record.StarSystem || 'System unknown'} · ${record.StationName || 'Station unknown'}\n${e.blueprint || 'Engineering unknown / unengineered'}${e.grade ? ` G${e.grade}` : ''}`;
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
