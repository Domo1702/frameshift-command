import type { ParseKeys } from 'i18next';
import type { CombatMissionView } from '../../../lib/generated/CombatMissionView';
import type { MissionStatus } from '../../../lib/generated/MissionStatus';
import { Button } from '../../ui/button';
import { Readout } from '../HudControls';
import { useCombatText } from './use-combat-text';

const missionStatuses = {
  Active: 'missionDetails.status.active',
  'Not in latest active snapshot': 'missionDetails.status.notInLatestSnapshot',
  Completed: 'missionDetails.status.completed',
  Failed: 'missionDetails.status.failed',
  Abandoned: 'missionDetails.status.abandoned',
  Unknown: 'missionDetails.status.unknown',
} as const satisfies Record<MissionStatus, ParseKeys<'combat'>>;

/** One combat mission's terms and estimated progress, with a form to record the count checked in game. */
export function MissionDetails({
  mission,
  reconcile,
}: {
  mission: CombatMissionView;
  reconcile?: (count: number) => void;
}) {
  const { l10n, moment, unreported, unavailable } = useCombatText();
  const progress =
    mission.estimate == null ? unavailable : mission.estimate + ' / ' + (mission.objective ?? '?');
  return (
    <details>
      <summary>
        {mission.name} ·{' '}
        {mission.expired
          ? l10n('missionDetails.text.deadlinePassed')
          : mission.status
            ? l10n(missionStatuses[mission.status])
            : l10n('common:status.unknown')}
      </summary>
      <Readout
        values={[
          [l10n('missionDetails.label.issuer'), mission.issuer ?? unreported],
          [l10n('missionDetails.label.targetFaction'), mission.targetFaction ?? unreported],
          [l10n('missionDetails.label.destination'), mission.destination ?? unreported],
          [l10n('missionDetails.label.deadline'), moment(mission.expiresAt)],
          [l10n('missionDetails.label.requiredCount'), mission.objective ?? unreported],
          [l10n('missionDetails.label.estimatedProgress'), progress],
          [
            l10n('missionDetails.label.manuallyVerifiedCount'),
            mission.adjustment?.reportedProgress ?? unreported,
          ],
          [
            l10n('missionDetails.label.assignment'),
            mission.wing
              ? l10n('missionDetails.text.wing')
              : l10n('missionDetails.text.soloOrUnreported'),
          ],
        ]}
      />
      {reconcile && mission.status === 'Active' && !mission.expired && (
        <CheckedCountForm mission={mission} reconcile={reconcile} />
      )}
    </details>
  );
}

function CheckedCountForm({
  mission,
  reconcile,
}: {
  mission: CombatMissionView;
  reconcile: (count: number) => void;
}) {
  const { l10n } = useCombatText();
  return (
    <form
      className="tactical-combat-fields"
      onSubmit={(event) => {
        event.preventDefault();
        const count = new FormData(event.currentTarget).get('verified-count');
        if (typeof count === 'string' && count !== '') reconcile(Number(count));
      }}
    >
      <label className="tactical-hud-field">
        <span>{l10n('missionDetails.text.countCheckedGame')}</span>
        <input
          name="verified-count"
          type="number"
          min="0"
          max={mission.objective ?? 10000}
          required
          defaultValue={mission.adjustment?.reportedProgress}
        />
      </label>
      <Button type="submit" size="sm">
        {l10n('missionDetails.action.recordCheckedCount')}
      </Button>
    </form>
  );
}
