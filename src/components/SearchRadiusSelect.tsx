import { searchRadii, normalizeSearchRadius } from '../lib/search-preferences';
import { useApp } from '../lib/store';
import { formatNumber } from '../lib/utils';

export function SearchRadiusSelect({ kind, label }: { kind: 'hge' | 'mining'; label: string }) {
  const radius = useApp((s) => normalizeSearchRadius(s.searchRadii[kind]));
  const setRadius = useApp((s) => s.setSearchRadius);
  return (
    <select
      aria-label={label}
      value={radius}
      onChange={(e) => setRadius(kind, Number(e.target.value))}
    >
      {searchRadii.map((r) => (
        <option key={r} value={r}>
          {formatNumber(r)} LY
        </option>
      ))}
    </select>
  );
}
