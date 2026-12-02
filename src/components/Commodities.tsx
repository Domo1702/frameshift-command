import { isOneOf, keysOf } from '../lib/closed-sets';
import type { AiModel } from '../lib/generated/AiModel';
import { useEffect, useRef, useState, useEffectEvent, useLayoutEffect } from 'react';
import {
  Bell,
  Box,
  CircleDollarSign,
  Package,
  RefreshCw,
  Route,
  Search,
  ShoppingBag,
} from 'lucide-react';
import type { Commander } from '../lib/types';
import {
  commodities,
  findCommodity,
  rareCommodities,
  cargoRows,
  filterMarkets,
  localMarket,
  searchMarkets,
  tradeRoutes,
  routeEstimate,
  tradingShip,
  canLand,
  validNumber,
  type MarketQuery,
  type MarketReport,
  type MarketRow,
  type MarketSort,
  type TradeRoute,
  type TradingTab,
} from '../lib/markets';
import { useMarkets, useMarketWorkspace } from '../lib/market-workspace';
import { shipReadings } from '../lib/ship-readings';
import { formatNumber as n } from '../lib/utils';
import { MarketResults } from './MarketResults';
import {
  CargoView,
  DockedMarket,
  MarketAssistant,
  MiningBuyers,
  TradeRouteCard,
} from './MarketPanels';
import { tabId, useRoutedTab } from '../lib/routed-tab';
import { useConsent } from '../lib/consent';

const commodityKinds = ['All', 'Rare', 'Standard'] as const;
const providerLabels: Record<MarketQuery['provider'], string> = {
  auto: 'Automatic fallback',
  Spansh: 'Spansh',
  EDData: 'EDData',
  local: 'Local journal only (offline)',
};
const tradingTabs = [
  'Buy',
  'Sell',
  'Trade Routes',
  'My Cargo',
] as const satisfies readonly TradingTab[];

export const defaultMarketQuery = (system = ''): MarketQuery => ({
  system,
  commodity: 'Platinum',
  side: 'buy',
  radius: 100,
  large_pad: true,
  planetary: false,
  max_age: 24,
  min_volume: 1,
  page: 0,
  provider: 'auto',
});
export function Commodities({
  c,
  demo,
  spanshEnabled,
  aiReady,
  model,
}: {
  c?: Commander;
  demo: boolean;
  spanshEnabled: boolean;
  aiReady: boolean;
  model: AiModel;
}) {
  const workspace = useMarketWorkspace(c, demo),
    request = useMarkets((s) => s.request);
  const [tab, setTab] = useState<TradingTab>('Buy'),
    [commodityKind, setCommodityKind] = useState<(typeof commodityKinds)[number]>('All'),
    [query, setQuery] = useState(() => defaultMarketQuery(c?.system?.StarSystem ?? '')),
    [quantity, setQuantity] = useState(120),
    [sort, setSort] = useState<MarketSort>('price'),
    [report, setReport] = useState<MarketReport>(),
    [sellReport, setSellReport] = useState<MarketReport>(),
    [buyReport, setBuyReport] = useState<MarketReport>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [selected, setSelected] = useState<MarketRow>(),
    [routes, setRoutes] = useState<TradeRoute[]>([]),
    [route, setRoute] = useState<TradeRoute>(),
    [budget, setBudget] = useState(c?.credits ?? 0),
    [minimum, setMinimum] = useState(1),
    eddataConsent = useConsent('eddata_opt_in'),
    eddata = eddataConsent.enabled,
    [routeSort, setRouteSort] = useState('profit'),
    [details, setDetails] = useState<MarketRow[]>();
  const generation = useRef(0),
    manualSystem = useRef(false);
  // The scope whose saved workspace has been applied; saving waits until then.
  const [loadedScope, setLoadedScope] = useState('');
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  const scope = workspace.scope;
  const scopeRef = useRef(scope);
  useLayoutEffect(() => {
    scopeRef.current = scope;
  }, [scope]);
  useEffect(() => {
    if (!details) return;
    const previous = document.activeElement;
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [details]);
  // Another commander or mode starts a fresh search; requests still in flight are abandoned.
  const [shownScope, setShownScope] = useState(scope);
  if (shownScope !== scope) {
    setShownScope(scope);
    setReport(undefined);
    setBuyReport(undefined);
    setSellReport(undefined);
    setSelected(undefined);
    setRoutes([]);
    setRoute(undefined);
    setError('');
    setBusy(false);
    setLoadedScope('');
    setQuery(defaultMarketQuery(c?.system?.StarSystem ?? ''));
    setBudget(c?.credits ?? 0);
    setCommodityKind('All');
  }
  useEffect(() => {
    generation.current++;
    manualSystem.current = false;
  }, [scope]);
  // The saved workspace is applied once per scope, when it has loaded.
  if (workspace.ready && loadedScope !== scope) {
    setLoadedScope(scope);
    if (workspace.value.query) setQuery(workspace.value.query);
    if (isOneOf(commodityKinds, workspace.value.commodityKind))
      setCommodityKind(workspace.value.commodityKind);
    if (typeof workspace.value.quantity === 'number' && workspace.value.quantity >= 0)
      setQuantity(workspace.value.quantity);
  }
  // A request from another screen (for this commander) sets the tab and search here; the effect below marks a
  // requested system as chosen by hand and clears the request.
  const ownRequest = !!request && workspace.ready && (!request.owner || request.owner === c?.id);
  const [shownRequest, setShownRequest] = useState<typeof request>();
  if (ownRequest && request !== shownRequest) {
    setShownRequest(request);
    setTab(request.tab);
    if (request.commodity)
      setCommodityKind(findCommodity(request.commodity)?.rare ? 'Rare' : 'All');
    setQuery((q) => ({
      ...q,
      commodity: request.commodity ?? q.commodity,
      system: request.system ?? q.system,
      side: request.tab === 'Buy' ? 'buy' : 'sell',
      page: 0,
    }));
    const cargo = cargoRows(c).find((r) => r.name === request.commodity);
    if (request.commodity) setQuantity(cargo?.quantity ?? 0);
    setError('');
  }
  const requestSerial = request?.serial;
  const requestSystem = request?.system;
  useEffect(() => {
    if (requestSerial == null || !workspace.ready) return;
    if (ownRequest && requestSystem) manualSystem.current = true;
    useMarkets.setState({ request: undefined });
  }, [requestSerial, workspace.ready, ownRequest, requestSystem]);
  // Declared after the request effect on purpose: effects run in order, so on mount a requested system is
  // already marked as chosen by hand when this sync would otherwise replace it with the current system.
  useEffect(() => {
    if (!manualSystem.current) setQuery((q) => ({ ...q, system: c?.system?.StarSystem ?? '' }));
  }, [c?.system?.StarSystem]);
  function selectTab(t: TradingTab) {
    setTab(t);
    setQuery((q) => ({ ...q, side: t === 'Buy' ? 'buy' : 'sell', page: 0 }));
    setReport(t === 'Buy' ? buyReport : sellReport);
  }
  useRoutedTab(
    'Commodities',
    tabId(tab),
    (id) => {
      const next = tradingTabs.find((t) => tabId(t) === id);
      if (next) selectTab(next);
    },
    workspace.ready,
  );
  const saveWorkspace = useEffectEvent(() => workspace.save({ query, quantity, commodityKind }));
  useEffect(() => {
    if (workspace.ready && loadedScope === scope) saveWorkspace();
  }, [query, quantity, commodityKind, workspace.ready, loadedScope, scope]);
  const shipContext = tradingShip(c),
    capacity = shipContext.available;
  // Do not substitute maximum journal range for a known unboosted fitted range.
  const readings = shipReadings(c),
    range = readings.rangeBasis === 'Last journal maximum jump range' ? null : readings.range;
  const currentRoute =
    route && canLand(route.buy, shipContext.pad) && canLand(route.sell, shipContext.pad)
      ? (routeEstimate(route.buy, route.sell, quantity, budget, capacity, range) ?? undefined)
      : undefined;
  const own = localMarket(c, demo).map((r) => ({
    ...r,
    distance: r.system === query.system ? 0 : r.distance,
  }));
  function merged(r: MarketReport | undefined, q: MarketQuery) {
    const rows = (r?.search && r.search.system !== q.system ? [] : (r?.data.results ?? [])).map(
      (row) => {
        const coordinates = row.coordinates;
        const ref = r?.data.reference;
        const distance =
          row.distance ??
          (ref &&
          coordinates?.length === 3 &&
          coordinates.every((v): v is number => typeof v === 'number' && Number.isFinite(v))
            ? Math.hypot(coordinates[0] - ref.x, coordinates[1] - ref.y, coordinates[2] - ref.z)
            : null);
        return { ...row, distance };
      },
    );
    const map = new Map(rows.map((r) => [`${r.marketId}:${r.commodity}`, r]));
    if (q.system === c?.system?.StarSystem)
      for (const local of own) {
        const key = `${local.marketId}:${local.commodity}`,
          old = map.get(key);
        if (
          !old ||
          !Number.isFinite(Date.parse(old.observedAt ?? '')) ||
          Date.parse(local.observedAt ?? '') >= Date.parse(old.observedAt ?? '')
        )
          map.set(key, local);
      }
    return filterMarkets([...map.values()], q, sort, quantity);
  }
  const rows = merged(report, query),
    buyers = merged(sellReport, { ...query, side: 'sell' });
  async function run(q = query, refresh = false): Promise<MarketRow[]> {
    const token = ++generation.current,
      owner = scope;
    setBusy(true);
    setError('');
    try {
      const result = await searchMarkets(q, demo, refresh);
      if (token !== generation.current || scopeRef.current !== owner) return [];
      result.search = q;
      setReport(result);
      setQuery(q);
      if (q.side === 'sell') setSellReport(result);
      else setBuyReport(result);
      const filtered = merged(result, q);
      setSelected(filtered[0]);
      return filtered;
    } catch (e) {
      if (token === generation.current) setError(String(e));
      return [];
    } finally {
      if (token === generation.current) setBusy(false);
    }
  }
  function navigate(next: TradingTab, commodity?: string) {
    setTab(next);
    setQuery((q) => ({
      ...q,
      side: next === 'Buy' ? 'buy' : 'sell',
      commodity: commodity ?? q.commodity,
      page: 0,
    }));
    const stock = cargoRows(c).find((r) => r.name === commodity);
    if (stock) setQuantity(stock.quantity);
    if (next === 'Sell' || next === 'Buy')
      void run({
        ...query,
        commodity: commodity ?? query.commodity,
        side: next === 'Buy' ? 'buy' : 'sell',
        page: 0,
      });
  }
  async function findRoutes() {
    const token = ++generation.current,
      owner = scope;
    setBusy(true);
    setError('');
    try {
      if (capacity == null)
        throw Error(
          'Available cargo space is unknown. Record a complete Loadout and ship Cargo snapshot before calculating a constrained route.',
        );
      const buy = await searchMarkets({ ...query, side: 'buy', page: 0 }, demo);
      await new Promise((r) => setTimeout(r, demo ? 0 : 2100));
      const sell = await searchMarkets({ ...query, side: 'sell', page: 0 }, demo);
      buy.search = { ...query, side: 'buy', page: 0 };
      sell.search = { ...query, side: 'sell', page: 0 };
      if (token !== generation.current || scopeRef.current !== owner) return;
      setBuyReport(buy);
      setSellReport(sell);
      setReport(buy);
      const found = tradeRoutes(
        merged(buy, { ...query, side: 'buy' }).filter((r) => canLand(r, shipContext.pad)),
        merged(sell, { ...query, side: 'sell' }).filter((r) => canLand(r, shipContext.pad)),
        quantity,
        budget,
        capacity,
        range,
        minimum,
      );
      setRoutes(found);
      setRoute(found[0]);
      if (!found.length)
        setError(
          'No qualifying route among these reported pages and constraints. No exhaustive galaxy-wide search is claimed.',
        );
    } catch (e) {
      if (token === generation.current) setError(String(e));
    } finally {
      if (token === generation.current) setBusy(false);
    }
  }
  function saveRoute() {
    if (!currentRoute) return;
    workspace.save({
      routes: [
        currentRoute,
        ...workspace.value.routes.filter((r) => r.id !== currentRoute.id),
      ].slice(0, 20),
    });
    setError('Route saved to the planner. Prices remain dated observations.');
  }
  function addBuyer() {
    if (!selected) return;
    if (!canLand(selected, shipContext.pad)) {
      setError(
        `This buyer is not verified compatible with the current ship's ${shipContext.pad} landing requirement.`,
      );
      return;
    }
    const source =
      merged(buyReport, { ...query, side: 'buy' })[0] ??
      own.find((r) => r.commodity === selected.commodity && validNumber(r.buy) && r.buy > 0);
    if (!source) {
      setError('Search Trade Routes to find a verified source before pairing this buyer.');
      setTab('Trade Routes');
      return;
    }
    const r = tradeRoutes([source], [selected], quantity, budget, capacity, range, 0)[0];
    if (r) setRoute(r);
    else setError('No trade fits the known cargo, budget, supply and demand constraints.');
  }
  const sortedRoutes = [...routes].sort((a, b) =>
    routeSort === 'distance'
      ? (a.distance ?? Infinity) - (b.distance ?? Infinity)
      : routeSort === 'jumps'
        ? (a.estimatedJumps ?? Infinity) - (b.estimatedJumps ?? Infinity)
        : routeSort === 'age'
          ? (a.observationAge ?? Infinity) - (b.observationAge ?? Infinity)
          : routeSort === 'unit'
            ? b.unitMargin - a.unitMargin
            : b.grossMargin - a.grossMargin,
  );
  return (
    <div className="commodities-page">
      <section className="market-panel market-search-shell">
        <div className="market-hero">
          <div>
            <Box size={30} />
            <div>
              <h1>Commodity Market Search</h1>
              <p>
                Find the best prices, track markets, and plan profitable trade routes across the
                galaxy.
              </p>
            </div>
          </div>
          <div className="market-trading-tabs" role="tablist">
            {tradingTabs.map((t, i) => {
              const Icon = [CircleDollarSign, ShoppingBag, Route, Package][i];
              return (
                <button
                  key={t}
                  role="tab"
                  aria-selected={tab === t}
                  className={tab === t ? 'active' : ''}
                  onClick={() => selectTab(t)}
                >
                  <Icon size={16} />
                  {t}
                </button>
              );
            })}
          </div>
        </div>
        <form
          className="market-toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            void (tab === 'Trade Routes' ? findRoutes() : run({ ...query, page: 0 }));
          }}
        >
          <label>
            Goods type
            <select
              aria-label="Commodity type"
              value={commodityKind}
              onChange={(e) => {
                const kind = e.target.value;
                if (!isOneOf(commodityKinds, kind)) return;
                setCommodityKind(kind);
                const selected = findCommodity(query.commodity);
                if (kind === 'Rare' && !selected?.rare)
                  setQuery({ ...query, commodity: 'Lavian Brandy', page: 0 });
                if (kind === 'Standard' && selected?.rare)
                  setQuery({ ...query, commodity: 'Platinum', page: 0 });
              }}
            >
              {commodityKinds.map((kind) => (
                <option key={kind} value={kind}>
                  {kind === 'All' ? 'All commodities' : `${kind} commodities`}
                </option>
              ))}
            </select>
          </label>
          <label className="market-commodity-field">
            <span>Commodity</span>
            <input
              list="commodity-catalog"
              aria-label="Search commodities"
              value={query.commodity}
              onChange={(e) => {
                const value = e.target.value;
                setQuery({ ...query, commodity: value });
                const item = findCommodity(value);
                if (item && commodityKind === 'Rare' && !item.rare) setCommodityKind('All');
                if (item?.rare && commodityKind === 'Standard') setCommodityKind('Rare');
              }}
              placeholder="Search commodities…"
            />
            <datalist id="commodity-catalog">
              {commodities
                .filter(
                  (c) => commodityKind === 'All' || (commodityKind === 'Rare' ? c.rare : !c.rare),
                )
                .map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.rare ? 'Rare · ' : ''}
                    {c.category}
                  </option>
                ))}
            </datalist>
          </label>
          {(commodityKind === 'Rare' || findCommodity(query.commodity)?.rare) && (
            <p className="market-rare-note" role="note">
              {rareCommodities.length} rare goods · limited allocations and stock may vary. The same
              distance, pad and freshness filters apply; missing reports do not establish
              availability.
            </p>
          )}
          <label>
            Reference System
            <div className="market-reference">
              <input
                aria-label="Reference System"
                value={query.system}
                onChange={(e) => {
                  manualSystem.current = true;
                  setQuery({ ...query, system: e.target.value });
                }}
              />
              <button
                type="button"
                aria-label="Use live system"
                title="Use current journal system"
                onClick={() => {
                  manualSystem.current = false;
                  setQuery({ ...query, system: c?.system?.StarSystem ?? '' });
                }}
              >
                <Search size={14} />
              </button>
            </div>
          </label>
          <label>
            Search Radius
            <select
              aria-label="Market search radius"
              value={query.radius}
              onChange={(e) => setQuery({ ...query, radius: Number(e.target.value) })}
            >
              {[25, 50, 100, 250, 500].map((n) => (
                <option key={n} value={n}>
                  {n} LY
                </option>
              ))}
            </select>
          </label>
          <label className="market-toggle">
            <input
              type="checkbox"
              checked={query.large_pad}
              onChange={(e) => setQuery({ ...query, large_pad: e.target.checked })}
            />
            <span />
            Large pads only
          </label>
          <label className="market-toggle">
            <input
              type="checkbox"
              checked={query.planetary}
              onChange={(e) => setQuery({ ...query, planetary: e.target.checked })}
            />
            <span />
            Planetary ports
          </label>
          <label>
            Max market age
            <select
              aria-label="Max market age"
              value={query.max_age}
              onChange={(e) => setQuery({ ...query, max_age: Number(e.target.value) })}
            >
              {[1, 6, 24, 72, 168, 720].map((n) => (
                <option key={n} value={n}>
                  {n} hours
                </option>
              ))}
            </select>
          </label>
          <label>
            Cargo amount
            <input
              aria-label="Market cargo amount"
              type="number"
              min={0}
              max={1000000}
              value={quantity}
              onChange={(e) =>
                setQuantity(Math.min(1000000, Math.max(0, Math.floor(Number(e.target.value)))))
              }
            />
          </label>
          <button className="primary market-search-button" disabled={busy || !workspace.ready}>
            <Search size={17} />
            {busy ? 'Searching…' : tab === 'Trade Routes' ? 'Search Routes' : 'Search Markets'}
          </button>
          {query.side === 'sell' && (
            <label className="market-extra-filter">
              Minimum demand
              <input
                type="number"
                aria-label="Minimum demand"
                min={1}
                value={query.min_volume}
                onChange={(e) =>
                  setQuery({ ...query, min_volume: Math.max(1, Number(e.target.value)) })
                }
              />
            </label>
          )}
          {tab === 'Trade Routes' && (
            <>
              <label>
                Buying budget Cr
                <input
                  aria-label="Buying budget"
                  type="number"
                  min={0}
                  max={1000000000000}
                  value={budget}
                  onChange={(e) => setBudget(Math.max(0, Number(e.target.value)))}
                />
              </label>
              <label>
                Minimum gross margin Cr
                <input
                  aria-label="Minimum gross margin"
                  type="number"
                  min={0}
                  value={minimum}
                  onChange={(e) => setMinimum(Math.max(0, Number(e.target.value)))}
                />
              </label>
              <small>
                Available cargo: {n(capacity)} t · Ship pad: {shipContext.pad}
              </small>
            </>
          )}
        </form>
        {(error || workspace.error) && (
          <p className="market-message" role="status">
            {error || workspace.error}
          </p>
        )}
        {tab === 'My Cargo' ? (
          <CargoView c={c} navigate={navigate} rows={buyers} />
        ) : tab === 'Trade Routes' ? (
          <section className="market-panel market-routes">
            <header>
              <h3>Trade Routes</h3>
              <label>
                Sort
                <select value={routeSort} onChange={(e) => setRouteSort(e.target.value)}>
                  <option value="profit">Highest gross margin</option>
                  <option value="unit">Margin per tonne</option>
                  <option value="distance">Shortest straight-line distance</option>
                  <option value="jumps">Fewest jumps (lower bound)</option>
                  <option value="age">Freshest observations</option>
                </select>
              </label>
            </header>
            <div className="market-table-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      'Buy → Sell',
                      'Commodity',
                      'Buy Cr/t',
                      'Sell Cr/t',
                      'Supply / Demand',
                      'Tonnes',
                      'Gross margin',
                      'Straight-line LY',
                      'Jump lower bound',
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedRoutes.map((r) => (
                    <tr
                      key={r.id}
                      tabIndex={0}
                      className={route?.id === r.id ? 'selected' : ''}
                      onClick={() => setRoute(r)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setRoute(r);
                      }}
                    >
                      <td>
                        {r.buy.station} → {r.sell.station}
                        <small>
                          {r.buy.system} → {r.sell.system}
                        </small>
                      </td>
                      <td>{r.buy.commodity}</td>
                      <td>{n(r.buy.buy)}</td>
                      <td>{n(r.sell.sell)}</td>
                      <td>
                        {n(r.buy.supply)} / {n(r.sell.demand)}
                      </td>
                      <td>{r.tonnes}</td>
                      <td className="green">{n(r.grossMargin)}</td>
                      <td>{n(r.distance)}</td>
                      <td>{n(r.estimatedJumps)}</td>
                    </tr>
                  ))}
                  {!routes.length && (
                    <tr>
                      <td colSpan={9} className="market-empty">
                        Search reported sources and buyers to calculate constrained estimates.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <details>
              <summary>Saved routes ({workspace.value.routes.length})</summary>
              {workspace.value.routes.map((r) => (
                <div className="market-saved-route" key={r.id}>
                  <button onClick={() => setRoute(r)}>
                    {r.buy.commodity}: {r.buy.system} → {r.sell.system} · {n(r.grossMargin)} Cr
                    (recorded estimate)
                  </button>
                  <button
                    onClick={() =>
                      workspace.save({
                        routes: workspace.value.routes.filter((v) => v.id !== r.id),
                      })
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
            </details>
          </section>
        ) : (
          <MarketResults
            rows={rows}
            side={query.side}
            sort={sort}
            setSort={setSort}
            selected={selected?.id}
            onSelect={setSelected}
            busy={busy}
            message={`${rows.length} qualifying reports for ${query.commodity} within ${query.radius} LY (${query.side === 'buy' ? 'buying' : 'selling'})`}
            providerPage={query.page}
            loadPage={(page) => void run({ ...query, page })}
            hasMore={report?.data.hasMore ?? false}
          />
        )}
        <details className="market-provider-options">
          <summary>
            Market source, consent & offline settings ·{' '}
            {demo ? 'Simulated quotes' : (report?.provider ?? 'No external report')}
            {report?.classification === 'CACHED' ? ' · Cached' : ''}
          </summary>
          <div className="market-provider-strip">
            <label>
              Provider
              <select
                aria-label="Market provider"
                value={query.provider}
                onChange={(e) => {
                  const provider = e.target.value;
                  if (isOneOf(keysOf(providerLabels), provider)) setQuery({ ...query, provider });
                }}
              >
                {keysOf(providerLabels).map((provider) => (
                  <option key={provider} value={provider}>
                    {providerLabels[provider]}
                  </option>
                ))}
              </select>
            </label>
            <small>
              {demo
                ? 'SIMULATED MARKET DATA'
                : `Spansh ${spanshEnabled ? 'enabled' : 'off'} · EDData ${eddata ? 'enabled' : 'off'}`}
            </small>
            <label>
              <input
                type="checkbox"
                checked={eddata}
                disabled={eddataConsent.loading}
                onChange={(e) => {
                  eddataConsent
                    .set(e.target.checked)
                    .catch((failure) => setError(`Could not save EDData consent: ${failure}`));
                }}
              />
              Allow EDData queries (system and filters)
            </label>
            <button disabled={busy} onClick={() => void run(query, true)}>
              <RefreshCw size={12} />
              Refresh
            </button>
            <button
              onClick={() => {
                const alert = {
                  id: crypto.randomUUID(),
                  name: `${query.commodity} ${query.side}`,
                  query,
                  price: 0,
                  volume: quantity,
                  enabled: false,
                  interval: 15,
                };
                workspace.save({ alerts: [...workspace.value.alerts, alert].slice(0, 30) });
                setError(
                  'Saved search in Market Alerts. Set a price threshold and enable checks there.',
                );
              }}
            >
              <Bell size={12} />
              Save search alert
            </button>
          </div>
          {report && (
            <p className="market-source" title={`${report.source_id} · ${report.warning}`}>
              {report.provider} ·{' '}
              {report.classification === 'CACHED' ? 'Cached reports' : 'Retrieved reports'} ·
              Retrieved {new Date(report.retrieved_at).toLocaleString()} · {report.warning}
            </p>
          )}
        </details>
      </section>
      <div className="market-lower-grid">
        <DockedMarket c={c} demo={demo} navigate={navigate} />
        <MiningBuyers
          rows={buyers}
          commodity={query.commodity}
          quantity={quantity}
          onQuantity={setQuantity}
          onCommodity={(commodity) => setQuery({ ...query, commodity })}
          navigate={navigate}
          add={addBuyer}
          selected={selected?.commodity === query.commodity ? selected : undefined}
          onSelect={setSelected}
        />
        <div className="market-right-column">
          <TradeRouteCard
            route={currentRoute}
            save={saveRoute}
            details={() =>
              setDetails(currentRoute ? [currentRoute.buy, currentRoute.sell] : undefined)
            }
          />
          <MarketAssistant
            c={c}
            demo={demo}
            query={query}
            run={run}
            rows={rows}
            navigate={navigate}
            aiReady={aiReady}
            model={model}
            inspect={(row) => setDetails([row])}
          />
        </div>
      </div>
      {details && (
        <div
          className="market-dialog-backdrop"
          onClick={() => setDetails(undefined)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setDetails(undefined);
            }
            if (e.key === 'Tab') {
              e.preventDefault();
              document.querySelector<HTMLButtonElement>('.market-dialog-backdrop button')?.focus();
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Market details"
            className="market-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <header>
              <h3>Market details</h3>
              <button onClick={() => setDetails(undefined)} autoFocus>
                Close
              </button>
            </header>
            {details.map((r) => (
              <p key={r.id}>
                {r.station}, {r.system}
                <br />
                {r.source} · Observed {r.observedAt ?? 'Unknown'}
                <br />
                Buy {n(r.buy)} Cr/t · Sell {n(r.sell)} Cr/t · Supply {n(r.supply)} t · Demand{' '}
                {n(r.demand)} t<br />
                Permits{' '}
                {r.permit == null ? 'Unknown' : r.permit ? 'Required' : 'Not reported required'} ·
                Access requires in-game verification.
              </p>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
