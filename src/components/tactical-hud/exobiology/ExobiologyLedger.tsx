import { balanceLabels, type ExobiologyDetail } from '../../../lib/tactical-hud/exobiology';
import { Button } from '../../ui/button';
import { Readout } from '../HudControls';
import type { ExobiologyLive } from './use-exobiology-detail';
import { useExobiologyReadout } from './use-exobiology-readout';

type Details = ExobiologyDetail['details'];
type Control = ExobiologyLive['control'];

/** Unsold and sold organic data: the inventory, each organic record and each Vista Genomics sale. */
export function ExobiologyLedger({
  data,
  details,
  busy,
  control,
}: {
  data: ExobiologyDetail;
  details: Details;
  busy: boolean;
  control: Control;
}) {
  const { l10n } = useExobiologyReadout();
  return (
    <>
      <InventoryReadout data={data} />
      <p>{l10n('exobiologyIntelligence.text.firstLoggedEligibility')}</p>
      <h4>{l10n('exobiologyIntelligence.heading.organicRecords')}</h4>
      {details.ledger.map((row) => (
        <OrganicRecord key={row.entry.id} row={row} busy={busy} control={control} />
      ))}
      <h4>{l10n('exobiologyIntelligence.heading.vistaGenomicsSales')}</h4>
      {details.sales.map((sale) => (
        <VistaSale key={sale.id} sale={sale} />
      ))}
    </>
  );
}

function InventoryReadout({ data }: { data: ExobiologyDetail }) {
  const { l10n, credits, unavailable } = useExobiologyReadout();
  return (
    <Readout
      values={[
        [
          l10n('exobiologyIntelligence.reading.unsoldBaseEstimate'),
          credits(data.inventory?.baseEstimate),
        ],
        [
          l10n('exobiologyIntelligence.reading.conditionalBonus'),
          credits(data.inventory?.conditionalBonus),
        ],
        [
          l10n('exobiologyIntelligence.reading.uncertainRecords'),
          data.inventory?.uncertain ?? unavailable,
        ],
        [
          l10n('exobiologyIntelligence.reading.reconciledLosses'),
          data.inventory?.lost ?? unavailable,
        ],
        [
          l10n('exobiologyIntelligence.reading.unknownBasePrices'),
          data.inventory?.unknownPrices ?? unavailable,
        ],
        [l10n('exobiologyIntelligence.reading.recordedSaleBase'), credits(data.baseSales)],
        [l10n('exobiologyIntelligence.reading.recordedBonuses'), credits(data.bonuses)],
        [
          l10n('exobiologyIntelligence.reading.saleLinesNeedingReconciliation'),
          data.incompleteSales,
        ],
      ]}
    />
  );
}

function OrganicRecord({
  row: { entry, bodyName },
  busy,
  control,
}: {
  row: Details['ledger'][number];
  busy: boolean;
  control: Control;
}) {
  const { l10n, term, moment, credits } = useExobiologyReadout();
  return (
    <details>
      <summary>
        {term('species', entry.species, entry.speciesName)} ·{' '}
        {bodyName || l10n('exobiologyIntelligence.text.bodyNumber', { id: entry.body.id })} ·{' '}
        {l10n(balanceLabels[entry.status])}
      </summary>
      <Readout
        values={[
          [l10n('exobiologyIntelligence.reading.analysisRecorded'), moment(entry.at)],
          [l10n('exobiologyIntelligence.reading.referenceBase'), credits(entry.baseEstimate)],
          [
            l10n('exobiologyIntelligence.reading.evidence'),
            entry.cached
              ? l10n('exobiologyIntelligence.text.journalHistory')
              : l10n('exobiologyIntelligence.text.journalObservation'),
          ],
        ]}
      />
      {entry.status === 'uncertain' && (
        <div className="tactical-hud-actions">
          {(['lost', 'sold', 'unsold'] as const).map((status) => (
            <Button
              key={status}
              disabled={busy}
              size="sm"
              variant="outline"
              onClick={() => void control('reconcile', { id: entry.id, status })}
            >
              {l10n('exobiologyIntelligence.action.markStatus', {
                status: l10n(balanceLabels[status]),
              })}
            </Button>
          ))}
        </div>
      )}
    </details>
  );
}

function VistaSale({ sale }: { sale: Details['sales'][number] }) {
  const { l10n, term, moment, credits } = useExobiologyReadout();
  return (
    <details>
      <summary>
        {moment(sale.at)} ·{' '}
        {sale.station ?? sale.system ?? l10n('exobiologyIntelligence.text.stationUnreported')}
      </summary>
      {sale.lines.map((line, index) => (
        <p key={index}>
          {l10n('exobiologyIntelligence.text.saleLine', {
            species:
              line.species === null
                ? l10n('exobiologyIntelligence.text.speciesUnreported')
                : term('species', line.species, line.species),
            base: credits(line.base),
            bonus: credits(line.bonus),
            attribution: line.matched
              ? l10n('exobiologyIntelligence.text.uniqueRecordedMatch')
              : l10n('exobiologyIntelligence.text.attributionUnresolved'),
          })}
        </p>
      ))}
    </details>
  );
}
