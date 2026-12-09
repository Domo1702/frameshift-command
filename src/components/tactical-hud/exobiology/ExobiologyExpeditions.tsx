import { csvTable } from '../../../lib/tactical-hud/csv';
import { downloadFile } from '../../../lib/tactical-hud/download';
import {
  expeditionLabels,
  expeditionMeasures,
  type DetailedExpedition,
  type ExobiologyDetail,
} from '../../../lib/tactical-hud/exobiology';
import { englishLocale } from '../../../localization/locale-registry';
import { Button } from '../../ui/button';
import { Field, Readout } from '../HudControls';
import type { ExobiologyLive } from './use-exobiology-detail';
import { useExobiologyReadout } from './use-exobiology-readout';

type Readings = ReturnType<typeof useExobiologyReadout>;
type ExportFormat = 'json' | 'csv' | 'txt';

/** The expedition the commander names and runs, and any expedition's figures and exports. */
export function ExobiologyExpeditions({
  data,
  busy,
  control,
  name,
  setName,
  selectedId,
  select,
}: {
  data: ExobiologyDetail;
  busy: boolean;
  control: ExobiologyLive['control'];
  name: string;
  setName: (name: string) => void;
  selectedId: string;
  select: (id: string) => void;
}) {
  const { l10n } = useExobiologyReadout();
  const trip = data.trip;
  const expeditions = [...(trip ? [trip] : []), ...data.details.expeditions];
  const selected = expeditions.find((row) => row.id === selectedId) ?? expeditions[0];
  return (
    <>
      <Field label={l10n('exobiologyIntelligence.label.expeditionName')}>
        <input maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <ExpeditionActions trip={trip} name={name} busy={busy} control={control} />
      {selected && (
        <>
          <Field label={l10n('exobiologyIntelligence.label.viewExpedition')}>
            <select value={selected.id} onChange={(event) => select(event.target.value)}>
              {expeditions.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name} · {l10n(expeditionLabels[row.status])}
                </option>
              ))}
            </select>
          </Field>
          <ExpeditionReadout expedition={selected} />
          <ExpeditionExports expedition={selected} />
        </>
      )}
    </>
  );
}

function ExpeditionActions({
  trip,
  name,
  busy,
  control,
}: {
  trip: ExobiologyDetail['trip'];
  name: string;
  busy: boolean;
  control: ExobiologyLive['control'];
}) {
  const { l10n } = useExobiologyReadout();
  if (!trip)
    return (
      <div className="tactical-hud-actions">
        <Button disabled={busy || !name.trim()} onClick={() => void control('start', name)}>
          {l10n('exobiologyIntelligence.action.startExpedition')}
        </Button>
      </div>
    );
  return (
    <div className="tactical-hud-actions">
      <Button
        size="sm"
        variant="outline"
        disabled={busy || !name.trim()}
        onClick={() => void control('rename', name)}
      >
        {l10n('exobiologyIntelligence.action.renameExpedition')}
      </Button>
      {trip.status === 'active' ? (
        <Button disabled={busy} onClick={() => void control('pause')}>
          {l10n('exobiologyIntelligence.action.pauseExpedition')}
        </Button>
      ) : (
        <Button disabled={busy} onClick={() => void control('resume')}>
          {l10n('exobiologyIntelligence.action.resumeExpedition')}
        </Button>
      )}
      {trip.status !== 'awaitingSale' && (
        <Button variant="outline" disabled={busy} onClick={() => void control('awaitSale')}>
          {l10n('exobiologyIntelligence.action.awaitVistaSale')}
        </Button>
      )}
      <Button variant="outline" disabled={busy} onClick={() => void control('complete')}>
        {l10n('exobiologyIntelligence.action.completeExpedition')}
      </Button>
    </div>
  );
}

function ExpeditionReadout({ expedition }: { expedition: DetailedExpedition }) {
  const { l10n, moment, duration, credits } = useExobiologyReadout();
  return (
    <Readout
      values={[
        [l10n('exobiologyIntelligence.reading.state'), l10n(expeditionLabels[expedition.status])],
        [l10n('exobiologyIntelligence.reading.started'), moment(expedition.startedAt)],
        [l10n('exobiologyIntelligence.reading.elapsed'), duration(expedition.elapsedMs)],
        [l10n('exobiologyIntelligence.reading.tracked'), duration(expedition.trackedMs)],
        [l10n('exobiologyIntelligence.reading.systemsVisited'), expedition.systemCount],
        [l10n('exobiologyIntelligence.reading.bodiesSurveyed'), expedition.bodyCount],
        [l10n('exobiologyIntelligence.reading.speciesIdentified'), expedition.speciesCount],
        [l10n('exobiologyIntelligence.reading.completedAnalyses'), expedition.analyses],
        [
          l10n('exobiologyIntelligence.reading.biologicalSignalsRecorded'),
          expedition.biologicalSignals,
        ],
        [l10n('exobiologyIntelligence.reading.interruptedChains'), expedition.interruptedChains],
        [
          l10n('exobiologyIntelligence.reading.unsoldBaseEstimate'),
          credits(expedition.inventory.baseEstimate),
        ],
        [l10n('exobiologyIntelligence.reading.attributedSaleBase'), credits(expedition.baseSales)],
        [l10n('exobiologyIntelligence.reading.attributedBonuses'), credits(expedition.bonuses)],
      ]}
    />
  );
}

function ExpeditionExports({ expedition }: { expedition: DetailedExpedition }) {
  const readings = useExobiologyReadout();
  return (
    <div className="tactical-hud-actions">
      {(['json', 'csv', 'txt'] as const).map((format) => (
        <Button
          key={format}
          variant="outline"
          onClick={() => exportExpedition(format, expedition, readings)}
        >
          {readings.l10n('exobiologyIntelligence.action.exportFormat', {
            format: format.toUpperCase(),
          })}
        </Button>
      ))}
    </div>
  );
}

function exportExpedition(
  format: ExportFormat,
  expedition: DetailedExpedition,
  { l10n, credits }: Readings,
) {
  const measures = expeditionMeasures(expedition, credits);
  // WHY: JSON and CSV are data files for other tools and keep their English column words; the text file is read by
  // the commander, in the screen language.
  const words = (lng?: string) =>
    measures.map(([measure, value, evidence]) => [
      l10n(measure, { lng }),
      value,
      typeof evidence === 'string' ? l10n(evidence, { lng }) : evidence.journal,
    ]);
  const rows = words(englishLocale);
  const name = 'frameshift-exobiology-expedition.' + format;
  if (format === 'json')
    downloadFile(
      name,
      JSON.stringify({ version: 1, expedition, evidence: rows }, null, 2),
      'application/json',
    );
  else if (format === 'csv')
    downloadFile(name, csvTable([['Measure', 'Value', 'Evidence'], ...rows]), 'text/csv');
  else
    downloadFile(
      name,
      words()
        .map(([measure, value, evidence]) =>
          l10n('exobiologyIntelligence.export.line', { measure, value, evidence }),
        )
        .join('\n'),
      'text/plain',
    );
}
