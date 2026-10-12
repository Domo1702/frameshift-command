export type Point = [number, number, number];
export type Stop = { system: string; coords: Point; source: string; missionCount: number };
export function coordinates(value: unknown): Point | null {
  const a = Array.isArray(value)
    ? value
    : value && typeof value === 'object'
      ? [(value as { x: number }).x, (value as { y: number }).y, (value as { z: number }).z]
      : null;
  return a?.length === 3 && a.every((v) => typeof v === 'number' && Number.isFinite(v))
    ? (a as Point)
    : null;
}
export function distance(a: Point, b: Point) {
  return Math.hypot(...a.map((v, i) => v - b[i]));
}
export function orderMissionStops(start: Point, stops: Stop[]) {
  if (!coordinates(start) || stops.length > 20 || stops.some((s) => !coordinates(s.coords)))
    throw new Error('Use valid coordinates for at most 20 stops');
  const remaining = [...stops],
    route: Stop[] = [];
  let last = start;
  while (remaining.length) {
    remaining.sort(
      (a, b) =>
        distance(last, a.coords) - distance(last, b.coords) || a.system.localeCompare(b.system),
    );
    const next = remaining.shift()!;
    route.push(next);
    last = next.coords;
  }
  const length = (rows: Stop[]) =>
    rows.reduce((n, s, i) => n + distance(i ? rows[i - 1].coords : start, s.coords), 0);
  // Bounded open-route 2-opt: no return trip is assumed.
  for (let pass = 0; pass < 20; pass++) {
    let improved = false;
    for (let i = 0; i < route.length - 1; i++)
      for (let j = i + 1; j < route.length; j++) {
        const next = [
          ...route.slice(0, i),
          ...route.slice(i, j + 1).reverse(),
          ...route.slice(j + 1),
        ];
        if (length(next) + 1e-8 < length(route)) {
          route.splice(0, route.length, ...next);
          improved = true;
        }
      }
    if (!improved) break;
  }
  return {
    stops: route.map((s, i) => ({
      ...s,
      leg: distance(i ? route[i - 1].coords : start, s.coords),
    })),
    distance: length(route),
  };
}
