import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { MiningQuoteSource } from '../../../lib/generated/MiningQuoteSource';
import type { MiningDetail } from '../../../lib/tactical-hud/mining';
import { englishLocale } from '../../../localization/locale-registry';
import { miningGameLabel, useGameTermLocale } from '../../../localization/terminology/presentation';
import { Readout } from '../HudControls';
import { useMiningReadout } from './use-mining-readout';

/** Where the backend took a price from (`mining_intel.rs` `QuoteSource`). */
const quoteSourceKeys = {
  manual: 'miningEstimates.text.manualEstimate',
  recordedMarket: 'miningIntelligence.quoteSource.marketData',
  recordedSale: 'miningIntelligence.quoteSource.marketSale',
} as const satisfies Record<MiningQuoteSource, ParseKeys<'mining'>>;

type Valuation = NonNullable<NonNullable<MiningDetail['valuation']>['cargo']>;

/** The hold: capacity and use, what it carries, and the estimated value of cargo and production with its prices. */
export function MiningCargo({ data }: { data: MiningDetail }) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const termLocale = useGameTermLocale();
  const { count } = useMiningReadout();
  const { details } = data;
  return (
    <>
      <CargoReadout data={data} />
      {details.cargoPending && <p>{l10n('miningIntelligence.text.waitingForComplete')}</p>}
      {details.cargo?.cached && <p>{l10n('miningIntelligence.text.snapshotRecoveredJournal')}</p>}
      {details.cargo?.rows.map((row, index) => (
        <p key={row.id + index}>
          {termLocale === englishLocale ? row.name : miningGameLabel(termLocale, row.id, row.name)}{' '}
          · {count(row.count)} t{row.mission ? l10n('miningIntelligence.text.missionCargo') : ''}
          {row.stolen ? l10n('miningIntelligence.text.stolen', { count: row.stolen }) : ''}
        </p>
      ))}
      <h4>{l10n('miningIntelligence.heading.estimatedPrices')}</h4>
      {(['cargo', 'production'] as const).map((key) => {
        const valuation = data.valuation?.[key];
        return valuation && <ValuationLine key={key} kind={key} valuation={valuation} />;
      })}
      <Quotes data={data} />
    </>
  );
}

function CargoReadout({ data }: { data: MiningDetail }) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const { time, unavailable, count } = useMiningReadout();
  return (
    <Readout
      values={[
        [
          l10n('miningIntelligence.reading.shipCapacity'),
          data.capacity === null ? unavailable : count(data.capacity) + ' t',
        ],
        [
          l10n('miningIntelligence.reading.cargoUsed'),
          data.used === null ? unavailable : count(data.used) + ' t',
        ],
        [
          l10n('miningIntelligence.reading.spaceAvailable'),
          data.free === null ? unavailable : count(data.free) + ' t',
        ],
        [l10n('miningIntelligence.reading.limpets'), data.limpets ?? unavailable],
        [l10n('miningIntelligence.reading.cargoObserved'), time(data.cargoAt)],
      ]}
    />
  );
}

function ValuationLine({
  kind,
  valuation,
}: {
  kind: 'cargo' | 'production';
  valuation: Valuation;
}) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const termLocale = useGameTermLocale();
  const { credits } = useMiningReadout();
  const mineralName = (id: string) => miningGameLabel(termLocale, id, id);
  return (
    <p>
      {kind === 'cargo'
        ? l10n('miningIntelligence.text.cargoValue')
        : l10n('miningIntelligence.text.tripProductionValue')}{' '}
      · {credits(valuation.estimatedCr)}
      {valuation.partial ? l10n('miningIntelligence.text.partial') : ''}
      {valuation.missing.length > 0 && (
        <span>
          {l10n('miningIntelligence.text.missingList', {
            list: valuation.missing.map(mineralName).join(', '),
          })}
        </span>
      )}
      {valuation.stale.length > 0 && (
        <span>
          {l10n('miningIntelligence.text.staleList', {
            list: valuation.stale.map(mineralName).join(', '),
          })}
        </span>
      )}
      {valuation.demandLimited.length > 0 && (
        <span>
          {l10n('miningIntelligence.text.limitedDemandList', {
            list: valuation.demandLimited.map(mineralName).join(', '),
          })}
        </span>
      )}
    </p>
  );
}

function Quotes({ data }: { data: MiningDetail }) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const termLocale = useGameTermLocale();
  const { credits, time } = useMiningReadout();
  return Object.entries(data.valuation?.quotes ?? {}).map(([id, quote]) => (
    <p key={id}>
      {miningGameLabel(termLocale, id, id)} · {credits(quote.price)}/t ·{' '}
      {l10n(quoteSourceKeys[quote.source])} · {time(quote.at)}
      {quote.location ? ' · ' + quote.location : ''}
      {quote.demand === null ? '' : l10n('miningIntelligence.text.demand', { value: quote.demand })}
    </p>
  ));
}
