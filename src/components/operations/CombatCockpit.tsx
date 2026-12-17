import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';
import { Clock } from 'lucide-react';
import type { Commander } from '../../lib/types';
import type { OperationsCockpitState } from '../../lib/use-operations-cockpit';
import { useCockpitFormat } from '../../lib/use-cockpit-text';
import { useDisplayFormat } from '../../localization/use-display-format';
import { CombatPanelLayout } from '../CombatPanelLayout';
import { ActivityList } from './ActivityList';
import { Card, WarningBanner } from './CockpitParts';
import { CombatChart } from './CombatChart';
import { Loadout } from './Loadout';
import { OwnShip } from './OwnShip';
import { ScannedTarget } from './ScannedTarget';
import { SessionSummary } from './SessionSummary';
import { RecentScans } from './TargetList';

export const combatTabs = ['Live Combat', 'Targets', 'Bounties', 'History'] as const;
export type CombatTab = (typeof combatTabs)[number];
/** The award events the Bounties view lists. */
const awardEvents = ['Bounty', 'FactionKillBond', 'CapShipBond', 'RedeemVoucher'];

type CombatProps = {
  c: Commander;
  demo: boolean;
  tab: CombatTab;
  controls: ReactNode;
  cockpit: OperationsCockpitState;
};
/** The combat cockpit's view for `tab`; Live Combat takes the session controls as its toolbar. */
export function CombatCockpit({ c, demo, tab, controls, cockpit }: CombatProps) {
  const { t: l10n } = useTranslation('combat');
  const { ops, rows } = cockpit;
  if (tab === 'Live Combat')
    return <LiveCombat c={c} demo={demo} controls={controls} cockpit={cockpit} />;
  if (tab === 'Targets') return <RecentScans targets={ops.targets} />;
  if (tab === 'Bounties')
    return (
      <>
        <CombatSession c={c} cockpit={cockpit} />
        <Card title={l10n('operationsCockpit.title.awardsRedemptions')}>
          <ActivityList rows={rows.filter((r) => awardEvents.includes(r.event))} />
        </Card>
      </>
    );
  return <CombatHistory cockpit={cockpit} />;
}
/**
 * The movable live combat panels, with the warning banner above them.
 *
 * WHY: one declarative list of the six panels; split up, their order and ids would be harder to read together.
 */
function LiveCombat({ c, demo, controls, cockpit }: Omit<CombatProps, 'tab'>) {
  const { t: l10n } = useTranslation('combat');
  const { ops, rows, now } = cockpit;
  const panels = [
    {
      id: 'target' as const,
      title: l10n('operationsCockpit.title.currentScannedTarget'),
      content: <ScannedTarget target={cockpit.target} />,
    },
    {
      id: 'ship' as const,
      pinned: true,
      title: l10n('ownShip.title.myShipCombat'),
      content: <OwnShip c={c} telemetry={cockpit.telemetry} ops={ops} combat />,
    },
    {
      id: 'session' as const,
      title: l10n('sessionSummary.title.combatSession'),
      content: (
        <CombatSession c={c} cockpit={cockpit}>
          <CombatChart rows={rows} now={now} />
        </CombatSession>
      ),
    },
    {
      id: 'activity' as const,
      title: l10n('operationsCockpit.title.recentCombatEvents'),
      content: (
        <Card title={l10n('operationsCockpit.title.recentCombatEvents')}>
          <ActivityList rows={rows} />
        </Card>
      ),
    },
    {
      id: 'history' as const,
      title: l10n('operationsCockpit.title.recentScansNot'),
      content: <RecentScans targets={ops.targets} />,
    },
    {
      id: 'loadout' as const,
      title: l10n('loadout.title.weaponUtilityLoadout'),
      content: <Loadout c={c} />,
    },
  ];
  return (
    <CombatPanelLayout
      toolbar={controls}
      key={`${demo}:${c.id}`}
      scope={`${demo ? 'replay' : 'live'}:${c.id}`}
      panels={panels.filter((panel) => cockpit.show(panel.id))}
      banner={cockpit.warning ? <WarningBanner warning={cockpit.warning} /> : undefined}
    />
  );
}
function CombatSession({
  c,
  cockpit,
  children,
}: {
  c: Commander;
  cockpit: OperationsCockpitState;
  children?: ReactNode;
}) {
  return (
    <SessionSummary
      kind="combat"
      session={cockpit.session}
      c={c}
      now={cockpit.sessionNow}
      prefs={cockpit.prefs}
    >
      {children}
    </SessionSummary>
  );
}
/** Completed combat sessions and every recorded combat event. */
function CombatHistory({ cockpit }: { cockpit: OperationsCockpitState }) {
  const { t: l10n } = useTranslation('combat');
  const { ops } = cockpit;
  return (
    <>
      <Card title={l10n('operationsCockpit.title.completedCombatSessions')} icon={Clock}>
        <div className="ops-scroll ops-session-history">
          <CompletedSessions sessions={ops.sessions} />
          {!ops.sessions.some((r) => r.kind === 'combat') && (
            <p className="ops-empty">{l10n('operationsCockpit.text.noCompletedCombat')}</p>
          )}
        </div>
      </Card>
      <Card title={l10n('operationsCockpit.title.recordedOperationsHistory')}>
        <ActivityList rows={ops.recent.filter((r) => r.kind === 'combat')} />
      </Card>
    </>
  );
}
function CompletedSessions({ sessions }: { sessions: OperationsCockpitState['ops']['sessions'] }) {
  const { t: l10n } = useTranslation('combat');
  const { credits } = useCockpitFormat();
  const format = useDisplayFormat();
  return sessions
    .filter((r) => r.kind === 'combat')
    .map((r, i) => (
      <div key={`${r.session.started}:${i}`}>
        <Clock size={17} />
        <div>
          <b>
            {format.timestamp(r.session.started)} — {format.timestamp(r.session.ended)}
          </b>
          <small>
            {l10n('operationsCockpit.message.bountiesAwarded', {
              value: credits(r.session.counts.bounty_credits ?? 0),
              value2: credits(r.session.counts.bond_credits ?? 0),
            })}
          </small>
          <small>
            {l10n('operationsCockpit.message.bountiesRedeemed', {
              value: credits(r.session.counts.bounty_redeemed ?? 0),
              value2: credits(r.session.counts.bonds_redeemed ?? 0),
            })}
          </small>
        </div>
      </div>
    ));
}
