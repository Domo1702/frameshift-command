import { useTranslation } from 'react-i18next';
import type { TripEntry } from '../../../lib/tactical-hud/mining';
import { Readout } from '../HudControls';
import { useMiningReadout } from './use-mining-readout';

/** A trip's figures: profile, places, times, scan counts, yields, revenue, costs and attribution. */
export function TripReadout({ entry: { trip, summary } }: { entry: TripEntry }) {
  // WHY: one readout of a trip's figures in display order; splitting the list would scatter it.
  const { t: l10n } = useTranslation(['mining', 'common']);
  const { credits, duration, unavailable, fixed, count, percent, profileName } = useMiningReadout();
  return (
    <Readout
      values={[
        [l10n('miningIntelligence.reading.profile'), profileName(trip.profile)],
        [l10n('miningIntelligence.reading.locations'), trip.locations.join(', ') || unavailable],
        [l10n('miningIntelligence.reading.elapsed'), duration(summary.elapsedMs)],
        [l10n('miningIntelligence.reading.trackedMining'), duration(summary.trackedMs)],
        [l10n('miningIntelligence.reading.paused'), duration(summary.pausedMs)],
        [l10n('miningIntelligence.reading.scans'), summary.scans],
        [l10n('miningIntelligence.reading.qualifyingScans'), summary.qualifyingScans],
        [l10n('miningIntelligence.reading.coresCracked'), summary.cracked],
        [l10n('miningIntelligence.reading.excellentScans'), summary.excellentScans],
        [l10n('miningIntelligence.reading.skippedScans'), summary.skippedScans],
        [l10n('miningIntelligence.reading.motherlodes'), summary.motherlodes],
        [
          l10n('miningIntelligence.reading.qualifyingShare'),
          summary.successRate === null ? unavailable : percent(summary.successRate),
        ],
        [
          l10n('miningIntelligence.reading.tonnesPerLimpet'),
          summary.tonnesPerLimpet === null ? unavailable : fixed(summary.tonnesPerLimpet, 2),
        ],
        [l10n('miningIntelligence.reading.refined'), count(summary.totalRefined) + ' t'],
        [
          l10n('miningIntelligence.reading.miningRate'),
          summary.tonnesPerHour === null
            ? l10n('miningIntelligence.text.moreObservationsNeeded')
            : fixed(summary.tonnesPerHour, 1) + ' t/h',
        ],
        [l10n('miningIntelligence.heading.recordedSales'), credits(summary.saleRevenue)],
        [l10n('miningIntelligence.reading.attributedRevenue'), credits(summary.attributedRevenue)],
        [l10n('miningIntelligence.reading.limpetCosts'), credits(summary.limpetExpenses)],
        [l10n('miningIntelligence.reading.marginAfterLimpets'), credits(summary.recordedMargin)],
        [
          l10n('miningIntelligence.reading.attribution'),
          summary.attributionComplete
            ? l10n('miningIntelligence.text.salesAttributed')
            : l10n('miningIntelligence.text.incompleteOrUncertain'),
        ],
      ]}
    />
  );
}
