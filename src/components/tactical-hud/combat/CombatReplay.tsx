import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { hudReplay, type ReplayFrame } from '../../../lib/tactical-hud/client';
import { journalEventText } from '../../../lib/tactical-hud/copy';
import { Button } from '../../ui/button';
import { Readout } from '../HudControls';
import { useCombatText } from './use-combat-text';

/** The demonstration combat journal replay, stepped one event at a time. */
export function CombatReplay() {
  const { l10n } = useCombatText();
  const [cursor, setCursor] = useState<number | null>(null);
  const query = useQuery({
    queryKey: ['combat-intelligence-replay', cursor],
    queryFn: () => hudReplay('Combat intelligence', cursor ?? 0),
    enabled: cursor !== null,
  });
  const frame = query.data;
  return (
    <section aria-label={l10n('combatReplay.accessible.combatJournalReplay')}>
      <h3>{l10n('combatReplay.heading.combatJournalReplay')}</h3>
      <div className="tactical-hud-actions">
        <Button
          variant="outline"
          size="sm"
          disabled={query.isFetching}
          onClick={() => setCursor(cursor === null ? 1 : 0)}
        >
          {cursor === null
            ? l10n('combatReplay.action.loadDemoData')
            : l10n('combatReplay.action.restartReplay')}
        </Button>
        {frame && (
          <Button
            size="sm"
            disabled={frame.cursor >= frame.total || query.isFetching}
            onClick={() => setCursor(frame.cursor + 1)}
          >
            {l10n('combatReplay.action.nextJournalEvent')}
          </Button>
        )}
      </div>
      {query.isError && <p role="alert">{l10n('combatReplay.text.combatReplayCould')}</p>}
      {frame && <ReplayFrameView frame={frame} />}
    </section>
  );
}

function ReplayFrameView({ frame }: { frame: ReplayFrame }) {
  const { l10n, credits, unavailable } = useCombatText();
  const detail = frame.combatDetail;
  return (
    <Readout
      values={[
        [
          l10n('combatReplay.label.demoData'),
          l10n('combatReplay.message.eventCount', { cursor: frame.cursor, total: frame.total }),
        ],
        [
          l10n('combatReplay.label.event'),
          frame.last ? journalEventText(frame.last) : l10n('combatReplay.text.startOfReplay'),
        ],
        [
          l10n('combatReplay.label.targetLock'),
          frame.view.facts['combat.target'] ? l10n('combatReplay.text.reported') : unavailable,
        ],
        [l10n('combatReplay.label.bountiesEarned'), credits(detail?.totals.bountiesEarned)],
        [l10n('combatReplay.label.bondsEarned'), credits(detail?.totals.bondsEarned)],
        [
          l10n('combatReplay.label.recordedBountiesRedeemed'),
          credits(detail?.totals.bountiesRedeemed),
        ],
        [
          l10n('combatReplay.label.estimatedMissionProgress'),
          detail?.summary.mission?.estimate ?? unavailable,
        ],
      ]}
    />
  );
}
