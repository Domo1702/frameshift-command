import { normalize, type Waypoint } from './explorer';
import type { ProviderResult } from './types';

export type RouteKnowledge = {
  state: 'known' | 'unreported' | 'pending' | 'unavailable' | 'off';
  label: string;
  description: string;
};
export const routeNames = (route: Waypoint[]) =>
  [...new Map(route.map((w) => [normalize(w.system), w.system.trim()])).values()].filter(Boolean);

export function routeKnowledge(
  waypoint: Waypoint,
  report: ProviderResult | undefined,
  enabled: boolean,
  pending = false,
  failed = false,
  replay = false,
): RouteKnowledge {
  if (!enabled)
    return {
      state: 'off',
      label: replay ? 'Replay · no lookup' : 'EDSM off',
      description: replay
        ? 'External route checks are disabled during replay.'
        : 'Enable EDSM system lookups in Settings to check plotted destinations.',
    };
  const row =
    report?.provider === 'EDSM' && Array.isArray(report.data.systems)
      ? report.data.systems.find(
          (r: { name?: string }) => normalize(r.name) === normalize(waypoint.system),
        )
      : undefined;
  const fresh = report && Date.parse(report.expires_at) > Date.now();
  const matches = !row?.address || !waypoint.address || row.address === waypoint.address;
  if (fresh && matches && typeof row?.known === 'boolean') {
    const stamp = ` Checked ${report.retrieved_at}.`;
    return row.known
      ? {
          state: 'known',
          label: 'Known to EDSM',
          description:
            'Community system record found. This does not establish that every body was explored.' +
            stamp,
        }
      : {
          state: 'unreported',
          label: 'No EDSM record',
          description:
            'No matching community record returned. Potential discovery opportunity; previous visits by other players remain unknown.' +
            stamp,
        };
  }
  return pending && !failed
    ? {
        state: 'pending',
        label: 'Checking EDSM…',
        description:
          'Checking community records in the background. Discovery status is not yet known.',
      }
    : {
        state: 'unavailable',
        label: 'EDSM unavailable',
        description:
          'No current, matching EDSM result is available. This is not evidence of an undiscovered system.',
      };
}
