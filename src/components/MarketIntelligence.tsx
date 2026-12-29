import { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useDisplayFormat } from '../localization/use-display-format';
import { desktop } from '../lib/bridge';
import { useMarkets } from '../lib/market-workspace';
import { readHistory } from '../lib/market-history';
import { observationAge, type MarketQuery, type MarketRow } from '../lib/markets';
import {
  compare,
  equivalents,
  exposure,
  preferences,
  quality,
  recommendations,
  stationKey,
  statistics,
  timestamp,
  travel,
  type Observation,
  type Metric,
} from '../lib/market-intelligence';
import { fields, downloadReport, type ExportRow } from '../lib/market-export';
import { MarketChart } from './MarketChart';
import { MarketSettings } from './MarketSettings';

type Props = {
  scope: string;
  query: MarketQuery;
  rows: MarketRow[];
  selected?: MarketRow;
  quantity: number;
  raw: MarketRow[];
  partial: boolean;
  pad: string;
  reference?: { x: number; y: number; z: number };
};
const choices = [
  'price',
  'full',
  'safest',
  'closest',
  'freshest',
  'balanced',
  'historical',
] as const;
const metrics = ['buy', 'sell', 'supply', 'demand'] as const;
const day = 86400000;
function inArea(r: MarketRow, q: MarketQuery, reference: Props['reference']) {
  if (r.system.toLowerCase() === q.system.toLowerCase()) return true;
  const xyz = r.coordinates;
  return (
    !!reference &&
    xyz?.length === 3 &&
    xyz.every((v): v is number => typeof v === 'number' && Number.isFinite(v)) &&
    Math.hypot(xyz[0] - reference.x, xyz[1] - reference.y, xyz[2] - reference.z) <= q.radius
  );
}
export function MarketIntelligence(props: Props) {
  const { t } = useTranslation('trade', { keyPrefix: 'intel' });
  const [open, setOpen] = useState(false);
  return (
    <details className="market-intel" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t('title')}</summary>
      {open && (
        <Body
          {...props}
          key={JSON.stringify([
            props.scope,
            props.query.commodity,
            props.query.side,
            props.query.system,
          ])}
        />
      )}
    </details>
  );
}
function Body({ scope, query, rows, selected, quantity, raw, partial, pad, reference }: Props) {
  const { t } = useTranslation('trade', { keyPrefix: 'intel' });
  const f = useDisplayFormat(),
    n = f.decimal;
  const p = preferences(useMarkets((s) => s.entries[scope]?.value.intelligence));
  const revision = useMarkets((s) => s.revision);
  const [days, setDays] = useState(7),
    [start, setStart] = useState(''),
    [end, setEnd] = useState('');
  const [station, setStation] = useState(''),
    [provider, setProvider] = useState(''),
    [metric, setMetric] = useState<Metric>(query.side);
  const [jump, setJump] = useState(''),
    [cost, setCost] = useState(''),
    [bucket, setBucket] = useState('');
  const requestKey = JSON.stringify([start, end, days, p.days, revision]);
  const [loaded, setResult] = useState<{ rows: Observation[]; bytes: number; key: string }>();
  const result = loaded?.key === requestKey ? loaded : undefined;
  const [failed, setFailed] = useState(false);
  const live = desktop && scope.startsWith('market-workspace:live:') && !scope.endsWith(':none');
  useEffect(() => {
    if (!live) return;
    let active = true;
    const timer = setTimeout(() => {
      const from = start
        ? Date.parse(start)
        : end
          ? Date.parse(end) + day - day * days
          : Date.now() - day * days;
      const to = end ? Date.parse(end) + day - 1 : Date.now();
      void readHistory(scope, query.commodity, from, to)
        .then((data) => {
          if (active) {
            setResult({ ...data, key: requestKey });
            setFailed(false);
          }
        })
        .catch(() => {
          if (active) {
            setFailed(true);
            setResult(undefined);
          }
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [scope, days, start, end, live, query.commodity, revision, p.days, requestKey]);
  const records = useMemo(() => result?.rows.slice(0, 10000) ?? [], [result]);
  const stations = new Map(
    [...rows, ...records].map((r) => [stationKey(r), r.station + ' · ' + r.system]),
  );
  const place =
    station || (selected ? stationKey(selected) : rows[0] ? stationKey(rows[0]) : 'all');
  const regional = place === 'area' || place === 'all';
  const match = (r: MarketRow) =>
    place === 'all' || (place === 'area' ? inArea(r, query, reference) : stationKey(r) === place);
  const filtered = records.filter(match);
  const history = filtered.filter((r) => !provider || r.source === provider);
  const current = selected && match(selected) ? selected : rows.find(match);
  const side = query.side;
  const others = current ? equivalents(raw, current) : [];
  const conflict =
    current &&
    others.some(
      (before) => Math.abs(compare({ before, after: current }, side).percent ?? 0) >= p.threshold,
    );
  const risk = exposure(quantity, current?.demand ?? null, p);
  const { ranked, picks } = recommendations(
    side === 'sell' ? rows : [],
    raw,
    quantity,
    records,
    partial,
    p,
  );
  const preferred = picks[p.preferred as keyof typeof picks]
    ? (p.preferred as keyof typeof picks)
    : 'balanced';
  const winner = picks[preferred];
  const selectedSale = ranked.find((r) => r.row === current);
  const pairs = filtered
    .flatMap((after) =>
      (after.previous ?? [])
        .filter((r) => !provider || r.source === provider)
        .map((before) => ({ before, after })),
    )
    .filter((pair) => {
      const age = compare(pair, side).hours;
      return !bucket || String([0.5, 2, 6, 12, 24, Infinity].findIndex((h) => age < h)) === bucket;
    });
  const stats = statistics(pairs, side, p.threshold);
  const unit = (r: MarketRow) =>
    r.station + ' · ' + r.system + ' · ' + n(r[side]) + ' ' + t('credits') + '/t';
  const age = (r: MarketRow) => n((observationAge(r.observedAt) ?? 0) / 3600000) + ' h';
  function exportData(format: string) {
    const include = (r: MarketRow) =>
      match(r) &&
      (!provider || provider === r.source) &&
      (!start || timestamp(r) >= Date.parse(start)) &&
      (!end || timestamp(r) < Date.parse(end) + day);
    const output: ExportRow[] = [
      ...history.map((r) => ({ kind: 'history', ...fields(r) })),
      ...raw.filter(include).map((r) => ({
        kind: 'search',
        ...fields(r),
        side,
        reference: query.system,
        radius: query.radius,
        quantity,
        partial,
        maxHours: query.max_age,
        padRequired: pad,
      })),
      ...ranked
        .filter((c) => include(c.row))
        .map(({ row, grade, conflict, coverage, score, revenue, historical, partial }) => ({
          kind: 'recommendation',
          ...fields(row),
          grade,
          conflict,
          coverage,
          score,
          revenue,
          historical,
          partial,
          reasons: choices.filter((k) => picks[k]?.row === row).join(' / '),
        })),
      ...pairs.map(({ before, after }) => ({
        kind: 'verification',
        ...fields(before),
        side,
        localPrice: after[side],
        localSupply: after.supply,
        localDemand: after.demand,
        localTime: after.observedAt,
        ...compare({ before, after }, side),
      })),
      { kind: 'statistics', side, ...stats, tolerance: p.threshold },
    ];
    if (current)
      for (const before of others.filter(include))
        output.push({
          kind: 'comparison',
          ...fields(before),
          side,
          selected: current.source,
          selectedPrice: current[side],
          selectedTime: current.observedAt,
          ...compare({ before, after: current }, side),
        });
    downloadReport(output, format);
  }
  return (
    <div>
      <div className="market-intel-fields">
        <label>
          {t('station')}
          <select value={place} onChange={(e) => setStation(e.target.value)}>
            <option value="all">{t('all')}</option>
            <option value="area">
              {t('regional')} · {query.system} · {query.radius} {t('ly')}
            </option>
            {[...stations].map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('period')}
          <select
            value={days}
            onChange={(e) => {
              setDays(Number(e.target.value));
              setStart('');
              setEnd('');
            }}
          >
            {[1, 7, 30, 90, 180].map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label>
          {t('from')} UTC
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label>
          {t('to')} UTC
          <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <label>
          {t('comparison')}
          <select value={provider} onChange={(e) => setProvider(e.target.value)}>
            <option value="">{t('all')}</option>
            {['Spansh', 'EDData', 'Journal'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      {current && (
        <>
          <h3>
            {unit(current)} · {current.source} · {age(current)}
          </h3>
          <p>
            {t('quality')} ·{' '}
            {t(
              quality(current, side, partial, !!conflict, p) === 'stale'
                ? 'expired'
                : quality(current, side, partial, !!conflict, p),
            )}{' '}
            · {f.timestamp(timestamp(current))} · # {current.marketId ?? '—'} · {pad} →{' '}
            {current.pad} · {t('supply')} {n(current.supply)} t · {t('demand')} {n(current.demand)}{' '}
            t {partial && t('partial')} {conflict && t('discrepancy')}
          </p>
          {side === 'sell' && (
            <p>
              {t('cargo')} {n(quantity)} · {t('revenue')} {n(selectedSale?.revenue)} (
              {n(selectedSale?.tonnes)} t){' '}
              {p.exposure && (
                <>
                  {' '}
                  · {t('exposure')} · {t(risk.level)} · {n(risk.ratio)}% · {t('coverage')}{' '}
                  {n(risk.coverage)}
                </>
              )}
            </p>
          )}
          {others.length > 0 && (
            <details>
              <summary>
                {t('comparison')} · {t('selected')} · {current.source}
              </summary>
              {others.map((before) => {
                const d = compare({ before, after: current }, side);
                return (
                  <p key={before.source}>
                    {before.source} · {n(before[side])} {t('credits')}/t · {age(before)} →{' '}
                    {current.source} · Δ {n(d.delta)} {t('credits')}/t ({n(d.percent)}%) ·{' '}
                    {t(d.level)} · Δ {n(d.hours)} h · Δ {t('supply')} {n(d.supply)} t · Δ{' '}
                    {t('demand')} {n(d.demand)} t
                  </p>
                );
              })}
            </details>
          )}
        </>
      )}
      <p>{t('warning')}</p>
      {winner && (
        <details open>
          <summary>
            {t('preferred')} · {t(preferred)} · {winner.row.station} · {n(winner.revenue)}{' '}
            {t('credits')}
          </summary>
          <div className="market-picks">
            {choices.map((key) => {
              const c = picks[key];
              return (
                <div key={key}>
                  <strong>{t(key)}</strong>
                  {c ? (
                    <>
                      {unit(c.row)}
                      <br />
                      {n(c.revenue)} {t('credits')} · {n(c.tonnes)} t · {n(c.coverage)}× ·{' '}
                      {n(c.row.distance)} {t('ly')} · {age(c.row)} ·{' '}
                      {t(c.grade === 'stale' ? 'expired' : c.grade)}{' '}
                      {key === 'historical' && n(c.historical) + '%'}
                    </>
                  ) : (
                    '—'
                  )}
                </div>
              );
            })}
          </div>
          <details>
            <summary>
              {t('alternatives')} · Δ {current?.station ?? winner.row.station} · {t('distance')}
            </summary>
            <label>
              {t('jump')}
              <input type="number" min={0} value={jump} onChange={(e) => setJump(e.target.value)} />
            </label>
            <label>
              {t('cost')}
              <input type="number" min={0} value={cost} onChange={(e) => setCost(e.target.value)} />
            </label>
            <p>
              {t('score')} = {t('formula', { target: n(p.coverage) })} · D = 1 ({t('discrepancy')} ≥{' '}
              {n(p.threshold)}%) · Q = 0.5 ({t('caution')} / {t('expired')} / {t('unverified')})
            </p>
            <div className="market-scroll">
              {ranked.map((c) => {
                const d = travel(
                  current ?? winner.row,
                  c.row,
                  quantity,
                  Number(jump),
                  cost !== '' && Number(cost) >= 0 ? Number(cost) : undefined,
                );
                return (
                  <p key={c.row.id}>
                    {unit(c.row)} · {n(c.revenue)} {t('credits')} · {n(c.tonnes)} t ·{' '}
                    {n(c.coverage)}× · {age(c.row)} · {t(c.grade === 'stale' ? 'expired' : c.grade)}{' '}
                    {c.conflict && t('discrepancy')} · {t('score')} {n(c.score)} · Δ {n(d.revenue)}{' '}
                    {t('credits')} · {n(d.distance)} {t('ly')} · {n(d.perLy)} {t('credits')}/
                    {t('ly')} · {t('jumps')} Δ {n(d.jumps)} · {n(d.perJump)} {t('perJump')} · Δ{' '}
                    {t('margin')} {n(d.margin)}
                  </p>
                );
              })}
            </div>
          </details>
        </details>
      )}
      <details open>
        <summary>
          {t('period')} · {query.commodity} · {regional ? t('regional') : stations.get(place)}{' '}
          {!p.history && t('off')}
        </summary>
        {failed && <p role="status">{t('error')}</p>}
        {(result?.rows.length ?? 0) > 10000 && <p>{t('limit')}</p>}
        {metrics.map((m) => (
          <button
            key={m}
            aria-pressed={metric === m}
            className={metric === m ? 'active' : ''}
            onClick={() => setMetric(m)}
          >
            {t(m)}
          </button>
        ))}
        <MarketChart rows={history} metric={metric} regional={regional} />
      </details>
      <details>
        <summary>
          {t('verification')} · {t(side)} · n = {pairs.length}
        </summary>
        <select
          aria-label={t('verification')}
          value={bucket}
          onChange={(e) => setBucket(e.target.value)}
        >
          <option value="">{t('all')}</option>
          {['< 30 min', '30 min – 2 h', '2 – 6 h', '6 – 12 h', '12 – 24 h', '≥ 24 h'].map(
            (v, i) => (
              <option key={v} value={i}>
                {v}
              </option>
            ),
          )}
        </select>
        <p>
          {t('median')} |Δ| {n(stats.median)} {t('credits')}/t · {n(stats.percent)}% · {t('within')}{' '}
          ±{p.threshold}% · {n(stats.within)}% · {t('average')} {n(stats.hours)} h ·{' '}
          {t('unavailable')} {stats.unavailable} · ≠ {stats.conflicts} · {t('maximum')}{' '}
          {n(stats.largest)} {t('credits')}/t
        </p>
        {pairs.slice(0, 30).map(({ before, after }, i) => {
          const d = compare({ before, after }, side);
          return (
            <p key={i}>
              {before.source} · {after.station} · {f.timestamp(timestamp(after))} ·{' '}
              {n(before[side])} → {n(after[side])} {t('credits')}/t · Δ {n(d.delta)} {t('credits')}
              /t ({n(d.percent)}%) · {n(d.hours)} h · Δ {t('supply')} {n(d.supply)} t · Δ{' '}
              {t('demand')} {n(d.demand)} t
            </p>
          );
        })}
      </details>
      {t('export')}{' '}
      {['csv', 'json', 'txt'].map((format) => (
        <button
          key={format}
          disabled={live && !result && !failed}
          onClick={() => exportData(format)}
        >
          {format.toUpperCase()}
        </button>
      ))}
      <details>
        <summary>
          {t('history')} · {t('conditions')}
        </summary>
        <MarketSettings />
      </details>
    </div>
  );
}
