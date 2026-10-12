import { materialBySymbol } from './catalog';
import type { Commander } from './types';

export const materialCategories = ['Raw', 'Manufactured', 'Encoded'] as const;
export type MaterialCategory = (typeof materialCategories)[number];
export function replenishmentRows(
  c: Pick<Commander, 'materials'> | undefined,
  category: MaterialCategory,
  percent = 25,
) {
  const threshold = Number.isFinite(percent) ? Math.max(1, Math.min(100, Math.round(percent))) : 25;
  return Object.entries(c?.materials ?? {})
    .flatMap(([symbol, record]) => {
      const key =
        typeof record.name === 'string' ? record.name.toLowerCase() : symbol.toLowerCase();
      const meta = materialBySymbol.get(key);
      if ((record.category ?? meta?.category) !== category) return [];
      const count =
        typeof record.count === 'number' && Number.isSafeInteger(record.count) && record.count >= 0
          ? record.count
          : null;
      const capacity = meta?.capacity != null && meta.capacity > 0 ? meta.capacity : null;
      const target = capacity == null ? null : Math.ceil((capacity * threshold) / 100);
      return [
        {
          symbol: key,
          name: meta?.name ?? record.display_name ?? record.name ?? symbol,
          grade: meta?.grade ?? null,
          count,
          capacity,
          target,
          needed: count == null || target == null ? null : Math.max(0, target - count),
          low: count == null || target == null ? null : count < target,
        },
      ];
    })
    .sort(
      (a, b) =>
        (a.count == null || a.capacity == null ? Infinity : a.count / a.capacity) -
          (b.count == null || b.capacity == null ? Infinity : b.count / b.capacity) ||
        a.name.localeCompare(b.name),
    );
}
