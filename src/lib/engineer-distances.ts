import reference from '../../data/engineer-systems.json';
import { engineerReference } from './engineers';
import { coordinates, distance } from './routes';
import type { Commander } from './types';
const systemKey = (name: string) => name.trim().toLowerCase();
const pinned = new Map(reference.systems.map((s) => [systemKey(s.name), coordinates(s.coords)]));
function systemCoordinates(c: Commander | undefined, name: string) {
  const local = Object.entries(c?.known_systems ?? {}).find(
    ([key]) => systemKey(key) === systemKey(name),
  )?.[1];
  return coordinates(local?.coords) ?? pinned.get(systemKey(name)) ?? null;
}
export function engineerDistance(c: Commander | undefined, name: string) {
  const system = engineerReference(name)?.system;
  const origin = c?.system?.StarSystem;
  if (!system || !origin) return { system, distance: null };
  if (systemKey(system) === systemKey(origin)) return { system, distance: 0 };
  const from = coordinates(c?.system?.StarPos) ?? systemCoordinates(c, origin);
  const to = systemCoordinates(c, system);
  return { system, distance: from && to ? distance(from, to) : null };
}
const bandEnglish = {
  unavailable: 'Distance unavailable',
  here: 'In this system',
  near: 'Within 100 LY',
  mid: '100–500 LY',
  far: '500–1,000 LY',
  veryFar: '1,000+ LY',
} as const;
export type DistanceBand = keyof typeof bandEnglish;
/** How far an engineer is, as a band; a screen names it with `engineering:engineerDistance.band.<band>`. */
export function engineerDistanceBandOf(value: number | null): DistanceBand {
  if (value == null) return 'unavailable';
  if (value === 0) return 'here';
  if (value < 100) return 'near';
  if (value < 500) return 'mid';
  if (value < 1000) return 'far';
  return 'veryFar';
}
/** {@link engineerDistanceBandOf} in English. */
export function engineerDistanceBand(value: number | null) {
  return bandEnglish[engineerDistanceBandOf(value)];
}
export function groupEngineers<T>(
  c: Commander | undefined,
  items: T[],
  nameOf: (item: T) => string,
) {
  const rows = items.map((item) => ({
    item,
    name: nameOf(item),
    ...engineerDistance(c, nameOf(item)),
  }));
  rows.sort(
    (a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity) || a.name.localeCompare(b.name),
  );
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    const label = engineerDistanceBand(row.distance);
    const found = groups.get(label) ?? [];
    found.push(row);
    groups.set(label, found);
  }
  return [...groups].map(([label, rows]) => ({
    label,
    band: engineerDistanceBandOf(rows[0].distance),
    rows,
  }));
}
