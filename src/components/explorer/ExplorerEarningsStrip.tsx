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
  const values = useMemo(() => earnings(index), [index]);
  return (
    <section
      className={`ex-earnings-strip ${compact ? 'ex-earnings-compact' : ''}`}
      aria-label="Unsold exploration estimates"
    >
      <div className="ex-earnings-values" aria-live="polite">
        {[
          {
            label: 'Estimated Cartographics',
            kind: 'carto',
            Icon: Map,
            credits: values.cartographic,
            count: values.cartographicCount,
            unknown: values.cartographicUnknown,
            unit: 'scanned / mapped bodies',
          },
          {
            label: 'Estimated Exobiology',
            kind: 'exo',
            Icon: Leaf,
            credits: values.organic,
            count: values.organicCount,
            unknown: values.organicUnknown,
            unit: 'completed analyses',
          },
        ].map(({ label, kind, Icon, credits, count, unknown, unit }) => (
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
                    <small>Base</small>
                    <strong>
                      {unknown && count === unknown ? 'Unknown' : known(credits, ' Cr')}
                    </strong>
                  </div>
                  <span className="ex-earnings-slash" aria-hidden="true">
                    /
                  </span>
                  <div
                    title={`Potential additional bonus: ${unknown && count === unknown ? 'Unknown' : known(values.organicPotentialBonus, ' Cr')}. Total includes base. Assumes every included analysis qualifies; eligibility unverified.`}
                  >
                    <small>With first bonus*</small>
                    <span className="ex-earnings-bonus-total">
                      {unknown && count === unknown
                        ? 'Unknown'
                        : known(values.organicWithBonus, ' Cr')}
                    </span>
                  </div>
                </div>
              ) : (
                <strong>{unknown && count === unknown ? 'Unknown' : known(credits, ' Cr')}</strong>
              )}
              <small className="ex-earnings-count">
                {known(count)} {unit}
                {unknown > 0 ? ` · ${known(unknown)} unvalued` : ''}
                {unknown > 0 && count > unknown ? ' · known subtotal' : ''}
              </small>
            </div>
            {compact && kind === 'carto' && (
              <small className="ex-earnings-caption">
                {demo ? (
                  <>
                    Replay estimates
                    <br />
                    Base values
                  </>
                ) : (
                  <>
                    Awaiting sale
                    <br />
                    Base estimate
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
              <span className="sr-only">{demo ? 'Replay estimate basis' : 'Estimate basis'}</span>
            </>
          ) : (
            <>
              {demo ? 'Replay estimates' : 'Awaiting sale · estimates'} · Base values · All recorded
              systems
            </>
          )}
        </summary>
        <p>
          Scans, mapping and completed genetic analyses since the latest recorded sale of each data
          type or loss. Partial samples and predicted species are excluded. *With first bonus is a
          conditional first-footfall / first-logged scenario: base plus an additional 4× bonus (5×
          total), assuming every included analysis qualifies. First footfall alone is not treated as
          confirmed eligibility. Other bonuses are excluded. Partial sales or missing journals can
          leave these estimates incomplete; actual earnings are confirmed when sold.
        </p>
      </details>
    </section>
  );
}
