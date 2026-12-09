import { journalSymbol, materialBySymbol, materialByName, normalize, spelledOut } from './catalog';
import type { Commander, Evidence } from './types';

export type MaterialPickup = {
  id: string;
  name: string;
  category: string;
  collected: number;
  evidence: Evidence;
};
export const collectionLifetime = 30_000;

export function materialPickups(c?: Commander): MaterialPickup[] {
  const rows = c?.companion.MaterialCollections;
  return Array.isArray(rows)
    ? rows.filter(
        (row): row is MaterialPickup =>
          typeof row?.id === 'string' &&
          typeof row.name === 'string' &&
          typeof row.category === 'string' &&
          Number.isInteger(row.collected) &&
          row.collected > 0 &&
          row.evidence?.provider === 'Journal' &&
          row.evidence.classification === 'LIVE_CONFIRMED',
      )
    : [];
}

export function pickupStorage(c: Commander, pickup: MaterialPickup) {
  const material =
    materialBySymbol.get(journalSymbol(pickup.name)) ?? materialByName.get(normalize(pickup.name));
  const record = Object.entries(c.materials).find(
    ([key, row]) =>
      normalize(journalSymbol(row.name || key)) ===
      normalize(journalSymbol(material?.symbol ?? pickup.name)),
  )?.[1];
  const known = c.companion.MaterialsSnapshot?.categories?.includes(
    material?.category ?? pickup.category,
  );
  const owned =
    known && record && Number.isInteger(record.count) && record.count >= 0 ? record.count : null;
  const capacity =
    material && material.family !== 'None' && material.family !== '0' ? material.capacity : null;
  const free =
    owned != null && capacity != null && capacity > 0
      ? Math.max(0, Math.min(capacity, capacity - owned))
      : null;
  return {
    name:
      material?.name ??
      (typeof record?.display_name === 'string' && !record.display_name.startsWith('$')
        ? record.display_name
        : readableSymbol(pickup.name)),
    category: material?.category ?? pickup.category,
    owned,
    capacity,
    free,
    // A decimal keeps one remaining slot distinct from completely full storage.
    percentFree: free != null && capacity ? Math.round((free / capacity) * 1000) / 10 : null,
  };
}
/** A material symbol no catalogue names, spelled out as words: `tg_newdata` is `Tg newdata`. */
function readableSymbol(symbol: string) {
  const words = spelledOut(journalSymbol(symbol) || symbol);
  return words.charAt(0).toUpperCase() + words.slice(1);
}
