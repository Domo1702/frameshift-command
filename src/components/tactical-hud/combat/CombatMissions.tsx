import type { CombatIntelligenceView } from '../../../lib/generated/CombatIntelligenceView';
import { MissionDetails } from './CombatMissionDetails';
import { useCombatText } from './use-combat-text';

/** The combat missions, each with its checked-count form while saving is possible, and the checked-count audit. */
export function CombatMissions({
  data,
  reconcile,
}: {
  data: CombatIntelligenceView;
  reconcile: ((missionId: string, count: number) => void) | undefined;
}) {
  const { l10n, moment } = useCombatText();
  return (
    <>
      <h3>{l10n('combatIntelligence.heading.combatMissions')}</h3>
      <p>{l10n('combatIntelligence.text.checkEstimatedProgress')}</p>
      {data.missions.length === 0 && (
        <p>{l10n('combatIntelligence.text.noMassacreAssassination')}</p>
      )}
      {data.missions.map((mission) => (
        <MissionDetails
          key={mission.id}
          mission={mission}
          reconcile={reconcile && ((count) => reconcile(mission.id, count))}
        />
      ))}
      {data.adjustments.length > 0 && (
        <details>
          <summary>{l10n('combatIntelligence.text.manualCountAudit')}</summary>
          <ul className="tactical-combat-entries">
            {data.adjustments.map((row) => (
              <li key={`${row.missionId}-${row.at}-${row.reportedProgress}`}>
                <strong>
                  {l10n('combatIntelligence.message.mission', {
                    missionId: row.missionId,
                    reportedProgress: row.reportedProgress,
                  })}
                </strong>
                <small>{moment(row.at)}</small>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
