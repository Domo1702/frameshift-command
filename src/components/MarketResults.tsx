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
import { formatNumber as n } from '../lib/utils';
export function CopyButton({ text, label = 'Copy System' }: { text: string; label?: string }) {
  const [message, setMessage] = useState('');
  return (
    <span className="market-copy">
      <button
        onClick={() =>
          void navigator.clipboard.writeText(text).then(
            () => setMessage('Copied'),
            () => setMessage('Clipboard unavailable'),
          )
        }
        title={text}
      >
        <Copy size={12} />
        {label}
      </button>
      <span role="status">{message}</span>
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
  const [page, setPage] = useState(0);
  const max = Math.max(0, Math.ceil(rows.length / 8) - 1),
    p = Math.min(page, max);
  const visible = rows.slice(p * 8, p * 8 + 8);
  const headers: [string, MarketSort | undefined][] = [
    ['Station / System', undefined],
    ['Commodity', undefined],
    [side === 'buy' ? 'Buy price  CR' : 'Sell price  CR', 'price'],
    [side === 'buy' ? 'Supply  t' : 'Demand  t', 'volume'],
    ['Distance  LY', 'distance'],
    ['Pads', undefined],
    ['Market age', 'age'],
    ['Actions', undefined],
  ];
  return (
    <section className="market-panel market-results" aria-label="Search results" aria-busy={busy}>
      <header>
        <h3>
          <Crosshair size={15} />
          Search Results
        </h3>
        <small>{message}</small>
      </header>
      <div className="market-table-scroll">
        <table>
          <thead>
            <tr>
              {headers.map(([text, key]) => (
                <th
                  key={text}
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
                    <img src={marketImage(r)} alt="Station illustration" />
                    <div>
                      <strong>{r.station}</strong>
                      <small>{r.system}</small>
                    </div>
                  </div>
                </td>
                <td>
                  <span className="commodity-cell">
                    <CommodityIcon name={r.commodity} />
                    {r.commodity}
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
                  <span className="pad-badge">{r.pad || 'Unknown'}</span>
                </td>
                <td
                  title={`${r.source} · Observed ${r.observedAt ?? 'unknown'} · Retrieved ${r.retrievedAt}`}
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
                    ? 'Searching reported markets…'
                    : 'No matching reports. Try a wider radius or a longer maximum age. Unknown ages and incompatible/unknown landing conditions are excluded.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <footer>
        <small>
          {rows.length} qualifying records on provider page {providerPage + 1}. Community coverage
          is incomplete.
        </small>
        <div>
          <button disabled={!p} onClick={() => setPage(p - 1)} aria-label="Previous results">
            <ChevronLeft size={12} />
          </button>
          <span>
            {p + 1} / {max + 1}
          </span>
          <button disabled={p >= max} onClick={() => setPage(p + 1)} aria-label="Next results">
            <ChevronRight size={12} />
          </button>
          <button disabled={providerPage === 0 || busy} onClick={() => loadPage(providerPage - 1)}>
            Previous source page
          </button>
          <button disabled={!hasMore || busy} onClick={() => loadPage(providerPage + 1)}>
            More reports
          </button>
        </div>
      </footer>
    </section>
  );
}
