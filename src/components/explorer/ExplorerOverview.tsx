import type { Commander, JournalRecord } from '../../lib/types';
import { systemId, type ExplorerIndex, type Waypoint } from '../../lib/explorer';
import type { ExplorerSession } from '../../lib/explorer-workspace';
import { ExplorerSimpleOverview } from './ExplorerSimpleOverview';
import type { useRouteKnowledge } from '../../lib/use-route-knowledge';

export type ExplorerOverviewProps = {
  c?: Commander;
  demo: boolean;
  index: ExplorerIndex;
  bodies: JournalRecord[];
  route: Waypoint[];
  knowledge: ReturnType<typeof useRouteKnowledge>;
  system?: JournalRecord;
  session: ExplorerSession;
  update: (patch: Partial<ExplorerSession>) => void;
  onRoute: () => void;
  onBody: (body: JournalRecord) => void;
  onBiologyBody: (body: JournalRecord, species?: string) => void;
  onHistory: () => void;
  onSettings: () => void;
  onAllBodies: () => void;
};
export function ExplorerOverview(props: ExplorerOverviewProps) {
  return (
    <ExplorerSimpleOverview key={`${props.demo}:${props.c?.id}:${systemId(props.c)}`} {...props} />
  );
}
