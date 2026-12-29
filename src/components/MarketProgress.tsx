import { useTranslation } from 'react-i18next';
import { diagnostics, budgets, type Depth, type SearchResult } from '../lib/market-search';
import { keysOf, isOneOf } from '../lib/closed-sets';
import { type MarketQuery, type MarketRow, type MarketSort } from '../lib/markets';

export function MarketProgress({
  retry,
  cargoLoads,
  unavailable,
  cargo,
  query,
  depth,
  setDepth,
  busy,
  current,
  cancelled,
  sort,
  setSort,
  reports,
  cancel,
  refresh,
  expand,
  pad,
  local,
  quantity,
}: {
  retry: () => void;
  cargoLoads: Record<string, number>;
  unavailable: string[];
  cargo: boolean;
  query: MarketQuery;
  depth: Depth;
  setDepth: (d: Depth) => void;
  busy: boolean;
  current: string;
  cancelled: boolean;
  sort: MarketSort;
  setSort: (s: MarketSort) => void;
  reports: SearchResult[];
  cancel: () => void;
  refresh: () => void;
  expand: () => void;
  pad: string;
  local: MarketRow[];
  quantity: number;
}) {
  const { t } = useTranslation(['trade', 'common']);
  const data = reports.map((r) =>
    diagnostics(
      r,
      r.report.search ?? query,
      pad,
      local,
      cargo ? (cargoLoads[r.report.search?.commodity ?? ''] ?? 0) : quantity,
    ),
  );
  const pages = data.flatMap((d) => d.pages);
  const eligible = data.reduce((sum, d) => sum + d.eligible, 0);
  const partial = !!unavailable.length || reports.some((r) => r.partial);
  const status = cancelled
    ? 'cancelled'
    : busy
      ? 'searching'
      : unavailable.length && !pages.length
        ? 'failed'
        : partial
          ? 'partial'
          : !eligible
            ? 'empty'
            : 'done';
  const ranks = [
    'price',
    'pure',
    'balanced',
    'distance',
    'age',
    ...(query.side === 'sell' ? ['revenue' as const] : []),
  ] as const;
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ depth, status, unavailable, data }, null, 2)], {
        type: 'application/json',
      }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'market-search.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="market-progress">
      <label>
        {t('search.depth')}{' '}
        <select
          value={depth}
          onChange={(e) => {
            if (isOneOf(keysOf(budgets), e.target.value)) setDepth(e.target.value);
          }}
        >
          {keysOf(budgets).map((k) => (
            <option key={k} value={k}>
              {t(`search.${k}`)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('commodities.text.sort')}{' '}
        <select
          value={sort}
          onChange={(e) => {
            if (isOneOf(ranks, e.target.value)) setSort(e.target.value);
          }}
        >
          {ranks.map((k) => (
            <option key={k} value={k}>
              {t(`search.${k}`)}
            </option>
          ))}
        </select>
      </label>
      {(busy || cancelled || unavailable.length > 0 || pages.length > 0) && (
        <span role="status">
          {busy ? current : ''} {t(`search.${status}`)} ·{' '}
          {[...new Set(pages.map((p) => p.provider))].join(' + ')} · {t('search.pages')}{' '}
          {pages.length} · {t('search.eligible')} {eligible}{' '}
          {pages.some((p) => p.cache) && t('commodities.text.cached')}
        </span>
      )}
      {busy ? (
        <button onClick={cancel}>{t('search.cancel')}</button>
      ) : (
        <button onClick={refresh}>
          {cargo ? t('search.refreshCargo') : t('common:actions.refresh')}
        </button>
      )}
      {!busy && (unavailable.length > 0 || data.some((d) => d.failures.length)) && (
        <button onClick={retry}>{t('search.retry')}</button>
      )}
      {!busy && !!pages.length && !eligible && query.max_age < 24 && (
        <button onClick={expand}>{t('search.expand')}</button>
      )}
      {(!!pages.length || unavailable.length > 0) && (
        <details>
          <summary>{t('search.details')}</summary>
          <p>
            {t('search.balanced')} · {t('search.reason')}
          </p>
          {unavailable.length > 0 && (
            <p>
              {t('search.failed')} · {unavailable.join(', ')}
            </p>
          )}
          {data.map((d) => (
            <div key={d.commodity + d.side}>
              {d.commodity} · {t(d.side === 'buy' ? 'commodities.tab.buy' : 'commodities.tab.sell')}{' '}
              · {d.radius} LY{' · '} {d.max_age} h · {d.duration} ms{' · '} {t('search.received')}{' '}
              {d.pages.reduce((sum, p) => sum + p.received, 0)} · {t('search.unique')} {d.unique} ·{' '}
              {t('search.duplicates')} {d.duplicates} · {t('search.stale')} {d.stale} ·{' '}
              {t('search.incompatible')} {d.incompatible} · {t('search.eligible')} {d.eligible}{' '}
              {[...new Set(d.pages.map((p) => p.provider))].map((provider) => (
                <span key={provider}>
                  {' '}
                  · {provider} × {d.pages.filter((p) => p.provider === provider).length}{' '}
                </span>
              ))}
              {d.failures.join(', ')} {d.failures.length > 0 && t('search.partial')}
            </div>
          ))}
          <button onClick={download}>{t('search.export')}</button>
        </details>
      )}
    </div>
  );
}
