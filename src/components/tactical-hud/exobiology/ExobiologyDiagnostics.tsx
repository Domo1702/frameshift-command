import { desktop } from '../../../lib/bridge';
import { isOneOf, keysOf } from '../../../lib/closed-sets';
import { downloadFile } from '../../../lib/tactical-hud/download';
import {
  balanceLabels,
  exobiologyDiagnostics,
  type ExobiologyDetail,
} from '../../../lib/tactical-hud/exobiology';
import { Button } from '../../ui/button';
import { Field, Readout } from '../HudControls';
import { Compass, SampleReadout } from './ExobiologyReadouts';
import { replayFixtures, type ExobiologyReplay } from './use-exobiology-replay';
import { useExobiologyReadout } from './use-exobiology-readout';

/** What the Exobiology reader observed and ignored, a redacted export, the isolated replay and the audit trail. */
export function ExobiologyDiagnostics({
  data,
  busy,
  replay,
}: {
  data: ExobiologyDetail | null;
  busy: boolean;
  replay: ExobiologyReplay;
}) {
  const { l10n, moment } = useExobiologyReadout();
  const details = data?.details;
  return (
    <>
      {details && (
        <Readout
          values={[
            [
              l10n('exobiologyIntelligence.reading.lastBiologicalObservation'),
              moment(details.eventAt),
            ],
            [l10n('exobiologyIntelligence.reading.ignoredEvents'), details.ignored],
            [
              l10n('exobiologyIntelligence.reading.samplesWithoutCoordinates'),
              details.missingCoordinates,
            ],
            [l10n('exobiologyIntelligence.reading.storedLedgerEntries'), details.ledgerCount],
          ]}
        />
      )}
      {data && details && (
        <Button
          variant="outline"
          onClick={() =>
            downloadFile(
              'frameshift-exobiology-diagnostics.json',
              JSON.stringify(exobiologyDiagnostics(data), null, 2),
              'application/json',
            )
          }
        >
          {l10n('exobiologyIntelligence.action.exportRedactedDiagnostics')}
        </Button>
      )}
      <ReplayControls busy={busy} replay={replay} />
      {replay.replay && <ReplayView replay={replay.replay} step={replay.step} />}
      {details && (
        <details>
          <summary>{l10n('exobiologyIntelligence.text.reconciliationHistory')}</summary>
          {details.audit.map((row, i) => (
            <p key={row.at + ':' + i}>
              {moment(row.at)} · {l10n(`exobiologyIntelligence.audit.${row.event}`)}
              {row.event === 'manualReconciliation' ? ' · ' + l10n(balanceLabels[row.status]) : ''}
            </p>
          ))}
        </details>
      )}
    </>
  );
}

function ReplayControls({ busy, replay }: { busy: boolean; replay: ExobiologyReplay }) {
  const { l10n } = useExobiologyReadout();
  const { scenario, choose, step, replayTo } = replay;
  return (
    <>
      <h4>{l10n('exobiologyIntelligence.heading.isolatedReplay')}</h4>
      <Field label={l10n('exobiologyIntelligence.label.exobiologyReplayScenario')}>
        <select
          value={scenario}
          disabled={busy}
          onChange={(event) => {
            if (isOneOf(keysOf(replayFixtures), event.target.value)) choose(event.target.value);
          }}
        >
          {keysOf(replayFixtures).map((key) => (
            <option key={key} value={key}>
              {l10n(replayFixtures[key])}
            </option>
          ))}
        </select>
      </Field>
      <div className="tactical-hud-actions">
        <Button disabled={!desktop || busy} onClick={() => void replayTo(0)}>
          {l10n('exobiologyIntelligence.action.loadReplay')}
        </Button>
        <Button
          variant="outline"
          disabled={busy || !replay.replay || step === 0}
          onClick={() => void replayTo(step - 1)}
        >
          {l10n('exobiologyIntelligence.action.previousEvent')}
        </Button>
        <Button
          variant="outline"
          disabled={busy || !replay.replay || step >= replay.replay.eventCount}
          onClick={() => void replayTo(step + 1)}
        >
          {l10n('exobiologyIntelligence.action.nextEvent')}
        </Button>
      </div>
    </>
  );
}

function ReplayView({
  replay,
  step,
}: {
  replay: ExobiologyDetail & { eventCount: number };
  step: number;
}) {
  const { l10n, credits } = useExobiologyReadout();
  return (
    <>
      <Readout
        values={[
          [l10n('exobiologyIntelligence.reading.simulatedEvent'), step + ' / ' + replay.eventCount],
          [
            l10n('exobiologyIntelligence.reading.recordedSales'),
            credits(replay.baseSales + replay.bonuses),
          ],
          [
            l10n('exobiologyIntelligence.reading.uncertainRecords'),
            replay.inventory?.uncertain ?? 0,
          ],
        ]}
      />
      {replay.chain && <SampleReadout chain={replay.chain} />}
      {replay.guidance && <Compass {...replay} />}
    </>
  );
}
