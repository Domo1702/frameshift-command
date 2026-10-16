import { useEffect, useState } from 'react';
import { useApp } from '../lib/store';
import { useQuery } from '@tanstack/react-query';
import { Globe2, Orbit, Radar, RefreshCw } from 'lucide-react';
import type { Commander, JournalRecord, ProviderResult } from '../lib/types';
import { command } from '../lib/bridge';
import { errorText, formatNumber, formatTime } from '../lib/utils';
import { Button } from './ui/button';
import { Panel } from './ui/panel';
import { CurrentSystem, Empty, SignalRows } from './records';
import { SearchInput, Tabs, ViewHeading } from './Inventory';
import { Nearby } from './Nearby';
import { MiningOperations } from './MiningOperations';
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
  return (
    <MiningOperations
      key={`${c?.id ?? 'none'}:${demo}`}
      c={c}
      demo={demo}
      enabled={spanshEnabled}
    />
  );
}
