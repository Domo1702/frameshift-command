import { useTranslation } from 'react-i18next';
import type { ParseKeys, TFunction } from 'i18next';
import type { ReactNode } from 'react';
import { Clock } from 'lucide-react';
import type { Commander } from '../../lib/types';
import {
  manualEstimateSource,
  valuation,
  type CockpitPreferences,
  type OperationKind,
  type OperationSession,
  type PriceReference,
} from '../../lib/operations';
import { useCockpitFormat } from '../../lib/use-cockpit-text';
import { useDisplayFormat } from '../../localization/use-display-format';
import { miningGameLabel, useGameTermLocale } from '../../localization/terminology/presentation';
import { Card, Duration, Metric } from './CockpitParts';

type Estimate = ReturnType<typeof valuation>;
/** How each kind of price reference is worded, current and older than a day. */
const referenceKeys = {
  quote: {
    current: 'sessionSummary.reference.quote',
    historical: 'sessionSummary.reference.quoteHistorical',
  },
  sell: {
    current: 'sessionSummary.reference.sell',
    historical: 'sessionSummary.reference.sellHistorical',
  },
  average: {
    current: 'sessionSummary.reference.average',
    historical: 'sessionSummary.reference.averageHistorical',
  },
} as const satisfies Record<
  PriceReference['kind'],
  Record<'current' | 'historical', ParseKeys<'combat'>>
>;

type SummaryProps = {
  kind: OperationKind;
  session: OperationSession;
  c?: Commander | undefined;
  now: number;
  prefs: CockpitPreferences;
  children?: ReactNode;
};
/** A session's duration and figures: mining yields and estimated value, or combat awards and losses. */
export function SessionSummary({ kind, session, c, now, prefs, children }: SummaryProps) {
  const { t: l10n } = useTranslation('combat');
  const estimate = valuation(c, session, now);
  return (
    <Card
      title={
        kind === 'mining'
          ? l10n('sessionSummary.title.miningSession')
          : l10n('sessionSummary.title.combatSession')
      }
      icon={Clock}
      detail={
        <time>
          <Duration session={session} now={now} />
        </time>
      }
      className="ops-session"
    >
      <div className="ops-metrics">
        {kind === 'mining' ? (
          <MiningMetrics counts={session.counts} estimate={estimate} prefs={prefs} />
        ) : (
          <CombatMetrics counts={session.counts} />
        )}
      </div>
      {!session.started && (
        <p className="ops-muted">{l10n('sessionSummary.text.sessionInactiveStart')}</p>
      )}
      {children}
      {kind === 'combat' && (
        <small className="ops-muted">{l10n('sessionSummary.text.awardEventsNot')}</small>
      )}
      {prefs.estimates && kind === 'mining' && <EstimateSources estimate={estimate} />}
    </Card>
  );
}
type Counts = OperationSession['counts'];
function MiningMetrics({
  counts,
  estimate,
  prefs,
}: {
  counts: Counts;
  estimate: Estimate;
  prefs: CockpitPreferences;
}) {
  return (
    <>
      <MiningCounts counts={counts} />
      <MiningValue estimate={estimate} prefs={prefs} />
    </>
  );
}
/** What the session prospected, cracked, refined and picked up. */
function MiningCounts({ counts }: { counts: Counts }) {
  const { t: l10n } = useTranslation('combat');
  return (
    <>
      <Metric
        label={l10n('sessionSummary.label.prospectedReports')}
        value={counts.prospected ?? 0}
      />
      <Metric
        label={l10n('sessionSummary.label.reportedMotherlodes')}
        value={counts.motherlodes ?? 0}
      />
      <Metric label={l10n('sessionSummary.label.asteroidsCracked')} value={counts.cracked ?? 0} />
      <Metric label={l10n('sessionSummary.label.refinedUnits')} value={counts.refined ?? 0} />
      <Metric
        label={l10n('sessionSummary.label.cargoPickups')}
        value={counts.pickups ?? 0}
        detail={
          counts.unknown_pickup_quantity
            ? l10n('sessionSummary.text.someQuantitiesUnreported')
            : undefined
        }
      />
    </>
  );
}
/** The estimated value of what the session refined, in all and per hour, when estimates are on. */
function MiningValue({ estimate, prefs }: { estimate: Estimate; prefs: CockpitPreferences }) {
  const { t: l10n } = useTranslation('combat');
  const { credits } = useCockpitFormat();
  return (
    <>
      <Metric
        label={l10n('sessionSummary.label.estimatedRefinedValue')}
        value={
          prefs.estimates ? credits(estimate.refined) : l10n('sessionSummary.text.estimatesOff')
        }
        detail={
          estimate.refinedPartial ? l10n('sessionSummary.text.partialPricesMissing') : undefined
        }
      />
      <Metric
        label={l10n('sessionSummary.label.estimatedRefinedValueH')}
        value={
          prefs.estimates
            ? estimate.perHour == null && estimate.refined != null
              ? l10n('sessionSummary.text.firstMinute')
              : credits(estimate.perHour)
            : l10n('sessionSummary.text.estimatesOff')
        }
      />
    </>
  );
}
function CombatMetrics({ counts }: { counts: Counts }) {
  const { t: l10n } = useTranslation('combat');
  const { credits } = useCockpitFormat();
  return (
    <>
      <Metric
        label={l10n('sessionSummary.label.bountiesAwarded')}
        value={credits(counts.bounty_credits ?? 0)}
      />
      <Metric
        label={l10n('sessionSummary.label.bondsAwarded')}
        value={credits(counts.bond_credits ?? 0)}
      />
      <Metric
        label={l10n('sessionSummary.label.bountiesRedeemed')}
        value={credits(counts.bounty_redeemed ?? 0)}
      />
      <Metric
        label={l10n('sessionSummary.label.bondsRedeemed')}
        value={credits(counts.bonds_redeemed ?? 0)}
      />
      <Metric
        label={l10n('sessionSummary.label.confirmedPvpKills')}
        value={counts.pvp_kills ?? 0}
      />
      <Metric label={l10n('sessionSummary.label.ownLosses')} value={counts.own_losses ?? 0} />
    </>
  );
}
/** Which prices a mining estimate used, and which refined materials it could not price. */
function EstimateSources({ estimate }: { estimate: Estimate }) {
  const { t: l10n } = useTranslation('combat');
  const termLocale = useGameTermLocale();
  const format = useDisplayFormat();
  const source = estimate.sources
    .map((r) => referenceText(l10n, r, format.numericDate(r.at)))
    .join('; ');
  return (
    <small className="ops-muted">
      {estimate.sources.length
        ? estimate.partial
          ? l10n('sessionSummary.text.estimateFromPartial', {
              source,
              missing: estimate.missing
                .map((name) => miningGameLabel(termLocale, name, name))
                .join(', '),
            })
          : l10n('sessionSummary.text.estimateFrom', { source })
        : l10n('sessionSummary.text.noMatchingRecorded')}
    </small>
  );
}
/** A price reference in words: where the price came from and when (`date`) it was observed. */
function referenceText(l10n: TFunction<'combat'>, r: PriceReference, date: string) {
  const keys = referenceKeys[r.kind];
  return l10n(r.historical ? keys.historical : keys.current, {
    source:
      r.kind === 'quote'
        ? quoteSource(l10n, r.source)
        : (r.source ?? l10n('sessionSummary.reference.recordedMarket')),
    date,
  });
}
/** A stored quote's source: the commander's own estimate, or the one MiningEstimates fetched. */
function quoteSource(l10n: TFunction<'combat'>, source?: string) {
  return source === manualEstimateSource
    ? l10n('sessionSummary.reference.manualEstimate')
    : // WHY: a fetched quote's source is already words, "provider · station" (MiningEstimates).
      source || l10n('sessionSummary.reference.recordedMarket');
}
