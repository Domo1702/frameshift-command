import { useTranslation } from 'react-i18next';
import { series, summary, type Metric } from '../lib/market-intelligence';
import { useDisplayFormat } from '../localization/use-display-format';
import type { MarketRow } from '../lib/markets';

export function MarketChart({
  rows,
  metric,
  regional,
}: {
  rows: MarketRow[];
  metric: Metric;
  regional: boolean;
}) {
  const { t } = useTranslation('trade', { keyPrefix: 'intel' });
  const f = useDisplayFormat(),
    n = f.decimal;
  const points = series(rows, metric, regional),
    stats = summary(points);
  if (!stats) return <p>{t('empty')}</p>;
  const units = metric === 'sell' || metric === 'buy' ? 'Cr/t' : 't';
  const from = points[0].time,
    to = points[points.length - 1].time;
  const stride = Math.ceil(points.length / 400);
  return (
    <div>
      <p>
        {t(metric)} · {units} · n = {points.length} · {t('range')} {n(stats.low)} – {n(stats.high)}{' '}
        · {t('median')} {n(stats.median)} · {t('average')} {n(stats.average)}
        {!regional && (
          <>
            {' '}
            · {n(stats.previous)} → {n(stats.latest)} · Δ {n(stats.delta)} ({n(stats.percent)}%)
          </>
        )}
      </p>
      <svg
        role="group"
        aria-label={t(metric) + ' · ' + units}
        viewBox="0 0 640 120"
        className="market-chart"
      >
        <path d="M92 8 V108 H632" stroke="currentColor" fill="none" />
        <text x="0" y="16">
          {n(stats.high)}
        </text>
        <text x="0" y="105">
          {n(stats.low)}
        </text>
        {points.map(({ time, value, source, station }, i) => {
          if (i % stride && i !== points.length - 1) return null;
          const label =
            f.timestamp(time) + ' · ' + n(value) + ' ' + units + ' · ' + source + ' · ' + station;
          return (
            <circle
              key={i}
              tabIndex={0}
              aria-label={label}
              cx={100 + (524 * (time - from)) / (to - from || 1)}
              cy={
                stats.high === stats.low
                  ? 58
                  : 101 - (88 * (value - stats.low)) / (stats.high - stats.low)
              }
              r={3.5}
              fill={metric === 'buy' || metric === 'supply' ? '#43dafa' : '#ff9944'}
            >
              <title>{label}</title>
            </circle>
          );
        })}
      </svg>
      <div className="market-time">
        {f.timestamp(from)}
        <span>{stride > 1 ? '1 / ' + stride : ''}</span>
        {f.timestamp(to)}
      </div>
    </div>
  );
}
