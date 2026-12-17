import type { CombatIntelligenceView } from '../../../lib/generated/CombatIntelligenceView';
import type { OperationRecord } from '../../../lib/generated/OperationRecord';
import { engagementOutcome, engagementSource } from '../../../lib/tactical-hud/combat';
import { attackTargetText } from '../../../lib/tactical-hud/copy';
import { gameLabel, useGameTermLocale } from '../../../localization/terminology/presentation';
import { Button } from '../../ui/button';
import { Readout } from '../HudControls';
import { useCombatText } from './use-combat-text';

type Session = NonNullable<CombatIntelligenceView['summary']['session']>;

/** The current combat session with its start and end controls, past sessions and recent combat events. */
export function CombatSessions({
  data,
  session,
  running,
  busy,
  act,
}: {
  data: CombatIntelligenceView;
  session: Session;
  running: boolean;
  busy: boolean;
  act: (request: 'start' | 'stop') => void;
}) {
  const { l10n, moment } = useCombatText();
  return (
    <>
      <h3>{l10n('combatIntelligence.heading.combatSessions')}</h3>
      <div className="tactical-hud-actions">
        <Button size="sm" disabled={busy || running} onClick={() => act('start')}>
          {l10n('combatIntelligence.action.startCombatSession')}
        </Button>
        <Button variant="outline" size="sm" disabled={busy || !running} onClick={() => act('stop')}>
          {l10n('combatIntelligence.action.endCombatSession')}
        </Button>
      </div>
      <SessionReadout session={session} running={running} />
      {data.sessions.map((row) => (
        <details key={`${row.session.started}-${row.session.ended}`}>
          <summary>
            {moment(row.session.started)} ·{' '}
            {row.system || l10n('combatIntelligence.text.systemUnreported')}
          </summary>
          <Readout
            values={[
              [l10n('combatIntelligence.label.ended'), moment(row.session.ended)],
              [
                l10n('combatIntelligence.label.bountyAwards'),
                row.session.counts.bounty_awards ?? 0,
              ],
              [l10n('combatIntelligence.label.bondAwards'), row.session.counts.bond_awards ?? 0],
              [l10n('combatIntelligence.label.losses'), row.session.counts.own_losses ?? 0],
            ]}
          />
        </details>
      ))}
      {data.engagements.length > 0 && <Engagements rows={data.engagements} />}
    </>
  );
}

function SessionReadout({ session, running }: { session: Session; running: boolean }) {
  const { l10n, credits, moment } = useCombatText();
  const { counts } = session;
  return (
    <Readout
      values={[
        [
          l10n('combatIntelligence.label.session'),
          running ? l10n('combatIntelligence.text.active') : l10n('combatIntelligence.text.idle'),
        ],
        [l10n('combatIntelligence.label.started'), moment(session.started)],
        [l10n('combatIntelligence.label.bountyAwards'), counts.bounty_awards ?? 0],
        [l10n('combatIntelligence.label.bondAwards'), counts.bond_awards ?? 0],
        [l10n('combatIntelligence.label.pvpKills'), counts.pvp_kills ?? 0],
        [l10n('combatIntelligence.label.attacksReported'), counts.attacks ?? 0],
        [l10n('combatIntelligence.label.ownLosses'), counts.own_losses ?? 0],
        [l10n('combatIntelligence.label.bountiesEarned'), credits(counts.bounty_credits ?? 0)],
        [l10n('combatIntelligence.label.bondsEarned'), credits(counts.bond_credits ?? 0)],
      ]}
    />
  );
}

function Engagements({ rows }: { rows: readonly OperationRecord[] }) {
  const { l10n, moment } = useCombatText();
  const termLocale = useGameTermLocale();
  const sourceText = (row: OperationRecord) => {
    const source = engagementSource(row);
    if (source === 'thargoid') return gameLabel(termLocale, 'allegiance', 'Thargoid', 'Thargoid');
    if (source === 'player') return l10n('combatIntelligence.text.player');
    return source === 'npc' ? l10n('combatIntelligence.text.npc') : undefined;
  };
  return (
    <details>
      <summary>{l10n('combatIntelligence.text.recentCombatEvents')}</summary>
      <ul className="tactical-combat-entries">
        {rows.map((row) => (
          <li key={row.id}>
            <strong>{l10n(engagementOutcome(row))}</strong>
            <small>
              {[
                moment(row.timestamp),
                row.system,
                sourceText(row),
                attackTargetText(row.data.Target),
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </li>
        ))}
      </ul>
    </details>
  );
}
