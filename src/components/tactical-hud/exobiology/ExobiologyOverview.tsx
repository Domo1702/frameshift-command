import { expeditionLabels, type ExobiologyDetail } from '../../../lib/tactical-hud/exobiology';
import { Button } from '../../ui/button';
import { Readout } from '../HudControls';
import { SampleReadout } from './ExobiologyReadouts';
import { useExobiologyReadout } from './use-exobiology-readout';

/** Where the commander is, the expedition, signals and value at a glance, and the sample under way. */
export function ExobiologyOverview({
  data,
  openLayout,
}: {
  data: ExobiologyDetail;
  openLayout: () => void;
}) {
  const { l10n, unavailable, unreported, credits, moment } = useExobiologyReadout();
  const trip = data.trip;
  return (
    <>
      <Readout
        values={[
          [
            l10n('exobiologyIntelligence.reading.expedition'),
            trip
              ? trip.name + ' · ' + l10n(expeditionLabels[trip.status])
              : l10n('exobiologyIntelligence.text.idle'),
          ],
          [l10n('exobiologyIntelligence.reading.system'), data.survey?.system || unavailable],
          [l10n('exobiologyIntelligence.reading.body'), data.survey?.body || unavailable],
          [
            l10n('exobiologyIntelligence.reading.surfacePosition'),
            data.position
              ? l10n('exobiologyIntelligence.text.observedAt', {
                  time: moment(data.position.point.at),
                })
              : l10n('exobiologyIntelligence.text.awaitingObservation'),
          ],
          [
            l10n('exobiologyIntelligence.reading.biologicalSignals'),
            data.survey?.signals ?? unreported,
          ],
          [l10n('exobiologyIntelligence.reading.expeditionAnalyses'), trip?.analyses ?? 0],
          [
            l10n('exobiologyIntelligence.reading.unsoldBaseEstimate'),
            credits(data.inventory?.baseEstimate),
          ],
          [
            l10n('exobiologyIntelligence.reading.vistaRecorded'),
            credits(data.baseSales + data.bonuses),
          ],
        ]}
      />
      {data.chain && <SampleReadout chain={data.chain} />}
      <Button variant="outline" onClick={openLayout}>
        {l10n('exobiologyIntelligence.action.openHudLayout')}
      </Button>
    </>
  );
}
