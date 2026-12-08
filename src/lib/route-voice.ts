import { commanderFid, type Refusal } from './build-parts';
import { navigationAction } from './navigation-action';
import type { NavigationState, RoutePlan, Waypoint } from './navigation-plan';
import { activeCommander, refused } from './voice-commander';
import { CommandError } from './command-error';

/**
 * The saved routes Elite Intel reads and flies by voice, answered from the commander the game is running. Elite
 * Intel never writes a route here; it may only ask FrameShift to track one, exactly as the Track button does.
 * Galaxy Plotter routes are left out: Elite Intel cannot put a route into the game.
 */
export type VoiceRoute = {
  id: string;
  /**
   * The route's place in the Navigation screen's saved-route list, counted from 1. That list also shows Galaxy
   * Plotter routes, which are left out here, so positions can skip numbers: "route 3" is the third route on screen.
   */
  position: number;
  name: string;
  kind: 'carrier' | 'neutron';
  origin: string;
  destination: string;
  waypoints: number;
};
export type VoiceWaypoint = Pick<
  Waypoint,
  | 'system'
  | 'address'
  | 'coords'
  | 'distance'
  | 'fuel'
  | 'neutron'
  | 'refuel'
  | 'jumps'
  | 'icy_ring'
  | 'pristine'
>;
export type VoiceRouteList = { ok: true; fid: string; routes: VoiceRoute[] };
export type VoiceRouteWaypoints = {
  ok: true;
  fid: string;
  id: string;
  kind: VoiceRoute['kind'];
  waypoints: VoiceWaypoint[];
};
export type VoiceRouteTracked = { ok: true; fid: string; id: string };

export type RouteVoice = {
  list: () => Promise<VoiceRouteList | Refusal>;
  waypoints: (id: string) => Promise<VoiceRouteWaypoints | Refusal>;
  track: (id: string) => Promise<VoiceRouteTracked | Refusal>;
};

const flown = (r: RoutePlan): r is RoutePlan & { kind: VoiceRoute['kind'] } =>
  r.kind === 'carrier' || r.kind === 'neutron';

const unknownRoute: Refusal = {
  ok: false,
  code: 'unknown_route',
  message: 'No saved carrier or neutron route has that id.',
};

/** The saved carrier or neutron route with this id, or the refusal Elite Intel hears. */
function flownRoute(
  n: NavigationState | undefined,
  id: string,
): (RoutePlan & { kind: VoiceRoute['kind'] }) | Refusal {
  const route = n?.routes.find((r) => r.id === id);
  return route && flown(route) ? route : unknownRoute;
}

/** The routes in the order the Navigation screen lists them, each with its place in that list. */
export function voiceRoutes(n: NavigationState | undefined): VoiceRoute[] {
  return (n?.routes ?? []).flatMap((r, i) =>
    flown(r)
      ? [
          {
            id: r.id,
            position: i + 1,
            name: r.name,
            kind: r.kind,
            origin: r.waypoints[0]?.system ?? '',
            destination: r.waypoints[r.waypoints.length - 1]?.system ?? '',
            waypoints: r.waypoints.length,
          },
        ]
      : [],
  );
}

/** The full list from origin to destination: Elite Intel decides where to join, since saved progress can be old. */
export function voiceWaypoints(
  n: NavigationState | undefined,
  id: string,
): Omit<VoiceRouteWaypoints, 'ok' | 'fid'> | Refusal {
  const route = flownRoute(n, id);
  if ('ok' in route) return route;
  return {
    id: route.id,
    kind: route.kind,
    waypoints: route.waypoints.map((w) => ({
      system: w.system,
      address: w.address ?? null,
      coords: w.coords ?? null,
      distance: w.distance ?? null,
      fuel: w.fuel ?? null,
      neutron: w.neutron,
      refuel: w.refuel,
      jumps: w.jumps ?? null,
      icy_ring: w.icy_ring ?? null,
      pristine: w.pristine ?? null,
    })),
  };
}

export const routeVoice: RouteVoice = {
  list() {
    const commander = activeCommander();
    if (refused(commander)) return Promise.resolve(commander);
    return Promise.resolve({
      ok: true,
      fid: commanderFid(commander),
      routes: voiceRoutes(commander.navigation),
    });
  },
  waypoints(id) {
    const commander = activeCommander();
    if (refused(commander)) return Promise.resolve(commander);
    const found = voiceWaypoints(commander.navigation, id);
    return Promise.resolve(
      'ok' in found ? found : { ok: true, fid: commanderFid(commander), ...found },
    );
  },
  async track(id) {
    const commander = activeCommander();
    if (refused(commander)) return commander;
    const route = flownRoute(commander.navigation, id);
    if ('ok' in route) return route;
    try {
      await navigationAction({
        commanderId: commander.id,
        demo: false,
        request: { action: 'track', value: id },
      });
    } catch (e) {
      // WHY: a refusal carries the route rules' own text ("Switch to the plan's ship ..."), which the commander
      // should hear. Anything else is a failure, not a refusal, and must not be spoken as one: it reaches
      // lookup_failed. Elite Intel's protocol code for a refusal stays `track_refused`, and its text stays the
      // backend's English (`english`, not the display-language `message`): Elite Intel speaks it in its own voice.
      if (!(e instanceof CommandError) || e.code !== 'refused') throw e;
      return { ok: false, code: 'track_refused', message: e.english };
    }
    return { ok: true, fid: commanderFid(commander), id };
  },
};
