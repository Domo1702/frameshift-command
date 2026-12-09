import { useTranslation } from 'react-i18next';
import { powerplayHistory } from '../../lib/powerplay-workspace';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ExternalLink, Flag, Shield } from 'lucide-react';
import type { Commander } from '../../lib/types';
import { desktop } from '../../lib/bridge';
import { formatNumber, formatTime } from '../../lib/utils';
import { formatters } from '../../localization/formatters';
import { useGameTermLocale } from '../../localization/terminology/presentation';
import {
  freshness,
  freshnessKeys,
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
import { CandidateSystemName } from '../CandidateSystemName';
import { savePowerTarget, usePowerWorkspace } from '../../lib/powerplay-workspace';
import { useGameText } from '../../localization/use-game-text';
import { usePowerplayText } from '../../lib/use-powerplay-text';
import { localizedErrorText } from '../../lib/localized-text';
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
  const { t: l10n } = useTranslation(['powerplay', 'common']);
  return (
    <dl className="pp-facts">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v ?? l10n('common:status.unknown')}</dd>
        </div>
      ))}
    </dl>
  );
}
export function PPBadge({ children, tone = 'cyan' }: { children: ReactNode; tone?: string }) {
  return <span className={`pp-badge ${tone}`}>{children}</span>;
}
export function PPSource({ row }: { row: PowerSystem }) {
  const { t: l10n } = useTranslation('powerplay');
  const { classification } = useGameText();
  return (
    <div className="pp-source">
      <PPBadge tone={freshness(row) === 'This cycle' ? 'cyan' : 'amber'}>
        {row.evidence.classification === 'LIVE_CONFIRMED'
          ? l10n('pPSource.text.journalConfirmed')
          : row.evidence.classification === 'CACHED'
            ? l10n('pPSource.text.cachedJournalObservation')
            : classification(row.evidence.classification)}
      </PPBadge>
      <span>
        {formatTime(row.observed_at)} · {l10n(freshnessKeys[freshness(row)])}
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
  const { t: l10n } = useTranslation('powerplay');
  const { state } = usePowerplayText();
  const format = formatters(useGameTermLocale());
  const saved = usePowerWorkspace((s) => s.entries[scope]?.targets.some((t) => t.id === row.id));
  return (
    <div className="pp-system-details">
      <div className="pp-system-hero">
        <div>
          <h3>{row.name}</h3>
          <p>{row.power ?? l10n('powerSystemDetails.text.controllingPowerUnknown')}</p>
          <PPBadge>{state(row.state) ?? l10n('powerSystemDetails.text.stateUnknown')}</PPBadge>
          {row.distance != null && (
            <span>
              {l10n('powerplayOperations.text.ly', { value: formatNumber(row.distance) })}
            </span>
          )}
        </div>
      </div>
      <PPSource row={row} />
      <PPFacts
        rows={(
          [
            ['controllingPower', row.power, true],
            ['powersInRange', row.powers.join(', ') || null, true],
            ['state', state(row.state), true],
            ['controllingFaction', row.faction, false],
            ['coordinates', row.coords?.map((n) => formatNumber(n)).join(' / '), true],
            ['population', row.population != null ? formatNumber(row.population) : null, true],
            [
              'observedControlProgress',
              row.control_progress != null
                ? l10n('powerSystemDetails.message.controlProgress', {
                    percent: format.ratio(row.control_progress),
                  })
                : null,
              false,
            ],
            ['reinforcementObserved', formatNumber(row.reinforcement), false],
            ['underminingObserved', formatNumber(row.undermining), false],
          ] as const
        )
          .filter(([, , expandedOnly]) => expanded || !expandedOnly)
          .map(([key, value]): [string, ReactNode] => [
            l10n(`powerSystemDetails.label.${key}`),
            value,
          ])}
      />
      {!!Object.keys(row.conflicts).length && (
        <div className="pp-conflicts">
          <h4>{l10n('powerSystemDetails.heading.recordedAcquisitionProgress')}</h4>
          {Object.entries(row.conflicts).map(([power, fraction]) => (
            <div key={power}>
              <span>{power}</span>
              <strong>{format.ratio(fraction)}</strong>
            </div>
          ))}
        </div>
      )}
      <p className="pp-note">{l10n('powerSystemDetails.text.controlProgressRecorded')}</p>
      <div className="pp-actions">
        <CandidateSystemName name={row.name} showName={false} />
        <button onClick={() => openSystemSearch({ system: row.name, returnTo: 'Powerplay' })}>
          {l10n('powerSystemDetails.action.openSystemSearch')}
        </button>
        <button disabled={saved} onClick={() => savePowerTarget(scope, row)}>
          {saved
            ? l10n('powerSystemDetails.action.savedTarget')
            : l10n('powerSystemDetails.action.saveTarget')}
        </button>
        {!expanded && (
          <button onClick={onExpand}>{l10n('powerSystemDetails.action.fullIntelligence')}</button>
        )}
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
            {l10n('powerSystemDetails.action.openMining')}
          </button>
          <button onClick={() => openCommodities('Sell', undefined, row.name)}>
            {l10n('powerSystemDetails.action.openCommodities')}
          </button>
        </div>
      )}
    </div>
  );
}
export function PowerRewards({ c }: { c?: Commander }) {
  const { t: l10n } = useTranslation('powerplay');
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
      title={l10n('powerRewards.title.powerRewards')}
      action={
        <a href={powerplayReference.sources.rewards} target="_blank" rel="noreferrer">
          {l10n('powerRewards.text.rewardReference')}
          <ExternalLink size={13} />
        </a>
      }
    >
      {meta ? (
        <>
          <div className="pp-reward">
            <Shield />
            <div>
              <h3>{meta.module}</h3>
              <p>{l10n('powerRewards.message.signatureModuleRank', { rank: meta.rank })}</p>
            </div>
            <PPBadge tone={eligible ? 'green' : 'amber'}>
              {eligible === undefined
                ? l10n('powerRewards.text.eligibilityUnknown')
                : eligible
                  ? l10n('powerRewards.text.eligiblePurchase')
                  : l10n('powerRewards.text.rankRequirementNot')}
            </PPBadge>
          </div>
          <div className="pp-reward-status">
            <span>
              {l10n('powerRewards.text.recordedFitted')}
              <strong>
                {fitted ? l10n('powerRewards.text.yes') : l10n('powerRewards.text.notEstablished')}
              </strong>
            </span>
            <span>
              {l10n('powerRewards.text.recordedStorage')}
              <strong>
                {stored ? l10n('powerRewards.text.yes') : l10n('powerRewards.text.notEstablished')}
              </strong>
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
              {l10n('powerRewards.action.findOutfitting')}
            </button>
          )}
        </>
      ) : (
        <p>{l10n('powerRewards.text.selectJournalConfirmed')}</p>
      )}
      <p className="pp-note">{l10n('powerRewards.text.limitedReferenceList')}</p>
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
  const { t: l10n, i18n } = useTranslation(['powerplay', 'common']);
  const text = usePowerplayText();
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
    void powerplayHistory(commanderId, {
      ...filters,
      from: filters.from ? `${filters.from}T00:00:00Z` : '',
      to: filters.to ? `${filters.to}T23:59:59.999Z` : '',
    })
      .then((r) => {
        if (!cancelled) setResult(r);
      })
      .catch((e) => {
        if (!cancelled) setError(localizedErrorText(i18n, e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetching, commanderId, revision, filters, i18n]);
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
            {l10n('powerHistory.text.system')}
            <input
              aria-label={l10n('powerHistory.accessible.historySystem')}
              value={filters.system}
              onChange={(e) => filter({ system: e.target.value })}
            />
          </label>
          <label>
            {l10n('powerHistory.text.activity')}
            <select
              aria-label={l10n('powerHistory.accessible.historyActivity')}
              value={filters.event}
              onChange={(e) => filter({ event: e.target.value })}
            >
              <option value="">{l10n('powerHistory.option.allActivities')}</option>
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
                <option key={e} value={e}>
                  {text.event(e)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l10n('powerHistory.text.power')}
            <input
              aria-label={l10n('powerHistory.accessible.historyPower')}
              value={filters.power}
              onChange={(e) => filter({ power: e.target.value })}
            />
          </label>
          <label>
            {l10n('powerHistory.text.from')}
            <input
              type="date"
              aria-label={l10n('powerHistory.accessible.historyDate')}
              value={filters.from}
              onChange={(e) => filter({ from: e.target.value })}
            />
          </label>
          <label>
            {l10n('powerHistory.text.to')}
            <input
              type="date"
              aria-label={l10n('powerHistory.accessible.toDate')}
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
            {l10n('powerHistory.text.currentRecordedSession')}
          </label>
        </div>
      )}
      {loading && <p role="status">{l10n('powerHistory.text.loadingIndexedHistory')}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="pp-table-scroll">
        <table>
          <thead>
            <tr>
              <th>{l10n('powerHistory.text.time')}</th>
              <th>{l10n('powerHistory.text.systemActivity')}</th>
              <th>{l10n('powerHistory.text.meritChange')}</th>
              <th>{l10n('powerHistory.text.evidence')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{formatTime(r.timestamp)}</td>
                <td>
                  <strong>{r.system ?? l10n('powerHistory.text.unattributed')}</strong>
                  <span title={text.detail(r) || undefined}>{text.event(r.event)}</span>
                  {expanded && text.detail(r) && <small>{text.detail(r)}</small>}
                  {expanded && (
                    <small>
                      {l10n('powerHistory.message.activityContext', {
                        power: r.power ?? l10n('common:status.unknown'),
                        location: r.location_context ?? l10n('common:status.unknown'),
                        total: formatNumber(r.total),
                      })}
                    </small>
                  )}
                </td>
                <td className={r.delta != null && r.delta >= 0 ? 'pp-positive' : ''}>
                  {r.delta == null
                    ? l10n('common:status.unknown')
                    : `${r.delta >= 0 ? '+' : ''}${formatNumber(r.delta)}`}
                  {expanded && r.reported_gain != null && (
                    <small>
                      {l10n('powerHistory.message.reportedAward', {
                        value: formatNumber(r.reported_gain),
                      })}
                    </small>
                  )}
                </td>
                <td>
                  {r.evidence.classification === 'LIVE_CONFIRMED'
                    ? l10n('powerHistory.text.journalConfirmed')
                    : l10n('powerHistory.text.cachedJournal')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <p className="pp-empty">{l10n('powerHistory.text.noMatchingPowerplay')}</p>
        )}
      </div>
      {expanded && (
        <div className="pp-pagination">
          <span>{l10n('powerHistory.message.recordsPage', { count, page: filters.page + 1 })}</span>
          <button
            disabled={!filters.page || loading}
            onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
          >
            {l10n('powerHistory.action.previous')}
          </button>
          <button
            disabled={(filters.page + 1) * 50 >= count || loading}
            onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
          >
            {l10n('common:actions.next')}
          </button>
        </div>
      )}
      <p className="pp-note">{l10n('powerHistory.text.meritChangesReconcile')}</p>
    </div>
  );
}
