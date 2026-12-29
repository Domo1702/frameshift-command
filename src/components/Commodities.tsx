import { useTranslation } from 'react-i18next';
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
  reconcileMarkets,
  tradingShip,
  eligible,
  observationAge,
  type MarketQuery,
  type MarketReport,
  type MarketRow,
  type MarketSort,
  type TradeRoute,
  type TradingTab,
} from '../lib/markets';
import { useMarkets, useMarketWorkspace } from '../lib/market-workspace';
import { shipReadings } from '../lib/ship-readings';
import { formatNumber as n, formatTime } from '../lib/utils';
import { useDisplayFormat } from '../localization/use-display-format';
import { MarketResults } from './MarketResults';
import { useMarketText } from '../lib/use-market-text';
import {
  CargoView,
  DockedMarket,
  MarketAssistant,
  MiningBuyers,
  TradeRouteCard,
} from './MarketPanels';
import { tabId, useRoutedTab } from '../lib/routed-tab';
import { useConsent } from '../lib/consent';
import { localizedErrorText } from '../lib/localized-text';

import { useMarketRoutes } from '../lib/use-market-routes';
import {
  collectMarkets,
  marketRows,
  budgets,
  type Depth,
  type SearchResult,
} from '../lib/market-search';
import { MarketIntelligence } from './MarketIntelligence';
import { MarketProgress } from './MarketProgress';
const commodityKinds = ['All', 'Rare', 'Standard'] as const;
/** The market sources; the two providers are named as they are, the other two choices from the catalogue. */
const providerLabels = {
  combined: 'search.combined',
  auto: 'commodities.option.automaticFallback',
  Spansh: undefined,
  EDData: undefined,
  local: 'commodities.option.localJournalOnly',
} as const satisfies Record<MarketQuery['provider'], string | undefined>;
const routeColumns = [
  'commodities.route.buySell',
  'commodities.route.commodity',
  'commodities.route.buyPrice',
  'commodities.route.sellPrice',
  'commodities.route.supplyDemand',
  'commodities.route.tonnes',
  'commodities.route.grossMargin',
  'commodities.route.straightLine',
  'commodities.route.jumpLowerBound',
] as const;
const tradingTabs = [
  'Buy',
  'Sell',
  'Trade Routes',
  'My Cargo',
] as const satisfies readonly TradingTab[];
/** The tab buttons' names; the tabs themselves stay English, as Elite Intel opens them by id. */
const tradingTabLabels = {
  Buy: 'commodities.tab.buy',
  Sell: 'commodities.tab.sell',
  'Trade Routes': 'commodities.tab.tradeRoutes',
  'My Cargo': 'commodities.tab.myCargo',
} as const satisfies Record<(typeof tradingTabs)[number], string>;

export const defaultMarketQuery = (system = ''): MarketQuery => ({
  system,
  commodity: 'Platinum',
  side: 'buy',
  radius: 100,
  large_pad: true,
  planetary: false,
  max_age: 6,
  min_volume: 1,
  page: 0,
  provider: 'auto',
});
/** The screen's own note on a market report: the backend's `warning` is English and stays in the report. */
const reportNoteKey = (report: MarketReport) =>
  report.classification === 'LOCAL_ONLY'
    ? 'commodities.reportNote.local'
    : report.classification === 'SIMULATED'
      ? 'commodities.reportNote.simulated'
      : 'commodities.reportNote.community';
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
  const { t: l10n, i18n } = useTranslation(['trade', 'common']);
  const format = useDisplayFormat();
  const text = useMarketText();
  const workspace = useMarketWorkspace(c, demo),
    request = useMarkets((s) => s.request);
  const [target, setTarget] = useState<{
    scope: string;
    commodity: string;
    id: string;
    station: string;
  }>();
  const [tab, setTab] = useState<TradingTab>('Buy'),
    [commodityKind, setCommodityKind] = useState<(typeof commodityKinds)[number]>('All'),
    [query, setQuery] = useState(() => defaultMarketQuery(c?.system?.StarSystem ?? '')),
    [quantity, setQuantity] = useState(120),
    [sort, setSort] = useState<MarketSort>('price'),
    [depth, setDepth] = useState<Depth>('balanced'),
    [results, setResults] = useState<Partial<Record<MarketQuery['side'], SearchResult>>>({}),
    [cargo, setCargo] = useState<Record<string, SearchResult>>({}),
    [cancelled, setCancelled] = useState(false),
    [unavailable, setUnavailable] = useState<string[]>([]),
    [current, setCurrent] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [selection, setSelected] = useState<MarketRow>(),
    [, setClock] = useState(Date.now),
    [pending, setPending] = useState(false),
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
    setTarget(undefined);
    setResults({});
    setCargo({});
    setSelected(undefined);
    setDepth('balanced');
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
    if (isOneOf(keysOf(budgets), workspace.value.depth)) setDepth(workspace.value.depth);
    if (workspace.value.query) {
      const saved = workspace.value.query;
      setQuery({
        ...saved,
        provider: isOneOf(keysOf(providerLabels), saved.provider) ? saved.provider : 'local',
        page: 0,
      });
    }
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
    const cargo = cargoRows(c).find((r) => r.name === request.commodity && !r.mission && !r.stolen);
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
    if (t !== tab) setTarget(undefined);
    setTab(t);
    setQuery((q) => ({ ...q, side: t === 'Buy' ? 'buy' : 'sell', page: 0 }));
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
  const saveWorkspace = useEffectEvent(() =>
    workspace.save({ query, quantity, commodityKind, depth }),
  );
  useEffect(() => {
    if (workspace.ready && loadedScope === scope) saveWorkspace();
  }, [query, quantity, commodityKind, depth, workspace.ready, loadedScope, scope]);
  const shipContext = tradingShip(c),
    capacity = shipContext.available;
  // Do not substitute maximum journal range for a known unboosted fitted range.
  const readings = shipReadings(c),
    range = readings.rangeBasis === 'Last journal maximum jump range' ? null : readings.range;
  const report = results[query.side]?.report;
  const context = JSON.stringify([
    depth,
    scope,
    c?.system?.StarSystem,
    spanshEnabled,
    eddata,
    { ...query, page: 0, side: null },
  ]);
  const cargoContext = JSON.stringify([
    scope,
    demo,
    spanshEnabled,
    eddata,
    depth,
    c?.system?.StarSystem,
    c?.current_ship,
    c?.cargo?.Inventory,
    { ...query, commodity: null, side: null, page: 0 },
  ]);
  const [cargoKey, setCargoKey] = useState(cargoContext);
  if (cargoKey !== cargoContext) {
    setCargoKey(cargoContext);
    setCargo({});
  }
  const lifecycle = JSON.stringify([context, tab, query.side, cargoContext]);
  const [shown, setShown] = useState({ context, lifecycle });
  const held = cargoRows(c)
    .filter((r) => r.name === query.commodity && !r.mission && !r.stolen)
    .reduce((sum, r) => sum + r.quantity, 0);
  const loadKey = JSON.stringify([scope, query.commodity, held, tab]);
  const [lastLoad, setLastLoad] = useState('');
  if (lastLoad !== loadKey) {
    setLastLoad(loadKey);
    if (tab === 'Sell' && held > 0) setQuantity(held);
  }
  if (shown.lifecycle !== lifecycle) {
    setShown({ context, lifecycle });
    setSelected(undefined);
    setDetails(undefined);
    setBusy(false);
    setError('');
    if (shown.context !== context) {
      if (report || busy) setError(l10n('commodities.message.searchAgain'));
      setResults({});
      setRoute(undefined);
    }
    setCancelled(false);
    setCurrent('');
    setUnavailable([]);
  }
  useLayoutEffect(() => {
    generation.current++;
  }, [lifecycle]);
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const own = localMarket(c, demo);
  function merged(r: MarketReport | undefined, q: MarketQuery) {
    return filterMarkets(
      reconcileMarkets(marketRows(r, q, own)),
      q,
      q.side === 'buy' && sort === 'revenue' ? 'price' : sort,
      quantity,
    ).filter((row) => eligible(row, shipContext.pad));
  }
  const buyers = merged(results.sell?.report, { ...query, side: 'sell' }),
    sources = merged(results.buy?.report, { ...query, side: 'buy' });
  const rows = query.side === 'sell' ? buyers : sources;
  const selected =
    rows.find((r) => r.id === selection?.id) ?? buyers.find((r) => r.id === selection?.id);
  const qualifies = (r: MarketRow) => eligible(r, shipContext.pad);
  const position = c?.system?.StarPos;
  const destination =
    target?.scope === scope && target.commodity === query.commodity ? target.id : undefined;
  const routes = useMarketRoutes(
    sources.filter(qualifies).map((r) => {
      if (query.system === c?.system?.StarSystem) return r;
      const coords = r.coordinates;
      return {
        ...r,
        distance:
          position?.length === 3 &&
          coords?.length === 3 &&
          coords.every((v): v is number => typeof v === 'number' && Number.isFinite(v))
            ? Math.hypot(...coords.map((v, i) => v - position[i]))
            : null,
      };
    }),
    buyers.filter((r) => qualifies(r) && (!destination || r.id === destination)),
    quantity,
    Math.min(budget, c?.credits ?? 0),
    capacity,
    range,
    minimum,
    routeSort,
    route?.id,
  );
  const currentRoute =
    routes.find((r) => r.id === route?.id) ??
    (destination ? routes.find((r) => r.sell.id === destination) : routes[0]);
  function options(token: number) {
    return {
      scope,
      demo,
      spansh: spanshEnabled,
      eddata,
      depth,
      pad: shipContext.pad,
      local: own,
      active: () => token === generation.current && scopeRef.current === scope,
    };
  }
  async function run(q = query, refresh = false, items?: string[], retry = false) {
    const token = ++generation.current,
      plan = options(token);
    setBusy(true);
    setUnavailable([]);
    setCancelled(false);
    setError('');
    setSelected(undefined);
    const searches: MarketQuery[] = items
      ? items.map((commodity) => ({ ...q, commodity, side: 'sell' }))
      : tab === 'Trade Routes'
        ? [
            { ...q, side: 'buy' },
            { ...q, side: 'sell' },
          ]
        : [q];
    if (!items && !retry)
      setResults((old) => (searches.length === 2 ? {} : { ...old, [q.side]: undefined }));
    for (const search of searches) {
      if (!plan.active()) return;
      setCurrent(search.commodity);
      const publish = (value: SearchResult) => {
        if (!plan.active()) return;
        if (items) setCargo((old) => ({ ...old, [search.commodity]: value }));
        else setResults((old) => ({ ...old, [search.side]: value }));
      };
      try {
        const previous = items ? cargo[search.commodity] : results[search.side];
        if (retry && previous && !previous.failures.length) continue;
        const result = await collectMarkets(search, {
          ...plan,
          refresh,
          retry: retry ? previous : undefined,
          progress: publish,
        });
        if (result) publish(result);
      } catch (e) {
        if (plan.active()) {
          setUnavailable((previous) => [...previous, search.commodity]);
          setError(search.commodity + ' · ' + localizedErrorText(i18n, e));
        }
      }
    }
    if (plan.active()) setBusy(false);
  }
  function valueCargo(refresh: boolean, name?: string, retry = false) {
    const names = [
      ...new Set(
        cargoRows(c)
          .filter(
            (r) => !r.stolen && !r.mission && findCommodity(r.name) && (!name || name === r.name),
          )
          .map((r) => r.name),
      ),
    ];
    if (!name && !retry) setCargo({});
    void run(query, refresh, names, retry);
  }
  const startPending = useEffectEvent(() => {
    setPending(false);
    void run();
  });
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => startPending(), 0);
    return () => clearTimeout(timer);
  }, [pending, lifecycle]);
  function navigate(next: TradingTab, commodity?: string) {
    setTarget(undefined);
    setTab(next);
    setQuery((q) => ({
      ...q,
      side: next === 'Buy' ? 'buy' : 'sell',
      commodity: commodity ?? q.commodity,
      page: 0,
    }));
    const stock = cargoRows(c).find((r) => r.name === commodity && !r.mission && !r.stolen);
    if (stock) setQuantity(stock.quantity);
    if (next === 'Sell' || next === 'Buy') setPending(true);
  }
  function findRoutes() {
    if (capacity == null) {
      setError(l10n('commodities.message.cargoSpaceUnknown'));
      return;
    }
    void run();
  }
  function saveRoute() {
    if (!currentRoute) return;
    workspace.save({
      routes: [
        currentRoute,
        ...workspace.value.routes.filter((r) => r.id !== currentRoute.id),
      ].slice(0, 20),
    });
    setError(l10n('commodities.message.routeSaved'));
  }
  function addBuyer() {
    if (!selected) return;
    if (!qualifies(selected)) {
      setError(l10n('commodities.message.buyerPadUnverified', { pad: shipContext.pad }));
      return;
    }
    const candidate = routes.find((r) => r.sell.id === selected.id);
    if (!sources.length) {
      setError(l10n('commodities.message.findSourceFirst'));
      setTab('Trade Routes');
      return;
    }
    if (candidate) setRoute(candidate);
    else setError(l10n('commodities.message.noTradeFits'));
  }
  const sortedRoutes = routes;
  const cargoRowsByName = Object.fromEntries(
    Object.entries(cargo).map(([commodity, result]) => [
      commodity,
      merged(result.report, { ...query, commodity, side: 'sell' }),
    ]),
  );
  return (
    <div className="commodities-page">
      <section className="market-panel market-search-shell">
        <div className="market-hero">
          <div>
            <Box size={30} />
            <div>
              <h1>{l10n('commodities.heading.commodityMarketSearch')}</h1>
              <p>{l10n('commodities.text.findBestPrices')}</p>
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
                  {l10n(tradingTabLabels[t])}
                </button>
              );
            })}
          </div>
        </div>
        <form
          className="market-toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            void (tab === 'Trade Routes'
              ? findRoutes()
              : tab === 'My Cargo'
                ? valueCargo(false)
                : run());
          }}
        >
          <label>
            {l10n('commodities.text.goodsType')}
            <select
              aria-label={l10n('commodities.accessible.commodityType')}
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
                  {kind === 'All'
                    ? l10n('commodities.option.allCommodities')
                    : kind === 'Rare'
                      ? l10n('commodities.option.rareCommodities')
                      : l10n('commodities.option.standardCommodities')}
                </option>
              ))}
            </select>
          </label>
          <label className="market-commodity-field">
            <span>{l10n('commodities.text.commodity')}</span>
            <input
              list="commodity-catalog"
              aria-label={l10n('commodities.accessible.searchCommodities')}
              value={query.commodity}
              onChange={(e) => {
                const value = e.target.value;
                setQuery({ ...query, commodity: value });
                const item = findCommodity(value);
                if (item && commodityKind === 'Rare' && !item.rare) setCommodityKind('All');
                if (item?.rare && commodityKind === 'Standard') setCommodityKind('Rare');
              }}
              placeholder={l10n('commodities.placeholder.searchCommodities')}
            />
            <datalist id="commodity-catalog">
              {commodities
                .filter(
                  (c) => commodityKind === 'All' || (commodityKind === 'Rare' ? c.rare : !c.rare),
                )
                .map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.rare ? l10n('commodities.option.rare') : ''}
                    {text.category(c.category)}
                  </option>
                ))}
            </datalist>
          </label>
          {(commodityKind === 'Rare' || findCommodity(query.commodity)?.rare) && (
            <p className="market-rare-note" role="note">
              {l10n('commodities.message.rareGoodsLimited', { length: rareCommodities.length })}
            </p>
          )}
          <label>
            {l10n('commodities.text.referenceSystem')}
            <div className="market-reference">
              <input
                aria-label={l10n('commodities.accessible.referenceSystem')}
                value={query.system}
                onChange={(e) => {
                  manualSystem.current = true;
                  setQuery({ ...query, system: e.target.value });
                }}
              />
              <button
                type="button"
                aria-label={l10n('commodities.accessible.useLiveSystem')}
                title={l10n('commodities.title.useCurrentJournal')}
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
            {l10n('commodities.text.searchRadius')}
            <select
              aria-label={l10n('commodities.accessible.marketSearchRadius')}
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
            {l10n('commodities.text.largePadsOnly')}
          </label>
          <label className="market-toggle">
            <input
              type="checkbox"
              checked={query.planetary}
              onChange={(e) => setQuery({ ...query, planetary: e.target.checked })}
            />
            <span />
            {l10n('commodities.text.planetaryPorts')}
          </label>
          <label>
            {l10n('commodities.text.maxMarketAge')}
            <select
              aria-label={l10n('commodities.accessible.maxMarketAge')}
              value={query.max_age}
              onChange={(e) => setQuery({ ...query, max_age: Number(e.target.value) })}
            >
              {[1, 6, 24, 72, 168, 720].map((n) => (
                <option key={n} value={n}>
                  {l10n('commodities.message.hours', { n })}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l10n('commodities.text.cargoAmount')}
            <input
              aria-label={l10n('commodities.accessible.marketCargoAmount')}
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
            {busy
              ? l10n('commodities.action.searching')
              : tab === 'Trade Routes'
                ? l10n('commodities.action.searchRoutes')
                : tab === 'My Cargo'
                  ? l10n('search.value')
                  : l10n('commodities.action.searchMarkets')}
          </button>
          {query.side === 'sell' && (
            <label className="market-extra-filter">
              {l10n('commodities.text.minimumDemand')}
              <input
                type="number"
                aria-label={l10n('commodities.accessible.minimumDemand')}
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
                {l10n('commodities.text.buyingBudgetCr')}
                <input
                  aria-label={l10n('commodities.accessible.buyingBudget')}
                  type="number"
                  min={0}
                  max={1000000000000}
                  value={budget}
                  onChange={(e) => setBudget(Math.max(0, Number(e.target.value)))}
                />
              </label>
              <label>
                {l10n('commodities.text.minimumGrossMargin')}
                <input
                  aria-label={l10n('commodities.accessible.minimumGrossMargin')}
                  type="number"
                  min={0}
                  value={minimum}
                  onChange={(e) => setMinimum(Math.max(0, Number(e.target.value)))}
                />
              </label>
              <small>
                {l10n('commodities.message.availableCargo', {
                  capacity: n(capacity),
                  pad: shipContext.pad,
                })}
              </small>
            </>
          )}
        </form>
        <MarketProgress
          unavailable={unavailable}
          retry={() =>
            tab === 'My Cargo'
              ? valueCargo(true, undefined, true)
              : void run(query, true, undefined, true)
          }
          cargoLoads={Object.fromEntries(
            cargoRows(c)
              .filter((r) => !r.stolen && !r.mission)
              .map((r) => [r.name, r.quantity]),
          )}
          cargo={tab === 'My Cargo'}
          {...{ query, depth, setDepth, busy, current, cancelled, sort, setSort, quantity }}
          pad={shipContext.pad}
          local={own}
          reports={
            tab === 'My Cargo'
              ? Object.values(cargo)
              : tab === 'Trade Routes'
                ? Object.values(results).filter((r): r is SearchResult => !!r)
                : results[query.side]
                  ? [results[query.side]].filter((r): r is SearchResult => !!r)
                  : []
          }
          cancel={() => {
            generation.current++;
            setBusy(false);
            setCancelled(true);
          }}
          refresh={() => (tab === 'My Cargo' ? valueCargo(true) : void run(query, true))}
          expand={() => setQuery({ ...query, max_age: 24 })}
        />
        {(tab === 'Buy' || tab === 'Sell') && (
          <MarketIntelligence
            {...{ scope, query, quantity, rows, selected }}
            raw={marketRows(report, query, own)}
            partial={!!results[query.side]?.partial || busy}
            pad={shipContext.pad}
            reference={
              report?.data.reference ??
              (query.system === c?.system?.StarSystem && position?.length === 3
                ? { x: position[0], y: position[1], z: position[2] }
                : undefined)
            }
          />
        )}
        {(error || workspace.error) && (
          <p className="market-message" role="status">
            {error || workspace.error}
          </p>
        )}
        {tab === 'My Cargo' ? (
          <CargoView
            c={c}
            stale={
              new Set(
                Object.keys(cargo).filter((name) =>
                  cargo[name].report.data.results.some(
                    (r) => (observationAge(r.observedAt) ?? 0) > query.max_age * 3600000,
                  ),
                ),
              )
            }
            values={cargoRowsByName}
            busy={busy}
            value={(name) => valueCargo(false, name)}
            open={(name) => {
              selectTab('Sell');
              setQuery((q) => ({ ...q, commodity: name }));
            }}
            plan={(name, buyer) => {
              setTab('Trade Routes');
              setQuery((q) => ({ ...q, commodity: name, side: 'sell' }));
              setTarget({ scope, commodity: name, id: buyer.id, station: buyer.station });
              setRoute(undefined);
              setQuantity(
                cargoRows(c).find((r) => r.name === name && !r.mission && !r.stolen)?.quantity ?? 1,
              );
              setPending(true);
            }}
          />
        ) : tab === 'Trade Routes' ? (
          <section className="market-panel market-routes">
            <header>
              <h3>
                {l10n('commodities.heading.tradeRoutes')} · {l10n('search.limit')}
              </h3>
              <label>
                {l10n('commodities.text.sort')}
                <select value={routeSort} onChange={(e) => setRouteSort(e.target.value)}>
                  <option value="profit">{l10n('commodities.option.highestGrossMargin')}</option>
                  <option value="roi">{l10n('search.roi')}</option>
                  <option value="total">{l10n('search.journey')}</option>
                  <option value="unit">{l10n('commodities.option.marginPerTonne')}</option>
                  <option value="distance">
                    {l10n('commodities.option.shortestStraightLine')}
                  </option>
                  <option value="jumps">{l10n('commodities.option.fewestJumpsLower')}</option>
                  <option value="age">{l10n('commodities.option.freshestObservations')}</option>
                </select>
              </label>
            </header>
            {destination && (
              <button onClick={() => setTarget(undefined)}>
                {l10n('search.target')} · {target?.station} ×
              </button>
            )}
            <div className="market-table-scroll">
              <table>
                <thead>
                  <tr>
                    {routeColumns.map((h) => (
                      <th key={h}>{l10n(h)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedRoutes.map((r) => (
                    <tr
                      key={r.id}
                      tabIndex={0}
                      className={currentRoute?.id === r.id ? 'selected' : ''}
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
                      <td>
                        {n(r.distance)}
                        <small>
                          Σ {n(r.totalDistance)} · {l10n('search.roi')} {n(r.roi)}%
                        </small>
                      </td>
                      <td>{n(r.estimatedJumps)}</td>
                    </tr>
                  ))}
                  {!routes.length && (
                    <tr>
                      <td colSpan={9} className="market-empty">
                        {l10n('commodities.text.searchReportedSources')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <details>
              <summary>
                {l10n('commodities.message.savedRoutes', { length: workspace.value.routes.length })}
              </summary>
              {workspace.value.routes.map((r) => (
                <div className="market-saved-route" key={r.id}>
                  <button
                    disabled={!routes.some((pair) => pair.id === r.id)}
                    onClick={() => setRoute(r)}
                  >
                    {l10n('commodities.message.historical')} ·{' '}
                    {l10n('commodities.message.crRecordedEstimate', {
                      commodity: r.buy.commodity,
                      system: r.buy.system,
                      system3: r.sell.system,
                      value4: n(r.grossMargin),
                    })}
                  </button>
                  <button
                    onClick={() =>
                      workspace.save({
                        routes: workspace.value.routes.filter((v) => v.id !== r.id),
                      })
                    }
                  >
                    {l10n('common:actions.remove')}
                  </button>
                </div>
              ))}
            </details>
          </section>
        ) : (
          <MarketResults
            key={lifecycle + sort}
            rows={rows}
            side={query.side}
            sort={sort}
            setSort={setSort}
            selected={selected?.id}
            onSelect={setSelected}
            message={l10n(
              query.side === 'buy' ? 'commodities.results.buying' : 'commodities.results.selling',
              {
                count: rows.length,
                commodity: query.commodity,
                radius: query.radius,
              },
            )}
            busy={busy}
            providerPages={results[query.side]?.pages.length ?? 0}
            hasMore={!!report?.data.hasMore}
          />
        )}
        <details className="market-provider-options">
          <summary>
            {l10n('commodities.text.marketSourceConsent')}{' '}
            {demo
              ? l10n('commodities.text.simulatedQuotes')
              : (report?.provider ?? l10n('commodities.text.noExternalReport'))}
            {report?.classification === 'CACHED' ? l10n('commodities.text.cached') : ''}
          </summary>
          <div className="market-provider-strip">
            <label>
              {l10n('commodities.text.provider')}
              <select
                aria-label={l10n('commodities.accessible.marketProvider')}
                value={query.provider}
                onChange={(e) => {
                  const provider = e.target.value;
                  if (isOneOf(keysOf(providerLabels), provider)) setQuery({ ...query, provider });
                }}
              >
                {keysOf(providerLabels).map((provider) => (
                  <option
                    key={provider}
                    value={provider}
                    disabled={provider === 'combined' && !(eddata && spanshEnabled)}
                  >
                    {providerLabels[provider] ? l10n(providerLabels[provider]) : provider}
                  </option>
                ))}
              </select>
            </label>
            <small>
              {demo
                ? l10n('commodities.text.simulatedMarketData')
                : l10n('commodities.text.spanshEddata', {
                    value: l10n(spanshEnabled ? 'common:status.enabled' : 'common:status.disabled'),
                    value2: l10n(eddata ? 'common:status.enabled' : 'common:status.disabled'),
                  })}
            </small>
            <label>
              <input
                type="checkbox"
                checked={eddata}
                disabled={eddataConsent.loading}
                onChange={(e) => {
                  eddataConsent.set(e.target.checked).catch((failure) =>
                    setError(
                      l10n('commodities.message.eddataConsentFailed', {
                        reason: localizedErrorText(i18n, failure),
                      }),
                    ),
                  );
                }}
              />
              {l10n('commodities.text.allowEddataQueries')}
            </label>
            <button
              disabled={busy}
              onClick={() => (tab === 'My Cargo' ? valueCargo(true) : void run(query, true))}
            >
              <RefreshCw size={12} />
              {l10n('common:actions.refresh')}
            </button>
            <button
              disabled={query.provider === 'combined'}
              onClick={() => {
                const alert = {
                  id: crypto.randomUUID(),
                  name: `${query.commodity} · ${l10n(query.side === 'buy' ? 'commodities.tab.buy' : 'commodities.tab.sell')}`,
                  query,
                  price: 0,
                  volume: quantity,
                  enabled: false,
                  interval: 15,
                };
                workspace.save({ alerts: [...workspace.value.alerts, alert].slice(0, 30) });
                setError(l10n('commodities.message.searchSaved'));
              }}
            >
              <Bell size={12} />
              {l10n('commodities.action.saveSearchAlert')}
            </button>
          </div>
          {report && (
            <p className="market-source" title={l10n(reportNoteKey(report))}>
              {l10n('commodities.message.reportSource', {
                provider: report.provider,
                kind:
                  report.classification === 'CACHED'
                    ? l10n('commodities.text.cachedReports')
                    : l10n('commodities.text.retrievedReports'),
                time: format.timestamp(report.retrieved_at),
                note: l10n(reportNoteKey(report)),
              })}
            </p>
          )}
        </details>
      </section>
      <div className="market-lower-grid">
        <DockedMarket c={c} demo={demo} navigate={navigate} />
        <MiningBuyers
          pad={shipContext.pad}
          rows={buyers}
          commodity={query.commodity}
          quantity={quantity}
          onQuantity={setQuantity}
          onCommodity={(commodity) => setQuery({ ...query, commodity })}
          navigate={navigate}
          add={addBuyer}
          selected={buyers.find((r) => r.id === selected?.id)}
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
            key={JSON.stringify([lifecycle, c?.current_ship, shipContext.pad, own[0]?.observedAt])}
            c={c}
            demo={demo}
            query={query}
            run={async (q) =>
              merged((await collectMarkets(q, options(generation.current)))?.report, q).filter(
                qualifies,
              )
            }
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
            aria-label={l10n('commodities.accessible.marketDetails')}
            className="market-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <header>
              <h3>{l10n('commodities.heading.marketDetails')}</h3>
              <button onClick={() => setDetails(undefined)} autoFocus>
                {l10n('common:actions.close')}
              </button>
            </header>
            {details.map((r) => (
              <p key={r.id}>
                {r.station}, {r.system}
                <br />
                {l10n('commodities.message.detailSource', {
                  source: text.source(r.source),
                  time: r.observedAt ? formatTime(r.observedAt) : l10n('common:status.unknown'),
                })}
                <br />
                {l10n('commodities.message.detailPrices', {
                  buy: n(r.buy),
                  sell: n(r.sell),
                  supply: n(r.supply),
                  demand: n(r.demand),
                })}
                <br />
                {l10n('commodities.message.detailPermits', {
                  permit:
                    r.permit == null
                      ? l10n('common:status.unknown')
                      : r.permit
                        ? l10n('commodities.text.required')
                        : l10n('commodities.text.notReportedRequired'),
                })}
              </p>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
