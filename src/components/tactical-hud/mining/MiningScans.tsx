import { useTranslation } from 'react-i18next';
import { scanMinerals, type Scan, type TripEntry } from '../../../lib/tactical-hud/mining';
import { miningGameLabel, useGameTermLocale } from '../../../localization/terminology/presentation';
import { Button } from '../../ui/button';
import { Field } from '../HudControls';
import { ScanReadout } from './MiningScanReadout';
import type { MiningLive } from './use-mining-detail';
import { useMiningReadout } from './use-mining-readout';
import { useScanResults, type ScanSearch } from './use-scan-results';

type Props = {
  last: Scan | null;
  scans: readonly Scan[];
  busy: boolean;
  control: MiningLive['control'];
  entries: readonly TripEntry[];
  search: ScanSearch;
  change: (search: ScanSearch) => void;
};

/** The last prospector scan and the searchable scan history. */
export function MiningScans({ last, scans, busy, control, entries, search, change }: Props) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const { time, scanSubject } = useMiningReadout();
  const results = useScanResults(scans, search);
  return (
    <>
      <h4>{l10n('miningIntelligence.heading.lastProspectorScan')}</h4>
      {last ? (
        <>
          <ScanReadout scan={last} />
          <Button variant="outline" disabled={busy} onClick={() => void control('clearScan')}>
            {l10n('miningIntelligence.action.clearLastScan')}
          </Button>
        </>
      ) : (
        <p>{l10n('miningIntelligence.text.waitingForNew')}</p>
      )}
      <h4>{l10n('miningIntelligence.heading.scanHistory')}</h4>
      <ScanFilters scans={scans} entries={entries} search={search} change={change} />
      {results.length === 0 && (
        <p>
          {scans.length
            ? l10n('miningIntelligence.text.noScansMatch')
            : l10n('miningIntelligence.text.noRecordedScans')}
        </p>
      )}
      {results.map((scan) => (
        <details key={scan.id}>
          <summary>
            {time(scan.at)} · {scanSubject(scan) ?? l10n('miningIntelligence.text.materialContent')}
            {scan.cached ? l10n('miningIntelligence.text.recoveredJournal') : ''}
          </summary>
          <ScanReadout scan={scan} />
        </details>
      ))}
    </>
  );
}

function ScanFilters({
  scans,
  entries,
  search,
  change,
}: Pick<Props, 'scans' | 'entries' | 'search' | 'change'>) {
  // WHY: the scan history's filters, one run of fields in display order.
  const { t: l10n } = useTranslation(['mining', 'common']);
  const termLocale = useGameTermLocale();
  const { time } = useMiningReadout();
  return (
    <>
      <Field label={l10n('miningIntelligence.label.searchScanHistory')}>
        <input
          value={search.query}
          onChange={(e) => change({ ...search, query: e.target.value })}
        />
      </Field>
      <Field label={l10n('miningIntelligence.label.mineralFilter')}>
        <select
          value={search.mineral}
          onChange={(e) => change({ ...search, mineral: e.target.value })}
        >
          <option value="">{l10n('miningIntelligence.option.allMinerals')}</option>
          {scanMinerals(scans).map((id) => (
            <option key={id} value={id}>
              {miningGameLabel(termLocale, id)}
            </option>
          ))}
        </select>
      </Field>
      <RecommendationFilter search={search} change={change} />
      <Field label={l10n('miningIntelligence.label.tripFilter')}>
        <select value={search.trip} onChange={(e) => change({ ...search, trip: e.target.value })}>
          <option value="">{l10n('miningIntelligence.option.allTrips')}</option>
          {entries.map(({ trip }) => (
            <option key={trip.id} value={trip.id}>
              {time(trip.startedAt)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={l10n('miningIntelligence.label.sortScans')}>
        <select value={search.order} onChange={(e) => change({ ...search, order: e.target.value })}>
          <option value="recent">{l10n('miningIntelligence.option.mostRecent')}</option>
          <option value="concentration">
            {l10n('miningIntelligence.option.highestReportedConcentration')}
          </option>
        </select>
      </Field>
    </>
  );
}

function RecommendationFilter({ search, change }: Pick<Props, 'search' | 'change'>) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  return (
    <Field label={l10n('miningIntelligence.label.recommendationFilter')}>
      <select
        value={search.recommendation}
        onChange={(e) => change({ ...search, recommendation: e.target.value })}
      >
        <option value="">{l10n('miningIntelligence.option.allRecommendations')}</option>
        <option value="excellent">{l10n('miningIntelligence.option.excellent')}</option>
        <option value="recommended">{l10n('miningIntelligence.option.recommended')}</option>
        <option value="optional">{l10n('miningIntelligence.option.optional')}</option>
        <option value="skip">{l10n('miningIntelligence.option.skip')}</option>
        <option value="insufficientData">
          {l10n('miningIntelligence.option.insufficientData')}
        </option>
      </select>
    </Field>
  );
}
