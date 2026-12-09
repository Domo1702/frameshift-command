import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { hasKey } from '../../../lib/closed-sets';
import { csvTable } from '../../../lib/tactical-hud/csv';
import { downloadFile } from '../../../lib/tactical-hud/download';
import { tripCsvRows, type TripEntry } from '../../../lib/tactical-hud/mining';
import { miningGameLabel, useGameTermLocale } from '../../../localization/terminology/presentation';
import { Button } from '../../ui/button';
import { Field, Readout } from '../HudControls';
import { TripReadout } from './MiningTripReadout';
import { tripStatus } from './mining-labels';
import { useMiningReadout } from './use-mining-readout';

/** The journal's limpet types (`LaunchDrone`), named as words rather than shown as the type. */
const limpetKeys = {
  Prospector: 'miningIntelligence.limpet.Prospector',
  Collection: 'miningIntelligence.limpet.Collection',
  Hatchbreaker: 'miningIntelligence.limpet.Hatchbreaker',
  FuelTransfer: 'miningIntelligence.limpet.FuelTransfer',
  Repair: 'miningIntelligence.limpet.Repair',
  Research: 'miningIntelligence.limpet.Research',
  Decontamination: 'miningIntelligence.limpet.Decontamination',
  Recon: 'miningIntelligence.limpet.Recon',
} as const;

/** A chosen trip: its figures, production, concentrations, limpets and sales, and its exports. */
export function MiningTrips({
  entries,
  selected,
  select,
}: {
  entries: readonly TripEntry[];
  selected: TripEntry | undefined;
  select: (id: string) => void;
}) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const { time } = useMiningReadout();
  if (!selected) return <p>{l10n('miningIntelligence.text.noMiningTrips')}</p>;
  return (
    <>
      <Field label={l10n('miningIntelligence.label.miningTrip')}>
        <select value={selected.trip.id} onChange={(e) => select(e.target.value)}>
          {entries.map(({ trip, summary }) => (
            <option key={trip.id} value={trip.id}>
              {time(trip.startedAt)} · {l10n(tripStatus[summary.status])}
            </option>
          ))}
        </select>
      </Field>
      <TripReadout entry={selected} />
      <TripProduction entry={selected} />
      <TripLimpets entry={selected} />
      <TripSales entry={selected} />
      <TripExports entry={selected} />
    </>
  );
}

function TripProduction({ entry }: { entry: TripEntry }) {
  const { trip, summary } = entry;
  const { t: l10n } = useTranslation(['mining', 'common']);
  const termLocale = useGameTermLocale();
  const { time, count } = useMiningReadout();
  const mineralName = (id: string) => miningGameLabel(termLocale, id, id);
  return (
    <>
      <h4>{l10n('miningIntelligence.heading.production')}</h4>
      {Object.entries(summary.refined).map(([id, n]) => (
        <p key={id}>
          {mineralName(id)} · {count(n)} t
        </p>
      ))}
      {trip.productionTimeline.length > 0 && (
        <details>
          <summary>{l10n('miningIntelligence.text.recordedProductionOver')}</summary>
          <Readout
            values={trip.productionTimeline.map((sample) => [
              time(sample.at),
              l10n('miningIntelligence.text.cumulative', { tonnes: count(sample.total) }),
            ])}
          />
        </details>
      )}
      <TripConcentrations entry={entry} />
    </>
  );
}

function TripConcentrations({ entry: { summary } }: { entry: TripEntry }) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const termLocale = useGameTermLocale();
  const { fixed } = useMiningReadout();
  const mineralName = (id: string) => miningGameLabel(termLocale, id, id);
  return (
    <>
      <h4>{l10n('miningIntelligence.heading.concentrationStatistics')}</h4>
      {Object.entries(summary.concentrations).map(([id, n]) => (
        <details key={id}>
          <summary>
            {l10n('miningIntelligence.text.concentrationSummary', {
              mineral: mineralName(id),
              count: n.scans,
              average: fixed(n.average, 1),
              highest: fixed(n.highest, 1),
            })}
          </summary>
          <Readout
            values={n.distribution.map((count, i) => [
              i * 20 + (i === 4 ? '–100%' : '–<' + (i + 1) * 20 + '%'),
              count,
            ])}
          />
        </details>
      ))}
    </>
  );
}

function TripLimpets({ entry: { trip, summary } }: { entry: TripEntry }) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  return (
    <>
      <h4>{l10n('miningIntelligence.heading.limpetActivity')}</h4>
      <p>
        {l10n('miningIntelligence.text.limpetActivity', {
          bought: trip.limpetPurchases,
          sold: trip.limpetSales,
          synthesis: trip.limpetSynthesisEvents,
        })}
      </p>
      {Object.entries(summary.launches).map(([type, n]) => (
        <p key={type}>
          {l10n('miningIntelligence.text.recordedLaunches', {
            type: hasKey(limpetKeys, type) ? l10n(limpetKeys[type]) : type,
            count: n,
          })}
        </p>
      ))}
    </>
  );
}

function TripSales({ entry: { trip } }: { entry: TripEntry }) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const termLocale = useGameTermLocale();
  const { time, count, credits } = useMiningReadout();
  return (
    <>
      <h4>{l10n('miningIntelligence.heading.recordedSales')}</h4>
      {trip.sales.map((sale, i) => (
        <p key={sale.at + '-' + i}>
          {time(sale.at)} · {miningGameLabel(termLocale, sale.mineral, sale.mineral)} ·{' '}
          {count(sale.count)} t · {credits(sale.revenue)} ·{' '}
          {sale.attributed
            ? l10n('miningIntelligence.text.attributed')
            : l10n('miningIntelligence.text.uncertainAttribution')}
        </p>
      ))}
    </>
  );
}

function TripExports({ entry }: { entry: TripEntry }) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const readout = useMiningReadout();
  const exportTrip = (format: 'json' | 'csv' | 'txt') => {
    if (format === 'json')
      downloadFile('mining-trip.json', JSON.stringify(entry, null, 2), 'application/json');
    if (format === 'csv') downloadFile('mining-trip.csv', csvTable(tripCsvRows(entry)), 'text/csv');
    if (format === 'txt')
      downloadFile('mining-trip.txt', tripText(entry, readout, l10n), 'text/plain');
  };
  return (
    <div className="tactical-hud-actions">
      {(['json', 'csv', 'txt'] as const).map((format) => (
        <Button key={format} variant="outline" onClick={() => exportTrip(format)}>
          {l10n('miningIntelligence.action.exportFormat', { format: format.toUpperCase() })}
        </Button>
      ))}
    </div>
  );
}

/** A trip summary as text for the commander, in the screen language. */
function tripText(
  { trip, summary }: TripEntry,
  { time, credits, duration, count, profileName }: ReturnType<typeof useMiningReadout>,
  l10n: TFunction<['mining', 'common']>,
) {
  return [
    profileName(trip.profile),
    time(trip.startedAt),
    l10n(tripStatus[summary.status]),
    l10n('miningIntelligence.export.refined', {
      tonnes: count(summary.totalRefined),
      count: summary.scans,
    }),
    l10n('miningIntelligence.export.tracked', { duration: duration(summary.trackedMs) }),
    l10n('miningIntelligence.export.revenue', { credits: credits(summary.saleRevenue) }),
    l10n('miningIntelligence.export.attributed', { credits: credits(summary.attributedRevenue) }),
  ].join('\n');
}
