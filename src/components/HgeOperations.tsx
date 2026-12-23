import { useTranslation } from 'react-i18next';
import { CommandError } from '../lib/command-error';
import type { ParseKeys } from 'i18next';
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
import { signalSecondsLeft } from '../lib/signals';
import { confirmedSignals } from './records';
import { useNow } from '../lib/use-now';
import { CandidateSystemName } from './CandidateSystemName';
import { isRawToken } from '../localization/game-text';
import { useGameText } from '../localization/use-game-text';
import { SearchRadiusSelect } from './SearchRadiusSelect';
import { StudioModal } from './studio/StudioModal';
import { formatNumber, formatTime } from '../lib/utils';
import { localizedErrorText, localizedText } from '../lib/localized-text';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
import './hge-operations.css';

const sortLabels: Record<HgeSort, ParseKeys<'exploration'>> = {
  nearby: 'hgeOperations.option.sortNearby',
  distance: 'hgeOperations.option.sortDistance',
  age: 'hgeOperations.option.sortAge',
};
/** A provider answer this screen cannot read; Elite Intel still gets the English message. */
class UnrecognisedReport extends Error {}

type Detail =
  { kind: 'signal'; signal: Signal } | { kind: 'candidate'; row: SpanshRow; search: HgeSearch };
const PAGE_SIZE = 4;
export function HgeOperations({
  c,
  demo,
  enabled,
}: {
  c?: Commander | undefined;
  demo: boolean;
  enabled: boolean;
}) {
  const { t: l10n, i18n } = useTranslation(['exploration', 'common']);
  const termLocale = useGameTermLocale();
  const materialLabel = (material: string) => gameLabel(termLocale, 'material', material, material);
  const allegianceLabel = (allegiance: string) =>
    gameLabel(termLocale, 'allegiance', allegiance, allegiance);
  const { factionState, classification } = useGameText();
  const states = (f?: { state?: string | null; active_states?: string[] | null }) =>
    (f?.active_states?.length ? f.active_states : [f?.state])
      .map((state) => factionState(state))
      .filter(Boolean)
      .join(', ');
  /** The faction a signal names; the journal's `$faction_…;` token when it has no name is not one. */
  const spawningFaction = (s: Signal) =>
    [s.SpawningFaction_Localised, s.SpawningFaction].find(
      (name): name is string => !!name?.trim() && !isRawToken(name),
    );
  const scope = systemScope(c, demo);
  const saved = useHgeWorkspace((s) => s.entries[scope]);
  const filters = saved?.filters ?? defaultHgeFilters();
  const sort = saved?.sort ?? 'nearby';
  const includeExpired = saved?.includeExpired ?? false;
  const last = saved?.last;
  const now = useNow();
  /** How long a signal has left, in words. */
  const lifetime = (s: Pick<Signal, 'evidence'>) => {
    const seconds = signalSecondsLeft(s, now);
    if (seconds === null) return l10n('hgeOperations.text.lifetimeUnknown');
    if (seconds === 0) return l10n('common:signalRows.text.expired');
    return l10n('hgeOperations.text.timeLeft', {
      time: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`,
    });
  };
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
        throw new UnrecognisedReport('Unrecognized HGE report; results were not displayed.');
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
      // WHY: Elite Intel logs this, and its support bundles are read in English, so a translated backend error
      // goes over as the backend's own English.
      answer({
        ok: false,
        code: 'search_failed',
        message: e instanceof CommandError ? e.message : localizedErrorText(i18n, e),
      });
      if (contextRef.current === ticket && generation.current === serial)
        setError(
          e instanceof UnrecognisedReport
            ? l10n('hgeOperations.message.unrecognisedReport')
            : localizedErrorText(i18n, e),
        );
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
          <h1>{l10n('hgeOperations.heading.hgeFinder')}</h1>
          <p>{l10n('hgeOperations.text.discoverLocalEmissions')}</p>
        </div>
        <div className="hge-location">
          <MapPin size={17} />
          <div>
            <strong>{c?.system?.StarSystem || l10n('hgeOperations.text.locationUnknown')}</strong>
            <small>
              {demo
                ? l10n('hgeOperations.text.simulatedReplay')
                : c?.system
                  ? l10n('hgeOperations.text.currentJournalSystem')
                  : l10n('hgeOperations.text.connectLocalJournals')}
            </small>
          </div>
        </div>
      </header>
      <section
        className="hge-section hge-confirmed"
        aria-label={l10n('hgeOperations.accessible.confirmedCurrentSystem')}
        ref={confirmedRef}
        tabIndex={-1}
      >
        <header>
          <h2>
            <Hexagon size={21} />
            {l10n('hgeOperations.heading.confirmedCurrentSystem')}
          </h2>
          <span className={signals.some(signalIsLive) ? 'hge-badge hge-count' : 'hge-badge'}>
            {signals.length}{' '}
            {signals.length === 1
              ? l10n('hgeOperations.text.signal')
              : l10n('hgeOperations.text.signals')}
            {demo ? l10n('hgeOperations.text.replay') : ''}
          </span>
          <label className="hge-check">
            <input
              type="checkbox"
              checked={includeExpired}
              onChange={(e) => update({ includeExpired: e.target.checked })}
            />
            {l10n('hgeOperations.text.includeExpiredObservations')}
          </label>
        </header>
        <div className="hge-signal-grid">
          {signals.length ? (
            signals.map((s, i) => (
              <button
                key={`${s.SignalName}:${s.timestamp}:${i}`}
                className={`hge-signal ${signalIsLive(s) ? 'is-confirmed' : ''}`}
                onClick={() => setDetail({ kind: 'signal', signal: s })}
                aria-label={l10n('hgeOperations.accessible.detailsForHge', { value: i + 1 })}
              >
                <div className="hge-signal-art">
                  <Radar size={30} />
                </div>
                <div className="hge-signal-content">
                  <div className="hge-card-title">
                    <h3>{l10n('hgeOperations.heading.highGradeEmissions')}</h3>
                    <span className="hge-badge">
                      {demo
                        ? l10n('hgeOperations.text.replayObservation')
                        : signalIsLive(s)
                          ? l10n('hgeOperations.text.journalConfirmed')
                          : l10n('hgeOperations.text.sourceUnknown')}
                    </span>
                  </div>
                  <div className="hge-signal-facts">
                    <span>
                      {s.ThreatLevel == null
                        ? l10n('hgeOperations.message.threatUnknown')
                        : l10n('hgeOperations.message.threat', { level: s.ThreatLevel })}
                    </span>
                    <span>
                      <Clock3 size={14} />
                      {lifetime(s)}
                    </span>
                  </div>
                  <small>
                    {spawningFaction(s) || l10n('hgeOperations.text.factionUnknown')} ·{' '}
                    {formatTime(s.evidence?.observed_at)}
                  </small>
                  <p>
                    <Info size={13} />
                    {l10n('hgeOperations.text.materialsUnknownUntil')}
                  </p>
                </div>
                <ChevronRight size={16} />
              </button>
            ))
          ) : (
            <div className="hge-empty">
              <Radar size={24} />
              <div>
                <strong>{l10n('hgeOperations.text.noConfirmedHge')}</strong>
                <p>{l10n('hgeOperations.text.discoverSignalsGame')}</p>
              </div>
            </div>
          )}
        </div>
        <p className="hge-note">
          <Info size={14} />
          {l10n('hgeOperations.text.localObservationsShown')}
        </p>
      </section>
      <section
        className="hge-section hge-search"
        aria-label={l10n('hgeOperations.accessible.findCandidateSystems')}
        ref={searchRef}
        tabIndex={-1}
      >
        <header>
          <h2>
            <Hexagon size={21} />
            {l10n('hgeOperations.heading.findCandidateSystems')}
          </h2>
        </header>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void search();
          }}
        >
          <label>
            {l10n('hgeOperations.text.desiredMaterial')}
            <select
              aria-label={l10n('hgeOperations.accessible.hgeDesiredMaterial')}
              value={filters.material}
              onChange={(e) => {
                const r = hgeRules.find((r) => r.material === e.target.value);
                if (r) filter({ material: r.material, state: r.states[0] });
              }}
            >
              {hgeRules.map((r) => (
                <option key={r.material} value={r.material}>
                  {materialLabel(r.material)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l10n('hgeOperations.text.referenceSystem')}
            <div className="hge-reference">
              <input
                aria-label={l10n('hgeOperations.accessible.predictedHgeCandidates')}
                placeholder={c?.system?.StarSystem || l10n('hgeOperations.placeholder.systemName')}
                value={filters.reference}
                maxLength={200}
                onChange={(e) => filter({ reference: e.target.value })}
              />
              <button
                type="button"
                aria-label={l10n('hgeOperations.accessible.useCurrentHge')}
                title={l10n('hgeOperations.title.followCurrentJournal')}
                onClick={() => filter({ reference: '' })}
              >
                <Crosshair size={17} />
              </button>
            </div>
          </label>
          <label>
            {l10n('hgeOperations.text.radius')}
            <SearchRadiusSelect
              kind="hge"
              label={l10n('hgeOperations.label.predictedHgeCandidates')}
            />
          </label>
          <label>
            {l10n('hgeOperations.text.suggestedState')}
            <select
              aria-label={l10n('hgeOperations.accessible.hgeSuggestedState')}
              value={filters.state}
              onChange={(e) => filter({ state: e.target.value })}
            >
              {rule.states.map((s) => (
                <option key={s} value={s}>
                  {factionState(s)}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="hge-primary" disabled={!eligible || busy}>
            <Search size={17} />
            {busy ? l10n('hgeOperations.action.searching') : l10n('common:actions.search')}
          </button>
          <button
            type="button"
            disabled={!eligible || busy || !last || !!changed}
            onClick={() => void search(last?.query.page, true, true)}
          >
            <RefreshCw size={16} />
            {l10n('common:actions.refresh')}
          </button>
        </form>
        <div className="hge-search-options">
          <details className="hge-additional">
            <summary>
              <ChevronDown size={15} />
              {l10n('hgeOperations.text.additionalFilters')}
            </summary>
            <label className="hge-check">
              <input
                type="checkbox"
                checked={filters.excludePermit}
                onChange={(e) => filter({ excludePermit: e.target.checked })}
              />
              {l10n('hgeOperations.text.excludePermitSystems')}
            </label>
          </details>
          <p className="hge-note">
            {demo
              ? l10n('hgeOperations.text.simulatedReplayExternal')
              : !enabled
                ? l10n('hgeOperations.text.spanshSearchesOff')
                : filters.reference.trim()
                  ? l10n('hgeOperations.text.manualReference', { reference })
                  : l10n('hgeOperations.text.followingJournal', {
                      value: reference || l10n('hgeOperations.text.locationUnknown'),
                    })}
          </p>
        </div>
      </section>
      <section
        className="hge-section hge-results"
        aria-label={l10n('hgeOperations.accessible.predictedCandidates')}
        aria-busy={busy}
      >
        <header>
          <h2>
            <Radar size={21} />
            {l10n('hgeOperations.heading.predictedCandidateSystems')}
          </h2>
          <label>
            {l10n('hgeOperations.text.sortBy')}
            <select
              aria-label={l10n('hgeOperations.accessible.sortHgeCandidates')}
              value={sort}
              onChange={(e) => {
                if (!isOneOf(keysOf(sortLabels), e.target.value)) return;
                update({ sort: e.target.value });
                setPage(0);
              }}
            >
              {keysOf(sortLabels).map((key) => (
                <option key={key} value={key}>
                  {l10n(sortLabels[key])}
                </option>
              ))}
            </select>
          </label>
        </header>
        {error && (
          <p className="hge-error" role="alert">
            {last ? l10n('hgeOperations.message.searchFailed', { error }) : error}
          </p>
        )}
        {changed && !busy && (
          <p className="hge-note">
            {l10n('hgeOperations.message.filtersReferenceChanged', {
              value: ' ',
              system: last.query.system,
            })}
          </p>
        )}
        {busy ? (
          <p className="hge-empty" role="status">
            {l10n('hgeOperations.text.searchingSupportedCommunity')}
          </p>
        ) : last ? (
          <>
            <p className="hge-result-context">
              {l10n('hgeOperations.message.searchContext', {
                system: last.query.system,
                radius: formatNumber(last.query.radius),
                material: materialLabel(last.query.material),
                state: factionState(last.query.state),
                page: last.query.page + 1,
              })}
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
                      <strong>
                        {l10n('systemSearch.text.ly', { value: formatNumber(r.distance) })}
                      </strong>
                      <span className="hge-badge">{l10n('hgeOperations.text.predicted')}</span>
                    </div>
                    <div className="hge-candidate-body">
                      <span>
                        {f?.name || l10n('hgeOperations.text.factionNameNot')}
                        {matching.length > 1 ? ` + ${matching.length - 1}` : ''}
                      </span>
                      <p>
                        {f?.allegiance
                          ? allegianceLabel(f.allegiance)
                          : l10n('hgeOperations.text.allegianceUnknown')}{' '}
                        · {states(f) || l10n('hgeOperations.text.stateUnknown')}
                      </p>
                      <small>
                        {last.report.provider} ·{' '}
                        {localizedText(i18n, observationAge(r.updated_at, now))} ·{' '}
                        {localizedText(i18n, reportStatus(last.report, now))}
                      </small>
                      <p className="hge-material">
                        {l10n('hgeOperations.message.candidate', {
                          material: materialLabel(last.query.material),
                        })}
                      </p>
                    </div>
                    <footer>
                      <CandidateSystemName
                        name={r.name}
                        showName={false}
                        compact
                        label={l10n('hgeOperations.label.copySystem')}
                      />
                      <button
                        onClick={() => setDetail({ kind: 'candidate', row: r, search: last })}
                        aria-label={l10n('hgeOperations.accessible.viewDetailsFor', {
                          name: r.name,
                        })}
                      >
                        {l10n('hgeOperations.action.viewDetails')}
                        <ChevronRight size={16} />
                      </button>
                    </footer>
                  </article>
                );
              })}
            </div>
            {!rows.length && (
              <div className="hge-empty">{l10n('hgeOperations.text.noMatchingReported')}</div>
            )}
            <footer className="hge-pagination">
              <span>
                {rows.length
                  ? l10n('hgeOperations.text.rows', {
                      value: localPage * PAGE_SIZE + 1,
                      value2: Math.min((localPage + 1) * PAGE_SIZE, rows.length),
                      length: rows.length,
                    })
                  : l10n('hgeOperations.text.noRows')}{' '}
                {l10n('hgeOperations.text.sortingAppliesLoaded')}
              </span>
              <div>
                <button
                  aria-label={l10n('hgeOperations.accessible.previousHgeCards')}
                  disabled={localPage === 0}
                  onClick={() => setPage(localPage - 1)}
                >
                  <ArrowLeft size={16} />
                </button>
                <button
                  aria-label={l10n('hgeOperations.accessible.nextHgeCards')}
                  disabled={(localPage + 1) * PAGE_SIZE >= rows.length}
                  onClick={() => setPage(localPage + 1)}
                >
                  <ArrowRight size={16} />
                </button>
              </div>
            </footer>
            <div className="hge-provider-pagination">
              <span>
                {l10n('hgeOperations.message.indexedCandidateRecords', {
                  value: formatNumber(spanshResults(last.report)?.count),
                })}
              </span>
              <button
                disabled={!eligible || !!changed || last.query.page === 0}
                onClick={() => void search(last.query.page - 1, false, true)}
              >
                {l10n('hgeOperations.action.previousProviderPage')}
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
                {l10n('hgeOperations.action.nextProviderPage')}
              </button>
            </div>
            <p className="hge-source">
              <Database size={13} />
              {last.report.provider} · {localizedText(i18n, reportStatus(last.report, now))}
              {l10n('hgeOperations.text.retrieved')} {formatTime(last.report.retrieved_at)}
              {last.report.warning && ` · ${last.report.warning}`}
            </p>
          </>
        ) : (
          <p className="hge-empty">{l10n('hgeOperations.text.chooseMaterialSearch')}</p>
        )}
        <p className="hge-note">
          <Info size={14} />
          {l10n('hgeOperations.text.factionConditionsSuggest')}
        </p>
      </section>
      <details className="hge-rules">
        <summary>{l10n('hgeOperations.text.predictionRulesSources')}</summary>
        <p>
          {l10n('hgeOperations.text.rules')}
          {hgeRuleVersion} ·{' '}
          <a href={hgeRuleSource} target="_blank" rel="noreferrer">
            {l10n('hgeOperations.text.newpEngineeringGuide')}
          </a>
          {l10n('hgeOperations.text.noneElectionConservative')}
        </p>
      </details>
      {detail && (
        <StudioModal
          title={
            detail.kind === 'candidate'
              ? l10n('hgeOperations.title.hgeCandidateDetails')
              : l10n('hgeOperations.title.hgeSignalDetails')
          }
          onClose={() => setDetail(undefined)}
          actions={
            <>
              {detail.kind === 'candidate' && (
                <>
                  <CandidateSystemName
                    name={detail.row.name}
                    compact
                    showName={false}
                    label={l10n('hgeOperations.label.copySystem')}
                  />
                  <button
                    className="hge-primary"
                    onClick={() =>
                      openSystemSearch({ system: detail.row.name, returnTo: 'HGE Finder' })
                    }
                  >
                    {l10n('hgeOperations.action.openSystemSearch')}
                    <ArrowRight size={16} />
                  </button>
                </>
              )}
              <button onClick={() => setDetail(undefined)}>{l10n('common:actions.close')}</button>
            </>
          }
        >
          {detail.kind === 'candidate' ? (
            <>
              <h3>
                {detail.row.name}
                <span className="hge-badge">{l10n('hgeOperations.text.predicted')}</span>
              </h3>
              <Facts
                items={[
                  [
                    l10n('hgeOperations.label.selectedMaterial'),
                    materialLabel(detail.search.query.material),
                  ],
                  [l10n('hgeOperations.label.reference'), detail.search.query.system],
                  [
                    l10n('hgeOperations.label.distance'),
                    l10n('systemSearch.text.ly', { value: formatNumber(detail.row.distance) }),
                  ],
                  [l10n('hgeOperations.label.population'), formatNumber(detail.row.population)],
                  [
                    l10n('hgeOperations.label.permit'),
                    detail.row.needs_permit == null
                      ? l10n('common:status.unknown')
                      : detail.row.needs_permit
                        ? l10n('hgeOperations.text.permitRequired')
                        : l10n('hgeOperations.text.noPermitReported'),
                  ],
                  [l10n('hgeOperations.label.source'), detail.search.report.provider],
                  [
                    l10n('hgeOperations.label.classification'),
                    `${classification(detail.search.report.classification)} · ${localizedText(i18n, reportStatus(detail.search.report, now))}`,
                  ],
                  [
                    l10n('hgeOperations.label.observed'),
                    validObservation(detail.row.updated_at, now)
                      ? formatTime(detail.row.updated_at)
                      : l10n('common:status.unknown'),
                  ],
                  [
                    l10n('hgeOperations.label.retrieved'),
                    formatTime(detail.search.report.retrieved_at),
                  ],
                  [
                    l10n('hgeOperations.label.cacheExpires'),
                    formatTime(detail.search.report.expires_at),
                  ],
                ]}
              />
              <h4>{l10n('hgeOperations.heading.matchingFactionConditions')}</h4>
              {matchingFactions(
                detail.row,
                detail.search.query.state,
                hgeRules.find((r) => r.material === detail.search.query.material)?.allegiances,
              ).map((f, i) => (
                <div className="hge-faction-detail" key={i}>
                  <strong>{f.name || l10n('hgeOperations.text.factionNameNot')}</strong>
                  <p>
                    {f.allegiance ? allegianceLabel(f.allegiance) : l10n('common:status.unknown')} ·{' '}
                    {states(f) || l10n('common:status.unknown')}
                  </p>
                  {f.influence != null && (
                    <small>
                      {l10n('hgeOperations.message.reportedInfluence', {
                        value: ' ',
                        value2: formatNumber(f.influence <= 1 ? f.influence * 100 : f.influence),
                      })}
                    </small>
                  )}
                </div>
              ))}
              <p className="hge-note">{l10n('hgeOperations.text.factionMatchOnly')}</p>
            </>
          ) : (
            <>
              <h3>{l10n('hgeOperations.heading.highGradeEmissions')}</h3>
              <Facts
                items={[
                  [l10n('hgeOperations.label.system'), detail.signal.system],
                  [
                    l10n('hgeOperations.label.threat'),
                    detail.signal.ThreatLevel ?? l10n('common:status.unknown'),
                  ],
                  [
                    l10n('hgeOperations.label.spawningFaction'),
                    spawningFaction(detail.signal) || l10n('common:status.unknown'),
                  ],
                  [l10n('hgeOperations.label.lifetime'), lifetime(detail.signal)],
                  [
                    l10n('hgeOperations.label.observed'),
                    formatTime(detail.signal.evidence?.observed_at),
                  ],
                  [
                    l10n('hgeOperations.label.expires'),
                    formatTime(detail.signal.evidence?.expires_at),
                  ],
                  [
                    l10n('hgeOperations.label.source'),
                    demo
                      ? l10n('hgeOperations.text.simulatedReplay')
                      : detail.signal.evidence?.provider === 'Journal'
                        ? l10n('sourceNote.text.journal')
                        : detail.signal.evidence?.provider || l10n('common:status.unknown'),
                  ],
                  [
                    l10n('hgeOperations.label.classification'),
                    classification(detail.signal.evidence?.classification),
                  ],
                ]}
              />
              <p className="hge-note">
                {l10n('hgeOperations.text.materialsUnknownUntilVisitedExpiry')}
              </p>
            </>
          )}
        </StudioModal>
      )}
    </div>
  );
}
function Facts({ items }: { items: [string, ReactNode][] }) {
  const { t: l10n } = useTranslation(['exploration', 'common']);
  return (
    <dl className="hge-detail-facts">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value ?? l10n('common:status.unknown')}</dd>
        </div>
      ))}
    </dl>
  );
}
