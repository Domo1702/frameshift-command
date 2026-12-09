import { useTranslation } from 'react-i18next';
import {
  ArrowDownUp,
  Copy,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Apple,
  Pill,
  FlaskConical,
  Cpu,
  Cog,
  Shirt,
  Package,
  Shield,
  Recycle,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import type { MarketRow, MarketSide, MarketSort } from '../lib/markets';
import { ageLabel, marketImage, observationAge, findCommodity } from '../lib/markets';
import { formatNumber as n, formatTime } from '../lib/utils';
import { english } from '../localization/catalogues';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
import { namedKey, spellOut } from './system-search/game-text';

const categories = english.trade.searchTerms.category;
const sources = english.trade.searchTerms.source;
/** Words for market values: commodity names and categories, where a price came from, landing pads. */
export function useMarketText() {
  const { t } = useTranslation(['trade', 'common']);
  const locale = useGameTermLocale();
  /** A commodity row's name in the display language. */
  const commodity = (row: Pick<MarketRow, 'commodity' | 'commodityId'>) =>
    gameLabel(locale, 'commodity', row.commodityId ?? row.commodity, row.commodity);
  /** A commodity category as the catalogue files it (`Legal Drugs`, `NonMarketable`). */
  const category = (value: string) => {
    const key = namedKey(categories, value);
    return key ? t(`searchTerms.category.${key}`) : spellOut(value);
  };
  /** Where a market row came from: the journal, a replay, or a provider named as it is. */
  const source = (value: string) => {
    const key = namedKey(sources, value);
    return key ? t(`searchTerms.source.${key}`) : value;
  };
  /** The largest landing pad, `L`/`M`/`S` as the game writes them. */
  const pad = (value?: string | null) =>
    value && ['S', 'M', 'L'].includes(value) ? value : t('common:status.unknown');
  return { commodity, category, source, pad };
}
export function CopyButton({ text, label }: { text: string; label?: string }) {
  const { t: l10n } = useTranslation('trade');
  const [message, setMessage] = useState<'' | 'copied' | 'unavailable'>('');
  return (
    <span className="market-copy">
      <button
        onClick={() =>
          void navigator.clipboard.writeText(text).then(
            () => setMessage('copied'),
            () => setMessage('unavailable'),
          )
        }
        title={text}
      >
        <Copy size={12} />
        {label ?? l10n('marketResults.action.copySystem')}
      </button>
      <span role="status">
        {message === 'copied'
          ? l10n('marketResults.message.copied')
          : message === 'unavailable'
            ? l10n('marketResults.message.clipboardUnavailable')
            : ''}
      </span>
    </span>
  );
}
export function CommodityIcon({ name }: { name: string }) {
  const category = findCommodity(name)?.category;
  if (category !== 'Metals' && category !== 'Minerals') {
    const icons: Record<string, typeof Package> = {
      Foods: Apple,
      Medicines: Pill,
      Chemicals: FlaskConical,
      Technology: Cpu,
      Machinery: Cog,
      Textiles: Shirt,
      Weapons: Shield,
      Waste: Recycle,
      Slavery: Users,
      'Legal Drugs': Pill,
    };
    const Icon = icons[category ?? ''] ?? Package;
    return <Icon className="commodity-category-icon" size={20} aria-hidden="true" />;
  }
  return (
    <span
      className={`commodity-icon ${category === 'Metals' ? 'metal' : 'mineral'}`}
      aria-hidden="true"
    >
      ◈
    </span>
  );
}
export function MarketResults({
  rows,
  side,
  sort,
  setSort,
  selected,
  onSelect,
  busy,
  message,
  providerPage,
  loadPage,
  hasMore,
}: {
  rows: MarketRow[];
  side: MarketSide;
  sort: MarketSort;
  setSort: (s: MarketSort) => void;
  selected?: string;
  onSelect: (r: MarketRow) => void;
  busy: boolean;
  message: string;
  providerPage: number;
  loadPage: (p: number) => void;
  hasMore: boolean;
}) {
  const { t: l10n } = useTranslation(['trade', 'common']);
  const text = useMarketText();
  const [page, setPage] = useState(0);
  const max = Math.max(0, Math.ceil(rows.length / 8) - 1),
    p = Math.min(page, max);
  const visible = rows.slice(p * 8, p * 8 + 8);
  const headers: [string, string, MarketSort | undefined][] = [
    ['station', l10n('marketResults.column.stationSystem'), undefined],
    ['commodity', l10n('marketResults.column.commodity'), undefined],
    [
      'price',
      side === 'buy'
        ? l10n('marketResults.column.buyPrice')
        : l10n('marketResults.column.sellPrice'),
      'price',
    ],
    [
      'volume',
      side === 'buy' ? l10n('marketResults.column.supply') : l10n('marketResults.column.demand'),
      'volume',
    ],
    ['distance', l10n('marketResults.column.distance'), 'distance'],
    ['pads', l10n('marketResults.column.pads'), undefined],
    ['age', l10n('marketResults.column.marketAge'), 'age'],
    ['actions', l10n('marketResults.column.actions'), undefined],
  ];
  return (
    <section
      className="market-panel market-results"
      aria-label={l10n('marketResults.accessible.searchResults')}
      aria-busy={busy}
    >
      <header>
        <h3>
          <Crosshair size={15} />
          {l10n('marketResults.heading.searchResults')}
        </h3>
        <small>{message}</small>
      </header>
      <div className="market-table-scroll">
        <table>
          <thead>
            <tr>
              {headers.map(([id, text, key]) => (
                <th
                  key={id}
                  aria-sort={
                    key === sort
                      ? key === 'volume' || (key === 'price' && side === 'sell')
                        ? 'descending'
                        : 'ascending'
                      : undefined
                  }
                >
                  {key ? (
                    <button
                      onClick={() => {
                        setSort(key);
                        setPage(0);
                      }}
                    >
                      {text}
                      <ArrowDownUp size={10} />
                    </button>
                  ) : (
                    text
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr
                key={r.id}
                className={selected === r.id ? 'selected' : ''}
                tabIndex={0}
                aria-selected={selected === r.id}
                onClick={() => onSelect(r)}
                onKeyDown={(e) => {
                  if (
                    e.target === e.currentTarget &&
                    (e.key === 'ArrowDown' || e.key === 'ArrowUp')
                  ) {
                    e.preventDefault();
                    const sibling =
                      e.key === 'ArrowDown'
                        ? e.currentTarget.nextElementSibling
                        : e.currentTarget.previousElementSibling;
                    if (sibling instanceof HTMLElement) sibling.focus();
                  }
                  if (e.key === 'Enter' || e.key === ' ') {
                    if (e.target !== e.currentTarget) return;
                    e.preventDefault();
                    onSelect(r);
                  }
                }}
              >
                <td>
                  <div className="station-cell">
                    <img src={marketImage(r)} alt={l10n('marketResults.alt.stationIllustration')} />
                    <div>
                      <strong>{r.station}</strong>
                      <small>{r.system}</small>
                    </div>
                  </div>
                </td>
                <td>
                  <span className="commodity-cell">
                    <CommodityIcon name={r.commodity} />
                    {text.commodity(r)}
                  </span>
                </td>
                <td className="numeric">
                  <b>{n(r[side])}</b>
                </td>
                <td className="numeric">
                  <span className="volume-value">{n(side === 'buy' ? r.supply : r.demand)} t</span>
                  <meter
                    min={0}
                    max={Math.max(5000, r.supply ?? 0, r.demand ?? 0)}
                    value={(side === 'buy' ? r.supply : r.demand) ?? 0}
                  />
                </td>
                <td className="numeric cyan">{n(r.distance)}</td>
                <td>
                  <span className="pad-badge">{text.pad(r.pad)}</span>
                </td>
                <td
                  title={l10n('marketResults.title.observedRetrieved', {
                    source: text.source(r.source),
                    value: r.observedAt ? formatTime(r.observedAt) : l10n('common:status.unknown'),
                    retrievedAt: formatTime(r.retrievedAt),
                  })}
                >
                  <span
                    className="fresh-dot"
                    style={{
                      backgroundColor:
                        (observationAge(r.observedAt) ?? Infinity) > 86400000
                          ? '#ffb33c'
                          : (observationAge(r.observedAt) ?? Infinity) > 3600000
                            ? '#45d8f2'
                            : '#00e795',
                    }}
                  />{' '}
                  {ageLabel(r.observedAt)}
                </td>
                <td>
                  <CopyButton text={r.system} />
                </td>
              </tr>
            ))}
            {!visible.length && (
              <tr>
                <td colSpan={8} className="market-empty">
                  {busy
                    ? l10n('marketResults.text.searchingReportedMarkets')
                    : l10n('marketResults.text.noMatchingReports')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <footer>
        <small>
          {l10n('marketResults.message.qualifyingRecordsProvider', {
            length: rows.length,
            value2: providerPage + 1,
          })}
        </small>
        <div>
          <button
            disabled={!p}
            onClick={() => setPage(p - 1)}
            aria-label={l10n('marketResults.accessible.previousResults')}
          >
            <ChevronLeft size={12} />
          </button>
          <span>
            {p + 1} / {max + 1}
          </span>
          <button
            disabled={p >= max}
            onClick={() => setPage(p + 1)}
            aria-label={l10n('marketResults.accessible.nextResults')}
          >
            <ChevronRight size={12} />
          </button>
          <button disabled={providerPage === 0 || busy} onClick={() => loadPage(providerPage - 1)}>
            {l10n('marketResults.action.previousSourcePage')}
          </button>
          <button disabled={!hasMore || busy} onClick={() => loadPage(providerPage + 1)}>
            {l10n('marketResults.action.moreReports')}
          </button>
        </div>
      </footer>
    </section>
  );
}
