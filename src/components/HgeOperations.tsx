import { isOneOf, keysOf } from '../lib/closed-sets';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  useEffectEvent,
  useLayoutEffect,
} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Clock3,
  Crosshair,
  Database,
  Hexagon,
  Info,
  MapPin,
  Radar,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { Commander, Signal } from '../lib/types';
import { useApp } from '../lib/store';
import { hgeRules, hgeRuleSource, hgeRuleVersion, matchingFactions } from '../lib/intelligence';
import { normalizeSearchRadius } from '../lib/search-preferences';
import {
  defaultHgeFilters,
  hgePayload,
  hgeRows,
  observationAge,
  reportStatus,
  useHgeWorkspace,
  validObservation,
  type HgeQuery,
  type HgeSearch,
  type HgeSort,
} from '../lib/hge-workspace';
import { openSystemSearch, systemScope } from '../lib/system-workspace';
import { spanshResults, type SpanshRow, querySpansh } from '../lib/spansh';
import {
  armHgeSearch,
  hgeVoiceLifetimeMs,
  settleHgeSearch,
  takeHgeSearch,
  useHgeVoiceSearch,
  type HgeVoiceOutcome,
  type HgeVoiceRequest,
} from '../lib/hge-voice-search';
import { signalRemaining } from '../lib/signals';
import { confirmedSignals, useNow } from './records';
import { CandidateSystemName } from './Nearby';
import { SearchRadiusSelect } from './SearchRadiusSelect';
import { StudioModal } from './studio/StudioModal';
import { errorText, formatNumber, formatTime } from '../lib/utils';
import './hge-operations.css';

const sortLabels: Record<HgeSort, string> = {
  nearby: 'Nearby & recent',
  distance: 'Distance',
  age: 'Observation age',
};

type Detail =
  { kind: 'signal'; signal: Signal } | { kind: 'candidate'; row: SpanshRow; search: HgeSearch };
const PAGE_SIZE = 4;
export function HgeOperations({
  c,
  demo,
  enabled,
}: {
  c?: Commander;
  demo: boolean;
  enabled: boolean;
}) {
  const scope = systemScope(c, demo);
  const saved = useHgeWorkspace((s) => s.entries[scope]);
  const filters = saved?.filters ?? defaultHgeFilters();
  const sort = saved?.sort ?? 'nearby';
  const includeExpired = saved?.includeExpired ?? false;
  const last = saved?.last;
  const now = useNow();
  const radius = useApp((s) => normalizeSearchRadius(s.searchRadii.hge));
  const discovery = useApp((s) => s.discoveryRequest);
  const requestedMaterial = useApp((s) => s.hgeMaterial);
  const voiceRequest = useHgeVoiceSearch((s) => s.request);
  // A voice request whose filters are being applied; it searches once they show in this render.
  const armed = useHgeVoiceSearch((s) => s.armed);
  const rule = hgeRules.find((r) => r.material === filters.material) ?? hgeRules[5];
  const update = (change: Parameters<ReturnType<typeof useHgeWorkspace.getState>['update']>[1]) =>
    useHgeWorkspace.getState().update(scope, change);
  const filter = (change: Partial<typeof filters>) =>
    useHgeWorkspace.getState().filter(scope, change);
  const reference = filters.reference.trim() || c?.system?.StarSystem || '';
  const context = JSON.stringify([scope, reference, filters, radius, enabled, demo]);
  const contextRef = useRef(context);
  useLayoutEffect(() => {
    contextRef.current = context;
  }, [context]);
  const generation = useRef(0);
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<Detail>();
  const [page, setPage] = useState(0);
  const confirmedRef = useRef<HTMLElement>(null),
    searchRef = useRef<HTMLElement>(null);
  const busy = pending === context;
  const eligible = !!reference && !!c && enabled && !demo;
  const signals = useMemo(() => confirmedSignals(c, now, includeExpired), [c, now, includeExpired]);
  const rows = useMemo(() => (last ? hgeRows(last, sort, now) : []), [last, sort, now]);
  const localPage = Math.min(page, Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1));
  const visible = rows.slice(localPage * PAGE_SIZE, (localPage + 1) * PAGE_SIZE);
  const visit = JSON.stringify([
    scope,
    c?.system?.StarSystem,
    c?.system?.SystemAddress,
    c?.system?.evidence?.observed_at,
  ]);
  const changed =
    last &&
    (last.query.system !== reference ||
      last.query.radius !== radius ||
      last.query.material !== filters.material ||
      last.query.state !== filters.state ||
      last.query.excludePermit !== filters.excludePermit);

  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  // A new search context or a jump starts clean; searches still in flight are abandoned.
  const resetKey = JSON.stringify([context, visit]);
  const [shownReset, setShownReset] = useState(resetKey);
  if (shownReset !== resetKey) {
    setShownReset(resetKey);
    setPending('');
    setDetail(undefined);
    setError('');
    setPage(0);
  }
  useEffect(() => {
    generation.current++;
  }, [context, visit]);
  // A discovery request or a material from another screen is applied once, when it arrives.
  const openDiscovery = useEffectEvent(() => {
    const incoming =
      discovery?.page === 'HGE Finder' && (!discovery.scope || discovery.scope === scope)
        ? discovery
        : undefined;
    if (!incoming && !requestedMaterial) return;
    if (discovery?.page === 'HGE Finder' && discovery.scope && discovery.scope !== scope) return;
    const material = incoming?.material ?? requestedMaterial;
    const selectedRule = hgeRules.find((r) => r.material === material);
    if (selectedRule) filter({ material: selectedRule.material, state: selectedRule.states[0] });
    if (incoming && !incoming.confirmed) filter({ reference: incoming.system });
    const target = incoming?.confirmed ? confirmedRef : searchRef;
    target.current?.focus({ preventScroll: true });
    target.current?.scrollIntoView({ block: 'nearest' });
    useApp.setState({
      hgeMaterial: undefined,
      ...(incoming ? { discoveryRequest: undefined } : {}),
    });
  });
  const discoverySerial = discovery?.serial;
  useEffect(() => {
    openDiscovery();
  }, [discoverySerial, requestedMaterial, scope]);
  // Elite Intel asked for a search: fill in the form as the commander would, following the journal system.
  const takeVoiceRequest = useEffectEvent(() => {
    const request = voiceRequest;
    if (!request) return;
    takeHgeSearch(request.serial);
    if (Date.now() - request.at > hgeVoiceLifetimeMs) return;
    const refuse = (code: string, message: string) =>
      settleHgeSearch(request.serial, { ok: false, code, message });
    const selectedRule = hgeRules.find((r) => r.material === request.material);
    if (!selectedRule) return refuse('unsupported_material', 'No HGE rule for that material.');
    if (demo) return refuse('replay_mode', 'FrameShift is showing a simulated replay.');
    if (!enabled) return refuse('searches_disabled', 'Spansh searches are off in Settings.');
    if (!c?.system?.StarSystem)
      return refuse('location_unknown', 'The current system is not known yet.');
    filter({ material: selectedRule.material, state: selectedRule.states[0], reference: '' });
    if (request.radius) useApp.getState().setSearchRadius('hge', request.radius);
    armHgeSearch(request);
  });
  const voiceSerial = voiceRequest?.serial;
  useEffect(() => {
    takeVoiceRequest();
  }, [voiceSerial]);
  // An armed request belongs to this page; it is dropped when the page closes.
  useEffect(() => () => armHgeSearch(null), []);
  // Starts the armed search once the form shows its filters.
  const startArmedSearch = useEffectEvent((request: HgeVoiceRequest) => {
    const applied =
      filters.material === request.material &&
      !filters.reference.trim() &&
      (!request.radius || radius === request.radius);
    if (!applied) return;
    armHgeSearch(null);
    void search(0, false, false, request.serial);
  });
  // After the reset on a context change, so the search started here is not the one it cancels.
  useEffect(() => {
    if (armed) startArmedSearch(armed);
  }, [armed, context]);

  /** `voice` is the serial of the Elite Intel request this search answers, if any. */
  async function search(providerPage = 0, refresh = false, repeat = false, voice?: number) {
    const ticket = context,
      serial = ++generation.current;
    const query: HgeQuery =
      repeat && last
        ? { ...last.query, page: providerPage }
        : { ...filters, system: reference, radius, page: providerPage };
    const answer = (outcome: HgeVoiceOutcome) => {
      if (voice !== undefined) settleHgeSearch(voice, outcome);
    };
    if (!eligible) {
      answer({ ok: false, code: 'not_ready', message: 'The HGE Finder cannot search right now.' });
      return;
    }
    setPending(ticket);
    setError('');
    setDetail(undefined);
    try {
      const report = await querySpansh(hgePayload(query), refresh);
      if (contextRef.current !== ticket || generation.current !== serial) {
        answer({ ok: false, code: 'search_interrupted', message: 'The search was replaced.' });
        return;
      }
      if (report.provider !== 'Spansh' || !Array.isArray(report.data.results))
        throw Error('Unrecognized HGE report; results were not displayed.');
      update({ last: { query, report } });
      setPage(0);
      answer({
        ok: true,
        material: query.material,
        reference: query.system,
        radius: query.radius,
        systems: hgeRows({ query, report }, sort, Date.now()).map((r) => ({
          name: r.name,
          distance: r.distance,
        })),
      });
    } catch (e) {
      answer({ ok: false, code: 'search_failed', message: errorText(e) });
      if (contextRef.current === ticket && generation.current === serial) setError(errorText(e));
    } finally {
      if (generation.current === serial) setPending('');
    }
  }
  const signalIsLive = (s: Signal) => !demo && s.evidence?.provider === 'Journal';
  return (
    <div className="hge-operations">
      <header className="hge-hero">
        <Radar size={37} />
        <div>
          <h1>HGE Finder</h1>
          <p>Discover local emissions. Find promising systems nearby.</p>
        </div>
        <div className="hge-location">
          <MapPin size={17} />
          <div>
            <strong>{c?.system?.StarSystem || 'Location unknown'}</strong>
            <small>
              {demo
                ? 'Simulated replay'
                : c?.system
                  ? 'Current journal system'
                  : 'Connect local journals'}
            </small>
          </div>
        </div>
      </header>
      <section
        className="hge-section hge-confirmed"
        aria-label="Confirmed in current system"
        ref={confirmedRef}
        tabIndex={-1}
      >
        <header>
          <h2>
            <Hexagon size={21} />
            Confirmed in current system
          </h2>
          <span className={signals.some(signalIsLive) ? 'hge-badge hge-count' : 'hge-badge'}>
            {signals.length} {signals.length === 1 ? 'signal' : 'signals'}
            {demo ? ' · Replay' : ''}
          </span>
          <label className="hge-check">
            <input
              type="checkbox"
              checked={includeExpired}
              onChange={(e) => update({ includeExpired: e.target.checked })}
            />
            Include expired observations
          </label>
        </header>
        <div className="hge-signal-grid">
          {signals.length ? (
            signals.map((s, i) => (
              <button
                key={`${s.SignalName}:${s.timestamp}:${i}`}
                className={`hge-signal ${signalIsLive(s) ? 'is-confirmed' : ''}`}
                onClick={() => setDetail({ kind: 'signal', signal: s })}
                aria-label={`Details for HGE signal ${i + 1}`}
              >
                <div className="hge-signal-art">
                  <Radar size={30} />
                </div>
                <div className="hge-signal-content">
                  <div className="hge-card-title">
                    <h3>High Grade Emissions</h3>
                    <span className="hge-badge">
                      {demo
                        ? 'Replay observation'
                        : signalIsLive(s)
                          ? 'Journal confirmed'
                          : 'Source unknown'}
                    </span>
                  </div>
                  <div className="hge-signal-facts">
                    <span>Threat {s.ThreatLevel ?? 'unknown'}</span>
                    <span>
                      <Clock3 size={14} />
                      {signalRemaining(s, now) === 'No expiry reported'
                        ? 'Lifetime unknown'
                        : signalRemaining(s, now)}
                    </span>
                  </div>
                  <small>
                    {s.SpawningFaction_Localised || s.SpawningFaction || 'Faction unknown'} ·{' '}
                    {formatTime(s.evidence?.observed_at)}
                  </small>
                  <p>
                    <Info size={13} />
                    Materials unknown until visited
                  </p>
                </div>
                <ChevronRight size={16} />
              </button>
            ))
          ) : (
            <div className="hge-empty">
              <Radar size={24} />
              <div>
                <strong>No confirmed HGE recorded in this system.</strong>
                <p>
                  Discover signals in-game to populate this section. Unrecorded signals may still
                  exist.
                </p>
              </div>
            </div>
          )}
        </div>
        <p className="hge-note">
          <Info size={14} />
          Local observations shown here belong to the current system. A jump clears the active view,
          not historical records.
        </p>
      </section>
      <section
        className="hge-section hge-search"
        aria-label="Find candidate systems"
        ref={searchRef}
        tabIndex={-1}
      >
        <header>
          <h2>
            <Hexagon size={21} />
            Find candidate systems
          </h2>
        </header>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void search();
          }}
        >
          <label>
            Desired material
            <select
              aria-label="HGE desired material"
              value={filters.material}
              onChange={(e) => {
                const r = hgeRules.find((r) => r.material === e.target.value);
                if (r) filter({ material: r.material, state: r.states[0] });
              }}
            >
              {hgeRules.map((r) => (
                <option key={r.material}>{r.material}</option>
              ))}
            </select>
          </label>
          <label>
            Reference system
            <div className="hge-reference">
              <input
                aria-label="Predicted HGE Candidates reference system"
                placeholder={c?.system?.StarSystem || 'System name'}
                value={filters.reference}
                maxLength={200}
                onChange={(e) => filter({ reference: e.target.value })}
              />
              <button
                type="button"
                aria-label="Use current HGE system"
                title="Follow current journal system"
                onClick={() => filter({ reference: '' })}
              >
                <Crosshair size={17} />
              </button>
            </div>
          </label>
          <label>
            Radius
            <SearchRadiusSelect kind="hge" label="Predicted HGE Candidates radius" />
          </label>
          <label>
            Suggested state
            <select
              aria-label="HGE suggested state"
              value={filters.state}
              onChange={(e) => filter({ state: e.target.value })}
            >
              {rule.states.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="hge-primary" disabled={!eligible || busy}>
            <Search size={17} />
            {busy ? 'Searching…' : 'Search'}
          </button>
          <button
            type="button"
            disabled={!eligible || busy || !last || !!changed}
            onClick={() => void search(last?.query.page, true, true)}
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </form>
        <div className="hge-search-options">
          <details className="hge-additional">
            <summary>
              <ChevronDown size={15} />
              Additional filters
            </summary>
            <label className="hge-check">
              <input
                type="checkbox"
                checked={filters.excludePermit}
                onChange={(e) => filter({ excludePermit: e.target.checked })}
              />
              Exclude permit systems
            </label>
          </details>
          <p className="hge-note">
            {demo
              ? 'Simulated replay: external searches are disabled.'
              : !enabled
                ? 'Spansh searches are off. Enable them in Settings; saved reports remain available.'
                : filters.reference.trim()
                  ? `Manual reference: ${reference}`
                  : `Following journal: ${reference || 'location unknown'}`}
          </p>
        </div>
      </section>
      <section
        className="hge-section hge-results"
        aria-label="Predicted HGE Candidates"
        aria-busy={busy}
      >
        <header>
          <h2>
            <Radar size={21} />
            Predicted candidate systems
          </h2>
          <label>
            Sort by
            <select
              aria-label="Sort HGE candidates"
              value={sort}
              onChange={(e) => {
                if (!isOneOf(keysOf(sortLabels), e.target.value)) return;
                update({ sort: e.target.value });
                setPage(0);
              }}
            >
              {keysOf(sortLabels).map((key) => (
                <option key={key} value={key}>
                  {sortLabels[key]}
                </option>
              ))}
            </select>
          </label>
        </header>
        {error && (
          <p className="hge-error" role="alert">
            {error}
            {last ? ' Previous saved results remain below.' : ''}
          </p>
        )}
        {changed && !busy && (
          <p className="hge-note">
            Filters or reference changed. Search to apply them; displayed distances still use{' '}
            {last.query.system}.
          </p>
        )}
        {busy ? (
          <p className="hge-empty" role="status">
            Searching supported community records…
          </p>
        ) : last ? (
          <>
            <p className="hge-result-context">
              Reference: <strong>{last.query.system}</strong> · {formatNumber(last.query.radius)} LY
              · {last.query.material} · {last.query.state} · Provider page {last.query.page + 1}
            </p>
            <div className="hge-candidate-grid">
              {visible.map((r) => {
                const matching = matchingFactions(
                  r,
                  last.query.state,
                  hgeRules.find((rule) => rule.material === last.query.material)?.allegiances,
                );
                const f = matching[0];
                return (
                  <article className="hge-candidate" key={r.id64 ?? r.name}>
                    <div className="hge-card-title">
                      <Radar size={28} />
                      <h3>{r.name}</h3>
                      <strong>{formatNumber(r.distance)} LY</strong>
                      <span className="hge-badge">Predicted</span>
                    </div>
                    <div className="hge-candidate-body">
                      <span>
                        {f?.name || 'Faction name not reported'}
                        {matching.length > 1 ? ` + ${matching.length - 1}` : ''}
                      </span>
                      <p>
                        {f?.allegiance || 'Allegiance unknown'} ·{' '}
                        {(f?.active_states?.length
                          ? f.active_states
                          : [f?.state || 'State unknown']
                        ).join(', ')}
                      </p>
                      <small>
                        {last.report.provider} · {observationAge(r.updated_at, now)} ·{' '}
                        {reportStatus(last.report, now)}
                      </small>
                      <p className="hge-material">{last.query.material} candidate</p>
                    </div>
                    <footer>
                      <CandidateSystemName
                        name={r.name}
                        showName={false}
                        compact
                        label="Copy System"
                      />
                      <button
                        onClick={() => setDetail({ kind: 'candidate', row: r, search: last })}
                        aria-label={`View details for ${r.name}`}
                      >
                        View Details
                        <ChevronRight size={16} />
                      </button>
                    </footer>
                  </article>
                );
              })}
            </div>
            {!rows.length && (
              <div className="hge-empty">
                No matching reported candidates on this provider page. Community coverage is
                incomplete; try another page or filter.
              </div>
            )}
            <footer className="hge-pagination">
              <span>
                {rows.length
                  ? `Rows ${localPage * PAGE_SIZE + 1}–${Math.min((localPage + 1) * PAGE_SIZE, rows.length)} of ${rows.length}`
                  : 'No rows'}{' '}
                · Sorting applies to this loaded page (up to 50 reports).
              </span>
              <div>
                <button
                  aria-label="Previous HGE cards"
                  disabled={localPage === 0}
                  onClick={() => setPage(localPage - 1)}
                >
                  <ArrowLeft size={16} />
                </button>
                <button
                  aria-label="Next HGE cards"
                  disabled={(localPage + 1) * PAGE_SIZE >= rows.length}
                  onClick={() => setPage(localPage + 1)}
                >
                  <ArrowRight size={16} />
                </button>
              </div>
            </footer>
            <div className="hge-provider-pagination">
              <span>
                {formatNumber(spanshResults(last.report)?.count)} indexed candidate records; not a
                verified matching-destination count.
              </span>
              <button
                disabled={!eligible || !!changed || last.query.page === 0}
                onClick={() => void search(last.query.page - 1, false, true)}
              >
                Previous provider page
              </button>
              <button
                disabled={
                  !eligible ||
                  !!changed ||
                  last.query.page >= 19 ||
                  (last.query.page + 1) * 50 >= last.report.data.count
                }
                onClick={() => void search(last.query.page + 1, false, true)}
              >
                Next provider page
              </button>
            </div>
            <p className="hge-source">
              <Database size={13} />
              {last.report.provider} · {reportStatus(last.report, now)} · Retrieved{' '}
              {formatTime(last.report.retrieved_at)}
              {last.report.warning && ` · ${last.report.warning}`}
            </p>
          </>
        ) : (
          <p className="hge-empty">
            Choose a material and search for reported faction-condition candidates. Predictions are
            not a discovered signal.
          </p>
        )}
        <p className="hge-note">
          <Info size={14} />
          Faction conditions suggest candidates; no HGE or drop guarantee.
        </p>
      </section>
      <details className="hge-rules">
        <summary>Prediction rules & sources</summary>
        <p>
          Rules {hgeRuleVersion} ·{' '}
          <a href={hgeRuleSource} target="_blank" rel="noreferrer">
            NEWP engineering guide
          </a>
          . None/Election is a conservative subset for allegiance drops; other conditions can also
          produce them. Source observation and retrieval times remain separate.
        </p>
      </details>
      {detail && (
        <StudioModal
          title={detail.kind === 'candidate' ? 'HGE Candidate Details' : 'HGE Signal Details'}
          onClose={() => setDetail(undefined)}
          actions={
            <>
              {detail.kind === 'candidate' && (
                <>
                  <CandidateSystemName
                    name={detail.row.name}
                    compact
                    showName={false}
                    label="Copy System"
                  />
                  <button
                    className="hge-primary"
                    onClick={() =>
                      openSystemSearch({ system: detail.row.name, returnTo: 'HGE Finder' })
                    }
                  >
                    Open System Search
                    <ArrowRight size={16} />
                  </button>
                </>
              )}
              <button onClick={() => setDetail(undefined)}>Close</button>
            </>
          }
        >
          {detail.kind === 'candidate' ? (
            <>
              <h3>
                {detail.row.name}
                <span className="hge-badge">Predicted</span>
              </h3>
              <Facts
                items={[
                  ['Selected material', detail.search.query.material],
                  ['Reference', detail.search.query.system],
                  ['Distance', `${formatNumber(detail.row.distance)} LY`],
                  ['Population', formatNumber(detail.row.population)],
                  [
                    'Permit',
                    detail.row.needs_permit == null
                      ? 'Unknown'
                      : detail.row.needs_permit
                        ? 'Required'
                        : 'No permit reported',
                  ],
                  ['Source', detail.search.report.provider],
                  [
                    'Classification',
                    `${detail.search.report.classification} · ${reportStatus(detail.search.report, now)}`,
                  ],
                  [
                    'Observed',
                    validObservation(detail.row.updated_at, now)
                      ? formatTime(detail.row.updated_at)
                      : 'Unknown',
                  ],
                  ['Retrieved', formatTime(detail.search.report.retrieved_at)],
                  ['Cache expires', formatTime(detail.search.report.expires_at)],
                ]}
              />
              <h4>Matching faction conditions</h4>
              {matchingFactions(
                detail.row,
                detail.search.query.state,
                hgeRules.find((r) => r.material === detail.search.query.material)?.allegiances,
              ).map((f, i) => (
                <div className="hge-faction-detail" key={i}>
                  <strong>{f.name || 'Faction name not reported'}</strong>
                  <p>
                    {f.allegiance || 'Unknown'} ·{' '}
                    {(f.active_states?.length ? f.active_states : [f.state || 'Unknown']).join(
                      ', ',
                    )}
                  </p>
                  {f.influence != null && (
                    <small>
                      Reported influence:{' '}
                      {formatNumber(f.influence <= 1 ? f.influence * 100 : f.influence)}%
                    </small>
                  )}
                </div>
              ))}
              <p className="hge-note">
                Faction match only — no signal discovered. A prediction does not guarantee a
                material drop.
              </p>
            </>
          ) : (
            <>
              <h3>High Grade Emissions</h3>
              <Facts
                items={[
                  ['System', detail.signal.system],
                  ['Threat', detail.signal.ThreatLevel ?? 'Unknown'],
                  [
                    'Spawning faction',
                    detail.signal.SpawningFaction_Localised ||
                      detail.signal.SpawningFaction ||
                      'Unknown',
                  ],
                  [
                    'Lifetime',
                    signalRemaining(detail.signal, now) === 'No expiry reported'
                      ? 'Lifetime unknown'
                      : signalRemaining(detail.signal, now),
                  ],
                  ['Observed', formatTime(detail.signal.evidence?.observed_at)],
                  ['Expires', formatTime(detail.signal.evidence?.expires_at)],
                  [
                    'Source',
                    demo ? 'Simulated replay' : detail.signal.evidence?.provider || 'Unknown',
                  ],
                  ['Classification', detail.signal.evidence?.classification || 'Unknown'],
                ]}
              />
              <p className="hge-note">
                Materials unknown until visited. Expiry is calculated from the original journal
                observation.
              </p>
            </>
          )}
        </StudioModal>
      )}
    </div>
  );
}
function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="hge-detail-facts">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value ?? 'Unknown'}</dd>
        </div>
      ))}
    </dl>
  );
}
