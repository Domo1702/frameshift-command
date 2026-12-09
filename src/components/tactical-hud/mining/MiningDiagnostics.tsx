import { useTranslation } from 'react-i18next';
import { desktop } from '../../../lib/bridge';
import type { MiningDetail } from '../../../lib/tactical-hud/mining';
import { Button } from '../../ui/button';
import { Field, Readout } from '../HudControls';
import { tripStatus } from './mining-labels';
import type { MiningReplay } from './use-mining-replay';
import { useMiningReadout } from './use-mining-readout';

/** What the Mining reader observed and rejected, and the simulated Mining journal replay. */
export function MiningDiagnostics({
  details,
  replay,
}: {
  details: MiningDetail['details'] | undefined;
  replay: MiningReplay;
}) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const { time } = useMiningReadout();
  return (
    <>
      {details && (
        <Readout
          values={[
            [l10n('miningIntelligence.reading.lastMiningEvent'), time(details.lastEventAt)],
            [l10n('miningIntelligence.reading.invalidScans'), details.invalidScans],
            [l10n('miningIntelligence.reading.invalidCargo'), details.invalidCargo],
            [l10n('miningIntelligence.reading.duplicateEvents'), details.duplicateEvents],
            [l10n('miningIntelligence.reading.storedScans'), details.scans.length],
            [l10n('miningIntelligence.reading.completedTrips'), details.history.length],
          ]}
        />
      )}
      <h4>{l10n('miningIntelligence.heading.miningJournalReplay')}</h4>
      <ReplayControls replay={replay} />
      {replay.replay && <ReplayReadout replay={replay.replay} step={replay.step} />}
    </>
  );
}

function ReplayControls({ replay }: { replay: MiningReplay }) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const { scenario, choose, step, reviewReplay } = replay;
  return (
    <>
      <Field label={l10n('miningIntelligence.label.simulatedMiningScenario')}>
        <select value={scenario} onChange={(e) => choose(e.target.value)}>
          <option value="laser">{l10n('miningIntelligence.option.laserMiningSale')}</option>
          <option value="core">{l10n('miningIntelligence.option.motherlodeCoreCracking')}</option>
          <option value="stock">{l10n('miningIntelligence.option.scanQualityChanging')}</option>
          <option value="sale">{l10n('miningIntelligence.option.mixedCargoPartial')}</option>
          <option value="recovery">
            {l10n('miningIntelligence.option.pauseDuplicateRecords')}
          </option>
        </select>
      </Field>
      <div className="tactical-hud-actions">
        <Button variant="outline" disabled={!desktop} onClick={() => void reviewReplay(0)}>
          {l10n('miningIntelligence.action.loadReplay')}
        </Button>
        <Button
          variant="outline"
          disabled={!replay.replay || step === 0}
          onClick={() => void reviewReplay(step - 1)}
        >
          {l10n('miningIntelligence.action.previousEvent')}
        </Button>
        <Button
          variant="outline"
          disabled={!replay.replay || step === replay.replay.eventCount}
          onClick={() => void reviewReplay(step + 1)}
        >
          {l10n('miningIntelligence.action.nextEvent')}
        </Button>
      </div>
    </>
  );
}

function ReplayReadout({
  replay,
  step,
}: {
  replay: MiningDetail & { eventCount: number };
  step: number;
}) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const { credits, unavailable, count, advice, scanSubject } = useMiningReadout();
  return (
    <Readout
      values={[
        [l10n('miningIntelligence.reading.simulatedEvent'), step + ' / ' + replay.eventCount],
        [
          l10n('miningIntelligence.reading.scan'),
          (replay.scan && scanSubject(replay.scan)) ?? l10n('miningIntelligence.text.waiting'),
        ],
        [
          l10n('miningIntelligence.reading.recommendation'),
          advice(replay.advice) ?? l10n('miningIntelligence.text.waiting'),
        ],
        [
          l10n('miningIntelligence.reading.shipCargo'),
          replay.used === null ? unavailable : count(replay.used),
        ],
        [
          l10n('miningIntelligence.reading.trip'),
          replay.trip ? l10n(tripStatus[replay.trip.status]) : l10n('miningIntelligence.text.idle'),
        ],
        [l10n('miningIntelligence.reading.refined'), count(replay.trip?.totalRefined ?? 0)],
        [l10n('miningIntelligence.reading.limpets'), replay.limpets ?? unavailable],
        [
          l10n('miningIntelligence.reading.recordedRevenue'),
          credits(replay.trip?.saleRevenue ?? null),
        ],
      ]}
    />
  );
}
