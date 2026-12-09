import { commanderFid, type Refusal } from './build-parts';
import { profile, type PowerSystem } from './powerplay';
import {
  loadPowerWorkspace,
  usePowerWorkspace,
  type SavedPowerTarget,
} from './powerplay-workspace';
import { coordinates, distance, type Point } from './routes';
import { systemScope } from './system-workspace';
import type { Commander } from './types';
import { activeCommander, refused } from './voice-commander';

/** The most saved targets Elite Intel is sent; it numbers them on its overlay a page at a time. */
export const maxVoicePowerTargets = 50;

export type VoicePowerTarget = {
  system: string;
  /** The system's address (id64) as digits, when the target was saved with one. */
  address: string | null;
  priority: 'high' | 'normal' | 'low';
  /** What the target was saved for; null when it was saved from an unfiltered list. */
  type: 'acquisition' | 'reinforcement' | 'undermining' | 'defence' | null;
  /** Light years from the commander's system, when both positions are known. */
  distance: number | null;
};
export type VoicePowerTargets = {
  ok: true;
  fid: string;
  /** Every saved target, of which `targets` holds the first 50. */
  count: number;
  targets: VoicePowerTarget[];
};

const priorityOrder = { High: 0, Normal: 1, Low: 2 } as const;
const types = {
  Acquisition: 'acquisition',
  Reinforcement: 'reinforcement',
  Undermining: 'undermining',
  Defence: 'defence',
} as const;

/**
 * The saved targets as Elite Intel reads them out: every one, whatever the Targets view filters, highest priority
 * first, then nearest to the commander, then by name. The note is the commander's own text and stays here.
 */
export function voicePowerTargets(
  saved: readonly SavedPowerTarget[],
  observed: Record<string, PowerSystem>,
  here: Point | null,
): { count: number; targets: VoicePowerTarget[] } {
  const byId = new Map(Object.values(observed).map((r) => [r.id, r]));
  const rows = saved.map((t) => {
    const record = { ...t.record, ...byId.get(t.id) };
    const at = coordinates(record.coords);
    const away = here && at ? Math.round(distance(here, at) * 10) / 10 : null;
    return { t, record, away };
  });
  rows.sort(
    (a, b) =>
      (priorityOrder[a.t.priority] ?? 1) - (priorityOrder[b.t.priority] ?? 1) ||
      (a.away ?? Infinity) - (b.away ?? Infinity) ||
      a.record.name.localeCompare(b.record.name),
  );
  return {
    count: rows.length,
    targets: rows.slice(0, maxVoicePowerTargets).map(({ t, record, away }) => ({
      system: record.name,
      address: /^\d{1,20}$/.test(t.id) ? t.id : null,
      priority: t.priority === 'High' ? 'high' : t.priority === 'Low' ? 'low' : 'normal',
      type: t.type in types ? types[t.type as keyof typeof types] : null,
      distance: away,
    })),
  };
}

export type PowerplayVoice = {
  /** The commander's saved Powerplay targets; reads, changes nothing. */
  targets: () => Promise<VoicePowerTargets | Refusal>;
};

export const powerplayVoice: PowerplayVoice = {
  async targets() {
    const commander: Commander | Refusal = activeCommander();
    if (refused(commander)) return commander;
    const scope = systemScope(commander, false);
    await loadPowerWorkspace(scope);
    const state = usePowerWorkspace.getState();
    if (!state.loaded[scope])
      return {
        ok: false,
        code: 'lookup_failed',
        message: 'FrameShift could not read its targets.',
      };
    const here = coordinates(commander.system?.StarPos);
    return {
      ok: true,
      fid: commanderFid(commander),
      ...voicePowerTargets(state.entries[scope]?.targets ?? [], profile(commander).systems, here),
    };
  },
};
