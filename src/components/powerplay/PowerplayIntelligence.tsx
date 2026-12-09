import { useTranslation } from 'react-i18next';
import { useMemo, useState } from 'react';
import { RefreshCw, Search, Settings2 } from 'lucide-react';
import type { Commander } from '../../lib/types';
import { profile } from '../../lib/powerplay';
import { systemScope } from '../../lib/system-workspace';
import { formatNumber, formatTime, displayLocale } from '../../lib/utils';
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
import { usePowerplayText } from './powerplay-text';
import { CopyText } from '../explorer/ExplorerShared';
import { useNow } from '../records';
import './powerplay-intelligence.css';
export function PowerplayIntelligence({ c, demo }: { c?: Commander; demo: boolean }) {
  const { t: l10n } = useTranslation(['powerplay', 'common']);
  const { state } = usePowerplayText();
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
    <div
      className="pp-intelligence"
      aria-label={l10n('powerplayIntelligence.accessible.powerplayIntelligence')}
    >
      <PPPanel title={l10n('powerplayIntelligence.title.commanderPowerplayStatus')}>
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
          <Settings2 size={16} />
          {l10n('powerplayIntelligence.text.powerplayIntelligenceSettings')}
        </summary>
        <PowerplaySettings />
      </details>
      <section
        className="pp-vault-search"
        aria-label={l10n('powerplayIntelligence.accessible.elitehubSearchFilters')}
      >
        <label>
          {l10n('powerplayIntelligence.text.referenceSystem')}
          <input
            aria-label={l10n('powerplayIntelligence.accessible.referenceSystem')}
            value={draft.reference}
            onChange={(e) => patch({ reference: e.target.value })}
            maxLength={120}
          />
        </label>
        <button onClick={() => patch({ reference: current })} disabled={!current}>
          {l10n('powerplayIntelligence.action.useCurrentSystem')}
        </button>
        <button onClick={() => patch({ power: prefs.preferredPower, radius: prefs.radius })}>
          {l10n('powerplayIntelligence.action.usePreferredFilters')}
        </button>
        <label>
          {l10n('powerplayIntelligence.text.exactSystemName')}
          <input
            aria-label={l10n('powerplayIntelligence.accessible.exactSystemName')}
            value={draft.system}
            onChange={(e) => patch({ system: e.target.value })}
            placeholder={l10n('powerplayIntelligence.placeholder.fullNameLeave')}
            maxLength={120}
          />
        </label>
        <label>
          {l10n('powerplayIntelligence.text.controllingPower')}
          <select
            aria-label={l10n('powerplayIntelligence.accessible.controllingPower')}
            value={draft.power}
            onChange={(e) => patch({ power: e.target.value })}
          >
            <option value="">{l10n('powerplayIntelligence.option.allPowers')}</option>
            {(report?.powers ?? []).map((p) => (
              <option key={p.id}>{p.name}</option>
            ))}
            {draft.power && !report?.powers.some((p) => p.name === draft.power) && (
              <option>{draft.power}</option>
            )}
          </select>
        </label>
        <label>
          {l10n('powerplayIntelligence.text.reportedState')}
          <select
            aria-label={l10n('powerplayIntelligence.accessible.reportedState')}
            value={draft.state}
            onChange={(e) => patch({ state: e.target.value })}
          >
            {['', 'Stronghold', 'Fortified', 'Exploited', 'Unoccupied'].map((s) => (
              <option key={s} value={s}>
                {state(s) ?? l10n('powerplayIntelligence.option.allStates')}
              </option>
            ))}
          </select>
        </label>
        <label>
          {l10n('powerplayIntelligence.text.searchRadius')}
          <select
            aria-label={l10n('powerplayIntelligence.accessible.searchRadius')}
            value={draft.radius}
            onChange={(e) => patch({ radius: Number(e.target.value) })}
          >
            {[100, 250, 500, 1000, 5000].map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString(displayLocale())} LY
              </option>
            ))}
          </select>
        </label>
        <label>
          {l10n('powerplayIntelligence.text.vulnerability')}
          <select
            aria-label={l10n('powerplayIntelligence.accessible.vulnerability')}
            disabled
            title={l10n('powerplayIntelligence.title.noVulnerabilityField')}
          >
            <option value={'Unavailable'}>{l10n('common:status.unavailable')}</option>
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
          {l10n('powerplayIntelligence.action.searchCommunitySystems')}
        </button>
      </section>
      <div className="pp-coverage" role="status">
        <PPBadge>
          {demo
            ? l10n('powerplayIntelligence.text.replayLocalEvidence')
            : !prefs.enabled
              ? l10n('powerplayIntelligence.text.intelligenceDisabled')
              : !prefs.community
                ? l10n('powerplayIntelligence.text.communityDataDisabled')
                : busy
                  ? l10n('powerplayIntelligence.text.loadingElitehubReports')
                  : report?.classification === 'CACHED'
                    ? l10n('powerplayIntelligence.text.cachedCommunityReports')
                    : report
                      ? l10n('powerplayIntelligence.text.communityReported')
                      : l10n('powerplayIntelligence.text.noCommunityReports')}
        </PPBadge>
        <span>
          {report
            ? l10n('powerplayIntelligence.text.retrievedCacheExpires', {
                value: formatTime(report.retrieved_at),
                value2: formatTime(report.expires_at),
              })
            : l10n('powerplayIntelligence.text.enableCommunityData')}
        </span>
        <button disabled={busy || !prefs.community || demo} onClick={() => void refresh(true)}>
          <RefreshCw size={15} />
          {l10n('powerplayIntelligence.action.refreshReports')}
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
          title={l10n('powerplayIntelligence.title.powerplaySystemReports')}
          action={
            <label>
              {l10n('powerplayIntelligence.text.sortReports')}
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="distance">{l10n('powerplayIntelligence.option.distance')}</option>
                <option value="name">{l10n('powerplayIntelligence.option.name')}</option>
                <option value="updated">
                  {l10n('powerplayIntelligence.option.lastReportedUpdate')}
                </option>
              </select>
            </label>
          }
        >
          <div
            className="pp-vault-scroll"
            tabIndex={0}
            aria-label={l10n('powerplayIntelligence.accessible.scrollableCommunitySystem')}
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
                        aria-label={l10n('powerplayIntelligence.accessible.inspectCommunity', {
                          name: r.name,
                        })}
                      >
                        {r.name}
                      </button>
                      <CopyText
                        value={r.name}
                        label={l10n('powerplayIntelligence.label.copySystem')}
                      />
                    </td>
                    <td>
                      {r.power ?? l10n('powerplayIntelligence.text.unavailable')}
                      <small>
                        {state(r.state) ?? l10n('powerplayIntelligence.text.unavailable')}
                      </small>
                    </td>
                    <td>
                      {r.control_progress != null
                        ? `${(r.control_progress * 100).toFixed(1)}%`
                        : l10n('powerplayIntelligence.text.unavailable')}
                    </td>
                    <td>{l10n('powerplayIntelligence.text.unavailable')}</td>
                    <td>
                      {r.distance?.toFixed(1) ?? l10n('powerplayIntelligence.text.unavailable')} LY
                    </td>
                    <td>
                      <small>{formatTime(r.observed_at)}</small>
                      <small>
                        {r.evidence.classification === 'CACHED'
                          ? l10n('powerplayIntelligence.text.cached')
                          : ''}
                        {l10n('powerplayIntelligence.text.elitehubVault')}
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
                ? l10n('powerplayIntelligence.text.loadingReports')
                : report
                  ? l10n('powerplayIntelligence.text.noMatchingReports')
                  : l10n('powerplayIntelligence.text.noCommunityData')}
            </div>
          )}
          <div className="pp-pagination">
            <span>
              {l10n('powerplayIntelligence.message.radiusReportsProvider', { length: rows.length })}
            </span>
            <button disabled={!applied.after || busy} onClick={() => changePage('')}>
              {l10n('powerplayIntelligence.action.firstPage')}
            </button>
            <button
              disabled={!report?.page.hasNextPage || busy}
              onClick={() => changePage(report?.page.endCursor ?? '')}
            >
              {l10n('powerplayIntelligence.action.nextProviderPage')}
            </button>
          </div>
        </PPPanel>
        <PPPanel title={l10n('powerplayIntelligence.title.selectedSystemDetails')}>
          {row ? (
            <>
              <h3>{row.name}</h3>
              <PPBadge>
                {row.evidence.classification === 'CACHED'
                  ? l10n('powerplayIntelligence.text.evidenceCached')
                  : l10n('powerplayIntelligence.text.communityReported')}
              </PPBadge>
              <PPFacts
                rows={[
                  ['Controlling Power', row.power ?? 'Unavailable'],
                  ['State', state(row.state) ?? 'Unavailable'],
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
                <CopyText value={row.name} label={l10n('powerplayIntelligence.label.copySystem')} />
                {row.coords && (
                  <CopyText
                    value={row.coords.join(', ')}
                    label={l10n('powerplayIntelligence.label.copyCoordinates')}
                  />
                )}
                <button
                  disabled={busy || detail.busy}
                  onClick={() => {
                    if (detailName === row.name) void detail.refresh(true);
                    else setDetailName(row.name);
                  }}
                >
                  {l10n('powerplayIntelligence.action.refreshSystemData')}
                </button>
              </div>
              {detail.busy && (
                <p role="status">{l10n('powerplayIntelligence.text.refreshingSelectedSystem')}</p>
              )}
              {detail.error && <p role="alert">{detail.error}</p>}
              {Object.keys(row.conflicts).length > 0 ? (
                <>
                  <h4>{l10n('powerplayIntelligence.heading.reportedAcquisitionConflicts')}</h4>
                  {Object.entries(row.conflicts).map(([p, v]) => (
                    <p key={p}>
                      {p}: {(v * 100).toFixed(1)}%
                    </p>
                  ))}
                </>
              ) : (
                <p>{l10n('powerplayIntelligence.text.noAcquisitionConflict')}</p>
              )}
              {discrepancy.length > 0 && (
                <div className="pp-discrepancy" role="status">
                  <strong>{l10n('powerplayIntelligence.text.sourcesDisagree')}</strong>
                  {discrepancy.map((s) => (
                    <p key={s}>{s}</p>
                  ))}
                  <small>
                    {l10n('powerplayIntelligence.message.journal', {
                      value: formatTime(local?.observed_at),
                      value2: ' ',
                      value3: formatTime(row.observed_at),
                    })}
                  </small>
                </div>
              )}
              <h4>{l10n('powerplayIntelligence.heading.strategicOpportunities')}</h4>
              <p>{l10n('powerplayIntelligence.text.noReliableVulnerability')}</p>
            </>
          ) : (
            <p>{l10n('powerplayIntelligence.text.selectAvailableCommunity')}</p>
          )}
        </PPPanel>
      </div>
      <PPPanel title={l10n('powerplayIntelligence.title.currentSystemLocal')}>
        <PPFacts
          rows={[
            ['System', current || 'Unavailable'],
            ['Controlling Power', currentLocal?.power ?? 'Unavailable'],
            ['Powerplay state', state(currentLocal?.state) ?? 'Unavailable'],
            ['Observed', formatTime(currentLocal?.observed_at)],
          ]}
        />
        <p>{l10n('powerplayIntelligence.text.localJournalEvidence')}</p>
        <h4>{l10n('powerplayIntelligence.heading.currentSystemCommunity')}</h4>
        {currentCommunity ? (
          <>
            <PPBadge>
              {currentCommunity.evidence.classification === 'CACHED'
                ? l10n('powerplayIntelligence.text.cachedElitehubVault')
                : l10n('powerplayIntelligence.text.communityReportedElitehub')}
            </PPBadge>
            <PPFacts
              rows={[
                ['Power', currentCommunity.power ?? 'Unavailable'],
                ['State', state(currentCommunity.state) ?? 'Unavailable'],
                ['Provider system updated', formatTime(currentCommunity.observed_at)],
                ['Retrieved', formatTime(currentCommunity.evidence.retrieved_at)],
              ]}
            />
            {sourceDisagreement(currentLocal, currentCommunity).length > 0 && (
              <div className="pp-discrepancy">
                <strong>{l10n('powerplayIntelligence.text.currentSystemSources')}</strong>
                {sourceDisagreement(currentLocal, currentCommunity).map((s) => (
                  <p key={s}>{s}</p>
                ))}
              </div>
            )}
          </>
        ) : (
          <p>{currentReport.error || l10n('powerplayIntelligence.text.noCommunityObservation')}</p>
        )}
      </PPPanel>
    </div>
  );
}
