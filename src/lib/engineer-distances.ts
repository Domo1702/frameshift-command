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
export function engineerDistanceBand(value: number | null) {
  if (value == null) return 'Distance unavailable';
  if (value === 0) return 'In this system';
  if (value < 100) return 'Within 100 LY';
  if (value < 500) return '100–500 LY';
  if (value < 1000) return '500–1,000 LY';
  return '1,000+ LY';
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
  return [...groups].map(([label, rows]) => ({ label, rows }));
}
