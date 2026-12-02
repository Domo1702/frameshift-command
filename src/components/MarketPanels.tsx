import type { AiModel } from '../lib/generated/AiModel';
import { askAssistant } from '../lib/assistant';
import { useEffect, useRef, useState } from 'react';
import { Orbit, Pickaxe, Send, Route, Sparkles, ExternalLink } from 'lucide-react';
import type { Commander } from '../lib/types';
import type { MarketQuery, MarketRow, TradeRoute, TradingTab } from '../lib/markets';
import {
  ageLabel,
  cargoRows,
  commodities,
  findCommodity,
  localMarket,
  marketImage,
  tradingShip,
} from '../lib/markets';
import { currentStation } from '../lib/station-location';
import { stationBackground } from '../lib/console-artwork';
import { formatNumber as n, humanize } from '../lib/utils';
import { shipName } from '../lib/catalog';
import { useApp } from '../lib/store';
import { CopyButton, CommodityIcon } from './MarketResults';

type Navigate = (tab: TradingTab, commodity?: string) => void;
export function DockedMarket({
  c,
  demo,
  navigate,
}: {
  c?: Commander;
  demo: boolean;
  navigate: Navigate;
}) {
  const station = currentStation(c, demo),
    rows = localMarket(c, demo);
  const [filter, setFilter] = useState(''),
    [category, setCategory] = useState('All'),
    [selected, setSelected] = useState('');
  const row = rows.find((r) => r.commodity === selected) ?? rows[0];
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
          Docked Station Commodities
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
            <img src={stationBackground(c, station)} alt="Station type illustration" />
            <div>
              <strong>{station.StationName}</strong>
              <small>
                {humanize(station.StationType)} | {station.StarSystem}
              </small>
              <small>From arrival: {n(station.DistFromStarLS)} Ls</small>
            </div>
            <dl>
              <div>
                <dt>Faction</dt>
                <dd>{station.StationFaction?.Name ?? 'Unknown'}</dd>
              </div>
              <div>
                <dt>Government</dt>
                <dd>
                  {humanize(station.StationGovernment_Localised ?? station.StationGovernment)}
                </dd>
              </div>
              <div>
                <dt>Services</dt>
                <dd>
                  {Array.isArray(station.StationServices)
                    ? station.StationServices.slice(0, 5).map(humanize).join(' | ')
                    : 'Unknown'}
                </dd>
              </div>
            </dl>
          </div>
          <div className="market-local-tabs">
            <button className="active">Commodities</button>
            <button
              onClick={() => {
                useApp.getState().setBuilderTab('Owned ships');
                useApp.getState().setPage('Ships & Builds');
              }}
            >
              Shipyard
            </button>
            <button onClick={() => useApp.getState().setPage('Components')}>Outfitting</button>
            <button onClick={() => useApp.getState().setPage('Missions')}>Mission Board</button>
          </div>
          <small className="market-caveat">
            Shipyard, outfitting and missions open recorded in-app data; unseen station stock/offers
            remain unknown.
          </small>
          <div className="market-local-filter">
            <input
              aria-label="Search station commodities"
              placeholder="Search station commodities…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <select
              aria-label="Local market category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option>All</option>
              {[...new Set(commodities.map((c) => c.category))].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="market-local-table market-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Commodity</th>
                  <th>Buy CR</th>
                  <th>Sell CR</th>
                  <th>Supply</th>
                  <th>Demand</th>
                </tr>
              </thead>
              <tbody>
                {rows
                  .filter(
                    (r) =>
                      r.commodity.toLowerCase().includes(filter.toLowerCase()) &&
                      (category === 'All' || findCommodity(r.commodity)?.category === category),
                  )
                  .map((r) => (
                    <tr
                      key={r.id}
                      className={r.id === row?.id ? 'selected' : ''}
                      tabIndex={0}
                      onClick={() => setSelected(r.commodity)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setSelected(r.commodity);
                      }}
                    >
                      <td>
                        <CommodityIcon name={r.commodity} />
                        {r.commodity}
                      </td>
                      <td>{n(r.buy)}</td>
                      <td>{n(r.sell)}</td>
                      <td>{n(r.supply)} t</td>
                      <td>{n(r.demand)} t</td>
                    </tr>
                  ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={5}>
                      No matching Market.json snapshot. Open Commodities in game to record this
                      station's market.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <small className="market-caveat">
            Local journal · {ageLabel(rows[0]?.observedAt ?? null)} old · Buy/Sell use your
            viewpoint
          </small>
          <div className="market-actions">
            <button
              className="primary"
              disabled={!row}
              onClick={() => navigate('Sell', row?.commodity)}
            >
              <Send size={13} />
              Find Buyers
            </button>
            <button disabled={!row} onClick={() => navigate('Buy', row?.commodity)}>
              Find Cheapest Source
            </button>
            <button disabled={!row} onClick={() => navigate('Trade Routes', row?.commodity)}>
              Search Trade Route
            </button>
          </div>
        </>
      ) : (
        <p className="market-empty">
          No current docked station. Historical station markets are not shown as your current
          location.
        </p>
      )}
    </section>
  );
}
export function MiningBuyers({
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
  onQuantity: (n: number) => void;
  onCommodity: (s: string) => void;
  navigate: Navigate;
  add: () => void;
  selected?: MarketRow;
  onSelect: (r: MarketRow) => void;
}) {
  const best = rows[0];
  return (
    <section className="market-panel mining-buyers">
      <header>
        <h3>
          <Pickaxe size={15} />
          Mining → Sell Resources
        </h3>
      </header>
      <div className="market-mining-intro">
        <div>
          <CommodityIcon name={commodity} />
          <strong>Best nearby buyers for {commodity}</strong>
          <small>{rows.length} qualifying reported stations</small>
        </div>
        <label>
          Cargo amount
          <input
            aria-label="Mining cargo amount"
            type="number"
            min={1}
            max={1000000}
            value={quantity}
            onChange={(e) => onQuantity(Math.max(1, Math.floor(Number(e.target.value))))}
          />
        </label>
      </div>
      <div className="market-income">
        <CommodityIcon name={commodity} />
        <div>
          <small>Estimated gross revenue</small>
          <strong>
            {best ? n((best.sell ?? 0) * Math.min(quantity, best.demand ?? 0)) : 'Unknown'} Cr
          </strong>
          <small>
            {best
              ? `${n(best.sell)} Cr/t · ${best.station}`
              : 'Search Sell to retrieve reported buyers'}
          </small>
        </div>
      </div>
      <small className="market-caveat">
        Revenue is demand-limited; acquisition costs and bulk-sale price changes are not included.
      </small>
      <div className="market-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Station / System</th>
              <th>Price Cr/t</th>
              <th>Demand t</th>
              <th>Dist LY</th>
              <th>Age</th>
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
                <td title={r.source}>{ageLabel(r.observedAt)}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={5} className="market-empty">
                  No qualified buyer reports loaded.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <label className="market-mineral-select">
        Resource
        <select
          aria-label="Mining sell resource"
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
          Open in Commodities
        </button>
        <button disabled={!selected} onClick={add}>
          Add to Route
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
  return (
    <section className="market-panel trade-route-card">
      <header>
        <h3>
          <Route size={15} />
          Trade Route Planner
        </h3>
      </header>
      <div className="market-route-stations">
        {(['buy', 'sell'] as const).map((side, i) => (
          <div key={side} className="market-route-station">
            <small className={side === 'buy' ? 'green' : 'orange'}>
              {side === 'buy' ? 'Buy here' : 'Sell here'}
            </small>
            {route ? (
              <div>
                <img src={marketImage(route[side])} alt="Station illustration" />
                <div>
                  <strong>{route[side].station}</strong>
                  <small>{route[side].system}</small>
                  <b>{n(route[side][side])} Cr/t</b>
                  <small>
                    {n(side === 'buy' ? route.buy.supply : route.sell.demand)} t | {route[side].pad}
                  </small>
                </div>
              </div>
            ) : (
              <p>Search Trade Routes to choose a reported {side === 'buy' ? 'source' : 'buyer'}.</p>
            )}
            {i === 0 && <span className="market-route-arrow">❯❯❯</span>}
          </div>
        ))}
      </div>
      <div className="market-route-metrics">
        <div>
          <small>Gross margin / tonne</small>
          <b className={route && route.unitMargin < 0 ? 'red' : 'green'}>
            {n(route?.unitMargin)} Cr
          </b>
        </div>
        <div>
          <small>Total gross margin</small>
          <b className={route && route.grossMargin < 0 ? 'red' : 'green'}>
            {n(route?.grossMargin)} Cr
          </b>
        </div>
        <div>
          <small>Straight-line LY</small>
          <b>{n(route?.distance)}</b>
        </div>
        <div>
          <small>Jump lower bound</small>
          <b>{n(route?.estimatedJumps)}</b>
        </div>
        <div>
          <small>Pad size</small>
          <b>{route ? `${route.buy.pad} / ${route.sell.pad}` : 'Unknown'}</b>
        </div>
      </div>
      <small className="market-caveat">
        {route
          ? `${route.tonnes} t · Purchase ${n(route.purchaseCost)} Cr · Revenue ${n(route.grossRevenue)} Cr. `
          : ''}
        Gross margin excludes operating costs. Jump lower bounds are not plotted or guaranteed
        viable routes.
      </small>
      <div className="market-actions">
        <button className="primary" disabled={!route} onClick={save}>
          Add to Route Planner
        </button>
        <button disabled={!route} onClick={details}>
          View Market Details
        </button>
        {route && (
          <CopyButton text={`${route.buy.system}\n${route.sell.system}`} label="Copy Systems" />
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
  const [question, setQuestion] = useState(''),
    [answer, setAnswer] = useState(''),
    [busy, setBusy] = useState(false),
    [related, setRelated] = useState<MarketRow[]>([]);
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
      setAnswer(String(e));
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
      setAnswer(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="market-panel market-assistant">
      <header>
        <h3>
          <Sparkles size={13} />
          AI Search / Assistant
        </h3>
      </header>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input
          aria-label="Market question"
          placeholder="Where can I sell 120t of Platinum within 100 LY?"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button disabled={busy || !question.trim()} aria-label="Search commodity question">
          <Send size={15} />
        </button>
      </form>
      <div className="market-answer" aria-live="polite">
        <small>
          {answer ||
            'Search questions use the same factual market service. Optional AI can explain cached results when enabled.'}
        </small>
        {related.map((r) => (
          <div key={r.id}>
            <button onClick={() => inspect(r)}>
              {r.station} · {n(r[answerSide])} Cr/t
              <br />
              <small>
                {r.system} · {ageLabel(r.observedAt)}
              </small>
            </button>
            <CopyButton text={r.system} label="Copy" />
          </div>
        ))}
      </div>
      <div className="market-actions">
        <button onClick={() => navigate('Sell', related[0]?.commodity ?? query.commodity)}>
          <ExternalLink size={12} />
          Open Commodities
        </button>
        <button onClick={() => navigate('Trade Routes', related[0]?.commodity ?? query.commodity)}>
          Open route finder
        </button>
        <button
          disabled={!aiReady || !question.trim() || busy || (!rows.length && !related.length)}
          onClick={() => void askAI()}
        >
          Ask configured AI
        </button>
      </div>
    </section>
  );
}
export function CargoView({
  c,
  navigate,
  rows,
}: {
  c?: Commander;
  navigate: Navigate;
  rows: MarketRow[];
}) {
  const ship = c?.current_ship ? c.ships[c.current_ship] : undefined;
  return (
    <section className="market-panel market-cargo">
      <header>
        <h3>My Cargo · {shipName(ship?.Ship)}</h3>
        <small>
          Capacity {n(ship?.CargoCapacity)} t · Available {n(tradingShip(c).available)} t · Recorded
          journal inventory
        </small>
      </header>
      <div className="market-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Commodity</th>
              <th>Quantity</th>
              <th>Acquisition cost</th>
              <th>Estimated sale revenue</th>
              <th>Gross margin</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {cargoRows(c).map((r) => {
              const buyer = rows.find(
                  (m) => m.commodity === r.name && (m.demand ?? 0) >= r.quantity,
                ),
                revenue = buyer && buyer.sell != null ? buyer.sell * r.quantity : null;
              return (
                <tr key={r.name}>
                  <td>
                    <CommodityIcon name={r.name} />
                    {r.name}
                    {r.mission ? ' · Mission cargo' : ''}
                    {r.stolen ? ' · Stolen' : ''}
                  </td>
                  <td>{r.quantity} t</td>
                  <td>{n(r.cost)} Cr</td>
                  <td>{n(revenue)} Cr</td>
                  <td>{n(revenue != null && r.cost != null ? revenue - r.cost : null)} Cr</td>
                  <td>
                    <button
                      disabled={!findCommodity(r.name) || r.mission || r.stolen}
                      onClick={() => navigate('Sell', r.name)}
                    >
                      Find Best Buyers
                    </button>
                  </td>
                </tr>
              );
            })}
            {!cargoRows(c).length && (
              <tr>
                <td colSpan={6} className="market-empty">
                  No recorded cargo for the active ship. Cargo.json is authoritative; unknown stock
                  is not reconstructed from guesses.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
