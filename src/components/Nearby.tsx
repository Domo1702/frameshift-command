import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Globe2, Radar, ScanLine, ArrowLeft, ArrowRight, Copy, Check } from 'lucide-react';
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
import {
  spanshResults,
  spanshRows,
  type SpanshMarketEntry,
  type SpanshRow,
  querySpansh,
} from '../lib/spansh';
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
  label,
}: {
  name: string;
  compact?: boolean;
  showName?: boolean;
  heading?: boolean;
  label?: string;
}) {
  const { t: l10n } = useTranslation('exploration');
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
          aria-label={l10n('candidateSystemName.accessible.copySystem', { name })}
          title={l10n('candidateSystemName.title.copySystemName')}
          disabled={!name.trim() || status === 'copying'}
          onClick={() => void copy()}
        >
          {status === 'copied' ? <Check size={13} /> : <Copy size={13} />}
          {status === 'copied'
            ? l10n('candidateSystemName.action.copied')
            : (label ?? l10n('copyText.action.copy'))}
        </Button>
      </div>
      {status === 'copied' && (
        <small role="status" className={compact ? 'sr-only' : undefined}>
          {l10n('candidateSystemName.text.systemNameCopied')}
        </small>
      )}
      {status === 'failed' && (
        <small role="alert" className="error-line">
          {l10n('candidateSystemName.text.clipboardUnavailableSelect')}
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
  const { t: l10n } = useTranslation(['exploration', 'common']);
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
      const data = await querySpansh(query, refresh);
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
          {l10n('nearby.message.enableSpanshNearby', {
            value: ' ',
            value2: hge || mining ? '5,000' : '100',
          })}
        </div>
      )}
      {demo && <p className="muted">{l10n('nearby.text.externalSearchesDisabled')}</p>}
      <form
        className="nearby-controls"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <label className="field">
          {l10n('nearby.text.referenceSystem')}
          <input
            aria-label={l10n('nearby.accessible.referenceSystem', { title })}
            value={system}
            onChange={(e) => setSystem(e.target.value)}
            placeholder={c?.system?.StarSystem || l10n('nearby.placeholder.systemName')}
            maxLength={200}
          />
        </label>
        <label className="field">
          {l10n('nearby.text.radiusLy')}
          {hge || mining ? (
            <SearchRadiusSelect
              kind={hge ? 'hge' : 'mining'}
              label={l10n('nearby.label.radius', { title: String(title) })}
            />
          ) : (
            <input
              aria-label={l10n('nearby.accessible.radius', { title })}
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
            {l10n('nearby.text.traderCategory')}
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {['All', 'Raw', 'Manufactured', 'Encoded'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        {kind === 'systems' && !hge && (
          <label className="field">
            {l10n('nearby.text.factionState')}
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
              {l10n('nearby.text.desiredMaterial')}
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
              {l10n('nearby.text.suggestedState')}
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
            {l10n('nearby.text.commodity')}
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
              {l10n('nearby.text.requireLargePad')}
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={excludePlanetary}
                onChange={(e) => setExcludePlanetary(e.target.checked)}
              />
              {l10n('nearby.text.excludePlanetaryStations')}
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
            {l10n('nearby.text.excludePermitSystems')}
          </label>
        )}
        <div className="button-row">
          <Button type="submit" disabled={busy || !enabled || demo}>
            {busy ? l10n('nearby.action.searching') : l10n('nearby.action.searchNearby')}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy || !enabled || demo || !lastSearch}
            onClick={() => void search(page, true, true)}
          >
            {l10n('nearby.action.refreshResults')}
          </Button>
        </div>
      </form>
      {hge && (
        <p className="subtle">
          {l10n('nearby.text.predictionRules')}
          {hgeRuleVersion} ·{' '}
          <a href={hgeRuleSource} target="_blank" rel="noreferrer">
            {l10n('nearby.text.newpEngineeringGuide')}
          </a>
          {l10n('nearby.text.matchesIndicatePromising')}
        </p>
      )}
      {kind === 'markets' && (
        <div className="nearby-controls">
          <Button onClick={() => openCommodities('Sell', mineral, c?.system?.StarSystem)}>
            {l10n('nearby.message.commodities', { mineral })}
          </Button>
          <label className="field">
            {l10n('nearby.text.maximumObservationAge')}
            <input
              type="number"
              min={1}
              max={168}
              value={maxAge}
              onChange={(e) => setMaxAge(Math.min(168, Math.max(1, Number(e.target.value))))}
            />
          </label>
          <label className="field">
            {l10n('nearby.text.cargoSellTonnes')}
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
            {l10n('nearby.message.reference', {
              system: lastSearch?.system,
              radius: lastSearch?.radius,
              value3: formatNumber(data?.count),
              value4: ' ',
              value5: page + 1,
              value6:
                lastSearch?.state && lastSearch.state !== 'All' ? ` · ${lastSearch.state}` : '',
              value7:
                lastSearch?.mineral && (hge || ['markets', 'hotspots'].includes(kind))
                  ? ` · ${lastSearch.mineral}`
                  : '',
            })}
          </p>
          {(hge || mining) && <p className="subtle">{l10n('nearby.text.nearbyMatchingReports')}</p>}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {kind === 'systems' ? (
                    <>
                      <th>{l10n('nearby.text.systemDistance')}</th>
                      <th>{l10n('nearby.text.matchingFactionConditions')}</th>
                      <th>{l10n('nearby.text.populationPermit')}</th>
                      <th>{l10n('nearby.text.recordUpdated')}</th>
                    </>
                  ) : kind === 'traders' ? (
                    <>
                      <th>{l10n('nearby.text.stationSystem')}</th>
                      <th>{l10n('nearby.text.distanceArrival')}</th>
                      <th>{l10n('nearby.text.categoryPads')}</th>
                      <th>{l10n('nearby.text.recordUpdated')}</th>
                    </>
                  ) : kind === 'hotspots' ? (
                    <>
                      <th>{l10n('nearby.text.systemRing')}</th>
                      <th>{l10n('nearby.text.distanceArrival')}</th>
                      <th>{l10n('nearby.text.reportedHotspotComposition')}</th>
                      <th>{l10n('nearby.text.signalObservation')}</th>
                    </>
                  ) : (
                    <>
                      <th>{l10n('nearby.text.marketSystem')}</th>
                      <th>{l10n('nearby.text.priceDemand')}</th>
                      <th>{l10n('nearby.text.distancePads')}</th>
                      <th>{l10n('nearby.text.marketObservation')}</th>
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
                        {hge && (
                          <small className="orange">{l10n('nearby.text.predictedCandidate')}</small>
                        )}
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
                              {f.allegiance || l10n('common:status.unknown')} ·{' '}
                              {(f.active_states?.length
                                ? f.active_states
                                : [f.state || 'Unknown']
                              ).join(', ')}
                            </small>
                          </div>
                        ))}
                      </td>
                      <td>
                        {r.population == null
                          ? l10n('common:status.unknown')
                          : formatNumber(r.population)}
                        <small>
                          {r.needs_permit == null
                            ? l10n('nearby.text.permitUnknown')
                            : r.needs_permit
                              ? l10n('nearby.text.permitRequired')
                              : l10n('nearby.text.noPermitReported')}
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
                        <small>
                          {l10n('nearby.message.ls', {
                            value: formatNumber(r.distance_to_arrival),
                          })}
                        </small>
                      </td>
                      <td>
                        {r.material_trader || l10n('common:status.unknown')}
                        <small>
                          {padSize(r)} ·{' '}
                          {r.is_planetary == null
                            ? l10n('nearby.text.landingUnknown')
                            : r.is_planetary
                              ? l10n('nearby.text.planetary')
                              : l10n('nearby.text.orbital')}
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
                        {formatNumber(r.distance)} LY
                        <small>
                          {l10n('nearby.message.ls', { value: formatNumber(r.arrival) })}
                        </small>
                      </td>
                      <td>
                        {r.mineral} × {r.count}
                        <small>{r.composition || l10n('nearby.text.compositionUnknown')}</small>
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
                        {cargo > r.demand && (
                          <small className="orange">{l10n('nearby.text.demandBelowCargo')}</small>
                        )}
                      </td>
                      <td>
                        {formatNumber(r.sell_price)}
                        {l10n('nearby.text.crT')}
                        <small>
                          {l10n('nearby.message.demand', { value: formatNumber(r.demand) })}
                        </small>
                        {cargo > 0 && (
                          <small>
                            {l10n('nearby.message.listedGross', {
                              value: formatNumber(r.sell_price * Math.min(cargo, r.demand)),
                            })}
                          </small>
                        )}
                      </td>
                      <td>
                        {formatNumber(r.distance)} LY
                        <small>
                          {l10n('nearby.message.pads', {
                            value: formatNumber(r.distance_to_arrival),
                            r: padSize(r),
                          })}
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
              {l10n('nearby.action.previous')}
            </Button>
            <Button
              variant="outline"
              disabled={
                busy || !enabled || demo || page >= 19 || (page + 1) * 50 >= result.data.count
              }
              onClick={() => void search(page + 1, false, true)}
            >
              {l10n('common:actions.next')}
              <ArrowRight size={14} />
            </Button>
          </div>
          {kind === 'markets' && (
            <p className="subtle">{l10n('nearby.text.nearbyMarketsRecent')}</p>
          )}
          <Source result={result} />
        </>
      )}
    </Panel>
  );
}
