import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, CircleDot, Globe2, Orbit } from 'lucide-react';
import type { Commander, JournalRecord, Page, ProviderResult } from '../lib/types';
import { command } from '../lib/bridge';
import { errorText, formatNumber, formatTime, humanize } from '../lib/utils';
import { useApp } from '../lib/store';
import type { HgeCandidateScan } from '../lib/hge-candidates';
import { PredictedHgeCandidates } from './PredictedHgeCandidates';
import { NearbyMiningSpots } from './NearbyMiningSpots';
import type { MiningSpotScan } from '../lib/mining-spots';
import { Empty } from './records';
import { coordinates } from '../lib/routes';
import { CurrentShipBanner } from './CurrentShipBanner';
import { Button } from './ui/button';

function MiniPanel({
  title,
  page,
  children,
  note,
  className = '',
}: {
  title: string;
  page?: Page;
  children: ReactNode;
  note?: string;
  className?: string;
}) {
  const navigate = useApp((s) => s.setPage);
  return (
    <section className={`intelligence-panel ${className}`}>
      <div className="intelligence-heading">
        <h3>{title}</h3>
        {page && (
          <button
            aria-label={`Open ${title}`}
            title={note || `Open ${title}`}
            onClick={() => navigate(page)}
          >
            <ArrowRight size={13} />
          </button>
        )}
      </div>
      <div className="intelligence-body">{children}</div>
    </section>
  );
}
export function CommandSystem({
  c,
  demo,
  spanshEnabled = false,
  hgeCandidates,
  miningSpots,
}: {
  c?: Commander;
  demo: boolean;
  spanshEnabled?: boolean;
  hgeCandidates?: HgeCandidateScan;
  miningSpots?: MiningSpotScan;
}) {
  const system = c?.system;
  const summaryRef = useRef<HTMLDivElement>(null);
  const factionRef = useRef<HTMLElement>(null);
  const stationRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const summary = summaryRef.current;
    const faction = factionRef.current;
    const station = stationRef.current;
    if (!summary || !faction || !station) return;
    let active = true;
    const align = () => {
      if (!active) return;
      const width = faction.getBoundingClientRect().right - station.getBoundingClientRect().left;
      if (width > 0) {
        const value = `${width}px`;
        if (station.style.getPropertyValue('--station-aligned-width') !== value)
          station.style.setProperty('--station-aligned-width', value);
      }
    };
    align();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(align);
    observer?.observe(summary);
    observer?.observe(faction);
    window.addEventListener('resize', align);
    document.fonts?.ready.then(align);
    return () => {
      active = false;
      observer?.disconnect();
      window.removeEventListener('resize', align);
    };
  }, [system?.StarSystem, system?.SystemFaction?.Name]);
  const position = coordinates(system?.StarPos);
  const controlling = (system?.Factions ?? []).find(
    (f: JournalRecord) => f.Name === system?.SystemFaction?.Name,
  );
  const state =
    system?.SystemFaction?.FactionState ?? controlling?.FactionState ?? system?.SystemState;
  return (
    <>
      {system?.StarSystem ? (
        <div className="command-system-banner">
          <div className="command-system-summary" ref={summaryRef}>
            <div className="command-system-identity">
              <div className="orbit-graphic">
                <Orbit size={35} strokeWidth={1} />
              </div>
              <div>
                <h3 className="system-name">{system.StarSystem}</h3>
                <div className="system-security">
                  {humanize(system.SystemAllegiance)} <span>·</span>{' '}
                  {system.SystemSecurity_Localised || humanize(system.SystemSecurity)}{' '}
                  {state && (
                    <span className="system-state">
                      <i />
                      {humanize(state)}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <section
              className="command-system-details"
              aria-label="System details"
              title={`Journal observation: ${formatTime(system.evidence?.observed_at)}${demo ? ' · Simulated replay' : ''}`}
            >
              <div className="data-lines">
                <div>
                  <span>Economy</span>
                  <strong>
                    {system.SystemEconomy_Localised || humanize(system.SystemEconomy)}
                  </strong>
                </div>
                <div>
                  <span>Population</span>
                  <strong>{formatNumber(system.Population)}</strong>
                </div>
                <div>
                  <span>Coordinates</span>
                  <strong>{position?.map((n) => n.toFixed(2)).join(' / ') || 'Unknown'}</strong>
                </div>
                <div>
                  <span>Controlling faction</span>
                  <strong className="controlling-faction-name" ref={factionRef}>
                    {system.SystemFaction?.Name || 'Unknown'}
                  </strong>
                </div>
              </div>
            </section>
            <section
              className="command-station"
              ref={stationRef}
              aria-label="Current station"
              title={
                system.StationName && system.DistFromStarLS != null
                  ? `${formatNumber(system.DistFromStarLS)} Ls from the arrival star`
                  : undefined
              }
            >
              <div className="station-orbit" aria-hidden="true">
                <Orbit size={32} strokeWidth={1} />
              </div>
              <div className="station-description">
                <small>
                  {system.StationName && system.StationType
                    ? humanize(system.StationType)
                    : 'Station'}
                </small>
                <strong>{system.StationName || 'In flight / unknown'}</strong>
              </div>
            </section>
          </div>
          <CurrentShipBanner c={c} />
        </div>
      ) : (
        <Empty
          text="Awaiting system telemetry"
          detail="Connect journals to establish your location."
          page="Settings"
        />
      )}
      <div className="system-intelligence-grid">
        <MiniPanel title="Faction Influence" page="Live Galaxy" className="intel-factions">
          {(system?.Factions ?? []).slice(0, 3).map((f: JournalRecord) => {
            const known =
              typeof f.Influence === 'number' &&
              Number.isFinite(f.Influence) &&
              f.Influence >= 0 &&
              f.Influence <= 1;
            return (
              <div className="command-faction" key={f.Name}>
                <div>
                  <CircleDot size={14} />
                  <span>{f.Name}</span>
                  <strong>{known ? `${formatNumber(f.Influence * 100)}%` : 'Unknown'}</strong>
                </div>
                {known && (
                  <div className="track">
                    <i style={{ width: `${f.Influence * 100}%` }} />
                  </div>
                )}
              </div>
            );
          })}
          {!system?.Factions?.length && (
            <p className="intel-empty">No faction snapshot recorded.</p>
          )}
        </MiniPanel>
        <MiniPanel
          title="Predicted HGE Candidates"
          page="HGE Finder"
          note="8 materials"
          className="intel-hge"
        >
          <PredictedHgeCandidates scan={hgeCandidates} c={c} demo={demo} enabled={spanshEnabled} />
        </MiniPanel>
        <MiniPanel title="Mining Hotspots" page="Mining" className="intel-mining">
          <NearbyMiningSpots scan={miningSpots} c={c} demo={demo} enabled={spanshEnabled} />
        </MiniPanel>
      </div>
    </>
  );
}
export function CommandTraders({
  c,
  demo,
  enabled,
}: {
  c?: Commander;
  demo: boolean;
  enabled: boolean;
}) {
  const [category, setCategory] = useState('Encoded'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [result, setResult] = useState<ProviderResult | null>(null);
  const navigate = useApp((s) => s.setPage);
  const generation = useRequestGeneration();
  async function search() {
    if (busy || !enabled || demo || !c?.system?.StarSystem) return;
    const ticket = generation.current;
    setBusy(true);
    setError('');
    try {
      const data = await command<ProviderResult>('query_spansh', {
        search: { kind: 'traders', system: c.system.StarSystem, radius: 100, category },
        refresh: false,
      });
      if (generation.current === ticket) setResult(data);
    } catch (e) {
      if (generation.current === ticket) setError(errorText(e));
    } finally {
      if (generation.current === ticket) setBusy(false);
    }
  }
  return (
    <div
      className="command-traders"
      title={
        result
          ? `${Date.parse(result.expires_at) < Date.now() ? 'Stale cache' : result.classification === 'CACHED' ? 'Cached report' : 'Community report'} · Retrieved ${formatTime(result.retrieved_at)}. ${result.warning ?? ''}`
          : undefined
      }
    >
      <div className="command-trader-tabs" role="group" aria-label="Trader category">
        {['Encoded', 'Manufactured', 'Raw'].map((type) => (
          <button
            key={type}
            className={category === type ? 'active' : ''}
            aria-pressed={category === type}
            disabled={busy}
            onClick={() => {
              setCategory(type);
              setResult(null);
              setError('');
            }}
          >
            {type}
          </button>
        ))}
      </div>
      <div className="command-trader-reference">
        <span>Nearest locations</span>
        <small>{c?.system?.StarSystem || 'Location unknown'} · 100 LY</small>
      </div>
      {result ? (
        <>
          {(result.data.results ?? []).slice(0, 4).map((station: JournalRecord) => (
            <button
              key={station.id}
              className="command-trader-row"
              onClick={() => navigate('Traders')}
              title={`${station.name} · ${station.system_name} · Station updated ${formatTime(station.updated_at)}`}
            >
              <Globe2 size={14} />
              <span>
                {station.name}
                <small>{station.system_name}</small>
              </span>
              <strong>{formatNumber(station.distance)} LY</strong>
              <ArrowRight size={12} />
            </button>
          ))}
          {!result.data.results?.length && (
            <p className="intel-empty">No matching community reports within 100 LY.</p>
          )}
        </>
      ) : (
        <p className="intel-empty">
          {demo
            ? 'Community searches are disabled in replay.'
            : !enabled
              ? 'Enable Spansh searches to find nearby traders.'
              : 'Search reported traders near your journal position.'}
        </p>
      )}
      {error && (
        <p className="error-line" role="alert">
          {error}
        </p>
      )}
      <div className="command-trader-actions">
        <Button
          size="sm"
          variant="outline"
          disabled={!enabled || demo || !c?.system?.StarSystem || busy}
          onClick={() => void search()}
        >
          {busy ? 'Searching…' : 'Find Nearest'}
        </Button>
        <button className="command-text-link" onClick={() => navigate('Traders')}>
          View All Traders <ArrowRight size={12} />
        </button>
      </div>
    </div>
  );
}
// Discard pending provider responses after a journal-origin/consent keyed unmount.
function useRequestGeneration() {
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current += 1;
    },
    [],
  );
  return generation;
}
