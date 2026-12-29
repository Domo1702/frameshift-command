import { keysOf } from '../lib/closed-sets';
import { useTranslation } from 'react-i18next';
import type { i18n } from 'i18next';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
import { searchGameTerms, findGameTerm } from '../localization/terminology/resolve';
import { termSearchText } from '../localization/terminology/identity';
import type { AiModel } from '../lib/generated/AiModel';
import { askAssistant } from '../lib/assistant';
import { useEffect, useRef, useState } from 'react';
import { Orbit, Pickaxe, Send, Route, Sparkles, ExternalLink } from 'lucide-react';
import type { Commander } from '../lib/types';
import type { MarketQuery, MarketRow, TradeRoute, TradingTab } from '../lib/markets';
import {
  ageLabel,
  observationAge,
  buyerOptions,
  cargoRows,
  cargoValuations,
  commodities,
  findCommodity,
  localMarket,
  marketImage,
  tradingShip,
} from '../lib/markets';
import { currentStation } from '../lib/station-location';
import { stationBackground } from '../lib/console-artwork';
import { formatNumber as n } from '../lib/utils';
import { stationServiceName, stationServices, stationServiceText } from '../lib/station-services';
import { localizedErrorText, localizedText } from '../lib/localized-text';
import { spelledOut } from '../localization/game-text';
import { shipName } from '../lib/catalog';
import { useApp } from '../lib/store';
import { CopyButton, CommodityIcon } from './MarketResults';
import { useMarketText } from '../lib/use-market-text';

type Navigate = (tab: TradingTab, commodity?: string) => void;
/**
 * Up to five of the station's services by name: its main services, or, at a station with none of them, the others
 * the journal lists, so the cell is not empty.
 */
function serviceSummary(engine: i18n, station: Parameters<typeof stationServices>[0]) {
  const services = stationServices(station);
  const primary = services.primary.filter((service) => service.available);
  const names = primary.length
    ? primary.map((service) => localizedText(engine, { key: service.labelKey }))
    : services.other.map((service) =>
        // An unknown service keeps the words the journal spelled it in.
        stationServiceName(service.id) ? stationServiceText(engine, service.id) : service.label,
      );
  return names.slice(0, 5).join(' | ');
}

export function DockedMarket({
  c,
  demo,
  navigate,
}: {
  c?: Commander;
  demo: boolean;
  navigate: Navigate;
}) {
  const { t: l10n, i18n } = useTranslation(['trade', 'common']);
  const termLocale = useGameTermLocale();
  const text = useMarketText();
  const station = currentStation(c, demo),
    rows = localMarket(c, demo);
  const [filter, setFilter] = useState(''),
    [category, setCategory] = useState('All'),
    [selected, setSelected] = useState('');
  const row = rows.find((r) => r.id === selected) ?? rows[0];
  const matchingCommodities = new Set(
    searchGameTerms('commodity', filter, termLocale).map(({ id }) => id),
  );
  const needle = termSearchText(filter);
  // Another commander or market starts with no commodity selected.
  const marketKey = JSON.stringify([c?.id, station?.MarketID]);
  const [shownMarket, setShownMarket] = useState(marketKey);
  if (shownMarket !== marketKey) {
    setShownMarket(marketKey);
    setSelected('');
  }
  return (
    <section className="market-panel docked-market">
      <header>
        <h3>
          <Orbit size={15} />
          {l10n('dockedMarket.heading.dockedStationCommodities')}
        </h3>
      </header>
      {station ? (
        <>
          <div
            className="market-station-overview"
            style={{
              backgroundImage: `linear-gradient(90deg,#001019e8,#00101955),url(${stationBackground(c, station)})`,
            }}
          >
            <img
              src={stationBackground(c, station)}
              alt={l10n('dockedMarket.alt.stationTypeIllustration')}
            />
            <div>
              <strong>{station.StationName}</strong>
              <small>
                {station.StationType
                  ? gameLabel(
                      termLocale,
                      'stationType',
                      station.StationType,
                      spelledOut(station.StationType),
                    )
                  : l10n('common:status.unknown')}{' '}
                | {station.StarSystem}
              </small>
              <small>
                {l10n('dockedMarket.message.arrival', { value: n(station.DistFromStarLS) })}
              </small>
            </div>
            <dl>
              <div>
                <dt>{l10n('dockedMarket.text.faction')}</dt>
                <dd>{station.StationFaction?.Name ?? l10n('common:status.unknown')}</dd>
              </div>
              <div>
                <dt>{l10n('dockedMarket.text.government')}</dt>
                <dd>
                  {station.StationGovernment
                    ? gameLabel(
                        termLocale,
                        'government',
                        station.StationGovernment,
                        station.StationGovernment_Localised ??
                          spelledOut(station.StationGovernment),
                      )
                    : l10n('common:status.unknown')}
                </dd>
              </div>
              <div>
                <dt>{l10n('dockedMarket.text.services')}</dt>
                <dd>
                  {Array.isArray(station.StationServices)
                    ? serviceSummary(i18n, station)
                    : l10n('common:status.unknown')}
                </dd>
              </div>
            </dl>
          </div>
          <div className="market-local-tabs">
            <button className="active">{l10n('dockedMarket.action.commodities')}</button>
            <button
              onClick={() => {
                useApp.getState().setBuilderTab('Owned ships');
                useApp.getState().setPage('Ships & Builds');
              }}
            >
              {l10n('dockedMarket.action.shipyard')}
            </button>
            <button onClick={() => useApp.getState().setPage('Components')}>
              {l10n('dockedMarket.action.outfitting')}
            </button>
            <button onClick={() => useApp.getState().setPage('Missions')}>
              {l10n('dockedMarket.action.missionBoard')}
            </button>
          </div>
          <small className="market-caveat">
            {l10n('dockedMarket.text.shipyardOutfittingMissions')}
          </small>
          <div className="market-local-filter">
            <input
              aria-label={l10n('dockedMarket.accessible.searchStationCommodities')}
              placeholder={l10n('dockedMarket.placeholder.searchStationCommodities')}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <select
              aria-label={l10n('dockedMarket.accessible.localMarketCategory')}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value={'All'}>{l10n('dockedMarket.option.all')}</option>
              {[...new Set(commodities.map((c) => c.category))].map((c) => (
                <option key={c} value={c}>
                  {text.category(c)}
                </option>
              ))}
            </select>
          </div>
          <div className="market-local-table market-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{l10n('dockedMarket.text.commodity')}</th>
                  <th>{l10n('dockedMarket.text.buyCr')}</th>
                  <th>{l10n('dockedMarket.text.sellCr')}</th>
                  <th>{l10n('dockedMarket.text.supply')}</th>
                  <th>{l10n('dockedMarket.text.demand')}</th>
                </tr>
              </thead>
              <tbody>
                {rows
                  .filter(
                    (r) =>
                      (termSearchText(r.commodity).includes(needle) ||
                        matchingCommodities.has(
                          findGameTerm('commodity', r.commodityId ?? r.commodity)?.id ?? '',
                        )) &&
                      (category === 'All' || findCommodity(r.commodity)?.category === category),
                  )
                  .map((r) => (
                    <tr
                      key={r.id}
                      className={r.id === row?.id ? 'selected' : ''}
                      tabIndex={0}
                      onClick={() => setSelected(r.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setSelected(r.id);
                      }}
                    >
                      <td>
                        <CommodityIcon name={r.commodity} />
                        {gameLabel(
                          termLocale,
                          'commodity',
                          r.commodityId ?? r.commodity,
                          r.commodity,
                        )}
                      </td>
                      <td>{n(r.buy)}</td>
                      <td>{n(r.sell)}</td>
                      <td>{n(r.supply)} t</td>
                      <td>{n(r.demand)} t</td>
                    </tr>
                  ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={5}>{l10n('dockedMarket.text.noMatchingMarket')}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <small className="market-caveat">
            {l10n('dockedMarket.message.localJournal', {
              value: text.age(rows[0]?.observedAt ?? null),
            })}
          </small>
          <div className="market-actions">
            <button
              className="primary"
              disabled={!row}
              onClick={() => navigate('Sell', row?.commodity)}
            >
              <Send size={13} />
              {l10n('dockedMarket.action.findBuyers')}
            </button>
            <button disabled={!row} onClick={() => navigate('Buy', row?.commodity)}>
              {l10n('dockedMarket.action.findCheapestSource')}
            </button>
            <button disabled={!row} onClick={() => navigate('Trade Routes', row?.commodity)}>
              {l10n('dockedMarket.action.searchTradeRoute')}
            </button>
          </div>
        </>
      ) : (
        <p className="market-empty">{l10n('dockedMarket.text.noCurrentDocked')}</p>
      )}
    </section>
  );
}
export function MiningBuyers({
  pad,
  rows,
  commodity,
  quantity,
  onQuantity,
  onCommodity,
  navigate,
  add,
  selected,
  onSelect,
}: {
  rows: MarketRow[];
  commodity: string;
  quantity: number;
  pad: string;
  onQuantity: (n: number) => void;
  onCommodity: (s: string) => void;
  navigate: Navigate;
  add: () => void;
  selected?: MarketRow;
  onSelect: (r: MarketRow) => void;
}) {
  const { t: l10n } = useTranslation(['trade', 'common']);
  const text = useMarketText();
  const options = buyerOptions(rows, commodity, quantity, pad);
  const { best } = options;
  const ranks = {
    pure: options.highestPrice,
    full: options.full,
    revenue: options.highestRevenue,
    distance: options.closest,
    age: options.freshest,
    balanced: options.balanced,
  };
  return (
    <section className="market-panel mining-buyers">
      <header>
        <h3>
          <Pickaxe size={15} />
          {l10n('miningBuyers.heading.miningSellResources')}
        </h3>
      </header>
      <div className="market-mining-intro">
        <div>
          <CommodityIcon name={commodity} />
          <strong>{l10n('miningBuyers.message.bestNearbyBuyers', { commodity })}</strong>
          <small>
            {l10n('miningBuyers.message.qualifyingReportedStations', { length: rows.length })}
          </small>
        </div>
        <label>
          {l10n('miningBuyers.text.cargoAmount')}
          <input
            aria-label={l10n('miningBuyers.accessible.miningCargoAmount')}
            type="number"
            min={1}
            max={1000000}
            value={quantity}
            onChange={(e) => onQuantity(Math.max(1, Math.floor(Number(e.target.value))))}
          />
        </label>
      </div>
      {best && (
        <details className="market-ranks">
          <summary>{l10n('search.details')}</summary>
          {keysOf(ranks).map((k) => {
            const offer = ranks[k];
            return (
              <div key={k}>
                {l10n(`search.${k}`)} ·{' '}
                {offer ? (
                  <button onClick={() => onSelect(offer.row)}>
                    {offer.row.station} · {offer.row.pad} ·{' '}
                    {l10n('tradeRouteCard.message.crT', { value: n(offer.price) })}
                    {' · '} {n(offer.row.demand)} / {n(quantity)} t · {n(offer.revenue)} Cr{' · '}{' '}
                    {text.age(offer.row.observedAt)}
                  </button>
                ) : (
                  l10n('common:status.unknown')
                )}
              </div>
            );
          })}
        </details>
      )}
      <div className="market-income">
        <CommodityIcon name={commodity} />
        <div>
          {best?.partial && (
            <small>
              {best.tonnes} / {quantity} t
            </small>
          )}
          <small>{l10n('miningBuyers.text.estimatedGrossRevenue')}</small>
          <strong>{best ? n(best.revenue) : l10n('common:status.unknown')} Cr</strong>
          <small>
            {best
              ? l10n('miningBuyers.text.crT', { value: n(best.price), station: best.row.station })
              : l10n('miningBuyers.text.searchSellRetrieve')}
          </small>
        </div>
      </div>
      <small className="market-caveat">
        {l10n('miningBuyers.text.revenueDemandLimited')} {l10n('search.bulk')}
      </small>
      <div className="market-table-scroll">
        <table>
          <thead>
            <tr>
              <th>{l10n('miningBuyers.text.stationSystem')}</th>
              <th>{l10n('miningBuyers.text.priceCrT')}</th>
              <th>{l10n('miningBuyers.text.demandT')}</th>
              <th>{l10n('miningBuyers.text.distLy')}</th>
              <th>{l10n('miningBuyers.text.age')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 5).map((r) => (
              <tr
                key={r.id}
                className={selected?.id === r.id ? 'selected' : ''}
                tabIndex={0}
                onClick={() => onSelect(r)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onSelect(r);
                }}
              >
                <td>
                  <strong>{r.station}</strong>
                  <small>{r.system}</small>
                </td>
                <td>{n(r.sell)}</td>
                <td>{n(r.demand)}</td>
                <td>{n(r.distance)}</td>
                <td title={text.source(r.source)}>{text.age(r.observedAt)}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={5} className="market-empty">
                  {l10n('miningBuyers.text.noQualifiedBuyer')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <label className="market-mineral-select">
        {l10n('miningBuyers.text.resource')}
        <select
          aria-label={l10n('miningBuyers.accessible.miningSellResource')}
          value={commodity}
          onChange={(e) => onCommodity(e.target.value)}
        >
          {commodities.map((c) => (
            <option key={c.id}>{c.name}</option>
          ))}
        </select>
      </label>
      <div className="market-actions">
        <button className="primary" onClick={() => navigate('Sell', commodity)}>
          <Send size={13} />
          {l10n('miningBuyers.action.openCommodities')}
        </button>
        <button disabled={!selected} onClick={add}>
          {l10n('miningBuyers.action.addRoute')}
        </button>
        {selected && <CopyButton text={selected.system} />}
      </div>
    </section>
  );
}
export function TradeRouteCard({
  route,
  save,
  details,
}: {
  route?: TradeRoute;
  save: () => void;
  details: () => void;
}) {
  const { t: l10n } = useTranslation(['trade', 'common']);
  return (
    <section className="market-panel trade-route-card">
      <header>
        <h3>
          <Route size={15} />
          {l10n('tradeRouteCard.heading.tradeRoutePlanner')}
        </h3>
      </header>
      <div className="market-route-stations">
        {(['buy', 'sell'] as const).map((side, i) => (
          <div key={side} className="market-route-station">
            <small className={side === 'buy' ? 'green' : 'orange'}>
              {side === 'buy'
                ? l10n('tradeRouteCard.text.buyHere')
                : l10n('tradeRouteCard.text.sellHere')}
            </small>
            {route ? (
              <div>
                <img
                  src={marketImage(route[side])}
                  alt={l10n('tradeRouteCard.alt.stationIllustration')}
                />
                <div>
                  <strong>{route[side].station}</strong>
                  <small>{route[side].system}</small>
                  <b>{l10n('tradeRouteCard.message.crT', { value: n(route[side][side]) })}</b>
                  <small>
                    {n(side === 'buy' ? route.buy.supply : route.sell.demand)} t | {route[side].pad}
                  </small>
                </div>
              </div>
            ) : (
              <p>
                {l10n('tradeRouteCard.text.searchTradeRoutes')}
                {side === 'buy'
                  ? l10n('tradeRouteCard.text.source')
                  : l10n('tradeRouteCard.text.buyer')}
                .
              </p>
            )}
            {i === 0 && <span className="market-route-arrow">❯❯❯</span>}
          </div>
        ))}
      </div>
      <div className="market-route-metrics">
        <div>
          <small>{l10n('tradeRouteCard.text.grossMarginTonne')}</small>
          <b className={route && route.unitMargin < 0 ? 'red' : 'green'}>
            {n(route?.unitMargin)} Cr
          </b>
        </div>
        <div>
          <small>{l10n('tradeRouteCard.text.totalGrossMargin')}</small>
          <b className={route && route.grossMargin < 0 ? 'red' : 'green'}>
            {n(route?.grossMargin)} Cr
          </b>
        </div>
        <div>
          <small>{l10n('tradeRouteCard.text.straightLineLy')}</small>
          <b>{n(route?.distance)}</b>
        </div>
        <div>
          <small>{l10n('tradeRouteCard.text.jumpLowerBound')}</small>
          <b>{n(route?.estimatedJumps)}</b>
        </div>
        <div>
          <small>{l10n('tradeRouteCard.text.padSize')}</small>
          <b>{route ? `${route.buy.pad} / ${route.sell.pad}` : l10n('common:status.unknown')}</b>
        </div>
      </div>
      <small className="market-caveat">
        {route && (
          <>
            {l10n('search.roi')} {n(route.roi)}% · {n(route.buy.distance)} + {n(route.distance)} ={' '}
            {n(route.totalDistance)} LY{' · '}{' '}
            {l10n('common:format.minutes', {
              minutes: Math.floor((route.observationAge ?? 0) / 60000),
            })}
            {' · '}{' '}
          </>
        )}
        {route
          ? l10n('tradeRouteCard.text.tPurchaseCr', {
              tonnes: route.tonnes,
              value: n(route.purchaseCost),
              value3: n(route.grossRevenue),
            })
          : ''}
        {l10n('tradeRouteCard.text.grossMarginExcludes')}
      </small>
      <div className="market-actions">
        <button className="primary" disabled={!route} onClick={save}>
          {l10n('tradeRouteCard.action.addRoutePlanner')}
        </button>
        <button disabled={!route} onClick={details}>
          {l10n('tradeRouteCard.action.viewMarketDetails')}
        </button>
        {route && (
          <CopyButton
            text={`${route.buy.system}\n${route.sell.system}`}
            label={l10n('tradeRouteCard.label.copySystems')}
          />
        )}
      </div>
    </section>
  );
}
export function MarketAssistant({
  c,
  demo,
  query,
  run,
  rows,
  navigate,
  aiReady,
  model,
  inspect,
}: {
  c?: Commander;
  demo: boolean;
  query: MarketQuery;
  run: (q: MarketQuery) => Promise<MarketRow[]>;
  rows: MarketRow[];
  navigate: Navigate;
  aiReady: boolean;
  model: AiModel;
  inspect: (row: MarketRow) => void;
}) {
  const { t: l10n, i18n } = useTranslation('trade');
  const [question, setQuestion] = useState(''),
    [answer, setAnswer] = useState(''),
    [busy, setBusy] = useState(false),
    [answers, setRelated] = useState<MarketRow[]>([]);
  const related = answers.filter(
    (row) => (observationAge(row.observedAt) ?? Infinity) <= query.max_age * 3600000,
  );
  const [answerSide, setAnswerSide] = useState<'buy' | 'sell'>('sell');
  const requestId = useRef(0);
  useEffect(
    () => () => {
      requestId.current++;
    },
    [],
  );
  // Another commander or mode starts without the previous answer.
  const askKey = JSON.stringify([c?.id, demo]);
  const [shownAsk, setShownAsk] = useState(askKey);
  if (shownAsk !== askKey) {
    setShownAsk(askKey);
    setAnswer('');
    setRelated([]);
    setBusy(false);
  }
  async function submit() {
    if (busy) return;
    const token = ++requestId.current;
    setBusy(true);
    setAnswer('');
    try {
      const commodity = commodities
        .filter((c) => question.toLowerCase().includes(c.name.toLowerCase()))
        .sort((a, b) => b.name.length - a.name.length)[0];
      const side = /\b(buy|source|purchase)\b/i.test(question) ? 'buy' : 'sell';
      const radius = Number(
        question.match(/(?:within|radius)\s+(25|50|100|250|500)\s*(?:ly)?/i)?.[1] ?? query.radius,
      );
      const count = Number(question.match(/(\d+)\s*(?:t\b|tonnes?)/i)?.[1] ?? 1);
      const results = await run({
        ...query,
        commodity: commodity?.name ?? query.commodity,
        side,
        radius,
        page: 0,
      });
      if (token !== requestId.current) return;
      setAnswerSide(side);
      // An unknown supply or demand counts as none.
      const matches = results.filter((r) => ((side === 'buy' ? r.supply : r.demand) ?? 0) >= count);
      setRelated(matches.slice(0, 3));
      setAnswer(
        matches.length
          ? `Reported ${side === 'sell' ? 'buyers' : 'sources'} for ${count} t of ${commodity?.name ?? query.commodity}, within ${radius} LY. Prices are observations; verify them in game.`
          : 'No qualifying sourced reports. Adjust the filters or provider consent.',
      );
    } catch (e) {
      setAnswer(localizedErrorText(i18n, e));
    } finally {
      setBusy(false);
    }
  }
  async function askAI() {
    if (!aiReady || busy) return;
    setBusy(true);
    const token = ++requestId.current;
    try {
      const result = await askAssistant(
        `${question}\nUse get_market_reports for the most recently cached commodity reports. Explain observation ages and unknowns. Do not invent prices.`,
        model,
        c?.id,
      );
      if (token === requestId.current) setAnswer(result.text);
    } catch (e) {
      setAnswer(localizedErrorText(i18n, e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="market-panel market-assistant">
      <header>
        <h3>
          <Sparkles size={13} />
          {l10n('marketAssistant.heading.aiSearchAssistant')}
        </h3>
      </header>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input
          aria-label={l10n('marketAssistant.accessible.marketQuestion')}
          placeholder={l10n('marketAssistant.placeholder.whereCanI')}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button
          disabled={busy || !question.trim()}
          aria-label={l10n('marketAssistant.accessible.searchCommodityQuestion')}
        >
          <Send size={15} />
        </button>
      </form>
      <div className="market-answer" aria-live="polite">
        <small>{answer || l10n('marketAssistant.text.searchQuestionsUse')}</small>
        {related.map((r) => (
          <div key={r.id}>
            <button onClick={() => inspect(r)}>
              {r.station} · {n(r[answerSide])}
              {l10n('marketAssistant.action.crT')}
              <br />
              <small>
                {r.system} · {localizedText(i18n, ageLabel(r.observedAt))}
              </small>
            </button>
            <CopyButton text={r.system} label={l10n('marketAssistant.label.copy')} />
          </div>
        ))}
      </div>
      <div className="market-actions">
        <button onClick={() => navigate('Sell', related[0]?.commodity ?? query.commodity)}>
          <ExternalLink size={12} />
          {l10n('marketAssistant.action.openCommodities')}
        </button>
        <button onClick={() => navigate('Trade Routes', related[0]?.commodity ?? query.commodity)}>
          {l10n('marketAssistant.action.openRouteFinder')}
        </button>
        <button
          disabled={!aiReady || !question.trim() || busy || (!rows.length && !related.length)}
          onClick={() => void askAI()}
        >
          {l10n('marketAssistant.action.askConfiguredAi')}
        </button>
      </div>
    </section>
  );
}
export function CargoView({
  c,
  values,
  stale,
  busy,
  value,
  open,
  plan,
}: {
  c?: Commander;
  stale: Set<string>;
  values: Record<string, MarketRow[]>;
  busy: boolean;
  value: (name: string) => void;
  open: (name: string) => void;
  plan: (name: string, buyer: MarketRow) => void;
}) {
  const { t: l10n } = useTranslation('trade');
  const summary = cargoValuations(c, values),
    text = useMarketText();
  const termLocale = useGameTermLocale();
  const ship = c?.current_ship ? c.ships[c.current_ship] : undefined;
  return (
    <section className="market-panel market-cargo">
      <header>
        <h3>
          {l10n('cargoView.heading.myCargo')}
          {shipName(ship?.Ship)}
        </h3>
        <small>
          {l10n('cargoView.message.capacity', {
            value: n(ship?.CargoCapacity),
            value2: n(tradingShip(c).available),
          })}
        </small>
      </header>
      <p className="market-source">
        {l10n('search.separate')} · {summary.quantity} t · {l10n('search.restricted')}{' '}
        {summary.restricted} t · {l10n('search.valued')} {summary.valued} · {l10n('search.missing')}{' '}
        {summary.unvalued} · {l10n('search.partial')} {summary.partial}
      </p>
      <p className="market-source">
        {l10n('cargoView.text.estimatedSaleRevenue')} {n(summary.revenue)} Cr{' · '}{' '}
        {l10n('search.known')} · {l10n('cargoView.text.acquisitionCost')} {n(summary.cost)} Cr
        {' · '} {l10n('cargoView.text.grossMargin')} {n(summary.profit)} Cr
      </p>
      <div className="market-table-scroll">
        <table>
          <thead>
            <tr>
              <th>{l10n('cargoView.text.commodity')}</th>
              <th>{l10n('cargoView.text.quantity')}</th>
              <th>{l10n('cargoView.text.acquisitionCost')}</th>
              <th>{l10n('cargoView.text.estimatedSaleRevenue')}</th>
              <th>{l10n('cargoView.text.grossMargin')}</th>
              <th>{l10n('cargoView.text.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {summary.items.map((r, index) => {
              const buyer = r.buyer,
                revenue = buyer?.revenue ?? null;
              return (
                <tr key={r.name + index}>
                  <td>
                    <CommodityIcon name={r.name} />
                    {gameLabel(termLocale, 'commodity', r.name, r.name)}
                    {r.mission ? l10n('cargoView.text.missionCargo') : ''}
                    {r.stolen ? l10n('cargoView.text.stolen') : ''}
                  </td>
                  <td>{r.quantity} t</td>
                  <td>{n(r.cost)} Cr</td>
                  <td>
                    <small>
                      {r.restricted
                        ? l10n('search.restricted')
                        : buyer
                          ? buyer.partial
                            ? l10n('search.partial')
                            : l10n('search.full')
                          : stale.has(r.name)
                            ? l10n('search.stale')
                            : l10n('search.missing')}
                    </small>
                    {buyer && (
                      <small>
                        {buyer.row.station} · {buyer.row.system} ·{' '}
                        {l10n('tradeRouteCard.message.crT', { value: n(buyer.price) })}
                        {' · '} {n(buyer.row.demand)} t · {n(buyer.distance)} LY{' · '}{' '}
                        {text.age(buyer.row.observedAt)} · {text.source(buyer.row.source)}
                      </small>
                    )}
                    {n(revenue)} Cr{' '}
                    {buyer?.partial && (
                      <small>
                        {buyer.tonnes} / {r.quantity} t
                      </small>
                    )}
                  </td>
                  <td>{n(r.profit)} Cr</td>
                  <td>
                    <button disabled={r.restricted || busy} onClick={() => value(r.name)}>
                      {l10n('cargoView.action.findBestBuyers')}
                    </button>
                    <button disabled={r.restricted} onClick={() => open(r.name)}>
                      {l10n('commodities.tab.sell')}
                    </button>
                    {buyer && (
                      <>
                        <CopyButton text={buyer.row.system} />
                        <button onClick={() => plan(r.name, buyer.row)}>
                          {l10n('commodities.tab.tradeRoutes')}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
            {!cargoRows(c).length && (
              <tr>
                <td colSpan={6} className="market-empty">
                  {l10n('cargoView.text.noRecordedCargo')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
