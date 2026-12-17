import { useTranslation } from 'react-i18next';
import type { MiningDetail } from '../../../lib/tactical-hud/mining';
import { Button } from '../../ui/button';
import { Readout } from '../HudControls';
import { methods, tripStatus } from './mining-labels';
import type { MiningLive } from './use-mining-detail';
import { useMiningReadout } from './use-mining-readout';

type Props = {
  data: MiningDetail;
  busy: boolean;
  control: MiningLive['control'];
  openLayout: () => void;
};

/** The profile, trip, latest scan and recommendation, cargo and production at a glance, and the trip controls. */
export function MiningOverview({ data, busy, control, openLayout }: Props) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const { reason } = useMiningReadout();
  return (
    <>
      <OverviewReadout data={data} />
      {data.advice && <p>{reason(data.advice)}</p>}
      {data.details?.suggestStart && (
        <p>{l10n('miningIntelligence.text.miningActivityObserved')}</p>
      )}
      <TripActions data={data} busy={busy} control={control} openLayout={openLayout} />
    </>
  );
}

function OverviewReadout({ data }: { data: MiningDetail }) {
  // WHY: one readout of the mining state in display order; splitting the list would scatter it.
  const { t: l10n } = useTranslation(['mining', 'common']);
  const { time, credits, duration, unavailable, count, advice } = useMiningReadout();
  const summary = data.trip;
  return (
    <Readout
      values={[
        [l10n('miningIntelligence.reading.profile'), data.profile],
        [l10n('miningIntelligence.reading.method'), l10n(methods[data.method])],
        [
          l10n('miningIntelligence.reading.trip'),
          summary ? l10n(tripStatus[summary.status]) : l10n('miningIntelligence.text.idle'),
        ],
        [l10n('miningIntelligence.heading.lastProspectorScan'), time(data.scan?.at ?? null)],
        [
          l10n('miningIntelligence.reading.recommendation'),
          advice(data.advice) ?? l10n('miningIntelligence.text.waitingForScan'),
        ],
        [
          l10n('miningIntelligence.reading.locationAtScan'),
          [data.scan?.system, data.scan?.body].filter(Boolean).join(' / ') || unavailable,
        ],
        [
          l10n('miningIntelligence.reading.cargoAtReport'),
          data.used === null ? unavailable : count(data.used) + ' t',
        ],
        [l10n('miningIntelligence.reading.limpetsAtReport'), data.limpets ?? unavailable],
        [
          l10n('miningIntelligence.reading.refinedThisTrip'),
          summary
            ? count(summary.totalRefined) + ' t'
            : l10n('miningIntelligence.text.noActiveTrip'),
        ],
        [
          l10n('miningIntelligence.reading.tripElapsed'),
          summary ? duration(summary.elapsedMs) : unavailable,
        ],
        [
          l10n('miningIntelligence.reading.productionEstimate'),
          credits(data.valuation?.production?.estimatedCr ?? null),
        ],
      ]}
    />
  );
}

function TripActions({ data, busy, control, openLayout }: Props) {
  // WHY: one row of trip buttons, each shown for the trip states it applies to, in display order.
  const { t: l10n } = useTranslation(['mining', 'common']);
  const summary = data.trip;
  const details = data.details;
  const profile = details?.profiles[details.selected];
  return (
    <div className="tactical-hud-actions">
      {!summary && (
        <Button disabled={busy || !data.ship} onClick={() => void control('start')}>
          {l10n('miningIntelligence.action.startTrip')}
        </Button>
      )}
      {!summary && profile?.autoStart && (
        <Button variant="outline" disabled={busy} onClick={() => void control('allowAutoStart')}>
          {l10n('miningIntelligence.action.rearmAutoStart')}
        </Button>
      )}
      {summary?.status === 'active' && (
        <Button disabled={busy} onClick={() => void control('pause')}>
          {l10n('miningIntelligence.action.pauseTrip')}
        </Button>
      )}
      {summary && ['paused', 'interrupted', 'awaitingSale'].includes(summary.status) && (
        <Button
          disabled={busy || data.ship !== details?.activeTrip?.ship}
          onClick={() => void control('resume')}
        >
          {l10n('miningIntelligence.action.resumeTrip')}
        </Button>
      )}
      {summary && ['active', 'paused'].includes(summary.status) && (
        <Button variant="outline" disabled={busy} onClick={() => void control('awaitSale')}>
          {l10n('miningIntelligence.action.awaitSale')}
        </Button>
      )}
      {summary && (
        <Button variant="outline" disabled={busy} onClick={() => void control('complete')}>
          {l10n('miningIntelligence.action.completeTrip')}
        </Button>
      )}
      <Button variant="outline" onClick={openLayout}>
        {l10n('miningIntelligence.action.openHudLayout')}
      </Button>
    </div>
  );
}
