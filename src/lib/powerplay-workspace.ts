import { create } from 'zustand';
import { command, desktop } from './bridge';
import {
  defaultPowerFilters,
  type PowerActivity,
  type PowerFilters,
  type PowerSystem,
} from './powerplay';
import { serialQueue } from './serial-queue';
import { failureText } from './localized-text';
import { translator } from '../localization/i18n';
export const powerViews = ['My Power', 'Intelligence', 'Systems', 'Targets', 'Strategy'] as const;
export type SavedPowerTarget = {
  id: string;
  record: PowerSystem;
  note: string;
  priority: 'Normal' | 'High' | 'Low';
  savedAt: string;
  type: PowerFilters['target'];
};
export type PowerWorkspace = {
  vaultSearch?: import('./powerplay-intelligence').VaultSearch;
  view: (typeof powerViews)[number];
  filters: PowerFilters;
  applied: PowerFilters;
  selected?: string;
  targets: SavedPowerTarget[];
  scenario: 'remove' | 'Fortified' | 'Exploited';
};
export const freshPowerWorkspace = (): PowerWorkspace => ({
  view: 'My Power',
  filters: defaultPowerFilters(),
  applied: defaultPowerFilters(),
  targets: [],
  scenario: 'remove',
});
export const usePowerWorkspace = create<{
  entries: Record<string, PowerWorkspace>;
  loaded: Record<string, boolean>;
  errors: Record<string, string>;
}>(() => ({ entries: {}, loaded: {}, errors: {} }));
const loads = new Map<string, Promise<void>>(),
  saves = serialQueue();
export function loadPowerWorkspace(scope: string, force = false) {
  if (!force && usePowerWorkspace.getState().loaded[scope]) return Promise.resolve();
  const loading = loads.get(scope);
  if (loading) return loading;
  const pending = (async () => {
    try {
      const raw = await command<Partial<PowerWorkspace> | null>('get_preference', {
        key: `powerplay_workspace:${scope}`,
      });
      const defaults = freshPowerWorkspace();
      const value: PowerWorkspace = {
        ...defaults,
        ...raw,
        // A saved view this version still has; any other value opens the default.
        view: powerViews.find((v) => v === raw?.view) ?? defaults.view,
        filters: { ...defaults.filters, ...raw?.filters },
        applied: { ...defaults.applied, ...raw?.applied },
        targets: Array.isArray(raw?.targets) ? raw.targets.slice(0, 200) : [],
      };
      usePowerWorkspace.setState((s) => ({
        entries: { ...s.entries, [scope]: value },
        loaded: { ...s.loaded, [scope]: true },
        errors: { ...s.errors, [scope]: '' },
      }));
    } catch (e) {
      usePowerWorkspace.setState((s) => ({
        errors: {
          ...s.errors,
          [scope]: failureText(
            translator.engine,
            'powerplay:powerplayOperations.message.workspaceLoadFailed',
            e,
          ),
        },
      }));
    } finally {
      loads.delete(scope);
    }
  })();
  loads.set(scope, pending);
  return pending;
}
export function updatePowerWorkspace(scope: string, patch: Partial<PowerWorkspace>) {
  const state = usePowerWorkspace.getState();
  if (!state.loaded[scope]) return;
  const value = { ...(state.entries[scope] ?? freshPowerWorkspace()), ...patch };
  usePowerWorkspace.setState((s) => ({
    entries: { ...s.entries, [scope]: value },
    errors: { ...s.errors, [scope]: '' },
  }));
  return saves
    .run(scope, () =>
      desktop
        ? command('set_powerplay_workspace', { scope, value })
        : command('set_preference', { key: `powerplay_workspace:${scope}`, value }),
    )
    .then(() => true)
    .catch((e) => {
      usePowerWorkspace.setState((s) => ({
        errors: {
          ...s.errors,
          [scope]: failureText(
            translator.engine,
            'powerplay:powerplayOperations.message.workspaceSaveFailed',
            e,
          ),
        },
      }));
      return false;
    });
}
export function savePowerTarget(
  scope: string,
  record: PowerSystem,
  type: PowerFilters['target'] = 'All',
) {
  const w = usePowerWorkspace.getState().entries[scope];
  if (!w || w.targets.some((t) => t.id === record.id) || w.targets.length >= 200) return;
  // Save failures show on the page; nothing waits for the save.
  void updatePowerWorkspace(scope, {
    targets: [
      ...w.targets,
      {
        id: record.id,
        record: structuredClone(record),
        note: '',
        priority: 'Normal',
        savedAt: new Date().toISOString(),
        type,
      },
    ],
  });
}
export function editPowerTarget(
  scope: string,
  id: string,
  patch: Partial<Pick<SavedPowerTarget, 'note' | 'priority'>>,
) {
  const w = usePowerWorkspace.getState().entries[scope];
  if (!w) return;
  return updatePowerWorkspace(scope, {
    targets: w.targets.map((t) =>
      t.id === id ? { ...t, ...patch, note: (patch.note ?? t.note).slice(0, 500) } : t,
    ),
  });
}
export function removePowerTarget(scope: string, id: string) {
  const w = usePowerWorkspace.getState().entries[scope];
  if (w) void updatePowerWorkspace(scope, { targets: w.targets.filter((t) => t.id !== id) });
}

/** A page of recorded Powerplay activity matching `filters` (dates as ISO times). */
export const powerplayHistory = (commanderId: string, filters: Record<string, string | number>) =>
  command<{ rows: PowerActivity[]; count: number }>('powerplay_history', {
    commander: commanderId,
    filters,
  });
