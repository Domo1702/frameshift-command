import { useMemo, useState } from 'react';
import { RefreshCw, Search, Settings2 } from 'lucide-react';
import type { Commander } from '../../lib/types';
import { profile } from '../../lib/powerplay';
import { systemScope } from '../../lib/system-workspace';
import { formatNumber, formatTime } from '../../lib/utils';
import {
  sourceDisagreement,
  journalPowerSystem,
  vaultRows,
  vaultSearch,
  type VaultSearch,
} from '../../lib/powerplay-intelligence';
import { usePowerplayIntelligence } from '../../lib/use-powerplay-intelligence';
import { usePowerWorkspace, updatePowerWorkspace } from '../../lib/powerplay-workspace';
import { PPBadge, PPFacts, PPPanel } from './PowerplayPanels';
import { PowerplaySettings } from './PowerplaySettings';
import { CopyText } from '../explorer/ExplorerShared';
import { useNow } from '../records';
import './powerplay-intelligence.css';
export function PowerplayIntelligence({ c, demo }: { c?: Commander; demo: boolean }) {
  // The 24-hour freshness label needs only minute precision.
  const now = useNow(60_000);
  const scope = systemScope(c, demo),
    current = c?.system?.StarSystem ?? '',
    workspace = usePowerWorkspace((s) => s.entries[scope]);
  const [draft, setDraft] = useState<VaultSearch>(
    () => workspace?.vaultSearch ?? vaultSearch(current),
  );
  const [applied, setApplied] = useState<VaultSearch>(
    () => workspace?.vaultSearch ?? vaultSearch(current),
  );
  const [selected, setSelected] = useState(''),
    [sort, setSort] = useState('distance'),
    [detailName, setDetailName] = useState('');
  const { report, busy, error, refresh, prefs, loaded } = usePowerplayIntelligence(
    c,
    demo,
    applied,
  );
  const currentReport = usePowerplayIntelligence(
    c,
    demo,
    vaultSearch(current, { system: current, radius: prefs.radius }),
  );
  const currentCommunity = currentReport.report?.rows.find((r) => r.name === current);
  const currentLocal = journalPowerSystem(c);
  // Without a saved search, the search follows the current system once preferences have loaded.
  const defaultKey = JSON.stringify([current, loaded]);
  const [shownDefault, setShownDefault] = useState<string>();
  if (shownDefault !== defaultKey) {
    setShownDefault(defaultKey);
    if (!workspace?.vaultSearch && loaded) {
      const q = vaultSearch(current, { power: prefs.preferredPower, radius: prefs.radius });
      setDraft(q);
      setApplied(q);
    }
  }
  const rows = useMemo(() => vaultRows(report, applied, sort), [report, applied, sort]);
  const selectedRow = rows.find((r) => r.id === selected) ?? rows[0];
  const detail = usePowerplayIntelligence(
    c,
    demo,
    vaultSearch(applied.reference, { system: detailName, radius: applied.radius }),
    !!detailName,
    true,
  );
  const row =
    detailName === selectedRow?.name && detail.report?.rows[0]?.id === selectedRow.id
      ? { ...detail.report.rows[0], distance: selectedRow.distance }
      : selectedRow;
  const local = journalPowerSystem(
    c,
    row?.name ?? current,
    row?.address ?? c?.system?.SystemAddress,
  );
  const discrepancy = sourceDisagreement(local, row);
  const patch = (p: Partial<VaultSearch>) => setDraft((d) => ({ ...d, ...p, after: '' }));
  function search() {
    const next = { ...draft, after: '' };
    setApplied(next);
    void updatePowerWorkspace(scope, { vaultSearch: next });
    setSelected('');
  }
  const changePage = (after: string) => {
    const next = { ...applied, after };
    setApplied(next);
    void updatePowerWorkspace(scope, { vaultSearch: next });
    setSelected('');
  };
  return (
    <div className="pp-intelligence" aria-label="Powerplay 2.0 Intelligence">
      <PPPanel title="Commander Powerplay status">
        <PPFacts
          rows={[
            ['Commander', c?.name ? `CMDR ${c.name}` : 'Unavailable'],
            [
              'Pledged Power',
              profile(c).power ?? (profile(c).pledge_known ? 'Not pledged' : 'Unavailable'),
            ],
            ['Rank', profile(c).rank ?? 'Unavailable'],
            ['Merits', profile(c).merits != null ? formatNumber(profile(c).merits) : 'Unavailable'],
            ['Current system', current || 'Unavailable'],
            ['Latest journal update', formatTime(profile(c).evidence?.observed_at)],
          ]}
        />
      </PPPanel>
      <details className="pp-intelligence-preferences">
        <summary>
          <Settings2 size={16} /> Powerplay Intelligence settings
        </summary>
        <PowerplaySettings />
      </details>
      <section className="pp-vault-search" aria-label="EliteHub search filters">
        <label>
          Reference system
          <input
            aria-label="Reference system"
            value={draft.reference}
            onChange={(e) => patch({ reference: e.target.value })}
            maxLength={120}
          />
        </label>
        <button onClick={() => patch({ reference: current })} disabled={!current}>
          Use current system
        </button>
        <button onClick={() => patch({ power: prefs.preferredPower, radius: prefs.radius })}>
          Use preferred filters
        </button>
        <label>
          Exact system name (optional)
          <input
            aria-label="Exact system name (optional)"
            value={draft.system}
            onChange={(e) => patch({ system: e.target.value })}
            placeholder="Full name, or leave blank for nearby"
            maxLength={120}
          />
        </label>
        <label>
          Controlling Power
          <select
            aria-label="Controlling Power"
            value={draft.power}
            onChange={(e) => patch({ power: e.target.value })}
          >
            <option value="">All Powers</option>
            {(report?.powers ?? []).map((p) => (
              <option key={p.id}>{p.name}</option>
            ))}
            {draft.power && !report?.powers.some((p) => p.name === draft.power) && (
              <option>{draft.power}</option>
            )}
          </select>
        </label>
        <label>
          Reported state
          <select
            aria-label="Reported state"
            value={draft.state}
            onChange={(e) => patch({ state: e.target.value })}
          >
            {['', 'Stronghold', 'Fortified', 'Exploited', 'Unoccupied'].map((s) => (
              <option key={s} value={s}>
                {s || 'All states'}
              </option>
            ))}
          </select>
        </label>
        <label>
          Search radius
          <select
            aria-label="Search radius"
            value={draft.radius}
            onChange={(e) => patch({ radius: Number(e.target.value) })}
          >
            {[100, 250, 500, 1000, 5000].map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString()} LY
              </option>
            ))}
          </select>
        </label>
        <label>
          Vulnerability
          <select
            aria-label="Vulnerability"
            disabled
            title="No vulnerability field exists in the verified EliteHub schema"
          >
            <option>Unavailable</option>
          </select>
        </label>
        <button
          disabled={
            busy ||
            !prefs.enabled ||
            !prefs.community ||
            demo ||
            !current ||
            !draft.reference.trim()
          }
          onClick={search}
        >
          <Search size={16} />
          Search community systems
        </button>
      </section>
      <div className="pp-coverage" role="status">
        <PPBadge>
          {demo
            ? 'Replay · local evidence only'
            : !prefs.enabled
              ? 'Intelligence disabled'
              : !prefs.community
                ? 'Community data disabled'
                : busy
                  ? 'Loading EliteHub reports…'
                  : report?.classification === 'CACHED'
                    ? 'Cached community reports'
                    : report
                      ? 'Community Reported'
                      : 'No community reports loaded'}
        </PPBadge>
        <span>
          {report
            ? `Retrieved ${formatTime(report.retrieved_at)} · cache expires ${formatTime(report.expires_at)}`
            : 'Enable community data in the settings above to search EliteHub.'}
        </span>
        <button disabled={busy || !prefs.community || demo} onClick={() => void refresh(true)}>
          <RefreshCw size={15} />
          Refresh reports
        </button>
      </div>
      {error && (
        <p className="pp-error" role="alert">
          {error}
        </p>
      )}
      {report?.warning && <p className="pp-note">{report.warning}</p>}
      <div className="pp-vault-layout">
        <PPPanel
          title="Powerplay system reports"
          action={
            <label>
              Sort reports
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="distance">Distance</option>
                <option value="name">Name</option>
                <option value="updated">Last reported update</option>
              </select>
            </label>
          }
        >
          <div
            className="pp-vault-scroll"
            tabIndex={0}
            aria-label="Scrollable community system reports"
          >
            <table>
              <thead>
                <tr>
                  {[
                    'System / Copy',
                    'Power / State',
                    'Control',
                    'Vulnerability',
                    'Distance',
                    'Updated / Source',
                  ].map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={row?.id === r.id ? 'selected' : ''}>
                    <td>
                      <button
                        onClick={() => {
                          setSelected(r.id);
                          setDetailName('');
                        }}
                        aria-label={`Inspect community ${r.name}`}
                      >
                        {r.name}
                      </button>
                      <CopyText value={r.name} label="Copy system" />
                    </td>
                    <td>
                      {r.power ?? 'Unavailable'}
                      <small>{r.state ?? 'Unavailable'}</small>
                    </td>
                    <td>
                      {r.control_progress != null
                        ? `${(r.control_progress * 100).toFixed(1)}%`
                        : 'Unavailable'}
                    </td>
                    <td>Unavailable</td>
                    <td>{r.distance?.toFixed(1) ?? 'Unavailable'} LY</td>
                    <td>
                      <small>{formatTime(r.observed_at)}</small>
                      <small>
                        {r.evidence.classification === 'CACHED' ? 'Cached · ' : ''}EliteHub Vault
                      </small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && (
            <div className="pp-empty">
              {busy
                ? 'Loading reports…'
                : report
                  ? 'No matching reports in this provider page/radius. Missing data does not mean unclaimed.'
                  : 'No community data available. Your journal status remains available.'}
            </div>
          )}
          <div className="pp-pagination">
            <span>{rows.length} in-radius reports · provider pages contain up to 25</span>
            <button disabled={!applied.after || busy} onClick={() => changePage('')}>
              First page
            </button>
            <button
              disabled={!report?.page.hasNextPage || busy}
              onClick={() => changePage(report?.page.endCursor ?? '')}
            >
              Next provider page
            </button>
          </div>
        </PPPanel>
        <PPPanel title="Selected system details">
          {row ? (
            <>
              <h3>{row.name}</h3>
              <PPBadge>
                {row.evidence.classification === 'CACHED' ? 'Cached' : 'Community Reported'}
              </PPBadge>
              <PPFacts
                rows={[
                  ['Controlling Power', row.power ?? 'Unavailable'],
                  ['State', row.state ?? 'Unavailable'],
                  [
                    'Control tier progress',
                    row.control_progress != null
                      ? `${(row.control_progress * 100).toFixed(2)}%`
                      : 'Unavailable',
                  ],
                  ['Reinforcement', row.reinforcement ?? 'Unavailable'],
                  ['Undermining', row.undermining ?? 'Unavailable'],
                  ['Vulnerability', 'Unavailable'],
                  ['Coordinates', row.coords?.join(', ') ?? 'Unavailable'],
                  ['Distance from reference', `${row.distance?.toFixed(1) ?? 'Unavailable'} LY`],
                  ['Source ID', row.source_uuid],
                  ['Provider system updated', formatTime(row.observed_at)],
                  ['Retrieved', formatTime(row.evidence.retrieved_at)],
                  [
                    'Freshness',
                    Date.parse(row.observed_at) < now - 86400000
                      ? 'Older than 24 hours / general system timestamp'
                      : 'General system timestamp; Powerplay observation time unavailable',
                  ],
                ]}
              />
              <div className="pp-actions">
                <CopyText value={row.name} label="Copy system" />
                {row.coords && <CopyText value={row.coords.join(', ')} label="Copy coordinates" />}
                <button
                  disabled={busy || detail.busy}
                  onClick={() => {
                    if (detailName === row.name) void detail.refresh(true);
                    else setDetailName(row.name);
                  }}
                >
                  Refresh system data
                </button>
              </div>
              {detail.busy && <p role="status">Refreshing selected system…</p>}
              {detail.error && <p role="alert">{detail.error}</p>}
              {Object.keys(row.conflicts).length > 0 ? (
                <>
                  <h4>Reported acquisition conflicts</h4>
                  {Object.entries(row.conflicts).map(([p, v]) => (
                    <p key={p}>
                      {p}: {(v * 100).toFixed(1)}%
                    </p>
                  ))}
                </>
              ) : (
                <p>
                  No acquisition conflict data in this result. Refresh system data for a detailed
                  lookup.
                </p>
              )}
              {discrepancy.length > 0 && (
                <div className="pp-discrepancy" role="status">
                  <strong>Sources disagree</strong>
                  {discrepancy.map((s) => (
                    <p key={s}>{s}</p>
                  ))}
                  <small>
                    Journal {formatTime(local?.observed_at)} · community{' '}
                    {formatTime(row.observed_at)}
                  </small>
                </div>
              )}
              <h4>Strategic opportunities</h4>
              <p>
                No reliable vulnerability recommendation is available. Tier progress and
                reinforcement/undermining alone do not establish a vulnerability threshold or
                objective priority.
              </p>
            </>
          ) : (
            <p>Select an available community report to inspect it.</p>
          )}
        </PPPanel>
      </div>
      <PPPanel title="Current system · local journal observation">
        <PPFacts
          rows={[
            ['System', current || 'Unavailable'],
            ['Controlling Power', currentLocal?.power ?? 'Unavailable'],
            ['Powerplay state', currentLocal?.state ?? 'Unavailable'],
            ['Observed', formatTime(currentLocal?.observed_at)],
          ]}
        />
        <p>
          Local journal evidence remains authoritative for your Commander. Community reports above
          are separate observations; no missing controller is treated as unclaimed.
        </p>
        <h4>Current system · community observation</h4>
        {currentCommunity ? (
          <>
            <PPBadge>
              {currentCommunity.evidence.classification === 'CACHED'
                ? 'Cached · EliteHub Vault'
                : 'Community Reported · EliteHub Vault'}
            </PPBadge>
            <PPFacts
              rows={[
                ['Power', currentCommunity.power ?? 'Unavailable'],
                ['State', currentCommunity.state ?? 'Unavailable'],
                ['Provider system updated', formatTime(currentCommunity.observed_at)],
                ['Retrieved', formatTime(currentCommunity.evidence.retrieved_at)],
              ]}
            />
            {sourceDisagreement(currentLocal, currentCommunity).length > 0 && (
              <div className="pp-discrepancy">
                <strong>Current-system sources disagree</strong>
                {sourceDisagreement(currentLocal, currentCommunity).map((s) => (
                  <p key={s}>{s}</p>
                ))}
              </div>
            )}
          </>
        ) : (
          <p>
            {currentReport.error || 'No community observation available for the current system.'}
          </p>
        )}
      </PPPanel>
    </div>
  );
}
