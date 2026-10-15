import { useEffect, useState } from 'react';
import { useApp } from '../lib/store';
import { useQuery } from '@tanstack/react-query';
import { Globe2, Orbit, Radar, RefreshCw, ScanLine } from 'lucide-react';
import type { Commander, JournalRecord, ProviderResult } from '../lib/types';
import { command } from '../lib/bridge';
import { errorText, formatNumber, formatTime } from '../lib/utils';
import { Button } from './ui/button';
import { Panel } from './ui/panel';
import { CurrentSystem, Empty, Provenance, SignalRows } from './records';
import { SearchInput, Tabs, ViewHeading } from './Inventory';
import { Nearby } from './Nearby';
import { MiningLocations } from './MiningLocations';
import { miningCatalogue, miningName, hotspotCommodities } from '../lib/intelligence';
import { localMiningBodies } from '../lib/mining';
export function Galaxy({
  c,
  demo,
  enabled,
  spanshEnabled,
  traders = false,
}: {
  c?: Commander;
  demo: boolean;
  enabled: boolean;
  spanshEnabled: boolean;
  traders?: boolean;
}) {
  const [entered, setEntered] = useState(''),
    [requested, setRequested] = useState<string | null>(null),
    [category, setCategory] = useState('All'),
    [serviceFilter, setServiceFilter] = useState(traders ? 'material' : '');
  const system = requested || c?.system?.StarSystem || '';
  const canFetch = enabled && !!system && !demo;
  const stations = useQuery({
    queryKey: ['EDSM', 'stations', system, enabled],
    queryFn: () =>
      command<ProviderResult>('query_galaxy', { kind: 'stations', system, refresh: false }),
    enabled: canFetch,
  });
  const info = useQuery({
    queryKey: ['EDSM', 'system', system, enabled],
    queryFn: () =>
      command<ProviderResult>('query_galaxy', { kind: 'system', system, refresh: false }),
    enabled: canFetch,
  });
  const [refreshing, setRefreshing] = useState(false),
    [refreshError, setRefreshError] = useState('');
  async function refresh() {
    setRefreshing(true);
    setRefreshError('');
    try {
      await Promise.all([
        command('query_galaxy', { kind: 'stations', system, refresh: true }),
        command('query_galaxy', { kind: 'system', system, refresh: true }),
      ]);
      await Promise.all([stations.refetch(), info.refetch()]);
    } catch (e) {
      setRefreshError(errorText(e));
    } finally {
      setRefreshing(false);
    }
  }
  const rows = ((stations.data?.data.stations ?? []) as JournalRecord[]).filter((s) => {
    const text = JSON.stringify(s).toLowerCase();
    const kind = s.materialTraderType || s.traderType || 'Unknown';
    return (
      (!serviceFilter || text.includes(serviceFilter.toLowerCase())) &&
      (category === 'All' || kind.toLowerCase() === category.toLowerCase())
    );
  });
  return (
    <>
      <ViewHeading
        eyebrow="COMMUNITY GALAXY INTELLIGENCE"
        title={traders ? 'Material Traders' : 'Live Galaxy'}
        detail="Journal observations and external community records keep their own source and freshness."
        action={
          <Button variant="outline" disabled={!canFetch || refreshing} onClick={refresh}>
            <RefreshCw size={15} />
            {refreshing ? 'Refreshing…' : 'Refresh EDSM'}
          </Button>
        }
      />
      {!enabled && (
        <div className="info-banner">
          EDSM lookups are off. Enable system-name sharing in Settings to fetch community station
          and system data.
        </div>
      )}
      {demo && (
        <div className="info-banner">
          Simulated replay does not automatically query external providers. Connect local journals
          to enable EDSM lookups.
        </div>
      )}
      <Nearby c={c} demo={demo} enabled={spanshEnabled} kind={traders ? 'traders' : 'systems'} />
      <Panel title="Journal System Observation" icon={Orbit}>
        <CurrentSystem c={c} demo={demo} />
      </Panel>
      <Panel title="EDSM Lookup" icon={Globe2}>
        <form
          className="filter-toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            if (entered.trim()) setRequested(entered.trim());
          }}
        >
          <SearchInput
            value={entered}
            onChange={setEntered}
            placeholder="System name (defaults to current system)…"
          />
          <Button type="submit" variant="outline">
            Look up system
          </Button>
          <Button
            variant="ghost"
            type="button"
            onClick={() => {
              setRequested(null);
              setEntered('');
            }}
          >
            Use current system
          </Button>
        </form>
        <p className="muted">Lookup: {system || 'No current system'}</p>
        {info.isFetching && <p role="status">Loading community records…</p>}
        {(info.error || stations.error || refreshError) && (
          <p className="error-line">{refreshError || errorText(info.error || stations.error)}</p>
        )}
        {info.data && (
          <>
            <div className="data-lines">
              {Object.entries(info.data.data.information ?? {}).map(([key, value]) => (
                <div key={key}>
                  <span>{key}</span>
                  <strong>{typeof value === 'number' ? formatNumber(value) : String(value)}</strong>
                </div>
              ))}
            </div>
            <Source result={info.data} />
          </>
        )}
      </Panel>
      <Panel
        title={
          traders ? 'Known Trader Services — Selected System' : 'Known Stations — Selected System'
        }
        icon={Globe2}
      >
        <div className="filter-toolbar">
          <SearchInput
            value={serviceFilter}
            onChange={setServiceFilter}
            placeholder="Filter station or service…"
          />
          {traders && (
            <Tabs
              values={['All', 'Raw', 'Manufactured', 'Encoded', 'Unknown']}
              value={category}
              onChange={setCategory}
            />
          )}
        </div>
        {stations.isFetching && <p role="status">Loading station records…</p>}
        {rows.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Station</th>
                  <th>System</th>
                  <th>Arrival distance</th>
                  <th>Type</th>
                  <th>Trader category / pad</th>
                  <th>Services</th>
                  <th>Observation updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id ?? s.name}>
                    <td>{s.name}</td>
                    <td>{system}</td>
                    <td>{formatNumber(s.distanceToArrival)} ls</td>
                    <td>{s.type}</td>
                    <td>
                      {s.materialTraderType || s.traderType || 'Unknown'} /{' '}
                      {s.maxLandingPadSize || 'Unknown'}
                    </td>
                    <td>{(s.otherServices ?? []).join(', ') || 'Unknown'}</td>
                    <td>
                      {s.updateTime
                        ? Object.entries(s.updateTime).map(([kind, time]) => (
                            <small key={kind}>
                              {kind}: {String(time)}
                            </small>
                          ))
                        : 'Unknown'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            text={canFetch ? 'No matching community station records' : 'External data unavailable'}
            detail={
              traders
                ? 'This EDSM panel searches the selected system. Nearby searches are above; trade calculations are in Materials.'
                : 'Missing records are not evidence that a system has no stations.'
            }
          />
        )}{' '}
        {stations.data && <Source result={stations.data} />}
      </Panel>
    </>
  );
}
export function Source({ result }: { result: ProviderResult }) {
  return (
    <div className="provider-source">
      <span className="evidence">
        {result.classification === 'CACHED' ? 'Cached community data' : 'Community reported'}
      </span>
      <span>
        {result.provider} · Retrieved {formatTime(result.retrieved_at)}
      </span>
      <span>Cache expiry {formatTime(result.expires_at)}</span>
      {result.warning && <p>{result.warning}</p>}
    </div>
  );
}
export function Hge({
  c,
  demo,
  spanshEnabled,
}: {
  c?: Commander;
  demo: boolean;
  enabled: boolean;
  spanshEnabled: boolean;
}) {
  const requestedMaterial = useApp((s) => s.hgeMaterial);
  const discovery = useApp((s) => s.discoveryRequest);
  const [mode, setMode] = useState(requestedMaterial ? 'Candidate systems' : 'Confirmed local'),
    [expired, setExpired] = useState(false);
  useEffect(() => {
    if (discovery?.page === 'HGE Finder')
      setMode(discovery.confirmed ? 'Confirmed local' : 'Candidate systems');
  }, [discovery?.serial]);
  return (
    <>
      <ViewHeading
        eyebrow="SIGNAL DISCOVERY"
        title="HGE Finder"
        detail="Confirmed local signals and predicted faction candidates keep separate evidence."
      />
      <Tabs values={['Confirmed local', 'Candidate systems']} value={mode} onChange={setMode} />
      {mode === 'Confirmed local' ? (
        <Panel title="Confirmed Local Signals" icon={Radar}>
          <label className="check">
            <input
              type="checkbox"
              checked={expired}
              onChange={(e) => setExpired(e.target.checked)}
            />
            Include expired observations
          </label>
          <SignalRows c={c} demo={demo} includeExpired={expired} />
          <p className="subtle">
            Expiry uses the original event timestamp and TimeRemaining. An unknown lifetime stays
            unknown.
          </p>
        </Panel>
      ) : (
        <Nearby
          key={discovery?.page === 'HGE Finder' ? discovery.serial : 'default'}
          c={c}
          demo={demo}
          enabled={spanshEnabled}
          kind="systems"
          hge
        />
      )}
    </>
  );
}
export function Mining({
  c,
  demo,
  spanshEnabled,
}: {
  c?: Commander;
  demo: boolean;
  spanshEnabled: boolean;
}) {
  const [scope, setScope] = useState('Current system'),
    [target, setTarget] = useState('All'),
    [search, setSearch] = useState(''),
    [miningMode, setMiningMode] = useState('Asteroid mining');
  const discovery = useApp((s) => s.discoveryRequest);
  useEffect(() => {
    if (discovery?.page === 'Mining') {
      setMiningMode('Asteroid mining');
      setScope('Current system');
      setTarget(discovery.material ?? 'All');
    }
  }, [discovery?.serial]);
  const rows = Object.values(c?.hotspots ?? {}).filter(
    (h) =>
      (scope === 'All observed systems' || h.system === c?.system?.StarSystem) &&
      (target === 'All' || miningName(h.type) === miningName(target)) &&
      `${h.system} ${h.body}`.toLowerCase().includes(search.toLowerCase()),
  );
  const surfaceRows = localMiningBodies(
    Object.values(c?.surface_bodies ?? {}),
    c?.system?.StarSystem ?? '',
    scope === 'All observed systems',
    search,
  );
  return (
    <>
      <ViewHeading
        eyebrow="MINING & SURFACE PROSPECTING"
        title="Mining"
        detail="Find asteroid resources, planetary raw materials and Rhino mining bodies from journal scans and community reports."
      />
      <Tabs
        values={['Asteroid mining', 'Planetary raw materials', 'Rhino surface mining']}
        value={miningMode}
        onChange={setMiningMode}
      />
      <div hidden={miningMode !== 'Asteroid mining'}>
        <Nearby
          key={discovery?.page === 'Mining' ? discovery.serial : 'default'}
          c={c}
          demo={demo}
          enabled={spanshEnabled}
          kind="hotspots"
        />
        <MiningLocations c={c} demo={demo} enabled={spanshEnabled} kind="rings" />
        <Panel title="Recorded Mining Hotspots" icon={ScanLine}>
          <div className="filter-toolbar">
            <Tabs
              values={['Current system', 'All observed systems']}
              value={scope}
              onChange={setScope}
            />
            <label>
              Mineral
              <select
                aria-label="Mining target"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                {[
                  ...new Set([
                    'All',
                    ...hotspotCommodities,
                    ...Object.values(c?.hotspots ?? {}).map(
                      (h) =>
                        hotspotCommodities.find((n) => miningName(n) === miningName(h.type)) ??
                        h.type,
                    ),
                  ]),
                ].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <SearchInput value={search} onChange={setSearch} placeholder="Filter system or ring…" />
          </div>
          {rows.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>System</th>
                    <th>Ring</th>
                    <th>Composition</th>
                    <th>Confirmed hotspot</th>
                    <th>Count</th>
                    <th>Observed</th>
                    <th>Evidence</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((h) => (
                    <tr key={`${h.system}:${h.body}:${h.type}`}>
                      <td>{h.system || 'Unknown'}</td>
                      <td>{h.body}</td>
                      <td>Not recorded here</td>
                      <td>
                        {hotspotCommodities.find((n) => miningName(n) === miningName(h.type)) ??
                          h.type}
                      </td>
                      <td>{h.count}</td>
                      <td>{formatTime(h.evidence?.observed_at)}</td>
                      <td>
                        <Provenance evidence={h.evidence} demo={demo} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              text="No matching confirmed hotspots"
              detail="Scan a ring in game to populate local observations."
            />
          )}
          <p className="subtle">
            Community searches above supplement your journal observations; hotspot counts do not
            establish overlapping hotspots or asteroid yield.
          </p>
        </Panel>
      </div>
      <div hidden={miningMode !== 'Planetary raw materials'}>
        <MiningLocations c={c} demo={demo} enabled={spanshEnabled} kind="raw" />
      </div>
      <div hidden={miningMode !== 'Rhino surface mining'}>
        <MiningLocations c={c} demo={demo} enabled={spanshEnabled} kind="planetary" />
      </div>
      {miningMode !== 'Asteroid mining' && (
        <Panel title="Recorded Planetary Scans" icon={Globe2}>
          <div className="filter-toolbar">
            <Tabs
              values={['Current system', 'All observed systems']}
              value={scope}
              onChange={setScope}
            />
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Filter system, body or raw material…"
            />
          </div>
          {surfaceRows.length > 0 && (
            <p className="muted">
              Showing {formatNumber(Math.min(100, surfaceRows.length))} of{' '}
              {formatNumber(surfaceRows.length)} matching bodies. Refine the filter for more
              records.
            </p>
          )}
          {surfaceRows.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>System / body</th>
                    <th>Raw materials</th>
                    <th>Mapped signals</th>
                    <th>Observed</th>
                  </tr>
                </thead>
                <tbody>
                  {surfaceRows.slice(0, 100).map((b) => (
                    <tr key={`${b.system_address}:${b.body}`}>
                      <td>
                        {b.system || 'Unknown'}
                        <small>{b.body}</small>
                        <small>
                          {b.landable == null
                            ? 'Landing unknown'
                            : b.landable
                              ? 'Landable'
                              : 'Not landable'}
                        </small>
                      </td>
                      <td>
                        {b.materials?.length
                          ? b.materials.map((m: JournalRecord) => (
                              <div key={m.Name}>
                                {miningCatalogue.raw.find((r) => r.symbol === m.Name?.toLowerCase())
                                  ?.name || m.Name}
                                : {formatNumber(m.Percent)}%
                              </div>
                            ))
                          : 'No composition recorded'}
                      </td>
                      <td>
                        {b.signals?.length
                          ? b.signals.map((s: JournalRecord) => (
                              <div key={s.Type}>
                                {s.Type_Localised || s.Type} × {s.Count}
                              </div>
                            ))
                          : 'No mapped signals recorded'}
                      </td>
                      <td>
                        {b.composition_evidence && (
                          <small>
                            Composition {formatTime(b.composition_evidence.observed_at)}
                          </small>
                        )}
                        {b.signal_evidence && (
                          <small>Signals {formatTime(b.signal_evidence.observed_at)}</small>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              text="No planetary scan records"
              detail="Scan a body and map its surface in game. Select All observed systems for historical bodies, or refine the search filter."
            />
          )}
        </Panel>
      )}
      <Nearby c={c} demo={demo} enabled={spanshEnabled} kind="markets" />
    </>
  );
}
