import { isOneOf, keysOf } from '../lib/closed-sets';
import { useEffect, useMemo, useState, useEffectEvent } from 'react';
import { Flag, RefreshCw, Search, Shield, Star } from 'lucide-react';
import type { Commander } from '../lib/types';
import { coordinates } from '../lib/routes';
import { useNow } from './records';
import { formatNumber, formatTime } from '../lib/utils';
import { systemScope } from '../lib/system-workspace';
import {
  cycleBounds,
  filterPowerSystems,
  freshness,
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

const freshnessLabels: Record<PowerFilters['freshness'], string> = {
  all: 'Any recorded age',
  cycle: 'This cycle',
  day: 'Last 24 hours',
};
const targetTypes = [
  'All',
  'Acquisition',
  'Reinforcement',
  'Undermining',
  'Defence',
  'Saved',
] as const satisfies readonly PowerFilters['target'][];
const sortLabels: Record<PowerFilters['sort'], string> = {
  distance: 'Nearest first',
  updated: 'Last observed',
  name: 'Name',
};
const targetPriorities = ['Normal', 'High', 'Low'] as const;

export function PowerplayOperations({ c, demo }: { c?: Commander; demo: boolean }) {
  const scope = systemScope(c, demo),
    p = profile(c);
  const w = usePowerWorkspace((s) => s.entries[scope]) ?? freshPowerWorkspace(),
    loaded = usePowerWorkspace((s) => s.loaded[scope]),
    error = usePowerWorkspace((s) => s.errors[scope]);
  const [dialog, setDialog] = useState<'history' | 'system' | 'sources' | 'power' | undefined>(),
    [searchError, setSearchError] = useState(''),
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
      setSearchError(
        'Choose a reference system with recorded coordinates. Use your current location or a system in your journal history.',
      );
      return;
    }
    setSearchError('');
    setPage(0);
    void updatePowerWorkspace(scope, { applied: { ...w.filters } });
  };
  const unknownDistances = available.filter((r) => !r.coords).length;
  const saved = selected ? w.targets.find((t) => t.id === selected.id) : undefined;
  const dialogRow = w.view === 'My Power' ? current : selected;
  return (
    <div data-view={w.view} className="powerplay-workspace" aria-label="Powerplay Operations">
      <header className="pp-banner">
        <div className="pp-banner-title">
          <Flag />
          <div>
            <h1>POWERPLAY</h1>
            <p>Commander operations · pledge, territory and strategic planning</p>
          </div>
        </div>
        <div className="pp-banner-status">
          <PPBadge>{demo ? 'Simulated replay' : 'Personal journal intelligence'}</PPBadge>
          <span>{c?.name ? `CMDR ${c.name}` : 'No Commander selected'}</span>
        </div>
        <nav aria-label="Powerplay workspace views">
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
              {view}
            </button>
          ))}
        </nav>
      </header>
      {error && (
        <div role="alert" className="pp-error">
          {error}
          <button onClick={() => void loadPowerWorkspace(scope, true)}>Retry load</button>
        </div>
      )}
      {!loaded ? (
        <p role="status">Loading Powerplay workspace…</p>
      ) : (
        <>
          {w.view === 'Intelligence' ? (
            <PowerplayIntelligence c={c} demo={demo} />
          ) : w.view === 'My Power' ? (
            <>
              <PPPanel
                title="Pledged power"
                className="pp-pledge-panel"
                action={
                  <PPBadge>{p.evidence ? 'Journal observation' : 'No pledge evidence'}</PPBadge>
                }
              >
                <div className="pp-pledge-grid">
                  <div className="pp-pledge-identity">
                    <PowerPortrait power={p.power} />
                    <div>
                      <small>{meta?.allegiance ?? 'Affiliation unknown'}</small>
                      <h2>{p.power ?? (p.pledge_known ? 'Not pledged' : 'Pledge unknown')}</h2>
                      <p>Personal pledge · independent of the system’s controlling power</p>
                      <span>Observed {formatTime(p.evidence?.observed_at)}</span>
                    </div>
                  </div>
                  <div className="pp-rank">
                    <span>Recorded loyalty rank</span>
                    <strong>
                      <Shield />
                      {formatNumber(p.rank)}
                    </strong>
                    <span>Rank observation: {formatTime(p.rank_at)}</span>
                  </div>
                  <div className="pp-merits">
                    <span>Recorded merits</span>
                    <strong>{formatNumber(p.merits)}</strong>
                    <span>Observed balance: {formatTime(p.merits_at)}</span>
                  </div>
                  <div className="pp-pledge-actions">
                    <button onClick={() => setDialog('power')}>Power information</button>
                    <a href="https://edpowerplay.com/guide" target="_blank" rel="noreferrer">
                      Powerplay guide ↗
                    </a>
                  </div>
                </div>
                {progress ? (
                  <div className="pp-progression">
                    {progress.gate ? (
                      <p>
                        Rank 0 · initial assignments gate. Assignment completion is not established
                        by these journal fields.
                      </p>
                    ) : (
                      <>
                        <div>
                          <span>Next rank reference threshold</span>
                          <strong>
                            {formatNumber(progress.next)} merits ·{' '}
                            {formatNumber(progress.remaining)} remaining
                          </strong>
                        </div>
                        <progress value={progress.percent} max={100} />
                        {progress.percent === 100 && (
                          <small>
                            Reference threshold reached. The journal-reported rank remains
                            authoritative; starter requirements or a later update may still be
                            pending.
                          </small>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <p className="pp-note">
                    Rank progress needs a supported Powerplay 2.0 rank and merit balance. Legacy or
                    missing observations are not converted to current ranks.
                  </p>
                )}
              </PPPanel>
              <div className="pp-summary-metrics">
                <div>
                  <span>Observed merit changes · current pledge</span>
                  <strong>{formatNumber(p.merits == null ? undefined : p.observed_change)}</strong>
                </div>
                <div>
                  <span>Observed session changes</span>
                  <strong>{formatNumber(p.merits == null ? undefined : p.session_change)}</strong>
                </div>
                <div>
                  <span>Local system coverage</span>
                  <strong>{observations.length} systems</strong>
                </div>
                <div>
                  <span>Next scheduled territorial tick · UTC</span>
                  <strong>
                    {new Date(bounds.next).toLocaleString('en-IE', { timeZone: 'UTC' })}
                  </strong>
                  <small title="Cycle identifier unavailable">Reference schedule</small>
                </div>
              </div>
              <div className="pp-my-grid">
                <PPPanel
                  title="Merit activity"
                  action={<button onClick={() => setDialog('history')}>View all / filter</button>}
                >
                  <PowerHistory c={c} />
                </PPPanel>
                <div className="pp-side-stack">
                  <PPPanel
                    title="Current system"
                    action={
                      current && (
                        <button
                          onClick={() => {
                            select(current.id);
                            setDialog('system');
                          }}
                        >
                          Full intelligence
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
                        <h3>{c?.system?.StarSystem ?? 'Location unknown'}</h3>
                        <p>
                          No Powerplay system observation recorded. Connect your journal and visit a
                          system.
                        </p>
                      </div>
                    )}
                  </PPPanel>
                  <PowerRewards c={c} />
                </div>
              </div>
            </>
          ) : (
            <>
              <section className="pp-filter-bar" aria-label="Powerplay search filters">
                <label>
                  Search systems
                  <input
                    aria-label="Powerplay system name"
                    placeholder="Search recorded systems…"
                    value={w.filters.query}
                    onChange={(e) => patch({ query: e.target.value })}
                  />
                </label>
                <label>
                  Reference system
                  <div className="pp-reference-input">
                    <input
                      aria-label="Powerplay reference system"
                      value={w.filters.reference}
                      onChange={(e) => patch({ reference: e.target.value })}
                    />
                    <button
                      aria-label="Use current system as reference"
                      disabled={!c?.system?.StarSystem}
                      onClick={() => patch({ reference: c?.system?.StarSystem ?? '' })}
                    >
                      ◎
                    </button>
                  </div>
                </label>
                <label>
                  Search radius
                  <select
                    disabled={w.view === 'Targets' && w.filters.target === 'Saved'}
                    title="Saved targets are retained outside the search radius"
                    aria-label="Powerplay search radius"
                    value={w.filters.radius}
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
                  {w.view === 'Targets' ? 'Selected power' : 'Controlling power'}
                  <select
                    aria-label="Powerplay power filter"
                    value={w.filters.power}
                    onChange={(e) => patch({ power: e.target.value })}
                  >
                    <option value="">
                      {w.view === 'Targets' ? 'Your pledge / any' : 'Any power'}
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
                  State
                  <select
                    aria-label="Powerplay state filter"
                    value={w.filters.state}
                    onChange={(e) => patch({ state: e.target.value })}
                  >
                    <option value="">All recorded states</option>
                    {[
                      'Stronghold',
                      'Fortified',
                      'Exploited',
                      'Contested',
                      'Unoccupied',
                      'Headquarters',
                    ].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Evidence freshness
                  <select
                    aria-label="Powerplay evidence freshness"
                    value={w.filters.freshness}
                    onChange={(e) => {
                      if (isOneOf(keysOf(freshnessLabels), e.target.value))
                        patch({ freshness: e.target.value });
                    }}
                  >
                    {keysOf(freshnessLabels).map((key) => (
                      <option key={key} value={key}>
                        {freshnessLabels[key]}
                      </option>
                    ))}
                  </select>
                </label>
                {w.view === 'Targets' && (
                  <label>
                    Target type
                    <select
                      aria-label="Powerplay target type"
                      value={w.filters.target}
                      onChange={(e) => {
                        if (isOneOf(targetTypes, e.target.value)) patch({ target: e.target.value });
                      }}
                    >
                      {targetTypes.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Sort
                  <select
                    aria-label="Powerplay sort"
                    value={w.filters.sort}
                    onChange={(e) => {
                      if (isOneOf(keysOf(sortLabels), e.target.value))
                        patch({ sort: e.target.value });
                    }}
                  >
                    {keysOf(sortLabels).map((key) => (
                      <option key={key} value={key}>
                        {sortLabels[key]}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="pp-primary" onClick={apply}>
                  <Search size={16} />
                  {w.view === 'Targets' ? 'Search targets' : 'Search systems'}
                </button>
              </section>
              {searchError && (
                <p role="alert" className="pp-error">
                  {searchError}
                </p>
              )}
              <div className="pp-coverage">
                <PPBadge>Local observations</PPBadge>
                <span>{unavailableGalaxyProvider.unavailableReason}</span>
                <button onClick={() => void updatePowerWorkspace(scope, { view: 'Intelligence' })}>
                  Open community Intelligence
                </button>
              </div>
              <div className="pp-results-layout">
                {w.view !== 'Strategy' && (
                  <PPPanel
                    title={w.view === 'Targets' ? 'Target systems' : 'Systems'}
                    action={<span>{results.length} available</span>}
                    className="pp-results-panel"
                  >
                    <div className="pp-table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>System</th>
                            <th>Distance</th>
                            <th>Power / state</th>
                            <th>Observed</th>
                          </tr>
                        </thead>
                        <tbody>
                          {results.slice(page * 25, page * 25 + 25).map((r) => (
                            <tr key={r.id} className={selected?.id === r.id ? 'selected' : ''}>
                              <td>
                                <button
                                  className="pp-row-select"
                                  onClick={() => select(r.id)}
                                  aria-label={`Inspect ${r.name}`}
                                >
                                  <Flag size={15} />
                                  {r.name}
                                </button>
                                {w.view === 'Targets' && (
                                  <small>
                                    {w.targets.some((t) => t.id === r.id)
                                      ? 'User-saved target'
                                      : targetReason(
                                          r,
                                          observations,
                                          selectedPower,
                                          w.applied.target,
                                          now,
                                        )}
                                  </small>
                                )}
                              </td>
                              <td>
                                {r.distance != null ? `${formatNumber(r.distance)} LY` : 'Unknown'}
                              </td>
                              <td>
                                <span>{r.power ?? 'Unknown controller'}</span>
                                <PPBadge
                                  tone={
                                    r.state === 'Stronghold'
                                      ? 'cyan'
                                      : r.state === 'Fortified'
                                        ? 'green'
                                        : 'amber'
                                  }
                                >
                                  {r.state ?? 'Unknown'}
                                </PPBadge>
                              </td>
                              <td>
                                <small>{formatTime(r.observed_at)}</small>
                                <small>{freshness(r, now)}</small>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {!results.length && (
                        <div className="pp-empty">
                          <Search />
                          <h3>No matching recorded systems</h3>
                          <p>
                            Search uses your available observations. Visit systems to add evidence,
                            adjust the filters, or inspect saved targets.
                          </p>
                        </div>
                      )}
                    </div>
                    <div className="pp-pagination">
                      <span>
                        {results.length} records · {w.targets.length} saved targets
                      </span>
                      <button disabled={!page} onClick={() => setPage((n) => n - 1)}>
                        Previous
                      </button>
                      <button
                        disabled={(page + 1) * 25 >= results.length}
                        onClick={() => setPage((n) => n + 1)}
                      >
                        Next
                      </button>
                    </div>
                    {unknownDistances > 0 && (
                      <small>
                        {unknownDistances} records have unknown coordinates and cannot pass a radius
                        filter.
                      </small>
                    )}
                  </PPPanel>
                )}
                {w.view !== 'Strategy' && (
                  <PPPanel title={w.view === 'Targets' ? 'Target details' : 'System intelligence'}>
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
                                ? 'User-saved target. Priority and notes are your plan.'
                                : targetReason(
                                    selected,
                                    observations,
                                    selectedPower,
                                    w.applied.target,
                                    now,
                                  )}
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
                                Save as target
                              </button>
                            )}
                          </>
                        )}
                      </>
                    ) : (
                      <p className="pp-empty">Select a recorded system to inspect its evidence.</p>
                    )}
                  </PPPanel>
                )}
              </div>
              {w.view === 'Strategy' && (
                <>
                  <label className="pp-network-selection">
                    Selected network system · {results.length} matching observations
                    <select
                      aria-label="Network system selection"
                      value={selected?.id ?? ''}
                      onChange={(e) => select(e.target.value)}
                    >
                      {!results.some((r) => r.id === selected?.id) && selected && (
                        <option value={selected.id}>{selected.name}</option>
                      )}
                      {!selected && <option value="">No recorded systems</option>}
                      {results.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} · {r.state ?? 'Unknown'}
                          {r.distance != null ? ` · ${formatNumber(r.distance)} LY` : ''}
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
              Personal journal facts, reference rules and hypothetical scenarios remain separate.
            </span>
            <button onClick={() => setDialog('sources')}>Sources & coverage</button>
            <button
              onClick={() => {
                setRefreshedAt(Date.now());
                void loadPowerWorkspace(scope);
              }}
            >
              <RefreshCw size={14} />
              Refresh local view
            </button>
          </footer>
        </>
      )}
      {dialog === 'history' && (
        <StudioModal title="Powerplay merit history" onClose={() => setDialog(undefined)} wide>
          <PowerHistory c={c} expanded />
        </StudioModal>
      )}
      {dialog === 'system' && dialogRow && (
        <StudioModal
          title="Powerplay system intelligence"
          onClose={() => setDialog(undefined)}
          wide
        >
          <PowerSystemDetails row={dialogRow} scope={scope} expanded />
        </StudioModal>
      )}
      {dialog === 'power' && (
        <StudioModal title="Power information" onClose={() => setDialog(undefined)}>
          <PPFacts
            rows={[
              ['Recorded pledge', p.power ?? (p.pledge_known ? 'Not pledged' : 'Unknown')],
              ['Affiliated superpower', meta?.allegiance],
              ['Headquarters reference', meta?.hq],
              ['Journal model', p.model],
              ['Rank', formatNumber(p.rank)],
              ['Merits', formatNumber(p.merits)],
            ]}
          />
          <p>
            Power management and reward claims take place in Elite Dangerous. FrameShift does not
            pledge, defect or leave a power for you.
          </p>
          <PowerRewards c={c} />
        </StudioModal>
      )}
      {dialog === 'sources' && (
        <StudioModal title="Powerplay sources and coverage" onClose={() => setDialog(undefined)}>
          <p>
            Local journal observations are available offline and are never uploaded by this module.
            Older records show their original observation date. A weekly boundary flags territorial
            evidence as stale without resetting personal merits.
          </p>
          <p>
            EliteHub Vault read-only GraphQL is available through the Intelligence view with
            separate consent. The older Systems, Targets and Strategy views continue to use your
            local journal observations. EDPowerPlay is a public mechanics reference, not an
            integrated data source. No undocumented endpoints, portraits, logos or galaxy datasets
            are copied.
          </p>
          <p>
            Rules: pp2-local-2026-10-23. Progression is a reference calculation; recorded rank stays
            authoritative. The reward list covers signature modules only.
          </p>
          <ul>
            <li>
              <a
                href="https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf"
                target="_blank"
                rel="noreferrer"
              >
                Frontier journal manual (legacy schema baseline)
              </a>
            </li>
            <li>
              <a
                href="https://github.com/EDCD/EDDI/tree/d3b964ea7c8bb959ad6537f55b308f293a326905/Events"
                target="_blank"
                rel="noreferrer"
              >
                EDCD Powerplay 2.0 event schema audit
              </a>
            </li>
            <li>
              <a href="https://edpowerplay.com/guide" target="_blank" rel="noreferrer">
                Public support-range mechanics
              </a>
            </li>
            <li>
              <a href="https://inara.cz/elite/logbook/84502/" target="_blank" rel="noreferrer">
                Player-observed rank progression reference
              </a>
            </li>
            <li>
              <a href="https://newp.io/ppmodules" target="_blank" rel="noreferrer">
                Limited reward reference
              </a>
            </li>
          </ul>
        </StudioModal>
      )}
    </div>
  );
}
function TargetNotes({ target, scope }: { target: SavedPowerTarget; scope: string }) {
  const [note, setNote] = useState(target.note),
    [priority, setPriority] = useState(target.priority),
    [saved, setSaved] = useState(false);
  return (
    <div className="pp-target-notes">
      <label>
        My priority
        <select
          aria-label="Saved target priority"
          value={priority}
          onChange={(e) => {
            if (!isOneOf(targetPriorities, e.target.value)) return;
            setPriority(e.target.value);
            setSaved(false);
          }}
        >
          {targetPriorities.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <label>
        My target notes
        <textarea
          aria-label="Target notes"
          maxLength={500}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setSaved(false);
          }}
        />
      </label>
      <small>
        {note.length} / 500 · saved {formatTime(target.savedAt)}
      </small>
      <div className="pp-actions">
        <button
          className="pp-primary"
          onClick={() => {
            void editPowerTarget(scope, target.id, { note, priority })?.then((ok) => setSaved(ok));
          }}
        >
          Save notes
        </button>
        <button onClick={() => removePowerTarget(scope, target.id)}>Remove target</button>
      </div>
      {saved && <p role="status">Notes saved locally.</p>}
    </div>
  );
}
