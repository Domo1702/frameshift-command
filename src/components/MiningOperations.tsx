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
  miningScope,
  miningView,
  miningFilters,
  localMiningRows,
  communityMiningRows,
  filterMiningRows,
  miningEvidence,
  miningAge,
  useMiningWorkspace,
  type MiningRow,
  type MiningMode,
  type MiningSearch,
} from '../lib/mining-console';
import { spanshResults, querySpansh } from '../lib/spansh';
import { cargoRows } from '../lib/markets';
import { openCommodities } from '../lib/market-workspace';
import { errorText, formatNumber as n, formatTime } from '../lib/utils';
import { SearchRadiusSelect } from './SearchRadiusSelect';
import { CommodityIcon } from './MarketResults';
import './mining-operations.css';

function ModeTabs<T extends string>({
  values,
  value,
  select,
  label,
  icons,
}: {
  values: T[];
  value: T;
  select: (v: T) => void;
  label: string;
  icons: ReactNode[];
}) {
  return (
    <div className="mining-tabs" role="tablist" aria-label={label}>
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
            {name}
            <small>
              {label === 'Mining mode'
                ? index === 0
                  ? 'Rings & hotspots · Mineable commodities'
                  : 'Planetary mining locations · Site observations'
                : index === 0
                  ? 'Recorded scans and community observations'
                  : 'Candidate locations to survey'}
            </small>
          </span>
        </button>
      ))}
    </div>
  );
}
const countLabel = (row: MiningRow) => (row.count === undefined ? 'Unknown' : n(row.count));
const ly = (row: MiningRow) => `${n(row.distance)} LY`;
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
  c?: Commander;
  demo: boolean;
  enabled: boolean;
}) {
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
          ? 'No verified prospect candidates available.'
          : 'Showing matching local observations. Community searches require Spansh consent and live journal mode.',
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
        setError({ context: key, text: errorText(e) });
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
      aria-label="Mining Operations"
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
            <h1>Mining Operations</h1>
            <p>
              Find asteroid hotspots and planetary mining locations using journal scans and
              community intelligence.
            </p>
          </div>
          <button
            className="mining-materials"
            onClick={() => useApp.getState().setPage('Materials')}
          >
            Engineering Materials <ArrowRight size={16} />
          </button>
        </div>
        <ModeTabs
          values={miningModes}
          value={mode}
          select={chooseMode}
          label="Mining mode"
          icons={[<Pickaxe key="asteroid" />, <Truck key="rhino" />]}
        />
      </header>
      {discovery?.body && discovery.scope === systemScope(c, demo) && (
        <p className="info-banner">
          Requested body: {discovery.body} · {discovery.system}. The search uses reported data or
          composition candidates; this does not confirm a hotspot.
        </p>
      )}
      <section className="mining-search-panel" aria-label="Mining location search">
        <ModeTabs
          values={miningSearches}
          value={searchMode}
          select={chooseSearch}
          label="Mining search type"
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
            {asteroid ? 'Commodity' : 'Resource coverage'}
            <select
              aria-label="Mining resource"
              value={asteroid ? filters.resource : 'All reported mining locations'}
              onChange={(e) => update({ resource: e.target.value })}
            >
              {asteroid ? (
                asteroidResources.map((r) => <option key={r.name}>{r.name}</option>)
              ) : (
                <option>All reported mining locations</option>
              )}
            </select>
          </label>
          <label>
            Reference system
            <div className="mining-reference">
              <input
                aria-label="Mining reference system"
                value={filters.reference || reference}
                onChange={(e) => update({ reference: e.target.value })}
                maxLength={200}
                placeholder="Current journal system"
              />
              <button
                type="button"
                title="Follow current journal system"
                aria-label="Use current mining system"
                onClick={() => update({ reference: '' })}
              >
                <Orbit size={15} />
              </button>
            </div>
          </label>
          <label>
            Search radius
            <SearchRadiusSelect kind="mining" label="Mining search radius" />
          </label>
          {asteroid && (
            <>
              <label>
                Reserve
                <select
                  aria-label="Mining reserve filter"
                  value={filters.reserve}
                  onChange={(e) => update({ reserve: e.target.value })}
                >
                  {['All', 'Pristine', 'Major', 'Common', 'Low', 'Depleted'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Ring type
                <select
                  aria-label="Mining ring filter"
                  value={filters.ring}
                  onChange={(e) => update({ ring: e.target.value })}
                >
                  {['All', 'Metallic', 'Metal Rich', 'Rocky', 'Icy'].map((v) => (
                    <option key={v}>{v}</option>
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
              {busy ? 'Searching…' : 'Search Locations'}
            </button>
            <button
              type="button"
              title="Refresh source reports"
              aria-label="Refresh mining locations"
              disabled={busy || !eligible || !result}
              onClick={() => void run(providerPage, true)}
            >
              <RefreshCw size={16} />
            </button>
          </div>
          <div className="mining-filter-line">
            <label>
              Source
              <select
                aria-label="Mining source filter"
                value={filters.source}
                onChange={(e) => {
                  if (isOneOf(['all', 'journal'], e.target.value))
                    update({ source: e.target.value });
                }}
              >
                <option value="all">Journal + community</option>
                <option value="journal">
                  {demo ? 'Simulated only' : 'Journal confirmed only'}
                </option>
              </select>
            </label>
            <label>
              Observation age
              <select
                aria-label="Mining report freshness"
                value={filters.freshness}
                onChange={(e) => update({ freshness: Number(e.target.value) })}
              >
                <option value={0}>Any / unknown</option>
                <option value={7}>Within 7 days</option>
                <option value={30}>Within 30 days</option>
                <option value={90}>Within 90 days</option>
              </select>
            </label>
            {!prospect && (
              <label>
                Minimum {asteroid ? 'hotspots' : 'sites'}
                <input
                  type="number"
                  aria-label="Minimum mining sites"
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
              Reference system only
            </label>
            <label className="mining-check">
              <input
                type="checkbox"
                checked={filters.favoritesOnly}
                onChange={(e) => update({ favoritesOnly: e.target.checked })}
              />
              Favorites only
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
              Reset filters
            </button>
          </div>
        </form>
        <div className="mining-context-note">
          <Info size={13} />
          <span>
            {!filters.reference
              ? `Following journal: ${reference || 'location unknown'}. `
              : `Manual reference: ${reference}. `}
            {unsupported
              ? 'No separate, verified Rhino prospect dataset is available.'
              : prospect
                ? 'Ring composition identifies prospects; survey required. Hotspots and yield are unconfirmed.'
                : !asteroid
                  ? 'Site commodities unknown. Counts do not identify ore or deposit coordinates.'
                  : 'Hotspot counts do not establish overlaps or yield.'}
            {!enabled
              ? ' Spansh is off; local observations remain available.'
              : demo
                ? ' External searches are disabled in replay.'
                : !indexed
                  ? ' No community hotspot index for this commodity; use Prospect Locations.'
                  : ''}
          </span>
        </div>
      </section>
      {error?.context === context && (
        <p className="mining-message mining-error" role="alert">
          {error.text} Local observations remain available.
        </p>
      )}
      {notice && (
        <p className="mining-message" role="status">
          {notice}
        </p>
      )}
      <section className="mining-results" aria-label="Mining Locations" aria-busy={busy}>
        <header>
          <h2>
            <CircleDot size={17} />
            Mining Locations
          </h2>
          <span>
            {rows.length} matching {prospect ? 'prospects' : 'observations'} ·{' '}
            {reference || 'No reference'} · {n(radius)} LY
          </span>
          <label>
            Sort by
            <select
              aria-label="Sort mining locations"
              value={filters.sort}
              onChange={(e) => {
                // The options shown depend on the search; every one is a sort the filters accept.
                if (isOneOf(['distance', 'freshness', 'reserve', 'count'], e.target.value))
                  update({ sort: e.target.value });
              }}
            >
              <option value="distance">Distance</option>
              <option value="freshness">Freshness</option>
              {asteroid && <option value="reserve">Reserve level</option>}
              {!prospect && <option value="count">Reported count</option>}
            </select>
          </label>
        </header>
        <div className="mining-table-scroll" tabIndex={0} aria-label="Scrollable mining results">
          <table className="mining-table">
            <thead>
              <tr>
                <th>{asteroid ? 'System / Ring' : 'System / Body'}</th>
                {asteroid ? (
                  <>
                    <th>Resource</th>
                    <th>Location type</th>
                    <th>Reserve</th>
                  </>
                ) : (
                  <>
                    <th>Mining locations</th>
                    <th>Body type</th>
                    <th>Gravity</th>
                  </>
                )}
                <th>Distance</th>
                {asteroid && <th>Hotspots</th>}
                <th>{asteroid ? 'Evidence / Date' : 'Evidence / Observed'}</th>
                <th>Actions</th>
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
                  aria-label={`Open location ${r.system} ${r.ring ?? r.body}`}
                >
                  <td>
                    <div className="mining-destination">
                      <img src={artwork(mode)} alt="" loading="lazy" />
                      <span>
                        <strong>{r.system}</strong>
                        <small>{r.ring ?? r.body}</small>
                        {favorites.includes(r.id) && (
                          <small className="mining-favorite-mark">★ Saved</small>
                        )}
                      </span>
                    </div>
                  </td>
                  {asteroid ? (
                    <>
                      <td>
                        <span className="mining-resource">
                          <CommodityIcon name={r.resource ?? ''} />
                          {r.resource}
                        </span>
                      </td>
                      <td>
                        {r.composition ?? 'Ring type unknown'}
                        <small>
                          {prospect ? 'Prospect · Survey required' : 'Observed hotspot'}
                        </small>
                      </td>
                      <td>
                        <span className={r.reserve === 'Pristine' ? 'mining-positive' : ''}>
                          {r.reserve ?? 'Unknown'}
                        </span>
                      </td>
                    </>
                  ) : (
                    <>
                      <td>
                        {countLabel(r)} sites<small>Site commodities unknown</small>
                      </td>
                      <td>
                        {r.bodyType ?? 'Unknown'}
                        <small>{r.landable === true ? 'Landable' : 'Landability unknown'}</small>
                      </td>
                      <td>{r.gravity === undefined ? 'Unknown' : `${n(r.gravity)} G`}</td>
                    </>
                  )}
                  <td className="mining-distance">
                    {ly(r)}
                    <small>
                      {r.arrival === undefined ? 'Arrival unknown' : `${n(r.arrival)} LS`}
                    </small>
                  </td>
                  {asteroid && <td>{prospect ? 'Unconfirmed' : countLabel(r)}</td>}
                  <td>
                    <MiningEvidence row={r} />
                    <small>
                      {r.observed ? formatTime(r.observed) : 'Observation date unknown'}
                    </small>
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(r.id);
                      }}
                      aria-label={`View details ${r.system} ${r.ring ?? r.body}`}
                    >
                      View Details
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
                  ? 'NO VERIFIED PROSPECT CANDIDATES AVAILABLE'
                  : busy
                    ? 'Searching community observations…'
                    : 'No matching mining locations'}
              </h3>
              <p>
                {unsupported
                  ? 'The current provider reports mapped mining-site counts, without an independent planetary prospect or ore-composition index.'
                  : prospect
                    ? 'Search suitable ring compositions, or scan rings locally. A candidate is not a confirmed hotspot.'
                    : 'Search community reports or record matching scans in game. Coverage is incomplete; missing reports do not prove absence.'}
              </p>
            </div>
          )}
        </div>
        <footer className="mining-pagination">
          <span>
            {rows.length
              ? `Rows ${page * 20 + 1}–${Math.min((page + 1) * 20, rows.length)} of ${rows.length}`
              : 'No rows'}{' '}
            · Sorting applies to loaded observations.
          </span>
          <button
            disabled={page === 0}
            onClick={() => setLocalPage(page - 1)}
            aria-label="Previous mining rows"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            disabled={(page + 1) * 20 >= rows.length}
            onClick={() => setLocalPage(page + 1)}
            aria-label="Next mining rows"
          >
            <ChevronRight size={14} />
          </button>
          {result && (
            <>
              <span>
                Community page {providerPage + 1} · {n(providerData?.count)} indexed bodies
              </span>
              <button
                disabled={busy || providerPage <= 0}
                onClick={() => void run(providerPage - 1)}
                aria-label="Previous community mining page"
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
                aria-label="Next community mining page"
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
            <strong>Sell Mining Resources</strong>
            <small>
              Shared Commodities search · live system ·{' '}
              {knownCargo
                ? `${n(cargo?.quantity ?? 0)} t recorded`
                : 'Cargo unknown; search amount remains editable'}
            </small>
          </span>
        </div>
        {!asteroid && (
          <label>
            Sell commodity
            <select
              aria-label="Rhino sell commodity"
              value={surfaceSale}
              onChange={(e) => setSurfaceSale(e.target.value)}
            >
              {rhinoResources.map((r) => (
                <option key={r.name}>{r.name}</option>
              ))}
            </select>
          </label>
        )}
        <button className="mining-primary" onClick={() => sell()}>
          Open Commodities → Sell <ArrowRight size={15} />
        </button>
      </footer>
      <p className="mining-legend">
        Journal confirmed = recorded scan · Community reported = external observation · Stale = over
        30 days · Prospect = survey required · Dates are source observation dates, not download
        times.
        {result && (
          <>
            {' '}
            Spansh retrieved {formatTime(result.retrieved_at)}; cache expires{' '}
            {formatTime(result.expires_at)}. {result.warning}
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
  const text = miningEvidence(row);
  return (
    <span
      className={`mining-evidence ${row.source === 'Journal' && !row.prospect && (miningAge(row) ?? 0) <= 30 ? 'journal' : row.prospect ? 'prospect' : text === 'STALE REPORT' ? 'stale' : ''}`}
    >
      {text}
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
      setMessage('System name copied');
    } catch {
      setMessage('Clipboard unavailable. Select the system name and press Ctrl+C.');
    }
  }
  const facts = [
    ['Resource', row.resource ?? 'SITE COMMODITIES UNKNOWN'],
    [
      'Location method',
      row.prospect
        ? 'Ring composition candidate — survey required'
        : mode === 'Asteroid Mining'
          ? 'Mapped ring hotspot observation'
          : 'Mapped Planetary Mining Location observation',
    ],
    ['Distance', ly(row)],
    ['Distance from arrival', row.arrival === undefined ? 'Unknown' : `${n(row.arrival)} LS`],
    ['Ring composition', row.composition ?? 'Unknown'],
    ['Reserve level', row.reserve ?? 'Unknown'],
    ['Reported count', row.prospect ? 'Not established by composition' : countLabel(row)],
    ['Body type', row.bodyType ?? 'Unknown'],
    [
      'Landability',
      row.landable === undefined ? 'Unknown' : row.landable ? 'Landable' : 'Not landable',
    ],
    ['Gravity', row.gravity === undefined ? 'Unknown' : `${n(row.gravity)} G`],
    ['Source', row.source],
    ['Observation date', row.observed ? formatTime(row.observed) : 'Unknown'],
    [
      'Reserve observation',
      row.reserveObserved
        ? formatTime(row.reserveObserved)
        : row.source === 'Spansh'
          ? 'Body record; independent timestamp unavailable'
          : 'Unknown',
    ],
    ['Retrieved', row.retrieved ? formatTime(row.retrieved) : 'Local journal observation'],
  ].filter(([label]) =>
    mode === 'Asteroid Mining'
      ? !['Gravity', 'Landability', 'Body type'].includes(label)
      : !['Ring composition', 'Reserve level', 'Reserve observation'].includes(label),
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
          Location Details
        </h2>
        <button autoFocus aria-label="Close mining location details" onClick={close}>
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
            title="Copy only the system name"
            onClick={() => void copy()}
          >
            {row.system} <Copy size={17} />
          </button>
          <p>{row.ring ?? row.body}</p>
          <MiningEvidence row={row} />
        </div>
        <dl>
          {facts.map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mining-uncertainty">
          <Info size={16} />
          {row.prospect
            ? 'Composition is suitable for prospecting; it does not prove this commodity, a hotspot or yield.'
            : mode === 'Asteroid Mining'
              ? 'Counts do not establish overlaps or yield. No verified hotspot coordinates are supplied.'
              : 'SITE COMMODITIES UNKNOWN. Reported counts do not identify ore or deposit coordinates.'}{' '}
          Community coverage can be incomplete or stale.
        </p>
      </div>
      <footer>
        <button onClick={() => void copy()}>
          <Copy size={15} />
          Copy System
        </button>
        <button aria-pressed={favorite} onClick={toggleFavorite}>
          <Star size={15} />
          {favorite ? 'Remove from Favorites' : 'Add to Favorites'}
        </button>
        <button className="mining-primary" onClick={sell}>
          Open Commodities → Sell
        </button>
        <button onClick={close}>Close</button>
      </footer>
      <p role="status" className="mining-copy-status">
        {message}
      </p>
    </dialog>
  );
}
