import type { Commander } from './types';
import { coordinates, distance } from './routes';
import {
  bodyEstimate,
  normalize,
  routeProgress,
  type ExplorerIndex,
  type Waypoint,
} from './explorer';

export function waypointBody(waypoint: Waypoint, index: ExplorerIndex) {
  if (!waypoint.body) return undefined;
  const system =
    index.systems.get(waypoint.address ?? '') ?? index.byName.get(normalize(waypoint.system));
  const bodies = system ? (index.bodies.get(String(system.id)) ?? []) : [];
  return bodies.find(
    (b) =>
      normalize(b.body) === normalize(waypoint.body) ||
      normalize(b.body) === normalize(`${waypoint.system} ${waypoint.body}`),
  );
}

/** System waypoints describe only the recorded arrival star, never all its planets. */
export function waypointDiscovery(waypoint: Waypoint, index: ExplorerIndex) {
  if (waypoint.body) return waypointBody(waypoint, index);
  const system =
    index.systems.get(waypoint.address ?? '') ?? index.byName.get(normalize(waypoint.system));
  return system
    ? index.bodies.get(String(system.id))?.find((b) => b.StarType && b.DistanceFromArrivalLS === 0)
    : undefined;
}

/** Values are recorded scan estimates, never predictions for unvisited systems. */
export function routeSummary(route: Waypoint[], c: Commander | undefined, index: ExplorerIndex) {
  const progress = routeProgress(route, c);
  const start = progress.current >= 0 ? progress.current + 1 : route.findIndex((r) => !r.visited);
  if (start < 0) return [];
  return route.slice(start, start + 50).map((waypoint, offset) => {
    const position = start + offset;
    const from = offset === 0 ? coordinates(c?.system?.StarPos) : route[position - 1]?.coords;
    const system =
      index.systems.get(waypoint.address ?? '') ?? index.byName.get(normalize(waypoint.system));
    const bodies = system ? (index.bodies.get(String(system.id)) ?? []) : [];
    const target = waypointBody(waypoint, index);
    const observed = waypoint.body ? (target ? [target] : []) : bodies;
    const values = observed.map(bodyEstimate).filter((n): n is number => n != null);
    return {
      waypoint,
      position,
      next: offset === 0,
      leg: from && waypoint.coords ? distance(from, waypoint.coords) : undefined,
      value: values.length ? values.reduce((a, b) => a + b, 0) : undefined,
      partial: values.length < observed.length,
      scanned: observed.some((b) => b.scanned_at),
    };
  });
}
