import type { Commander, JournalRecord } from '../../lib/types';
import type { ExplorerIndex, Waypoint } from '../../lib/explorer';
import type { ExplorerSession } from '../../lib/explorer-workspace';
import { ExplorerSimpleOverview } from './ExplorerSimpleOverview';

export type ExplorerOverviewProps = {
  c?: Commander;
  demo: boolean;
  index: ExplorerIndex;
  bodies: JournalRecord[];
  route: Waypoint[];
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
  return <ExplorerSimpleOverview {...props} />;
}
