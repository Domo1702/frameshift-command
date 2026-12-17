import { command } from './bridge';
import type { ProviderResult } from './types';

/** The EDSM lookups the backend makes (`providers::endpoint`). */
export type EdsmKind = 'system' | 'stations' | 'bodies' | 'factions' | 'nearby';

/**
 * Looks a system up on EDSM through the backend, which caches the answer and needs the commander's consent.
 * `radius` (light years) applies to `nearby`; `refresh` skips the cache.
 */
export function queryEdsm(
  kind: EdsmKind,
  system: string,
  { radius, refresh = false }: { radius?: number; refresh?: boolean } = {},
): Promise<ProviderResult> {
  return command<ProviderResult>('query_galaxy', {
    kind,
    system,
    refresh,
    ...(radius == null ? {} : { radius }),
  });
}
