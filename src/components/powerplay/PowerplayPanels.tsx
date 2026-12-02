import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ExternalLink, Flag, Shield } from 'lucide-react';
import type { Commander } from '../../lib/types';
import { command, desktop } from '../../lib/bridge';
import { formatNumber, formatTime } from '../../lib/utils';
import {
  freshness,
  powerMeta,
  powerKey,
  powerplayReference,
  profile,
  emptyPowerplay,
  type PowerActivity,
  type PowerSystem,
} from '../../lib/powerplay';
import { catalog, moduleBySymbol } from '../../lib/catalog';
import { openSystemSearch } from '../../lib/system-workspace';
import { useApp } from '../../lib/store';
import { openCommodities } from '../../lib/market-workspace';
import { CandidateSystemName } from '../Nearby';
import { savePowerTarget, usePowerWorkspace } from '../../lib/powerplay-workspace';
export function PPPanel({
  title,
  children,
  action,
  className = '',
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`pp-panel ${className}`}>
      <header>
        <h2>
          <Flag size={17} />
          {title}
        </h2>
        {action}
      </header>
      <div className="pp-panel-content">{children}</div>
    </section>
  );
}
export function PPFacts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="pp-facts">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v ?? 'Unknown'}</dd>
        </div>
      ))}
    </dl>
  );
}
export function PPBadge({ children, tone = 'cyan' }: { children: ReactNode; tone?: string }) {
  return <span className={`pp-badge ${tone}`}>{children}</span>;
}
export function PPSource({ row }: { row: PowerSystem }) {
  return (
    <div className="pp-source">
      <PPBadge tone={freshness(row) === 'This cycle' ? 'cyan' : 'amber'}>
        {row.evidence.classification === 'LIVE_CONFIRMED'
          ? 'Journal confirmed'
          : row.evidence.classification === 'CACHED'
            ? 'Cached journal observation'
            : row.evidence.classification}
      </PPBadge>
      <span>
        {formatTime(row.observed_at)} · {freshness(row)}
      </span>
    </div>
  );
}
export function PowerSystemDetails({
  row,
  scope,
  expanded = false,
  onExpand,
}: {
  row: PowerSystem;
  scope: string;
  expanded?: boolean;
  onExpand?: () => void;
}) {
  const saved = usePowerWorkspace((s) => s.entries[scope]?.targets.some((t) => t.id === row.id));
  return (
    <div className="pp-system-details">
      <div className="pp-system-hero">
        <div>
          <h3>{row.name}</h3>
          <p>{row.power ?? 'Controlling power unknown'}</p>
          <PPBadge>{row.state ?? 'State unknown'}</PPBadge>
          {row.distance != null && <span>{formatNumber(row.distance)} LY</span>}
        </div>
      </div>
      <PPSource row={row} />
      <PPFacts
        rows={
          [
            ['Controlling power', row.power],
            ['Powers in range', row.powers.join(', ') || 'Unknown'],
            ['State', row.state],
            ['Controlling faction', row.faction],
            ['Coordinates', row.coords?.map((n) => formatNumber(n)).join(' / ')],
            ['Population', row.population != null ? formatNumber(row.population) : null],
            [
              'Observed control progress',
              row.control_progress != null
                ? `${formatNumber(row.control_progress * 100)}% (journal fraction)`
                : 'Unknown',
            ],
            ['Reinforcement (observed)', formatNumber(row.reinforcement)],
            ['Undermining (observed)', formatNumber(row.undermining)],
          ].filter(
            ([key]) =>
              expanded ||
              [
                'Controlling faction',
                'Observed control progress',
                'Reinforcement (observed)',
                'Undermining (observed)',
              ].includes(String(key)),
          ) as [string, ReactNode][]
        }
      />
      {!!Object.keys(row.conflicts).length && (
        <div className="pp-conflicts">
          <h4>Recorded acquisition progress</h4>
          {Object.entries(row.conflicts).map(([power, fraction]) => (
            <div key={power}>
              <span>{power}</span>
              <strong>{formatNumber(fraction * 100)}%</strong>
            </div>
          ))}
        </div>
      )}
      <p className="pp-note">
        Control progress is the recorded tier progress, not a share of galactic influence. Missing
        fields remain unknown.
      </p>
      <div className="pp-actions">
        <CandidateSystemName name={row.name} showName={false} />
        <button onClick={() => openSystemSearch({ system: row.name, returnTo: 'Powerplay' })}>
          Open System Search
        </button>
        <button disabled={saved} onClick={() => savePowerTarget(scope, row)}>
          {saved ? 'Saved target' : 'Save target'}
        </button>
        {!expanded && <button onClick={onExpand}>Full intelligence</button>}
      </div>
      {expanded && (
        <div className="pp-actions">
          <button
            onClick={() => {
              useApp.setState({
                discoveryRequest: {
                  scope,
                  page: 'Mining',
                  system: row.name,
                  confirmed: false,
                  serial: Date.now(),
                },
              });
              useApp.getState().setPage('Mining');
            }}
          >
            Open Mining
          </button>
          <button onClick={() => openCommodities('Sell', undefined, row.name)}>
            Open Commodities
          </button>
        </div>
      )}
    </div>
  );
}
export function PowerRewards({ c }: { c?: Commander }) {
  const p = profile(c),
    meta = powerMeta(p.power);
  const modules = meta
    ? catalog.modules.filter(
        (m) =>
          powerKey(String(m.pp ?? '')) === powerKey(meta.name) ||
          m.name
            .toLowerCase()
            .replace(/[^a-z]/g, '')
            .includes(meta.module.toLowerCase().replace(/[^a-z]/g, '')),
      )
    : [];
  const ids = new Set(modules.map((m) => m.id));
  const fitted = Object.values(c?.ships ?? {}).some(
    (s) =>
      Array.isArray(s.Modules) &&
      s.Modules.some((m) => ids.has(moduleBySymbol.get(m.Item.toLowerCase())?.id ?? '')),
  );
  const stored = (c?.stored_modules ?? []).some((m) =>
    ids.has(moduleBySymbol.get(m.Name.toLowerCase())?.id ?? ''),
  );
  const eligible =
    p.model === 'powerplay-2' && meta && p.rank != null ? p.rank >= meta.rank : undefined;
  return (
    <PPPanel
      title="Power rewards"
      action={
        <a href={powerplayReference.sources.rewards} target="_blank" rel="noreferrer">
          Reward reference <ExternalLink size={13} />
        </a>
      }
    >
      {meta ? (
        <>
          <div className="pp-reward">
            <Shield />
            <div>
              <h3>{meta.module}</h3>
              <p>Signature module · loyalty rank {meta.rank}</p>
            </div>
            <PPBadge tone={eligible ? 'green' : 'amber'}>
              {eligible === undefined
                ? 'Eligibility unknown'
                : eligible
                  ? 'Eligible to purchase'
                  : 'Rank requirement not yet observed'}
            </PPBadge>
          </div>
          <div className="pp-reward-status">
            <span>
              Recorded fitted: <strong>{fitted ? 'Yes' : 'Not established'}</strong>
            </span>
            <span>
              Recorded in storage: <strong>{stored ? 'Yes' : 'Not established'}</strong>
            </span>
          </div>
          {modules[0] && (
            <button
              onClick={() =>
                openSystemSearch({
                  mode: 'Outfitting',
                  moduleId: modules[0].id,
                  returnTo: 'Powerplay',
                })
              }
            >
              Find in Outfitting
            </button>
          )}
        </>
      ) : (
        <p>Select a journal-confirmed pledge to inspect its signature module.</p>
      )}
      <p className="pp-note">
        Limited reference list. Other rank benefits and care-package contents are not catalogued
        here. Eligibility does not prove ownership, stock or a claimed reward. Check the in-game
        reward screen.
      </p>
    </PPPanel>
  );
}
type HistoryFilter = {
  system: string;
  event: string;
  power: string;
  session: string;
  from: string;
  to: string;
  page: number;
};
export function PowerHistory({ c, expanded = false }: { c?: Commander; expanded?: boolean }) {
  const p = profile(c);
  const [filters, setFilters] = useState<HistoryFilter>({
    system: '',
    event: '',
    power: '',
    session: '',
    from: '',
    to: '',
    page: 0,
  });
  const [result, setResult] = useState<{ rows: PowerActivity[]; count: number }>(),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false);
  // A new query (or newly recorded activity) starts loading the stored history again.
  const commanderId = c?.id;
  const revision = p.revision;
  const fetching = expanded && desktop && !!commanderId;
  const queryKey = JSON.stringify([fetching, commanderId, revision, filters]);
  const [shownQuery, setShownQuery] = useState<string>();
  if (shownQuery !== queryKey) {
    setShownQuery(queryKey);
    if (fetching) {
      setLoading(true);
      setError('');
    }
  }
  useEffect(() => {
    if (!fetching || !commanderId) return;
    let cancelled = false;
    void command<{ rows: PowerActivity[]; count: number }>('powerplay_history', {
      commander: commanderId,
      filters: {
        ...filters,
        from: filters.from ? `${filters.from}T00:00:00Z` : '',
        to: filters.to ? `${filters.to}T23:59:59.999Z` : '',
      },
    })
      .then((r) => {
        if (!cancelled) setResult(r);
      })
      .catch((e) => {
        if (!cancelled) setError(String(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetching, commanderId, revision, filters]);
  const recent = (c?.powerplay ?? emptyPowerplay).recent;
  const local = useMemo(
    () =>
      recent
        .slice()
        .reverse()
        .filter(
          (r) =>
            (!filters.system ||
              (r.system ?? '').toLowerCase().includes(filters.system.toLowerCase())) &&
            (!filters.event || r.event === filters.event) &&
            (!filters.power || r.power === filters.power) &&
            (!filters.session || r.session === filters.session) &&
            (!filters.from || r.timestamp >= filters.from) &&
            (!filters.to || r.timestamp <= `${filters.to}T23:59:59.999Z`),
        ),
    [recent, filters],
  );
  const rows = expanded
      ? desktop
        ? (result?.rows ?? [])
        : local.slice(filters.page * 50, filters.page * 50 + 50)
      : p.recent.slice(-10).reverse(),
    count = expanded && desktop ? (result?.count ?? 0) : local.length;
  const filter = (patch: Partial<HistoryFilter>) =>
    setFilters((f) => ({ ...f, ...patch, page: 0 }));
  return (
    <div className="pp-history">
      {expanded && (
        <div className="pp-history-filters">
          <label>
            System
            <input
              aria-label="History system"
              value={filters.system}
              onChange={(e) => filter({ system: e.target.value })}
            />
          </label>
          <label>
            Activity
            <select
              aria-label="History activity"
              value={filters.event}
              onChange={(e) => filter({ event: e.target.value })}
            >
              <option value="">All activities</option>
              {[
                'Powerplay',
                'PowerplayMerits',
                'PowerplayRank',
                'PowerplayJoin',
                'PowerplayLeave',
                'PowerplayDefect',
                'PowerplayCollect',
                'PowerplayDeliver',
                'PowerplayVoucher',
                'PowerplaySalary',
              ].map((e) => (
                <option key={e}>{e}</option>
              ))}
            </select>
          </label>
          <label>
            Power
            <input
              aria-label="History power"
              value={filters.power}
              onChange={(e) => filter({ power: e.target.value })}
            />
          </label>
          <label>
            From
            <input
              type="date"
              aria-label="History from date"
              value={filters.from}
              onChange={(e) => filter({ from: e.target.value })}
            />
          </label>
          <label>
            To
            <input
              type="date"
              aria-label="History to date"
              value={filters.to}
              onChange={(e) => filter({ to: e.target.value })}
            />
          </label>
          <label className="pp-check">
            <input
              type="checkbox"
              disabled={!p.session}
              checked={!!filters.session}
              onChange={(e) => filter({ session: e.target.checked ? p.session : '' })}
            />
            Current recorded session
          </label>
        </div>
      )}
      {loading && <p role="status">Loading indexed history…</p>}
      {error && <p role="alert">{error}</p>}
      <div className="pp-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>System / activity</th>
              <th>Merit change</th>
              <th>Evidence</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{formatTime(r.timestamp)}</td>
                <td>
                  <strong>{r.system ?? 'Unattributed'}</strong>
                  <span title={r.detail}>{r.event}</span>
                  {expanded && <small title={r.detail}>{r.detail}</small>}
                  {expanded && (
                    <small>
                      Power: {r.power ?? 'Unknown'} · Context location:{' '}
                      {r.location_context ?? 'Unknown'} · Total: {formatNumber(r.total)}
                    </small>
                  )}
                </td>
                <td className={r.delta != null && r.delta >= 0 ? 'pp-positive' : ''}>
                  {r.delta == null
                    ? 'Unknown'
                    : `${r.delta >= 0 ? '+' : ''}${formatNumber(r.delta)}`}
                  {expanded && r.reported_gain != null && (
                    <small>Reported award: {formatNumber(r.reported_gain)}</small>
                  )}
                </td>
                <td>
                  {r.evidence.classification === 'LIVE_CONFIRMED'
                    ? 'Journal confirmed'
                    : 'Cached journal'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="pp-empty">No matching Powerplay activity recorded.</p>}
      </div>
      {expanded && (
        <div className="pp-pagination">
          <span>
            {count} records · page {filters.page + 1}
          </span>
          <button
            disabled={!filters.page || loading}
            onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
          >
            Previous
          </button>
          <button
            disabled={(filters.page + 1) * 50 >= count || loading}
            onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
          >
            Next
          </button>
        </div>
      )}
      <p className="pp-note">
        Merit changes reconcile successive total balances. Reported awards are retained separately.
        Missing attribution is not assigned to a guessed activity.
      </p>
    </div>
  );
}
