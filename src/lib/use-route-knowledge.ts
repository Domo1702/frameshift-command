import { useQueries } from '@tanstack/react-query';
import { command, desktop } from './bridge';
import { routeKnowledge, routeNames } from './route-knowledge';
import { systemScope } from './system-workspace';
import { useApp } from './store';
import { normalize, type Waypoint } from './explorer';
import type { Commander, ProviderResult } from './types';

// One bounded batch at a time, at least two seconds apart. Cancel obsolete queued
// work on route/profile changes rather than flooding the provider on every jump.
let queue: Promise<unknown> = Promise.resolve();
let lastRequest = 0;
let backoffUntil = 0;
function enqueue(systems: string[], cacheOnly: boolean, signal: AbortSignal) {
  const run = queue
    .catch(() => {})
    .then(async () => {
      if (signal.aborted) throw new Error('Route check cancelled');
      if (!cacheOnly && Date.now() < backoffUntil)
        throw new Error('EDSM route checks temporarily paused after an unavailable response');
      if (!cacheOnly) {
        await new Promise((resolve) =>
          setTimeout(resolve, Math.max(0, lastRequest + 2100 - Date.now())),
        );
        if (signal.aborted) throw new Error('Route check cancelled');
        lastRequest = Date.now();
      }
      try {
        return await command<ProviderResult>('query_route_systems', { systems, cacheOnly });
      } catch (error) {
        if (!cacheOnly) backoffUntil = Date.now() + 60000;
        throw error;
      }
    });
  queue = run;
  return run;
}
export function useRouteKnowledge(
  c: Commander | undefined,
  route: Waypoint[],
  demo: boolean,
  consent: boolean,
) {
  const watching = useApp(
    (s) => s.snapshot?.connection.status === 'Watching' && s.snapshot.state.active === c?.id,
  );
  const enabled = desktop && consent && !!c && !demo;
  const names = routeNames(route);
  const chunks: string[][] = [];
  for (let i = 0; i < names.length; i += 50) chunks.push(names.slice(i, i + 50));
  const queries = useQueries({
    queries: chunks.map((systems) => ({
      queryKey: ['explorer-route-edsm', systemScope(c, demo), systems, watching],
      enabled,
      queryFn: ({ signal }: { signal: AbortSignal }) => enqueue(systems, !watching, signal),
      staleTime: 6 * 60 * 60 * 1000,
      retry: false,
    })),
  });
  const byName = new Map(
    chunks.flatMap((systems, i) => systems.map((name) => [normalize(name), i] as const)),
  );
  return {
    get: (waypoint: Waypoint) => {
      const query = queries[byName.get(normalize(waypoint.system)) ?? -1];
      return routeKnowledge(waypoint, query?.data, enabled, query?.isPending, query?.isError, demo);
    },
    refresh: () => {
      backoffUntil = 0;
      for (const query of queries) void query.refetch();
    },
    busy: enabled && queries.some((q) => q.isFetching),
    enabled,
  };
}
