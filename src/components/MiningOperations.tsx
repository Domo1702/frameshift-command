import { useTranslation } from 'react-i18next';
import { isOneOf } from '../lib/closed-sets';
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
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Compass,
  Copy,
  Gem,
  Info,
  Orbit,
  Pickaxe,
  RefreshCw,
  Search,
  Star,
  Truck,
  X,
} from 'lucide-react';
import type { Commander, ProviderResult } from '../lib/types';
import { useApp } from '../lib/store';
import { systemScope } from '../lib/system-workspace';
import { miningCatalogue } from '../lib/intelligence';
import {
  asteroidResources,
  rhinoResources,
  miningModes,
  miningSearches,
  reserveLevelText,
  miningScope,
  miningView,
  miningFilters,
  localMiningRows,
  communityMiningRows,
  filterMiningRows,
  miningEvidenceKind,
  miningAge,
  useMiningWorkspace,
  type MiningRow,
  type MiningMode,
  type MiningSearch,
} from '../lib/mining-console';
import { spanshResults, querySpansh } from '../lib/spansh';
import { cargoRows } from '../lib/markets';
import { openCommodities } from '../lib/market-workspace';
import { formatNumber as n, formatTime } from '../lib/utils';
import { localizedErrorText } from '../lib/localized-text';
import { SearchRadiusSelect } from './SearchRadiusSelect';
import { CommodityIcon } from './MarketResults';
import './mining-operations.css';
import {
  gameLabel,
  miningGameLabel,
  useGameTermLocale,
} from '../localization/terminology/presentation';

function ModeTabs<T extends MiningMode | MiningSearch>({
  values,
  value,
  select,
  variant,
  icons,
}: {
  values: T[];
  value: T;
  select: (v: T) => void;
  variant: 'method' | 'source';
  icons: ReactNode[];
}) {
  const { t: l10n } = useTranslation('mining');
  return (
    <div className="mining-tabs" role="tablist" aria-label={l10n(`modeTabs.accessible.${variant}`)}>
      {values.map((name, index) => (
        <button
          key={name}
          type="button"
          role="tab"
          tabIndex={value === name ? 0 : -1}
          aria-selected={value === name}
          onClick={() => select(name)}
          onKeyDown={(e) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
            e.preventDefault();
            const next =
              e.key === 'Home'
                ? 0
                : e.key === 'End'
                  ? values.length - 1
                  : (index + (e.key === 'ArrowRight' ? 1 : -1) + values.length) % values.length;
            select(values[next]);
            const target = e.currentTarget.parentElement?.children[next];
            if (target instanceof HTMLElement) target.focus();
          }}
        >
          {icons[index]}
          <span>
            {l10n(modeTabLabel(name))}
            <small>
              {variant === 'method'
                ? index === 0
                  ? l10n('modeTabs.text.ringsHotspotsMineable')
                  : l10n('modeTabs.text.planetaryMiningLocations')
                : index === 0
                  ? l10n('modeTabs.text.recordedScansCommunity')
                  : l10n('modeTabs.text.candidateLocationsSurvey')}
            </small>
          </span>
        </button>
      ))}
    </div>
  );
}
/** The tabs' values are saved settings and stay English; these name them. */
type ModeTabLabel = `modeTabs.label.${'asteroid' | 'surface' | 'reported' | 'prospect'}`;
const modeTabLabel = (tab: MiningMode | MiningSearch): ModeTabLabel => modeTabLabels[tab];
const modeTabLabels: Record<MiningMode | MiningSearch, ModeTabLabel> = {
  'Asteroid Mining': 'modeTabs.label.asteroid',
  'Rhino Surface Mining': 'modeTabs.label.surface',
  'Reported Sites': 'modeTabs.label.reported',
  'Prospect Locations': 'modeTabs.label.prospect',
};
const countLabel = (row: MiningRow, unknown: string) =>
  row.count === undefined ? unknown : n(row.count);
const artwork = (mode: MiningMode) =>
  mode === 'Asteroid Mining'
    ? '/art/console/system-dense-asteroids.webp'
    : '/art/console/surface-mining.webp';
/** One empty list, so a workspace without favourites keeps the same value between renders. */
const noFavorites: string[] = [];
export function MiningOperations({
  c,
  demo,
  enabled,
}: {
  c?: Commander | undefined;
  demo: boolean;
  enabled: boolean;
}) {
  const { t: l10n, i18n } = useTranslation(['mining', 'common']);
  const termLocale = useGameTermLocale();
  const reserveName = (value: string) => reserveLevelText(i18n, value) ?? value;
  const scope = miningScope(c, demo);
  const saved = useMiningWorkspace((s) => s.entries[scope]);
  const mode = miningModes.includes(saved?.mode) ? saved.mode : miningModes[0];
  const searchMode = miningSearches.includes(saved?.search) ? saved.search : miningSearches[0];
  const view = miningView(mode, searchMode);
  const storedFilters = saved?.views?.[view];
  const filters = useMemo(() => miningFilters(storedFilters), [storedFilters]);
  const favorites = saved?.favorites ?? noFavorites;
  const update = (
    change: Parameters<ReturnType<typeof useMiningWorkspace.getState>['filter']>[2],
  ) => useMiningWorkspace.getState().filter(scope, view, change);
  const radius = useApp((s) => s.searchRadii.mining);
  const discovery = useApp((s) => s.discoveryRequest);
  // Opens a discovery request once, when it arrives; the commander's later changes do not reapply it.
  const openDiscovery = useEffectEvent(() => {
    if (
      discovery?.page !== 'Mining' ||
      (discovery.scope && discovery.scope !== systemScope(c, demo))
    )
      return;
    useMiningWorkspace.getState().update(scope, {
      mode: 'Asteroid Mining',
      search: discovery.prospect ? 'Prospect Locations' : 'Reported Sites',
    });
    useMiningWorkspace
      .getState()
      .filter(
        scope,
        miningView('Asteroid Mining', discovery.prospect ? 'Prospect Locations' : 'Reported Sites'),
        {
          resource: asteroidResources.some((r) => r.name === discovery.material)
            ? discovery.material
            : 'Platinum',
          reference: discovery.scope ? discovery.system : '',
          currentOnly: !discovery.scope || discovery.system === c?.system?.StarSystem,
          source: 'all',
        },
      );
  });
  const discoverySerial = discovery?.serial;
  useEffect(() => {
    openDiscovery();
  }, [discoverySerial, scope]);
  const reference = filters.reference.trim() || c?.system?.StarSystem || '';
  const asteroid = mode === 'Asteroid Mining';
  const prospect = searchMode === 'Prospect Locations';
  const unsupported = !asteroid && prospect;
  const indexed =
    !asteroid ||
    prospect ||
    miningCatalogue.commodities.some((r) => r.name === filters.resource && r.hotspot);
  const eligible =
    enabled && !demo && !!reference && !unsupported && indexed && filters.source !== 'journal';
  const context = JSON.stringify([
    scope,
    mode,
    searchMode,
    reference.toLowerCase(),
    radius,
    asteroid ? filters.resource : '',
    eligible,
  ]);
  const currentContext = useRef(context);
  useLayoutEffect(() => {
    currentContext.current = context;
  }, [context]);
  const sequence = useRef(0);
  const [remote, setRemote] = useState<{ context: string; result: ProviderResult }>();
  const [pending, setPending] = useState<string>();
  const [error, setError] = useState<{ context: string; text: string }>();
  const [selectedId, setSelectedId] = useState<string>();
  const [localPage, setLocalPage] = useState(0);
  const [notice, setNotice] = useState('');
  // A new search context starts with no selection, the first page and no notice.
  const [shownContext, setShownContext] = useState(context);
  if (shownContext !== context) {
    setShownContext(context);
    setSelectedId(undefined);
    setLocalPage(0);
    setNotice('');
  }
  useEffect(
    () => () => {
      sequence.current++;
      currentContext.current = '';
    },
    [],
  );
  const result = remote?.context === context && eligible ? remote.result : undefined;
  const busy = pending === context;
  const rows = useMemo(() => {
    const local = localMiningRows(c, demo, mode, searchMode, filters.resource, reference, radius);
    const external = communityMiningRows(result, mode, searchMode, filters.resource, radius);
    return filterMiningRows([...local, ...external], filters, favorites, reference);
  }, [c, demo, mode, searchMode, reference, radius, result, filters, favorites]);
  const selected = rows.find((r) => r.id === selectedId);
  const page = Math.min(localPage, Math.max(0, Math.ceil(rows.length / 20) - 1));
  const providerData = spanshResults(result);
  const providerPage = Number.isInteger(providerData?.page) ? (providerData?.page ?? 0) : 0;
  async function run(providerPage = 0, refresh = false) {
    setSelectedId(undefined);
    setLocalPage(0);
    setNotice('');
    if (!eligible) {
      setNotice(
        unsupported
          ? l10n('miningOperations.message.noVerifiedProspects')
          : l10n('miningOperations.message.localOnly'),
      );
      return;
    }
    const request = ++sequence.current,
      key = context;
    setPending(key);
    setError(undefined);
    setRemote(undefined);
    try {
      const result = await querySpansh(
        {
          kind: asteroid ? (prospect ? 'rings' : 'hotspots') : 'planetary',
          system: reference,
          radius,
          mineral: asteroid ? filters.resource : '',
          page: providerPage,
        },
        refresh,
      );
      if (request === sequence.current && currentContext.current === key)
        setRemote({ context: key, result });
    } catch (e) {
      if (request === sequence.current && currentContext.current === key)
        setError({ context: key, text: localizedErrorText(i18n, e) });
    } finally {
      if (request === sequence.current) setPending(undefined);
    }
  }
  const [surfaceSale, setSurfaceSale] = useState(rhinoResources[0]?.name ?? '');
  const saleResource = asteroid ? filters.resource : surfaceSale;
  const cargo = cargoRows(c).find((r) => r.name === saleResource);
  const knownCargo =
    Array.isArray(c?.cargo?.Inventory) &&
    c?.cargo?.Vessel !== 'SRV' &&
    (c.cargo.frameshift_ship_id == null ||
      String(c.cargo.frameshift_ship_id) === String(c.current_ship));
  const sell = (resource?: string) =>
    openCommodities('Sell', resource ?? saleResource, c?.system?.StarSystem || undefined);
  const chooseMode = (mode: MiningMode) => useMiningWorkspace.getState().update(scope, { mode });
  const chooseSearch = (search: MiningSearch) =>
    useMiningWorkspace.getState().update(scope, { search });
  return (
    <section
      className={`mining-operations ${asteroid ? 'asteroid-mode' : 'rhino-mode'}`}
      aria-label={l10n('miningOperations.accessible.miningOperations')}
    >
      <header
        className="mining-hero"
        style={{
          backgroundImage: `linear-gradient(90deg,#020a10 15%,#020a1077 70%),url('${artwork(mode)}')`,
        }}
      >
        <div className="mining-title">
          <Pickaxe size={36} />
          <div>
            <h1>{l10n('miningOperations.heading.miningOperations')}</h1>
            <p>{l10n('miningOperations.text.findAsteroidHotspots')}</p>
          </div>
          <button
            className="mining-materials"
            onClick={() => useApp.getState().setPage('Materials')}
          >
            {l10n('miningOperations.action.engineeringMaterials')}
            <ArrowRight size={16} />
          </button>
        </div>
        <ModeTabs
          values={miningModes}
          value={mode}
          select={chooseMode}
          variant="method"
          icons={[<Pickaxe key="asteroid" />, <Truck key="rhino" />]}
        />
      </header>
      {discovery?.body && discovery.scope === systemScope(c, demo) && (
        <p className="info-banner">
          {l10n('miningOperations.message.requestedBody', {
            body: discovery.body,
            system: discovery.system,
          })}
        </p>
      )}
      <section
        className="mining-search-panel"
        aria-label={l10n('miningOperations.accessible.miningLocationSearch')}
      >
        <ModeTabs
          values={miningSearches}
          value={searchMode}
          select={chooseSearch}
          variant="source"
          icons={[<CircleDot key="reported" />, <Compass key="prospect" />]}
        />
        <form
          className="mining-toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy && reference && !unsupported) void run();
          }}
        >
          <label>
            {asteroid
              ? l10n('miningOperations.text.commodity')
              : l10n('miningOperations.text.resourceCoverage')}
            <select
              aria-label={l10n('miningOperations.accessible.miningResource')}
              value={asteroid ? filters.resource : 'All reported mining locations'}
              onChange={(e) => update({ resource: e.target.value })}
            >
              {asteroid ? (
                asteroidResources.map((r) => (
                  <option key={r.name} value={r.name}>
                    {miningGameLabel(termLocale, r.name, r.name)}
                  </option>
                ))
              ) : (
                <option value={'All reported mining locations'}>
                  {l10n('miningOperations.option.allReportedMining')}
                </option>
              )}
            </select>
          </label>
          <label>
            {l10n('miningOperations.text.referenceSystem')}
            <div className="mining-reference">
              <input
                aria-label={l10n('miningOperations.accessible.miningReferenceSystem')}
                value={filters.reference || reference}
                onChange={(e) => update({ reference: e.target.value })}
                maxLength={200}
                placeholder={l10n('miningOperations.placeholder.currentJournalSystem')}
              />
              <button
                type="button"
                title={l10n('miningOperations.title.followCurrentJournal')}
                aria-label={l10n('miningOperations.accessible.useCurrentMining')}
                onClick={() => update({ reference: '' })}
              >
                <Orbit size={15} />
              </button>
            </div>
          </label>
          <label>
            {l10n('miningOperations.text.searchRadius')}
            <SearchRadiusSelect
              kind="mining"
              label={l10n('miningOperations.label.miningSearchRadius')}
            />
          </label>
          {asteroid && (
            <>
              <label>
                {l10n('miningOperations.text.reserve')}
                <select
                  aria-label={l10n('miningOperations.accessible.miningReserveFilter')}
                  value={filters.reserve}
                  onChange={(e) => update({ reserve: e.target.value })}
                >
                  {['All', 'Pristine', 'Major', 'Common', 'Low', 'Depleted'].map((v) => (
                    <option key={v} value={v}>
                      {v === 'All' ? l10n('miningOperations.option.all') : reserveName(v)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {l10n('miningOperations.text.ringType')}
                <select
                  aria-label={l10n('miningOperations.accessible.miningRingFilter')}
                  value={filters.ring}
                  onChange={(e) => update({ ring: e.target.value })}
                >
                  {['All', 'Metallic', 'Metal Rich', 'Rocky', 'Icy'].map((v) => (
                    <option key={v} value={v}>
                      {v === 'All'
                        ? l10n('miningOperations.option.all')
                        : gameLabel(termLocale, 'ring', v, v)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <div className="mining-search-actions">
            <button
              type="submit"
              className="mining-primary"
              disabled={busy || !reference || unsupported}
            >
              <Search size={16} />
              {busy
                ? l10n('miningOperations.action.searching')
                : l10n('miningOperations.action.searchLocations')}
            </button>
            <button
              type="button"
              title={l10n('miningOperations.title.refreshSourceReports')}
              aria-label={l10n('miningOperations.accessible.refreshMiningLocations')}
              disabled={busy || !eligible || !result}
              onClick={() => void run(providerPage, true)}
            >
              <RefreshCw size={16} />
            </button>
          </div>
          <div className="mining-filter-line">
            <label>
              {l10n('miningOperations.text.source')}
              <select
                aria-label={l10n('miningOperations.accessible.miningSourceFilter')}
                value={filters.source}
                onChange={(e) => {
                  if (isOneOf(['all', 'journal'], e.target.value))
                    update({ source: e.target.value });
                }}
              >
                <option value="all">{l10n('miningOperations.option.journalCommunity')}</option>
                <option value="journal">
                  {demo
                    ? l10n('miningOperations.option.simulatedOnly')
                    : l10n('miningOperations.option.journalConfirmedOnly')}
                </option>
              </select>
            </label>
            <label>
              {l10n('miningOperations.text.observationAge')}
              <select
                aria-label={l10n('miningOperations.accessible.miningReportFreshness')}
                value={filters.freshness}
                onChange={(e) => update({ freshness: Number(e.target.value) })}
              >
                <option value={0}>{l10n('miningOperations.option.anyUnknown')}</option>
                <option value={7}>{l10n('miningOperations.option.withinDays', { days: 7 })}</option>
                <option value={30}>
                  {l10n('miningOperations.option.withinDays', { days: 30 })}
                </option>
                <option value={90}>
                  {l10n('miningOperations.option.withinDays', { days: 90 })}
                </option>
              </select>
            </label>
            {!prospect && (
              <label>
                {l10n('miningOperations.text.minimum')}
                {asteroid
                  ? l10n('miningOperations.text.hotspots')
                  : l10n('miningOperations.text.sites')}
                <input
                  type="number"
                  aria-label={l10n('miningOperations.accessible.minimumMiningSites')}
                  min={0}
                  max={100}
                  value={filters.minCount}
                  onChange={(e) =>
                    update({ minCount: Math.max(0, Math.min(100, Number(e.target.value))) })
                  }
                />
              </label>
            )}
            <label className="mining-check">
              <input
                type="checkbox"
                checked={filters.currentOnly}
                onChange={(e) => update({ currentOnly: e.target.checked })}
              />
              {l10n('miningOperations.text.referenceSystemOnly')}
            </label>
            <label className="mining-check">
              <input
                type="checkbox"
                checked={filters.favoritesOnly}
                onChange={(e) => update({ favoritesOnly: e.target.checked })}
              />
              {l10n('miningOperations.text.favoritesOnly')}
            </label>
            <button
              type="button"
              className="mining-reset"
              onClick={() => {
                useMiningWorkspace.getState().filter(scope, view, miningFilters());
                setRemote(undefined);
                setError(undefined);
              }}
            >
              {l10n('miningOperations.action.resetFilters')}
            </button>
          </div>
        </form>
        <div className="mining-context-note">
          <Info size={13} />
          <span>
            {!filters.reference
              ? l10n('miningOperations.text.followingJournal', {
                  value: reference || 'location unknown',
                })
              : l10n('miningOperations.text.manualReference', { reference })}
            {unsupported
              ? l10n('miningOperations.text.noSeparateVerified')
              : prospect
                ? l10n('miningOperations.text.ringCompositionIdentifies')
                : !asteroid
                  ? l10n('miningOperations.text.siteCommoditiesUnknown')
                  : l10n('miningOperations.text.hotspotCountsNot')}
            {!enabled
              ? l10n('miningOperations.text.spanshOffLocal')
              : demo
                ? l10n('miningOperations.text.externalSearchesDisabled')
                : !indexed
                  ? l10n('miningOperations.text.noCommunityHotspot')
                  : ''}
          </span>
        </div>
      </section>
      {error?.context === context && (
        <p className="mining-message mining-error" role="alert">
          {l10n('miningOperations.message.localObservationsRemain', { text: error.text })}
        </p>
      )}
      {notice && (
        <p className="mining-message" role="status">
          {notice}
        </p>
      )}
      <section
        className="mining-results"
        aria-label={l10n('miningOperations.accessible.miningLocations')}
        aria-busy={busy}
      >
        <header>
          <h2>
            <CircleDot size={17} />
            {l10n('miningOperations.heading.miningLocations')}
          </h2>
          <span>
            {l10n(
              prospect
                ? 'miningOperations.message.matchingProspects'
                : 'miningOperations.message.matchingObservations',
              {
                count: rows.length,
                reference: reference || l10n('miningOperations.text.noReference'),
                radius: l10n('common:units.lightYears', { value: n(radius) }),
              },
            )}
          </span>
          <label>
            {l10n('miningOperations.text.sortBy')}
            <select
              aria-label={l10n('miningOperations.accessible.sortMiningLocations')}
              value={filters.sort}
              onChange={(e) => {
                // The options shown depend on the search; every one is a sort the filters accept.
                if (isOneOf(['distance', 'freshness', 'reserve', 'count'], e.target.value))
                  update({ sort: e.target.value });
              }}
            >
              <option value="distance">{l10n('miningOperations.option.distance')}</option>
              <option value="freshness">{l10n('miningOperations.option.freshness')}</option>
              {asteroid && (
                <option value="reserve">{l10n('miningOperations.option.reserveLevel')}</option>
              )}
              {!prospect && (
                <option value="count">{l10n('miningOperations.option.reportedCount')}</option>
              )}
            </select>
          </label>
        </header>
        <div
          className="mining-table-scroll"
          tabIndex={0}
          aria-label={l10n('miningOperations.accessible.scrollableMiningResults')}
        >
          <table className="mining-table">
            <thead>
              <tr>
                <th>
                  {asteroid
                    ? l10n('miningOperations.text.systemRing')
                    : l10n('miningOperations.text.systemBody')}
                </th>
                {asteroid ? (
                  <>
                    <th>{l10n('miningOperations.text.resource')}</th>
                    <th>{l10n('miningOperations.text.locationType')}</th>
                    <th>{l10n('miningOperations.text.reserve')}</th>
                  </>
                ) : (
                  <>
                    <th>{l10n('miningOperations.text.miningLocations')}</th>
                    <th>{l10n('miningOperations.text.bodyType')}</th>
                    <th>{l10n('miningOperations.text.gravity')}</th>
                  </>
                )}
                <th>{l10n('miningOperations.text.distance')}</th>
                {asteroid && <th>{l10n('miningOperations.text.hotspotsColumn')}</th>}
                <th>
                  {asteroid
                    ? l10n('miningOperations.text.evidenceDate')
                    : l10n('miningOperations.text.evidenceObserved')}
                </th>
                <th>{l10n('miningOperations.text.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(page * 20, page * 20 + 20).map((r) => (
                <tr
                  key={r.id}
                  onClick={() => setSelectedId(r.id)}
                  onKeyDown={(e) => {
                    if (e.target === e.currentTarget && ['Enter', ' '].includes(e.key)) {
                      e.preventDefault();
                      setSelectedId(r.id);
                    }
                  }}
                  tabIndex={0}
                  aria-label={l10n('miningOperations.accessible.openLocation', {
                    system: r.system,
                    value: r.ring ?? r.body,
                  })}
                >
                  <td>
                    <div className="mining-destination">
                      <img src={artwork(mode)} alt="" loading="lazy" />
                      <span>
                        <strong>{r.system}</strong>
                        <small>{r.ring ?? r.body}</small>
                        {favorites.includes(r.id) && (
                          <small className="mining-favorite-mark">
                            {l10n('miningOperations.text.saved')}
                          </small>
                        )}
                      </span>
                    </div>
                  </td>
                  {asteroid ? (
                    <>
                      <td>
                        <span className="mining-resource">
                          <CommodityIcon name={r.resource ?? ''} />
                          {r.resource && miningGameLabel(termLocale, r.resource, r.resource)}
                        </span>
                      </td>
                      <td>
                        {r.composition
                          ? gameLabel(termLocale, 'ring', r.composition, r.composition)
                          : l10n('miningOperations.text.ringTypeUnknown')}
                        <small>
                          {prospect
                            ? l10n('miningOperations.text.prospectSurveyRequired')
                            : l10n('miningOperations.text.observedHotspot')}
                        </small>
                      </td>
                      <td>
                        <span className={r.reserve === 'Pristine' ? 'mining-positive' : ''}>
                          {r.reserve ? reserveName(r.reserve) : l10n('common:status.unknown')}
                        </span>
                      </td>
                    </>
                  ) : (
                    <>
                      <td>
                        {l10n('miningOperations.message.reportedSites', {
                          quantity: countLabel(r, l10n('common:status.unknown')),
                        })}
                        <small>{l10n('miningOperations.text.unreportedSiteCommodities')}</small>
                      </td>
                      <td>
                        {gameLabel(termLocale, 'planetClass', r.bodyType, r.bodyType) ||
                          l10n('common:status.unknown')}
                        <small>
                          {r.landable === true
                            ? l10n('miningOperations.text.landable')
                            : l10n('miningOperations.text.landabilityUnknown')}
                        </small>
                      </td>
                      <td>
                        {r.gravity === undefined
                          ? l10n('common:status.unknown')
                          : l10n('common:units.gravity', { value: n(r.gravity) })}
                      </td>
                    </>
                  )}
                  <td className="mining-distance">
                    {l10n('common:units.lightYears', { value: n(r.distance) })}
                    <small>
                      {r.arrival === undefined
                        ? l10n('miningOperations.text.arrivalUnknown')
                        : l10n('miningOperations.text.ls', { value: n(r.arrival) })}
                    </small>
                  </td>
                  {asteroid && (
                    <td>
                      {prospect
                        ? l10n('miningOperations.text.unconfirmed')
                        : countLabel(r, l10n('common:status.unknown'))}
                    </td>
                  )}
                  <td>
                    <MiningEvidence row={r} />
                    <small>
                      {r.observed
                        ? formatTime(r.observed)
                        : l10n('miningOperations.text.observationDateUnknown')}
                    </small>
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(r.id);
                      }}
                      aria-label={l10n('miningOperations.accessible.viewDetails', {
                        system: r.system,
                        value: r.ring ?? r.body,
                      })}
                    >
                      {l10n('miningOperations.action.viewDetails')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && (
            <div className="mining-empty">
              <Compass size={30} />
              <h3>
                {unsupported
                  ? l10n('miningOperations.heading.noVerifiedProspect')
                  : busy
                    ? l10n('miningOperations.heading.searchingCommunityObservations')
                    : l10n('miningOperations.heading.noMatchingMining')}
              </h3>
              <p>
                {unsupported
                  ? l10n('miningOperations.text.currentProviderReports')
                  : prospect
                    ? l10n('miningOperations.text.searchSuitableRing')
                    : l10n('miningOperations.text.searchCommunityReports')}
              </p>
            </div>
          )}
        </div>
        <footer className="mining-pagination">
          <span>
            {rows.length
              ? l10n('miningOperations.text.rows', {
                  value: page * 20 + 1,
                  value2: Math.min((page + 1) * 20, rows.length),
                  length: rows.length,
                })
              : l10n('miningOperations.text.noRows')}{' '}
            {l10n('miningOperations.text.sortingAppliesLoaded')}
          </span>
          <button
            disabled={page === 0}
            onClick={() => setLocalPage(page - 1)}
            aria-label={l10n('miningOperations.accessible.previousMiningRows')}
          >
            <ChevronLeft size={14} />
          </button>
          <button
            disabled={(page + 1) * 20 >= rows.length}
            onClick={() => setLocalPage(page + 1)}
            aria-label={l10n('miningOperations.accessible.nextMiningRows')}
          >
            <ChevronRight size={14} />
          </button>
          {result && (
            <>
              <span>
                {l10n('miningOperations.message.communityPage', {
                  value: providerPage + 1,
                  value2: n(providerData?.count),
                })}
              </span>
              <button
                disabled={busy || providerPage <= 0}
                onClick={() => void run(providerPage - 1)}
                aria-label={l10n('miningOperations.accessible.previousCommunityMining')}
              >
                <ChevronLeft size={14} />
              </button>
              <button
                disabled={
                  busy ||
                  providerPage >= 19 ||
                  !Number.isFinite(result.data.count) ||
                  (providerPage + 1) * 50 >= result.data.count
                }
                onClick={() => void run(providerPage + 1)}
                aria-label={l10n('miningOperations.accessible.nextCommunityMining')}
              >
                <ChevronRight size={14} />
              </button>
            </>
          )}
        </footer>
      </section>
      <footer className="mining-bottom">
        <div>
          <Gem size={20} />
          <span>
            <strong>{l10n('miningOperations.text.sellMiningResources')}</strong>
            <small>
              {l10n('miningOperations.text.sharedCommoditiesSearch')}{' '}
              {knownCargo
                ? l10n('miningOperations.text.tRecorded', { value: n(cargo?.quantity ?? 0) })
                : l10n('miningOperations.text.cargoUnknownSearch')}
            </small>
          </span>
        </div>
        {!asteroid && (
          <label>
            {l10n('miningOperations.text.sellCommodity')}
            <select
              aria-label={l10n('miningOperations.accessible.rhinoSellCommodity')}
              value={surfaceSale}
              onChange={(e) => setSurfaceSale(e.target.value)}
            >
              {rhinoResources.map((r) => (
                <option key={r.name} value={r.name}>
                  {miningGameLabel(termLocale, r.name, r.name)}
                </option>
              ))}
            </select>
          </label>
        )}
        <button className="mining-primary" onClick={() => sell()}>
          {l10n('miningOperations.action.openCommoditiesSell')}
          <ArrowRight size={15} />
        </button>
      </footer>
      <p className="mining-legend">
        {l10n('miningOperations.text.journalConfirmedRecorded')}
        {result && (
          <>
            {' '}
            {l10n('miningOperations.message.spanshRetrieved', {
              retrieved: formatTime(result.retrieved_at),
              expires: formatTime(result.expires_at),
            })}{' '}
            {result.classification === 'CACHED'
              ? l10n('miningTerms.providerNote.cached', { time: formatTime(result.retrieved_at) })
              : l10n('miningTerms.providerNote.community')}
          </>
        )}
      </p>
      {selected && (
        <MiningDetails
          row={selected}
          mode={mode}
          favorite={favorites.includes(selected.id)}
          toggleFavorite={() => useMiningWorkspace.getState().favorite(scope, selected.id)}
          sell={() => sell(selected.resource)}
          close={() => setSelectedId(undefined)}
        />
      )}
    </section>
  );
}
function MiningEvidence({ row }: { row: MiningRow }) {
  const { t: l10n } = useTranslation('mining');
  const kind = miningEvidenceKind(row);
  return (
    <span
      className={`mining-evidence ${row.source === 'Journal' && !row.prospect && (miningAge(row) ?? 0) <= 30 ? 'journal' : row.prospect ? 'prospect' : kind === 'stale' ? 'stale' : ''}`}
    >
      {l10n(`miningEvidence.${kind}`)}
    </span>
  );
}
function MiningDetails({
  row,
  mode,
  favorite,
  toggleFavorite,
  sell,
  close,
}: {
  row: MiningRow;
  mode: MiningMode;
  favorite: boolean;
  toggleFavorite: () => void;
  sell: () => void;
  close: () => void;
}) {
  const { t: l10n, i18n } = useTranslation(['mining', 'common']);
  const termLocale = useGameTermLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef(document.activeElement);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const el = dialog.current,
      back = opener.current;
    el?.showModal();
    return () => {
      el?.close();
      if (back instanceof HTMLElement) back.focus({ preventScroll: true });
    };
  }, []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(row.system);
      setMessage(l10n('miningDetails.message.systemCopied'));
    } catch {
      setMessage(l10n('miningDetails.message.clipboardUnavailable'));
    }
  }
  const unknown = l10n('common:status.unknown');
  const time = (at?: string) => (at ? formatTime(at) : unknown);
  const facts: [string, string, string | number][] = [
    [
      'resource',
      l10n('miningDetails.fact.resource'),
      row.resource
        ? miningGameLabel(termLocale, row.resource, row.resource)
        : l10n('miningDetails.text.siteCommoditiesUnknownShort'),
    ],
    [
      'method',
      l10n('miningDetails.fact.locationMethod'),
      row.prospect
        ? l10n('miningDetails.text.ringCandidate')
        : mode === 'Asteroid Mining'
          ? l10n('miningDetails.text.mappedHotspot')
          : l10n('miningDetails.text.mappedPlanetarySite'),
    ],
    [
      'distance',
      l10n('miningDetails.fact.distance'),
      l10n('common:units.lightYears', { value: n(row.distance) }),
    ],
    [
      'arrival',
      l10n('miningDetails.fact.arrivalDistance'),
      row.arrival === undefined
        ? unknown
        : l10n('miningOperations.text.ls', { value: n(row.arrival) }),
    ],
    [
      'composition',
      l10n('miningDetails.fact.ringComposition'),
      gameLabel(termLocale, 'ring', row.composition, row.composition) || unknown,
    ],
    [
      'reserve',
      l10n('miningDetails.fact.reserveLevel'),
      reserveLevelText(i18n, row.reserve) ?? unknown,
    ],
    [
      'count',
      l10n('miningDetails.fact.reportedCount'),
      row.prospect ? l10n('miningDetails.text.notEstablished') : countLabel(row, unknown),
    ],
    [
      'body',
      l10n('miningDetails.fact.bodyType'),
      gameLabel(termLocale, 'planetClass', row.bodyType, row.bodyType) || unknown,
    ],
    [
      'landability',
      l10n('miningDetails.fact.landability'),
      row.landable === undefined
        ? unknown
        : row.landable
          ? l10n('miningOperations.text.landable')
          : l10n('miningDetails.text.notLandable'),
    ],
    [
      'gravity',
      l10n('miningDetails.fact.gravity'),
      row.gravity === undefined ? unknown : l10n('common:units.gravity', { value: n(row.gravity) }),
    ],
    [
      'source',
      l10n('miningDetails.fact.source'),
      row.source === 'Journal'
        ? l10n('miningTerms.source.journal')
        : row.source === 'Simulated'
          ? l10n('miningTerms.source.simulated')
          : row.source,
    ],
    ['observed', l10n('miningDetails.fact.observed'), time(row.observed)],
    [
      'reserveObserved',
      l10n('miningDetails.fact.reserveObserved'),
      row.reserveObserved
        ? formatTime(row.reserveObserved)
        : row.source === 'Spansh'
          ? l10n('miningDetails.text.bodyRecordNoTimestamp')
          : unknown,
    ],
    [
      'retrieved',
      l10n('miningDetails.fact.retrieved'),
      row.retrieved ? formatTime(row.retrieved) : l10n('miningDetails.text.localObservation'),
    ],
  ];
  const shown = facts.filter(([id]) =>
    mode === 'Asteroid Mining'
      ? !['gravity', 'landability', 'body'].includes(id)
      : !['composition', 'reserve', 'reserveObserved'].includes(id),
  );
  return (
    <dialog
      ref={dialog}
      className="mining-details"
      aria-labelledby="mining-details-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2 id="mining-details-title">
          <Pickaxe size={20} />
          {l10n('miningDetails.heading.locationDetails')}
        </h2>
        <button
          autoFocus
          aria-label={l10n('miningDetails.accessible.closeMiningLocation')}
          onClick={close}
        >
          <X size={20} />
        </button>
      </header>
      <div className="mining-details-body">
        <div
          className="mining-detail-hero"
          style={{
            backgroundImage: `linear-gradient(90deg,#020a10f5,#020a1066),url('${artwork(mode)}')`,
          }}
        >
          <button
            className="mining-copy-name"
            title={l10n('miningDetails.title.copyOnlySystem')}
            onClick={() => void copy()}
          >
            {row.system} <Copy size={17} />
          </button>
          <p>{row.ring ?? row.body}</p>
          <MiningEvidence row={row} />
        </div>
        <dl>
          {shown.map(([id, label, value]) => (
            <div key={id}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mining-uncertainty">
          <Info size={16} />
          {row.prospect
            ? l10n('miningDetails.text.compositionSuitableFor')
            : mode === 'Asteroid Mining'
              ? l10n('miningDetails.text.countsNotEstablish')
              : l10n('miningDetails.text.siteCommoditiesUnknown')}{' '}
          {l10n('miningDetails.text.communityCoverageCan')}
        </p>
      </div>
      <footer>
        <button onClick={() => void copy()}>
          <Copy size={15} />
          {l10n('miningDetails.action.copySystem')}
        </button>
        <button aria-pressed={favorite} onClick={toggleFavorite}>
          <Star size={15} />
          {favorite
            ? l10n('miningDetails.action.removeFavorites')
            : l10n('miningDetails.action.addFavorites')}
        </button>
        <button className="mining-primary" onClick={sell}>
          {l10n('miningDetails.action.openCommoditiesSell')}
        </button>
        <button onClick={close}>{l10n('common:actions.close')}</button>
      </footer>
      <p role="status" className="mining-copy-status">
        {message}
      </p>
    </dialog>
  );
}
