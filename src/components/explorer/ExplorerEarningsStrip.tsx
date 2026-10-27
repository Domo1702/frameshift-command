import { useMemo } from 'react';
import { Leaf, Map } from 'lucide-react';
import { earnings, known, type ExplorerIndex } from '../../lib/explorer';

export function ExplorerEarningsStrip({ index, demo }: { index: ExplorerIndex; demo: boolean }) {
  const values = useMemo(() => earnings(index), [index]);
  return (
    <section className="ex-earnings-strip" aria-label="Unsold exploration estimates">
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
              <strong>{unknown && count === unknown ? 'Unknown' : known(credits, ' Cr')}</strong>
              <small>
                {known(count)} {unit}
                {unknown > 0 ? ` · ${known(unknown)} unvalued` : ''}
                {unknown > 0 && count > unknown ? ' · known subtotal' : ''}
              </small>
            </div>
          </div>
        ))}
      </div>
      <details className="ex-earnings-basis">
        <summary>
          {demo ? 'Replay estimates' : 'Awaiting sale · estimates'} · Base values · All recorded
          systems
        </summary>
        <p>
          Scans, mapping and completed genetic analyses since the latest recorded sale of each data
          type or loss. Partial samples and predicted species are excluded. Discovery,
          first-footfall and other bonuses are excluded. Partial sales or missing journals can leave
          these estimates incomplete; actual earnings are confirmed when sold.
        </p>
      </details>
    </section>
  );
}
