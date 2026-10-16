import type { JournalRecord } from './types';

export type LoadoutStat = 'range' | 'dps' | 'shield' | 'cargo' | 'fuel' | 'tags';
const stats: LoadoutStat[] = ['range', 'dps', 'shield', 'cargo', 'fuel', 'tags'];

// Engineering preserves fitted module identities and capacities. The projection
// records the affected readings; old or unscoped changes remain conservative.
export function loadoutStatAvailable(ship: JournalRecord | undefined, stat: LoadoutStat) {
  if (!ship) return false;
  if (!/changed|incomplete/i.test(ship.loadout_status ?? '')) return true;
  const stale: unknown = ship.loadout_stale_stats;
  return (
    Array.isArray(stale) &&
    stale.includes('range') &&
    stale.every((entry) => stats.includes(entry)) &&
    !stale.includes(stat)
  );
}
