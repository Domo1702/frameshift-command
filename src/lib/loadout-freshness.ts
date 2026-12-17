import type { Ship } from './types';
import { hasKey } from './closed-sets';
import type { CatalogueKey } from './localized-text';

/** What the backend records about a loadout's freshness (`Ship.loadout_status`), with its words in the catalogue. */
const loadoutStatusKeys = {
  'Cached journal loadout': 'commander:fleetView.loadoutStatus.cachedJournal',
  'Verified at event time': 'commander:fleetView.loadoutStatus.verified',
  'Stored ship; cached or unknown loadout': 'commander:fleetView.loadoutStatus.storedShip',
  'Changed since last Loadout; cached': 'commander:fleetView.loadoutStatus.changed',
} as const satisfies Record<string, CatalogueKey>;
/** The catalogue key for a loadout status (`Ship.loadout_status`); undefined for one the backend added later. */
export const loadoutStatusKey = (status: string) =>
  hasKey(loadoutStatusKeys, status) ? loadoutStatusKeys[status] : undefined;

export type LoadoutStat = 'range' | 'dps' | 'shield' | 'cargo' | 'fuel' | 'tags';
const known = new Set<unknown>(['range', 'dps', 'shield', 'cargo', 'fuel', 'tags']);

// Engineering preserves fitted module identities and capacities. The projection
// records the affected readings; old or unscoped changes remain conservative.
export function loadoutStatAvailable(ship: Ship | undefined, stat: LoadoutStat) {
  if (!ship) return false;
  if (!/changed|incomplete/i.test(ship.loadout_status ?? '')) return true;
  const stale: unknown = ship.loadout_stale_stats;
  return (
    Array.isArray(stale) &&
    stale.includes('range') &&
    stale.every((entry) => known.has(entry)) &&
    !stale.includes(stat)
  );
}
