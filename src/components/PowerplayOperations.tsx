import { useTranslation } from 'react-i18next';
import { isOneOf, keysOf } from '../lib/closed-sets';
import { useEffect, useMemo, useState, useEffectEvent } from 'react';
import { Flag, RefreshCw, Search, Shield, Star } from 'lucide-react';
import type { Commander } from '../lib/types';
import { coordinates } from '../lib/routes';
import { useNow } from '../lib/use-now';
import { formatNumber, formatTime } from '../lib/utils';
import { systemScope } from '../lib/system-workspace';
import { useDisplayFormat } from '../localization/use-display-format';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
import {
  cycleBounds,
  filterPowerSystems,
  freshness,
  freshnessKeys,
  powerMeta,
  powers,
  profile,
  emptyPowerplay,
  rankProgress,
  referencePoint,
  targetReason,
  supportNetwork,
  unavailableGalaxyProvider,
  type PowerFilters,
  type PowerplayKey,
  type PowerSystem,
} from '../lib/powerplay';
import {
  editPowerTarget,
  freshPowerWorkspace,
  loadPowerWorkspace,
  powerViews,
  removePowerTarget,
  savePowerTarget,
  updatePowerWorkspace,
  usePowerWorkspace,
  type SavedPowerTarget,
} from '../lib/powerplay-workspace';
import { PowerplayNetwork } from './powerplay/PowerplayNetwork';
import { PowerPortrait } from './powerplay/PowerPortrait';
import {
  PPBadge,
  PPFacts,
  PPPanel,
  PowerHistory,
  PowerRewards,
  PowerSystemDetails,
} from './powerplay/PowerplayPanels';
import { StudioModal } from './studio/StudioModal';
import './powerplay/powerplay.css';
import { PowerplayIntelligence } from './powerplay/PowerplayIntelligence';
import { usePowerplayText } from '../lib/use-powerplay-text';

const freshnessLabels: Record<PowerFilters['freshness'], PowerplayKey> = {
  all: 'powerplayOperations.option.freshnessAll',
  cycle: 'freshness.thisCycle',
  day: 'powerplayOperations.option.freshnessDay',
};
const targetTypes = [
  'All',
  'Acquisition',
  'Reinforcement',
  'Undermining',
  'Defence',
  'Saved',
] as const satisfies readonly PowerFilters['target'][];
const targetLabels: Record<PowerFilters['target'], PowerplayKey> = {
  All: 'powerplayOperations.option.targetAll',
  Acquisition: 'powerplayOperations.option.targetAcquisition',
  Reinforcement: 'powerplayOperations.option.targetReinforcement',
  Undermining: 'powerplayOperations.option.targetUndermining',
  Defence: 'powerplayOperations.option.targetDefence',
  Saved: 'powerplayOperations.option.targetSaved',
};
const sortLabels: Record<PowerFilters['sort'], PowerplayKey> = {
  distance: 'powerplayOperations.option.sortDistance',
  updated: 'powerplayOperations.option.sortUpdated',
  name: 'powerplayOperations.option.sortName',
};
const viewLabels: Record<(typeof powerViews)[number], PowerplayKey> = {
  'My Power': 'powerplayOperations.tab.myPower',
  Intelligence: 'powerplayOperations.tab.intelligence',
  Systems: 'powerplayOperations.tab.systems',
  Targets: 'powerplayOperations.tab.targets',
  Strategy: 'powerplayOperations.tab.strategy',
};
const targetPriorities = ['Normal', 'High', 'Low'] as const;
const priorityLabels: Record<(typeof targetPriorities)[number], PowerplayKey> = {
  Normal: 'targetNotes.option.normal',
  High: 'targetNotes.option.high',
  Low: 'targetNotes.option.low',
};

export function PowerplayOperations({ c, demo }: { c?: Commander; demo: boolean }) {
  const { t: l10n } = useTranslation(['powerplay', 'common']);
  const text = usePowerplayText();
  const locale = useGameTermLocale();
  const format = useDisplayFormat();
  const scope = systemScope(c, demo),
    p = profile(c);
  const w = usePowerWorkspace((s) => s.entries[scope]) ?? freshPowerWorkspace(),
    loaded = usePowerWorkspace((s) => s.loaded[scope]),
    error = usePowerWorkspace((s) => s.errors[scope]);
  const [dialog, setDialog] = useState<'history' | 'system' | 'sources' | 'power' | undefined>(),
    [searchError, setSearchError] = useState(false),
    [page, setPage] = useState(0);
  // Cycle and freshness labels need only minute precision; "Refresh local view" brings them up to date at once.
  const clock = useNow(60_000);
  const [refreshedAt, setRefreshedAt] = useState(0);
  const now = Math.max(clock, refreshedAt);
  useEffect(() => {
    void loadPowerWorkspace(scope);
  }, [scope]);
  // Until a reference system is chosen, searches start from the current one.
  const fillReference = useEffectEvent((system: string) => {
    if (w.filters.reference) return;
    const filters = { ...w.filters, reference: system };
    void updatePowerWorkspace(scope, { filters, applied: filters });
  });
  const currentSystem = c?.system?.StarSystem;
  useEffect(() => {
    if (loaded && currentSystem) fillReference(currentSystem);
  }, [scope, loaded, currentSystem]);
  // Snapshots keep an unchanged branch's identity, so this follows the recorded Powerplay systems only.
  const observedSystems = (c?.powerplay ?? emptyPowerplay).systems;
  // The personal journal observations (what `localPowerplayProvider` offers).
  const observations = useMemo(() => Object.values(observedSystems), [observedSystems]);
  const available = useMemo(
    () => [
      ...observations,
      ...w.targets.filter((t) => !observations.some((r) => r.id === t.id)).map((t) => t.record),
    ],
    [observations, w.targets],
  );
  // Kept as one value while its coordinates are unchanged.
  const originText = referencePoint(c, w.applied.reference)?.join(',');
  const origin = useMemo(
    () => (originText ? coordinates(originText.split(',').map(Number)) : null),
    [originText],
  );
  const filtered = useMemo(
    () =>
      filterPowerSystems(
        available,
        { ...w.applied, power: w.view === 'Targets' ? '' : w.applied.power },
        origin,
        now,
      ),
    [available, w.applied, w.view, origin, now],
  );
  const knownLinks = useMemo(() => supportNetwork(observations, now), [observations, now]);
  const selectedPower = w.applied.power || c?.powerplay?.power || '';
  const results = useMemo(
    () =>
      w.view === 'Targets' && w.applied.target === 'Saved'
        ? filterPowerSystems(
            w.targets.map((t) => ({ ...t.record, ...observations.find((r) => r.id === t.id) })),
            { ...w.applied, radius: Infinity },
            origin,
            now,
          )
        : w.view === 'Targets'
          ? filtered.filter((r) =>
              targetReason(r, observations, selectedPower, w.applied.target, now, knownLinks),
            )
          : filtered,
    [w.view, w.applied, filtered, observations, selectedPower, w.targets, now, knownLinks, origin],
  );
  const selected =
    results.find((r) => r.id === w.selected) ??
    (w.view === 'Strategy' ? observations.find((r) => r.id === w.selected) : undefined) ??
    results[0];
  const current =
    observations.find((r) => r.id === String(c?.system?.SystemAddress)) ??
    observations.find((r) => r.name === c?.system?.StarSystem);
  const bounds = cycleBounds(now),
    progress = rankProgress(p),
    meta = powerMeta(p.power);
  // Saves report their own failures on the page, so nothing waits for them.
  const select = (id: string) => {
    void updatePowerWorkspace(scope, { selected: id });
  };
  const patch = (change: Partial<PowerFilters>) => {
    void updatePowerWorkspace(scope, { filters: { ...w.filters, ...change } });
  };
  const apply = () => {
    if (!referencePoint(c, w.filters.reference)) {
      setSearchError(true);
      return;
    }
    setSearchError(false);
    setPage(0);
    void updatePowerWorkspace(scope, { applied: { ...w.filters } });
  };
  const unknownDistances = available.filter((r) => !r.coords).length;
  const saved = selected ? w.targets.find((t) => t.id === selected.id) : undefined;
  const dialogRow = w.view === 'My Power' ? current : selected;
  const reason = (row: PowerSystem) => {
    const key = targetReason(row, observations, selectedPower, w.applied.target, now);
    return key ? l10n(key) : null;
  };
  return (
    <div
      data-view={w.view}
      className="powerplay-workspace"
      aria-label={l10n('powerplayOperations.accessible.powerplayOperations')}
    >
      <header className="pp-banner">
        <div className="pp-banner-title">
          <Flag />
          <div>
            <h1>{l10n('powerplayOperations.heading.powerplay')}</h1>
            <p>{l10n('powerplayOperations.text.commanderOperationsPledge')}</p>
          </div>
        </div>
        <div className="pp-banner-status">
          <PPBadge>
            {demo
              ? l10n('powerplayOperations.text.simulatedReplay')
              : l10n('powerplayOperations.text.personalJournalIntelligence')}
          </PPBadge>
          <span>
            {c?.name
              ? l10n('powerplayOperations.text.cmdr', { name: c.name })
              : l10n('powerplayOperations.text.noCommanderSelected')}
          </span>
        </div>
        <nav aria-label={l10n('powerplayOperations.accessible.powerplayWorkspaceViews')}>
          {powerViews.map((view) => (
            <button
              key={view}
              disabled={!loaded}
              aria-pressed={w.view === view}
              onClick={() => {
                setPage(0);
                void updatePowerWorkspace(scope, { view });
              }}
            >
              {l10n(viewLabels[view])}
            </button>
          ))}
        </nav>
      </header>
      {error && (
        <div role="alert" className="pp-error">
          {error}
          <button onClick={() => void loadPowerWorkspace(scope, true)}>
            {l10n('powerplayOperations.action.retryLoad')}
          </button>
        </div>
      )}
      {!loaded ? (
        <p role="status">{l10n('powerplayOperations.text.loadingPowerplayWorkspace')}</p>
      ) : (
        <>
          {w.view === 'Intelligence' ? (
            <PowerplayIntelligence c={c} demo={demo} />
          ) : w.view === 'My Power' ? (
            <>
              <PPPanel
                title={l10n('powerplayOperations.title.pledgedPower')}
                className="pp-pledge-panel"
                action={
                  <PPBadge>
                    {p.evidence
                      ? l10n('powerplayOperations.text.journalObservation')
                      : l10n('powerplayOperations.text.noPledgeEvidence')}
                  </PPBadge>
                }
              >
                <div className="pp-pledge-grid">
                  <div className="pp-pledge-identity">
                    <PowerPortrait power={p.power} />
                    <div>
                      <small>
                        {meta?.allegiance
                          ? gameLabel(locale, 'allegiance', meta.allegiance, meta.allegiance)
                          : l10n('powerplayOperations.text.affiliationUnknown')}
                      </small>
                      <h2>
                        {p.power ??
                          (p.pledge_known
                            ? l10n('powerplayOperations.text.notPledged')
                            : l10n('powerplayOperations.text.pledgeUnknown'))}
                      </h2>
                      <p>{l10n('powerplayOperations.text.personalPledgeIndependent')}</p>
                      <span>
                        {l10n('powerplayOperations.message.observed', {
                          value: formatTime(p.evidence?.observed_at),
                        })}
                      </span>
                    </div>
                  </div>
                  <div className="pp-rank">
                    <span>{l10n('powerplayOperations.text.recordedLoyaltyRank')}</span>
                    <strong>
                      <Shield />
                      {formatNumber(p.rank)}
                    </strong>
                    <span>
                      {l10n('powerplayOperations.message.rankObservation', {
                        value: formatTime(p.rank_at),
                      })}
                    </span>
                  </div>
                  <div className="pp-merits">
                    <span>{l10n('powerplayOperations.text.recordedMerits')}</span>
                    <strong>{formatNumber(p.merits)}</strong>
                    <span>
                      {l10n('powerplayOperations.message.observedBalance', {
                        value: formatTime(p.merits_at),
                      })}
                    </span>
                  </div>
                  <div className="pp-pledge-actions">
                    <button onClick={() => setDialog('power')}>
                      {l10n('powerplayOperations.action.powerInformation')}
                    </button>
                    <a href="https://edpowerplay.com/guide" target="_blank" rel="noreferrer">
                      {l10n('powerplayOperations.text.powerplayGuide')}
                    </a>
                  </div>
                </div>
                {progress ? (
                  <div className="pp-progression">
                    {progress.gate ? (
                      <p>{l10n('powerplayOperations.text.rankInitialAssignments')}</p>
                    ) : (
                      <>
                        <div>
                          <span>{l10n('powerplayOperations.text.nextRankReference')}</span>
                          <strong>
                            {l10n('powerplayOperations.message.merits', {
                              value: formatNumber(progress.next),
                              value2: ' ',
                              value3: formatNumber(progress.remaining),
                            })}
                          </strong>
                        </div>
                        <progress value={progress.percent} max={100} />
                        {progress.percent === 100 && (
                          <small>
                            {l10n('powerplayOperations.text.referenceThresholdReached')}
                          </small>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <p className="pp-note">{l10n('powerplayOperations.text.rankProgressNeeds')}</p>
                )}
              </PPPanel>
              <div className="pp-summary-metrics">
                <div>
                  <span>{l10n('powerplayOperations.text.observedMeritChanges')}</span>
                  <strong>{formatNumber(p.merits == null ? undefined : p.observed_change)}</strong>
                </div>
                <div>
                  <span>{l10n('powerplayOperations.text.observedSessionChanges')}</span>
                  <strong>{formatNumber(p.merits == null ? undefined : p.session_change)}</strong>
                </div>
                <div>
                  <span>{l10n('powerplayOperations.text.localSystemCoverage')}</span>
                  <strong>
                    {l10n('powerplayOperations.message.systems', { length: observations.length })}
                  </strong>
                </div>
                <div>
                  <span>{l10n('powerplayOperations.text.nextScheduledTerritorial')}</span>
                  <strong>
                    {format.date(bounds.next, 'UTC')}{' '}
                    {format.time(bounds.next, 'UTC')}
                  </strong>
                  <small title={l10n('powerplayOperations.title.cycleIdentifierUnavailable')}>
                    {l10n('powerplayOperations.text.referenceSchedule')}
                  </small>
                </div>
              </div>
              <div className="pp-my-grid">
                <PPPanel
                  title={l10n('powerplayOperations.title.meritActivity')}
                  action={
                    <button onClick={() => setDialog('history')}>
                      {l10n('powerplayOperations.action.viewAllFilter')}
                    </button>
                  }
                >
                  <PowerHistory c={c} />
                </PPPanel>
                <div className="pp-side-stack">
                  <PPPanel
                    title={l10n('powerplayOperations.title.currentSystem')}
                    action={
                      current && (
                        <button
                          onClick={() => {
                            select(current.id);
                            setDialog('system');
                          }}
                        >
                          {l10n('powerplayOperations.action.fullIntelligence')}
                        </button>
                      )
                    }
                  >
                    {current ? (
                      <PowerSystemDetails
                        row={current}
                        scope={scope}
                        onExpand={() => {
                          select(current.id);
                          setDialog('system');
                        }}
                      />
                    ) : (
                      <div className="pp-empty">
                        <h3>
                          {c?.system?.StarSystem ??
                            l10n('powerplayOperations.heading.locationUnknown')}
                        </h3>
                        <p>{l10n('powerplayOperations.text.noPowerplaySystem')}</p>
                      </div>
                    )}
                  </PPPanel>
                  <PowerRewards c={c} />
                </div>
              </div>
            </>
          ) : (
            <>
              <section
                className="pp-filter-bar"
                aria-label={l10n('powerplayOperations.accessible.powerplaySearchFilters')}
              >
                <label>
                  {l10n('powerplayOperations.text.searchSystems')}
                  <input
                    aria-label={l10n('powerplayOperations.accessible.powerplaySystemName')}
                    placeholder={l10n('powerplayOperations.placeholder.searchRecordedSystems')}
                    value={w.filters.query}
                    onChange={(e) => patch({ query: e.target.value })}
                  />
                </label>
                <label>
                  {l10n('powerplayOperations.text.referenceSystem')}
                  <div className="pp-reference-input">
                    <input
                      aria-label={l10n('powerplayOperations.accessible.powerplayReferenceSystem')}
                      value={w.filters.reference}
                      onChange={(e) => patch({ reference: e.target.value })}
                    />
                    <button
                      aria-label={l10n('powerplayOperations.accessible.useCurrentSystem')}
                      disabled={!c?.system?.StarSystem}
                      onClick={() => patch({ reference: c?.system?.StarSystem ?? '' })}
                    >
                      ◎
                    </button>
                  </div>
                </label>
                <label>
                  {l10n('powerplayOperations.text.searchRadius')}
                  <select
                    disabled={w.view === 'Targets' && w.filters.target === 'Saved'}
                    title={l10n('powerplayOperations.title.savedTargetsRetained')}
                    aria-label={l10n('powerplayOperations.accessible.powerplaySearchRadius')}
                    value={w.filters.radius}
                    onChange={(e) => patch({ radius: Number(e.target.value) })}
                  >
                    {[100, 250, 500, 1000, 5000].map((n) => (
                      <option key={n} value={n}>
                        {l10n('powerplayOperations.text.ly', {
                          value: format.integer(n),
                        })}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {w.view === 'Targets'
                    ? l10n('powerplayOperations.text.selectedPower')
                    : l10n('powerplayOperations.text.controllingPower')}
                  <select
                    aria-label={l10n('powerplayOperations.accessible.powerplayPowerFilter')}
                    value={w.filters.power}
                    onChange={(e) => patch({ power: e.target.value })}
                  >
                    <option value="">
                      {w.view === 'Targets'
                        ? l10n('powerplayOperations.option.pledgeAny')
                        : l10n('powerplayOperations.option.anyPower')}
                    </option>
                    {powers.map((p) => (
                      <option key={p.name}>{p.name}</option>
                    ))}
                    {available.some((r) => r.power === 'Zachary Hudson') && (
                      <option>Zachary Hudson</option>
                    )}
                  </select>
                </label>
                <label>
                  {l10n('powerplayOperations.text.state')}
                  <select
                    aria-label={l10n('powerplayOperations.accessible.powerplayStateFilter')}
                    value={w.filters.state}
                    onChange={(e) => patch({ state: e.target.value })}
                  >
                    <option value="">{l10n('powerplayOperations.option.allRecordedStates')}</option>
                    {[
                      'Stronghold',
                      'Fortified',
                      'Exploited',
                      'Contested',
                      'Unoccupied',
                      'Headquarters',
                    ].map((s) => (
                      <option key={s} value={s}>
                        {text.state(s)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {l10n('powerplayOperations.text.evidenceFreshness')}
                  <select
                    aria-label={l10n('powerplayOperations.accessible.powerplayEvidenceFreshness')}
                    value={w.filters.freshness}
                    onChange={(e) => {
                      if (isOneOf(keysOf(freshnessLabels), e.target.value))
                        patch({ freshness: e.target.value });
                    }}
                  >
                    {keysOf(freshnessLabels).map((key) => (
                      <option key={key} value={key}>
                        {l10n(freshnessLabels[key])}
                      </option>
                    ))}
                  </select>
                </label>
                {w.view === 'Targets' && (
                  <label>
                    {l10n('powerplayOperations.text.targetType')}
                    <select
                      aria-label={l10n('powerplayOperations.accessible.powerplayTargetType')}
                      value={w.filters.target}
                      onChange={(e) => {
                        if (isOneOf(targetTypes, e.target.value)) patch({ target: e.target.value });
                      }}
                    >
                      {targetTypes.map((t) => (
                        <option key={t} value={t}>
                          {l10n(targetLabels[t])}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  {l10n('powerplayOperations.text.sort')}
                  <select
                    aria-label={l10n('powerplayOperations.accessible.powerplaySort')}
                    value={w.filters.sort}
                    onChange={(e) => {
                      if (isOneOf(keysOf(sortLabels), e.target.value))
                        patch({ sort: e.target.value });
                    }}
                  >
                    {keysOf(sortLabels).map((key) => (
                      <option key={key} value={key}>
                        {l10n(sortLabels[key])}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="pp-primary" onClick={apply}>
                  <Search size={16} />
                  {w.view === 'Targets'
                    ? l10n('powerplayOperations.action.searchTargets')
                    : l10n('powerplayOperations.action.searchSystems')}
                </button>
              </section>
              {searchError && (
                <p role="alert" className="pp-error">
                  {l10n('powerplayOperations.message.chooseReference')}
                </p>
              )}
              <div className="pp-coverage">
                <PPBadge>{l10n('powerplayOperations.text.localObservations')}</PPBadge>
                {unavailableGalaxyProvider.unavailableReason && (
                  <span>{l10n(unavailableGalaxyProvider.unavailableReason)}</span>
                )}
                <button onClick={() => void updatePowerWorkspace(scope, { view: 'Intelligence' })}>
                  {l10n('powerplayOperations.action.openCommunityIntelligence')}
                </button>
              </div>
              <div className="pp-results-layout">
                {w.view !== 'Strategy' && (
                  <PPPanel
                    title={
                      w.view === 'Targets'
                        ? l10n('powerplayOperations.title.targetSystems')
                        : l10n('powerplayOperations.title.systems')
                    }
                    action={
                      <span>
                        {l10n('powerplayOperations.message.available', { length: results.length })}
                      </span>
                    }
                    className="pp-results-panel"
                  >
                    <div className="pp-table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>{l10n('powerplayOperations.text.system')}</th>
                            <th>{l10n('powerplayOperations.text.distance')}</th>
                            <th>{l10n('powerplayOperations.text.powerState')}</th>
                            <th>{l10n('powerplayOperations.text.observationColumn')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {results.slice(page * 25, page * 25 + 25).map((r) => (
                            <tr key={r.id} className={selected?.id === r.id ? 'selected' : ''}>
                              <td>
                                <button
                                  className="pp-row-select"
                                  onClick={() => select(r.id)}
                                  aria-label={l10n('powerplayOperations.accessible.inspect', {
                                    name: r.name,
                                  })}
                                >
                                  <Flag size={15} />
                                  {r.name}
                                </button>
                                {w.view === 'Targets' && (
                                  <small>
                                    {w.targets.some((t) => t.id === r.id)
                                      ? l10n('powerplayOperations.text.userSavedTarget')
                                      : reason(r)}
                                  </small>
                                )}
                              </td>
                              <td>
                                {r.distance != null
                                  ? l10n('powerplayOperations.text.ly', {
                                      value: formatNumber(r.distance),
                                    })
                                  : l10n('common:status.unknown')}
                              </td>
                              <td>
                                <span>
                                  {r.power ?? l10n('powerplayOperations.text.unknownController')}
                                </span>
                                <PPBadge
                                  tone={
                                    r.state === 'Stronghold'
                                      ? 'cyan'
                                      : r.state === 'Fortified'
                                        ? 'green'
                                        : 'amber'
                                  }
                                >
                                  {text.state(r.state) ?? l10n('common:status.unknown')}
                                </PPBadge>
                              </td>
                              <td>
                                <small>{formatTime(r.observed_at)}</small>
                                <small>{l10n(freshnessKeys[freshness(r, now)])}</small>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {!results.length && (
                        <div className="pp-empty">
                          <Search />
                          <h3>{l10n('powerplayOperations.heading.noMatchingRecorded')}</h3>
                          <p>{l10n('powerplayOperations.text.searchUsesAvailable')}</p>
                        </div>
                      )}
                    </div>
                    <div className="pp-pagination">
                      <span>
                        {l10n('powerplayOperations.message.records', {
                          length: results.length,
                          length2: w.targets.length,
                        })}
                      </span>
                      <button disabled={!page} onClick={() => setPage((n) => n - 1)}>
                        {l10n('powerplayOperations.action.previous')}
                      </button>
                      <button
                        disabled={(page + 1) * 25 >= results.length}
                        onClick={() => setPage((n) => n + 1)}
                      >
                        {l10n('common:actions.next')}
                      </button>
                    </div>
                    {unknownDistances > 0 && (
                      <small>
                        {l10n('powerplayOperations.message.recordsHaveUnknown', {
                          unknownDistances,
                        })}
                      </small>
                    )}
                  </PPPanel>
                )}
                {w.view !== 'Strategy' && (
                  <PPPanel
                    title={
                      w.view === 'Targets'
                        ? l10n('powerplayOperations.title.targetDetails')
                        : l10n('powerplayOperations.title.systemIntelligence')
                    }
                  >
                    {selected ? (
                      <>
                        <PowerSystemDetails
                          row={selected}
                          scope={scope}
                          onExpand={() => setDialog('system')}
                        />
                        {w.view === 'Targets' && (
                          <>
                            <p className="pp-candidate-note">
                              {saved
                                ? l10n('powerplayOperations.text.userSavedTargetPriorityNotes')
                                : reason(selected)}
                            </p>
                            {saved ? (
                              <TargetNotes
                                key={`${scope}:${saved.id}`}
                                target={saved}
                                scope={scope}
                              />
                            ) : (
                              <button
                                className="pp-primary"
                                onClick={() => savePowerTarget(scope, selected, w.applied.target)}
                              >
                                <Star size={16} />
                                {l10n('powerplayOperations.action.saveAsTarget')}
                              </button>
                            )}
                          </>
                        )}
                      </>
                    ) : (
                      <p className="pp-empty">
                        {l10n('powerplayOperations.text.selectRecordedSystem')}
                      </p>
                    )}
                  </PPPanel>
                )}
              </div>
              {w.view === 'Strategy' && (
                <>
                  <label className="pp-network-selection">
                    {l10n('powerplayOperations.message.selectedNetworkSystem', {
                      count: results.length,
                    })}
                    <select
                      aria-label={l10n('powerplayOperations.accessible.networkSystemSelection')}
                      value={selected?.id ?? ''}
                      onChange={(e) => select(e.target.value)}
                    >
                      {!results.some((r) => r.id === selected?.id) && selected && (
                        <option value={selected.id}>{selected.name}</option>
                      )}
                      {!selected && (
                        <option value="">
                          {l10n('powerplayOperations.option.noRecordedSystems')}
                        </option>
                      )}
                      {results.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} · {text.state(r.state) ?? l10n('common:status.unknown')}
                          {r.distance != null
                            ? l10n('powerplayOperations.option.ly', {
                                value: formatNumber(r.distance),
                              })
                            : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <PowerplayNetwork
                    now={now}
                    rows={observations}
                    selected={selected}
                    onSelect={(id) => {
                      select(id);
                      if (!results.some((r) => r.id === id))
                        void updatePowerWorkspace(scope, {
                          applied: { ...w.applied, query: '', state: '', power: '' },
                        });
                    }}
                    change={w.scenario}
                    onChange={(scenario) => void updatePowerWorkspace(scope, { scenario })}
                  />
                </>
              )}
            </>
          )}
          <footer className="pp-footer">
            <span>
              <Flag size={15} />
              {l10n('powerplayOperations.text.personalJournalFacts')}
            </span>
            <button onClick={() => setDialog('sources')}>
              {l10n('powerplayOperations.action.sourcesCoverage')}
            </button>
            <button
              onClick={() => {
                setRefreshedAt(Date.now());
                void loadPowerWorkspace(scope);
              }}
            >
              <RefreshCw size={14} />
              {l10n('powerplayOperations.action.refreshLocalView')}
            </button>
          </footer>
        </>
      )}
      {dialog === 'history' && (
        <StudioModal
          title={l10n('powerplayOperations.title.powerplayMeritHistory')}
          onClose={() => setDialog(undefined)}
          wide
        >
          <PowerHistory c={c} expanded />
        </StudioModal>
      )}
      {dialog === 'system' && dialogRow && (
        <StudioModal
          title={l10n('powerplayOperations.title.powerplaySystemIntelligence')}
          onClose={() => setDialog(undefined)}
          wide
        >
          <PowerSystemDetails row={dialogRow} scope={scope} expanded />
        </StudioModal>
      )}
      {dialog === 'power' && (
        <StudioModal
          title={l10n('powerplayOperations.title.powerInformation')}
          onClose={() => setDialog(undefined)}
        >
          <PPFacts
            rows={[
              [
                l10n('powerplayOperations.label.recordedPledge'),
                p.power ?? (p.pledge_known ? l10n('powerplayOperations.text.notPledged') : null),
              ],
              [
                l10n('powerplayOperations.label.affiliatedSuperpower'),
                meta?.allegiance &&
                  gameLabel(locale, 'allegiance', meta.allegiance, meta.allegiance),
              ],
              [l10n('powerplayOperations.label.headquartersReference'), meta?.hq],
              [l10n('powerplayOperations.label.journalModel'), text.model(p.model)],
              [l10n('powerplayOperations.label.rank'), formatNumber(p.rank)],
              [l10n('powerplayOperations.label.merits'), formatNumber(p.merits)],
            ]}
          />
          <p>{l10n('powerplayOperations.text.powerManagementReward')}</p>
          <PowerRewards c={c} />
        </StudioModal>
      )}
      {dialog === 'sources' && (
        <StudioModal
          title={l10n('powerplayOperations.title.powerplaySourcesCoverage')}
          onClose={() => setDialog(undefined)}
        >
          <p>{l10n('powerplayOperations.text.localJournalObservations')}</p>
          <p>{l10n('powerplayOperations.text.elitehubVaultRead')}</p>
          <p>{l10n('powerplayOperations.text.rulesPp2Local')}</p>
          <ul>
            <li>
              <a
                href="https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf"
                target="_blank"
                rel="noreferrer"
              >
                {l10n('powerplayOperations.text.frontierJournalManual')}
              </a>
            </li>
            <li>
              <a
                href="https://github.com/EDCD/EDDI/tree/d3b964ea7c8bb959ad6537f55b308f293a326905/Events"
                target="_blank"
                rel="noreferrer"
              >
                {l10n('powerplayOperations.text.edcdPowerplayEvent')}
              </a>
            </li>
            <li>
              <a href="https://edpowerplay.com/guide" target="_blank" rel="noreferrer">
                {l10n('powerplayOperations.text.publicSupportRange')}
              </a>
            </li>
            <li>
              <a href="https://inara.cz/elite/logbook/84502/" target="_blank" rel="noreferrer">
                {l10n('powerplayOperations.text.playerObservedRank')}
              </a>
            </li>
            <li>
              <a href="https://newp.io/ppmodules" target="_blank" rel="noreferrer">
                {l10n('powerplayOperations.text.limitedRewardReference')}
              </a>
            </li>
          </ul>
        </StudioModal>
      )}
    </div>
  );
}
function TargetNotes({ target, scope }: { target: SavedPowerTarget; scope: string }) {
  const { t: l10n } = useTranslation('powerplay');
  const [note, setNote] = useState(target.note),
    [priority, setPriority] = useState(target.priority),
    [saved, setSaved] = useState(false);
  return (
    <div className="pp-target-notes">
      <label>
        {l10n('targetNotes.text.myPriority')}
        <select
          aria-label={l10n('targetNotes.accessible.savedTargetPriority')}
          value={priority}
          onChange={(e) => {
            if (!isOneOf(targetPriorities, e.target.value)) return;
            setPriority(e.target.value);
            setSaved(false);
          }}
        >
          {targetPriorities.map((p) => (
            <option key={p} value={p}>
              {l10n(priorityLabels[p])}
            </option>
          ))}
        </select>
      </label>
      <label>
        {l10n('targetNotes.text.myTargetNotes')}
        <textarea
          aria-label={l10n('targetNotes.accessible.targetNotes')}
          maxLength={500}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setSaved(false);
          }}
        />
      </label>
      <small>
        {l10n('targetNotes.message.saved', {
          length: note.length,
          value2: formatTime(target.savedAt),
        })}
      </small>
      <div className="pp-actions">
        <button
          className="pp-primary"
          onClick={() => {
            void editPowerTarget(scope, target.id, { note, priority })?.then((ok) => setSaved(ok));
          }}
        >
          {l10n('targetNotes.action.saveNotes')}
        </button>
        <button onClick={() => removePowerTarget(scope, target.id)}>
          {l10n('targetNotes.action.removeTarget')}
        </button>
      </div>
      {saved && <p role="status">{l10n('targetNotes.text.notesSavedLocally')}</p>}
    </div>
  );
}
