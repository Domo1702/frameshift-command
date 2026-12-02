import { useState } from 'react';
import { Globe2, Radar, ScanLine, ArrowLeft, ArrowRight, Copy, Check } from 'lucide-react';
import { command } from '../lib/bridge';
import type { Commander, ProviderResult } from '../lib/types';
import type { NearbySearch } from '../lib/generated/NearbySearch';
import { errorText, formatNumber, formatTime } from '../lib/utils';
import {
  hgeRules,
  hgeRuleSource,
  hgeRuleVersion,
  matchingFactions,
  reportedHotspots,
  miningCommodities,
  hotspotCommodities,
  marketFreshness,
} from '../lib/intelligence';
import { spanshResults, spanshRows, type SpanshMarketEntry, type SpanshRow } from '../lib/spansh';
import { Button } from './ui/button';
import { Panel } from './ui/panel';
import { Empty } from './records';
import { Source } from './Galaxy';
import { SearchRadiusSelect } from './SearchRadiusSelect';
import { useApp } from '../lib/store';
import { openCommodities } from '../lib/market-workspace';
import { normalizeSearchRadius, compareNearbyReports } from '../lib/search-preferences';
import { systemScope } from '../lib/system-workspace';

type Kind = 'systems' | 'traders' | 'hotspots' | 'markets';
/** The largest landing pad a Spansh station reports. */
const padSize = (r: SpanshRow) =>
  (r.large_pads ?? 0) > 0 ? 'Large' : (r.medium_pads ?? 0) > 0 ? 'Medium' : 'Unknown';
export function CandidateSystemName({
  name,
  compact = false,
  showName = true,
  heading = false,
  label = 'Copy',
}: {
  name: string;
  compact?: boolean;
  showName?: boolean;
  heading?: boolean;
  label?: string;
}) {
  const [status, setStatus] = useState<'idle' | 'copying' | 'copied' | 'failed'>('idle');
  async function copy() {
    setStatus('copying');
    try {
      await navigator.clipboard.writeText(name);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  }
  return (
    <>
      <div className="hge-system-name">
        {showName && (heading ? <h3>{name}</h3> : <span>{name}</span>)}
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label={`Copy system ${name}`}
          title="Copy system name for the galaxy map"
          disabled={!name.trim() || status === 'copying'}
          onClick={() => void copy()}
        >
          {status === 'copied' ? <Check size={13} /> : <Copy size={13} />}
          {status === 'copied' ? 'Copied' : label}
        </Button>
      </div>
      {status === 'copied' && (
        <small role="status" className={compact ? 'sr-only' : undefined}>
          System name copied
        </small>
      )}
      {status === 'failed' && (
        <small role="alert" className="error-line">
          Clipboard unavailable. Select the system name and press Ctrl+C.
        </small>
      )}
    </>
  );
}
export function Nearby({
  c,
  demo,
  enabled,
  kind,
  hge = false,
}: {
  c?: Commander;
  demo: boolean;
  enabled: boolean;
  kind: Kind;
  hge?: boolean;
}) {
  const requestedMaterial = useApp((s) => s.hgeMaterial);
  const requestedRule = hgeRules.findIndex((r) => r.material === requestedMaterial);
  const discovery = useApp((s) => s.discoveryRequest);
  const initialRule = requestedRule < 0 ? 5 : requestedRule;
  const [system, setSystem] = useState(
      hge &&
        discovery?.page === 'HGE Finder' &&
        (!discovery.scope || discovery.scope === systemScope(c, demo))
        ? discovery.system
        : '',
    ),
    [ordinaryRadius, setRadius] = useState(100),
    [category, setCategory] = useState('All'),
    [state, setState] = useState('All'),
    [mineral, setMineral] = useState(
      kind === 'hotspots' &&
        discovery?.page === 'Mining' &&
        discovery.material &&
        hotspotCommodities.includes(discovery.material)
        ? discovery.material
        : 'Platinum',
    ),
    [ruleIndex, setRuleIndex] = useState(initialRule),
    [ruleState, setRuleState] = useState(hgeRules[initialRule].states[0]),
    [largePad, setLargePad] = useState(false),
    [excludePlanetary, setExcludePlanetary] = useState(false),
    [excludePermit, setExcludePermit] = useState(true),
    [maxAge, setMaxAge] = useState(24),
    [cargo, setCargo] = useState(0),
    [result, setResult] = useState<ProviderResult | null>(null),
    [lastSearch, setLastSearch] = useState<NearbySearch | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const mining = kind === 'hotspots' || kind === 'markets';
  const savedRadius = useApp((s) => normalizeSearchRadius(s.searchRadii[hge ? 'hge' : 'mining']));
  const radius = hge || mining ? savedRadius : ordinaryRadius;
  const rule = hgeRules[ruleIndex];
  const title = hge
    ? 'Predicted HGE Candidates'
    : {
        systems: 'Nearby System States',
        traders: 'Nearby Material Traders',
        hotspots: 'Nearby Reported Hotspots',
        markets: 'Nearby Selling Markets',
      }[kind];
  async function search(page = 0, refresh = false, repeat = false) {
    const query: NearbySearch =
      repeat && lastSearch
        ? { ...lastSearch, page }
        : {
            kind: hge ? 'hge' : kind,
            system: system.trim() || c?.system?.StarSystem || '',
            radius,
            category,
            state: hge ? ruleState : state,
            allegiances: hge ? rule.allegiances : [],
            mineral: hge ? rule.material : mineral,
            large_pad: largePad,
            exclude_planetary: excludePlanetary,
            exclude_permit: excludePermit,
            page,
          };
    setBusy(true);
    setError('');
    try {
      const data = await command<ProviderResult>('query_spansh', { search: query, refresh });
      setResult(data);
      setLastSearch(query);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const data = spanshResults(result);
  const rows = [...(data?.results ?? [])];
  if (hge) rows.sort((a, b) => compareNearbyReports(a, b, a.updated_at, b.updated_at));
  const hotspots = reportedHotspots(spanshRows(result), lastSearch?.mineral ?? mineral).sort(
    (a, b) => compareNearbyReports(a, b, a.observed, b.observed),
  );
  const markets = rows
    .flatMap((r) =>
      (r.market ?? [])
        .filter(
          (m): m is SpanshMarketEntry & { demand: number; sell_price: number } =>
            (m.demand ?? 0) > 0 &&
            (m.sell_price ?? 0) > 0 &&
            marketFreshness(r.market_updated_at, maxAge),
        )
        .map((m) => ({ ...r, ...m })),
    )
    .sort(
      (a, b) =>
        compareNearbyReports(a, b, a.market_updated_at, b.market_updated_at) ||
        b.sell_price - a.sell_price,
    );
  const page = data?.page ?? 0;
  return (
    <Panel title={title} icon={hge ? Radar : kind === 'hotspots' ? ScanLine : Globe2}>
      {!enabled && (
        <div className="info-banner">
          Enable “Spansh nearby searches” in Settings to search community records within{' '}
          {hge || mining ? '5,000' : '100'} LY.
        </div>
      )}
      {demo && <p className="muted">External searches are disabled during simulated replay.</p>}
      <form
        className="nearby-controls"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <label className="field">
          Reference system
          <input
            aria-label={`${title} reference system`}
            value={system}
            onChange={(e) => setSystem(e.target.value)}
            placeholder={c?.system?.StarSystem || 'System name'}
            maxLength={200}
          />
        </label>
        <label className="field">
          Radius (LY)
          {hge || mining ? (
            <SearchRadiusSelect kind={hge ? 'hge' : 'mining'} label={`${title} radius`} />
          ) : (
            <input
              aria-label={`${title} radius`}
              type="number"
              min={1}
              max={100}
              value={ordinaryRadius}
              onChange={(e) => setRadius(Number(e.target.value))}
              required
            />
          )}
        </label>
        {kind === 'traders' && (
          <label className="field">
            Trader category
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {['All', 'Raw', 'Manufactured', 'Encoded'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        {kind === 'systems' && !hge && (
          <label className="field">
            Faction state
            <select value={state} onChange={(e) => setState(e.target.value)}>
              {[
                'All',
                'None',
                'Boom',
                'Bust',
                'Outbreak',
                'War',
                'Civil War',
                'Civil Unrest',
                'Election',
                'Expansion',
                'Famine',
                'Investment',
                'Retreat',
                'Lockdown',
                'Civil Liberty',
                'Infrastructure Failure',
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        {hge && (
          <>
            <label className="field">
              Desired material
              <select
                value={ruleIndex}
                onChange={(e) => {
                  const index = Number(e.target.value);
                  setRuleIndex(index);
                  setRuleState(hgeRules[index].states[0]);
                }}
              >
                {hgeRules.map((r, i) => (
                  <option key={r.material} value={i}>
                    {r.material}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Suggested state
              <select value={ruleState} onChange={(e) => setRuleState(e.target.value)}>
                {rule.states.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </>
        )}
        {['hotspots', 'markets'].includes(kind) && (
          <label className="field">
            Commodity
            <select value={mineral} onChange={(e) => setMineral(e.target.value)}>
              {(kind === 'hotspots' ? hotspotCommodities : miningCommodities).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        {['traders', 'markets'].includes(kind) && (
          <>
            <label className="check">
              <input
                type="checkbox"
                checked={largePad}
                onChange={(e) => setLargePad(e.target.checked)}
              />
              Require large pad
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={excludePlanetary}
                onChange={(e) => setExcludePlanetary(e.target.checked)}
              />
              Exclude planetary stations
            </label>
          </>
        )}
        {kind === 'systems' && (
          <label className="check">
            <input
              type="checkbox"
              checked={excludePermit}
              onChange={(e) => setExcludePermit(e.target.checked)}
            />
            Exclude permit systems
          </label>
        )}
        <div className="button-row">
          <Button type="submit" disabled={busy || !enabled || demo}>
            {busy ? 'Searching…' : 'Search nearby'}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy || !enabled || demo || !lastSearch}
            onClick={() => void search(page, true, true)}
          >
            Refresh results
          </Button>
        </div>
      </form>
      {hge && (
        <p className="subtle">
          Prediction rules {hgeRuleVersion} ·{' '}
          <a href={hgeRuleSource} target="_blank" rel="noreferrer">
            NEWP engineering guide
          </a>
          . Matches indicate promising faction conditions, not a discovered signal or guaranteed
          drop. None/Election is a conservative subset for allegiance drops; other conditions can
          also produce them.
        </p>
      )}
      {kind === 'markets' && (
        <div className="nearby-controls">
          <Button onClick={() => openCommodities('Sell', mineral, c?.system?.StarSystem)}>
            Open {mineral} in Commodities
          </Button>
          <label className="field">
            Maximum observation age (hours)
            <input
              type="number"
              min={1}
              max={168}
              value={maxAge}
              onChange={(e) => setMaxAge(Math.min(168, Math.max(1, Number(e.target.value))))}
            />
          </label>
          <label className="field">
            Cargo to sell (tonnes)
            <input
              type="number"
              min={0}
              max={10000}
              value={cargo}
              onChange={(e) => setCargo(Math.min(10000, Math.max(0, Number(e.target.value) || 0)))}
            />
          </label>
        </div>
      )}
      {error && (
        <p role="alert" className="error-line">
          {error}
        </p>
      )}
      {result && (
        <>
          <p className="muted">
            Reference: {lastSearch?.system} · {lastSearch?.radius} LY · {formatNumber(data?.count)}{' '}
            indexed matches · Page {page + 1}
            {lastSearch?.state && lastSearch.state !== 'All' ? ` · ${lastSearch.state}` : ''}
            {lastSearch?.mineral && (hge || ['markets', 'hotspots'].includes(kind))
              ? ` · ${lastSearch.mineral}`
              : ''}
          </p>
          {(hge || mining) && (
            <p className="subtle">
              Nearby matching reports ranked by distance and source observation age within this
              page. Unknown dates remain unknown.
            </p>
          )}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {kind === 'systems' ? (
                    <>
                      <th>System / distance</th>
                      <th>Matching faction conditions</th>
                      <th>Population / permit</th>
                      <th>Record updated</th>
                    </>
                  ) : kind === 'traders' ? (
                    <>
                      <th>Station / system</th>
                      <th>Distance / arrival</th>
                      <th>Category / pads</th>
                      <th>Record updated</th>
                    </>
                  ) : kind === 'hotspots' ? (
                    <>
                      <th>System / ring</th>
                      <th>Distance / arrival</th>
                      <th>Reported hotspot / composition</th>
                      <th>Signal observation</th>
                    </>
                  ) : (
                    <>
                      <th>Market / system</th>
                      <th>Price / demand</th>
                      <th>Distance / pads</th>
                      <th>Market observation</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {kind === 'systems' &&
                  rows.map((r) => (
                    <tr key={r.id64 || r.name}>
                      <td>
                        {hge && typeof r.name === 'string' ? (
                          <CandidateSystemName key={r.name} name={r.name} />
                        ) : (
                          r.name
                        )}
                        <small>{formatNumber(r.distance)} LY</small>
                        {hge && <small className="orange">Predicted candidate</small>}
                      </td>
                      <td>
                        {matchingFactions(
                          r,
                          lastSearch?.state ?? 'All',
                          lastSearch?.allegiances,
                        ).map((f) => (
                          <div key={f.name}>
                            {f.name}
                            <small>
                              {f.allegiance || 'Unknown'} ·{' '}
                              {(f.active_states?.length
                                ? f.active_states
                                : [f.state || 'Unknown']
                              ).join(', ')}
                            </small>
                          </div>
                        ))}
                      </td>
                      <td>
                        {r.population == null ? 'Unknown' : formatNumber(r.population)}
                        <small>
                          {r.needs_permit == null
                            ? 'Permit unknown'
                            : r.needs_permit
                              ? 'Permit required'
                              : 'No permit reported'}
                        </small>
                      </td>
                      <td>{formatTime(r.updated_at)}</td>
                    </tr>
                  ))}
                {kind === 'traders' &&
                  rows.map((r) => (
                    <tr key={r.id || `${r.system_name}:${r.name}`}>
                      <td>
                        {r.name}
                        <small>{r.system_name}</small>
                      </td>
                      <td>
                        {formatNumber(r.distance)} LY
                        <small>{formatNumber(r.distance_to_arrival)} ls</small>
                      </td>
                      <td>
                        {r.material_trader || 'Unknown'}
                        <small>
                          {padSize(r)} ·{' '}
                          {r.is_planetary == null
                            ? 'Landing unknown'
                            : r.is_planetary
                              ? 'Planetary'
                              : 'Orbital'}
                        </small>
                      </td>
                      <td>{formatTime(r.updated_at)}</td>
                    </tr>
                  ))}
                {kind === 'hotspots' &&
                  hotspots.map((r) => (
                    <tr key={`${r.system}:${r.ring}:${r.mineral}`}>
                      <td>
                        {r.system}
                        <small>{r.ring}</small>
                      </td>
                      <td>
                        {formatNumber(r.distance)} LY<small>{formatNumber(r.arrival)} ls</small>
                      </td>
                      <td>
                        {r.mineral} × {r.count}
                        <small>{r.composition || 'Composition unknown'}</small>
                      </td>
                      <td>{formatTime(r.observed)}</td>
                    </tr>
                  ))}
                {kind === 'markets' &&
                  markets.map((r) => (
                    <tr key={r.id || `${r.system_name}:${r.name}`}>
                      <td>
                        {r.name}
                        <small>{r.system_name}</small>
                        {cargo > r.demand && <small className="orange">Demand below cargo</small>}
                      </td>
                      <td>
                        {formatNumber(r.sell_price)} Cr/t
                        <small>Demand {formatNumber(r.demand)} t</small>
                        {cargo > 0 && (
                          <small>
                            Listed gross {formatNumber(r.sell_price * Math.min(cargo, r.demand))} Cr
                          </small>
                        )}
                      </td>
                      <td>
                        {formatNumber(r.distance)} LY
                        <small>
                          {formatNumber(r.distance_to_arrival)} ls · {padSize(r)} pads
                        </small>
                      </td>
                      <td>{formatTime(r.market_updated_at)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {!(kind === 'markets' ? markets : kind === 'hotspots' ? hotspots : rows).length && (
            <Empty
              text="No matching reported records on this page"
              detail={
                kind === 'markets'
                  ? 'Unknown, future-dated and older market observations are excluded. Try the next page or a different reference system.'
                  : 'Community coverage is incomplete. Try another page or filter.'
              }
            />
          )}
          <div className="button-row">
            <Button
              variant="outline"
              disabled={busy || !enabled || demo || page === 0}
              onClick={() => void search(page - 1, false, true)}
            >
              <ArrowLeft size={14} />
              Previous
            </Button>
            <Button
              variant="outline"
              disabled={
                busy || !enabled || demo || page >= 19 || (page + 1) * 50 >= result.data.count
              }
              onClick={() => void search(page + 1, false, true)}
            >
              Next
              <ArrowRight size={14} />
            </Button>
          </div>
          {kind === 'markets' && (
            <p className="subtle">
              Nearby markets with recent observations are preferred on this page. Demand, docking
              access, permits and bulk-sale price changes must be checked in game. Listed gross is
              an estimate; it excludes travel costs and price changes.
            </p>
          )}
          <Source result={result} />
        </>
      )}
    </Panel>
  );
}
