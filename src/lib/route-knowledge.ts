import {
  englishText,
  type CatalogueKey,
  type CatalogueText,
  type CatalogueValues,
} from './localized-text';
import { normalize, type Waypoint } from './explorer';
import type { ProviderResult } from './types';
import type { RouteSystems } from './generated/RouteSystems';

/** The systems of an EDSM route lookup. */
function routeSystems(report: ProviderResult) {
  // WHY: provider results carry their data untyped; the backend builds this lookup's data as `RouteSystems`
  // (route_knowledge.rs).
  const data = report.data as Partial<RouteSystems>;
  return Array.isArray(data.systems) ? data.systems : [];
}

export type RouteKnowledge = {
  state: 'known' | 'unreported' | 'pending' | 'unavailable' | 'off';
  /** The English master's wording of `labelText`, for screens that show it as it is. */
  label: string;
  /** The English master's wording of `descriptionText`. */
  description: string;
  labelText: CatalogueText;
  descriptionText: CatalogueText;
};
export const routeNames = (route: Waypoint[]) =>
  [...new Map(route.map((w) => [normalize(w.system), w.system.trim()])).values()].filter(Boolean);

const knowledge = (
  state: RouteKnowledge['state'],
  label: CatalogueKey,
  description: CatalogueKey,
  values?: CatalogueValues,
): RouteKnowledge => {
  const labelText = { key: label },
    descriptionText = { key: description, values };
  return {
    state,
    label: englishText(labelText),
    description: englishText(descriptionText),
    labelText,
    descriptionText,
  };
};

export function routeKnowledge(
  waypoint: Waypoint,
  report: ProviderResult | undefined,
  enabled: boolean,
  pending = false,
  failed = false,
  replay = false,
): RouteKnowledge {
  if (!enabled)
    return replay
      ? knowledge(
          'off',
          'common:routeKnowledge.label.replay',
          'common:routeKnowledge.description.replay',
        )
      : knowledge(
          'off',
          'common:routeKnowledge.label.off',
          'common:routeKnowledge.description.off',
        );
  const row =
    report?.provider === 'EDSM'
      ? routeSystems(report).find((r) => normalize(r.name) === normalize(waypoint.system))
      : undefined;
  const fresh = report && Date.parse(report.expires_at) > Date.now();
  const matches = !row?.address || !waypoint.address || row.address === waypoint.address;
  if (fresh && matches && typeof row?.known === 'boolean') {
    const checked = { checked: report.retrieved_at };
    return row.known
      ? knowledge(
          'known',
          'common:routeKnowledge.label.known',
          'common:routeKnowledge.description.known',
          checked,
        )
      : knowledge(
          'unreported',
          'common:routeKnowledge.label.unreported',
          'common:routeKnowledge.description.unreported',
          checked,
        );
  }
  return pending && !failed
    ? knowledge(
        'pending',
        'common:routeKnowledge.label.pending',
        'common:routeKnowledge.description.pending',
      )
    : knowledge(
        'unavailable',
        'common:routeKnowledge.label.unavailable',
        'common:routeKnowledge.description.unavailable',
      );
}
