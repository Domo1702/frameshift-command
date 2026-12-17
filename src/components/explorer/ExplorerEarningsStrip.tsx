import { useTranslation } from 'react-i18next';
import { useMemo } from 'react';
import { CircleHelp, Leaf, Map } from 'lucide-react';
import { earnings, known, type ExplorerIndex } from '../../lib/explorer';

export function ExplorerEarningsStrip({
  index,
  demo,
  compact = false,
}: {
  index: ExplorerIndex;
  demo: boolean;
  compact?: boolean;
}) {
  const { t: l10n } = useTranslation(['exploration', 'common']);
  const values = useMemo(() => earnings(index), [index]);
  return (
    <section
      className={`ex-earnings-strip ${compact ? 'ex-earnings-compact' : ''}`}
      aria-label={l10n('explorerEarningsStrip.accessible.unsoldExplorationEstimates')}
    >
      <div className="ex-earnings-values" aria-live="polite">
        {[
          {
            label: l10n('explorerEarningsStrip.text.estimatedCartographics'),
            kind: 'carto',
            Icon: Map,
            credits: values.cartographic,
            count: values.cartographicCount,
            unknown: values.cartographicUnknown,
            countLabel: l10n('explorerEarningsStrip.text.scannedBodies', {
              count: values.cartographicCount,
              displayCount: known(values.cartographicCount),
            }),
          },
          {
            label: l10n('explorerEarningsStrip.text.estimatedExobiology'),
            kind: 'exo',
            Icon: Leaf,
            credits: values.organic,
            count: values.organicCount,
            unknown: values.organicUnknown,
            countLabel: l10n('explorerEarningsStrip.text.completedAnalyses', {
              count: values.organicCount,
              displayCount: known(values.organicCount),
            }),
          },
        ].map(({ label, kind, Icon, credits, count, unknown, countLabel }) => (
          <div
            className={`ex-earnings-value ex-earnings-${kind}`}
            key={kind}
            role="group"
            aria-label={label}
          >
            <Icon size={27} aria-hidden="true" />
            <div>
              <span className="ex-earnings-label">{label}</span>
              {kind === 'exo' ? (
                <div className="ex-earnings-dual">
                  <div>
                    <small>{l10n('explorerEarningsStrip.text.base')}</small>
                    <strong>
                      {unknown && count === unknown
                        ? l10n('common:status.unknown')
                        : known(credits, ' Cr')}
                    </strong>
                  </div>
                  <span className="ex-earnings-slash" aria-hidden="true">
                    /
                  </span>
                  <div
                    title={l10n('explorerEarningsStrip.title.potentialAdditionalBonus', {
                      value:
                        unknown && count === unknown
                          ? l10n('common:status.unknown')
                          : known(values.organicPotentialBonus, ' Cr'),
                    })}
                  >
                    <small>{l10n('explorerEarningsStrip.text.firstBonus')}</small>
                    <span className="ex-earnings-bonus-total">
                      {unknown && count === unknown
                        ? l10n('common:status.unknown')
                        : known(values.organicWithBonus, ' Cr')}
                    </span>
                  </div>
                </div>
              ) : (
                <strong>
                  {unknown && count === unknown
                    ? l10n('common:status.unknown')
                    : known(credits, ' Cr')}
                </strong>
              )}
              <small className="ex-earnings-count">
                {countLabel}
                {unknown > 0
                  ? l10n('explorerEarningsStrip.text.unvalued', { unknown: known(unknown) })
                  : ''}
                {unknown > 0 && count > unknown
                  ? l10n('explorerEarningsStrip.text.knownSubtotal')
                  : ''}
              </small>
            </div>
            {compact && kind === 'carto' && (
              <small className="ex-earnings-caption">
                {demo ? (
                  <>
                    {l10n('explorerEarningsStrip.text.replayEstimates')}
                    <br />
                    {l10n('explorerEarningsStrip.text.baseValues')}
                  </>
                ) : (
                  <>
                    {l10n('explorerEarningsStrip.text.awaitingSale')}
                    <br />
                    {l10n('explorerEarningsStrip.text.baseEstimate')}
                  </>
                )}
              </small>
            )}
          </div>
        ))}
      </div>
      <details className="ex-earnings-basis">
        <summary>
          {compact ? (
            <>
              <CircleHelp size={14} />
              <span className="sr-only">
                {demo
                  ? l10n('explorerEarningsStrip.text.replayEstimateBasis')
                  : l10n('explorerEarningsStrip.text.estimateBasis')}
              </span>
            </>
          ) : (
            <>
              {demo
                ? l10n('explorerEarningsStrip.text.replayEstimates')
                : l10n('explorerEarningsStrip.text.awaitingSaleEstimates')}
              {l10n('explorerEarningsStrip.text.baseValuesAll')}
            </>
          )}
        </summary>
        <p>{l10n('explorerEarningsStrip.text.scansMappingCompleted')}</p>
      </details>
    </section>
  );
}
