import type { Commander } from '../../lib/types';
import {
  systemId,
  type ExplorerIndex,
  type Waypoint,
  type IndexedBody,
  type IndexedSystem,
} from '../../lib/explorer';
import type { ExplorerSession } from '../../lib/explorer-workspace';
import { ExplorerSimpleOverview } from './ExplorerSimpleOverview';
import type { useRouteKnowledge } from '../../lib/use-route-knowledge';

export type ExplorerOverviewProps = {
  c?: Commander | undefined;
  demo: boolean;
  index: ExplorerIndex;
  bodies: IndexedBody[];
  route: Waypoint[];
  knowledge: ReturnType<typeof useRouteKnowledge>;
  system?: IndexedSystem;
  session: ExplorerSession;
  update: (patch: Partial<ExplorerSession>) => void;
  onRoute: () => void;
  onBody: (body: IndexedBody) => void;
  /** Opens Exobiology on a body; only its key is used, so a body known from community reports works too. */
  onBiologyBody: (body?: { key?: string }, species?: string) => void;
  onHistory: () => void;
  onSettings: () => void;
  onAllBodies: () => void;
};
export function ExplorerOverview(props: ExplorerOverviewProps) {
  return (
    <ExplorerSimpleOverview key={`${props.demo}:${props.c?.id}:${systemId(props.c)}`} {...props} />
  );
}
