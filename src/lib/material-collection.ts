import { materialBySymbol, materialByName, normalize } from './catalog';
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
    materialBySymbol.get(pickup.name.toLowerCase()) ?? materialByName.get(normalize(pickup.name));
  const record = Object.values(c.materials).find(
    (row) => normalize(row.name ?? '') === normalize(material?.symbol ?? pickup.name),
  );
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
    name: material?.name ?? pickup.name,
    category: material?.category ?? pickup.category,
    owned,
    capacity,
    free,
    // A decimal keeps one remaining slot distinct from completely full storage.
    percentFree: free != null && capacity ? Math.round((free / capacity) * 1000) / 10 : null,
  };
}
