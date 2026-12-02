import { useEffect, useRef, useState } from 'react';
import { spanshRows } from '../lib/spansh';
import {
  ArrowRight,
  CircleDot,
  Globe2,
  Building2,
  Landmark,
  Users,
  Crosshair,
  Wrench,
} from 'lucide-react';
import type { Commander, ProviderResult } from '../lib/types';
import { command } from '../lib/bridge';
import { errorText, formatNumber, formatTime, humanize } from '../lib/utils';
import { useApp } from '../lib/store';
import { Empty, useNow } from './records';
import { coordinates } from '../lib/routes';
import { Button } from './ui/button';

export function CommandSystem({ c, demo }: { c?: Commander; demo: boolean }) {
  const system = c?.system;
  if (!system?.StarSystem)
    return (
      <Empty
        text="Awaiting system telemetry"
        detail="Connect journals to establish your location."
        page="Settings"
      />
    );
  const position = coordinates(system.StarPos);
  const stationKnown = typeof system.StationName === 'string' && !!system.StationName.trim();
  const servicesKnown =
    stationKnown &&
    typeof system.station_services_name === 'string' &&
    system.station_services_name.trim().toLowerCase() ===
      (system.StationName ?? '').trim().toLowerCase() &&
    system.station_evidence?.provider === (demo ? 'Simulated' : 'Journal') &&
    Number.isFinite(Date.parse(system.station_evidence?.observed_at ?? ''));
  const services =
    servicesKnown && Array.isArray(system.StationServices)
      ? ([
          ...new Set(
            system.StationServices.filter(
              (s: unknown): s is string => typeof s === 'string' && !!s.trim(),
            ),
          ),
        ] as string[])
      : null;
  const label = (value: unknown) =>
    typeof value === 'string' && value.trim()
      ? humanize(value.replace(/^\$government_/, '').replace(/^\$stationservice_/, ''))
      : 'Unknown';
  const facts = [
    { name: 'Controlling faction', value: system.SystemFaction?.Name || 'Unknown', icon: Users },
    {
      name: 'Government',
      value: label(system.SystemGovernment_Localised || system.SystemGovernment),
      icon: Landmark,
    },
    {
      name: 'Economy',
      value:
        [
          system.SystemEconomy_Localised || system.SystemEconomy,
          system.SystemSecondEconomy_Localised || system.SystemSecondEconomy,
        ]
          .filter(Boolean)
          .map(label)
          .join(' / ') || 'Unknown',
      icon: Building2,
    },
    { name: 'Population', value: formatNumber(system.Population), icon: Users },
    {
      name: 'Coordinates',
      value: position?.map((n) => n.toFixed(2)).join(' / ') || 'Unknown',
      icon: Crosshair,
    },
  ];
  return (
    <div className="system-overview">
      <div className="system-station-image">
        <img src="/art/station-strip.png" alt="" />
        <span>{stationKnown ? 'Station artwork' : 'System overview'}</span>
      </div>
      <section
        className="command-system-details"
        aria-label="System details"
        title={`Journal observation: ${formatTime(system.evidence?.observed_at)}${demo ? ' · Simulated replay' : ''}`}
      >
        <div className="system-security-band">
          <span>
            Allegiance <strong>{label(system.SystemAllegiance)}</strong>
          </span>
          <span>
            Security{' '}
            <strong>
              {label(
                system.SystemSecurity_Localised ||
                  system.SystemSecurity?.replace(/^\$SYSTEM_SECURITY_/i, ''),
              )}
            </strong>
          </span>
        </div>
        <dl className="system-facts">
          {facts.map(({ name, value, icon: Icon }) => (
            <div key={name}>
              <dt>
                <Icon size={16} aria-hidden="true" />
                {name}
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="system-station-card" aria-label="Current station">
        <div className="station-card-heading">
          <Building2 size={35} aria-hidden="true" />
          <div>
            <strong>{stationKnown ? system.StationName : 'In flight / unknown'}</strong>
            <span>{stationKnown ? label(system.StationType) : 'Station type unknown'}</span>
          </div>
        </div>
        {stationKnown && system.DistFromStarLS != null && (
          <small>{formatNumber(system.DistFromStarLS)} Ls from arrival star</small>
        )}
        <div
          className="station-services"
          title={`Station observation: ${formatTime(system.station_evidence?.observed_at)}`}
        >
          <h3>Services</h3>
          {services ? (
            services.length ? (
              <ul>
                {services.map((service) => (
                  <li key={service} title={label(service)}>
                    <Wrench size={15} aria-hidden="true" />
                    {label(service)}
                  </li>
                ))}
              </ul>
            ) : (
              <p>No services listed in this record</p>
            )
          ) : (
            <p>Services not recorded</p>
          )}
        </div>
      </section>
      {!!system.Factions?.length && (
        <details className="system-faction-details">
          <summary>Faction influence ({system.Factions.length})</summary>
          <div className="system-faction-list">
            {system.Factions.map((f) => {
              const influence = f.Influence;
              const known =
                influence != null && Number.isFinite(influence) && influence >= 0 && influence <= 1;
              return (
                <div className="command-faction" key={f.Name}>
                  <div>
                    <CircleDot size={14} />
                    <span>{f.Name}</span>
                    <strong>{known ? `${formatNumber(influence * 100)}%` : 'Unknown'}</strong>
                  </div>
                  {known && (
                    <div className="track">
                      <i style={{ width: `${influence * 100}%` }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </details>
      )}
    </div>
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
  // Report expiry needs only minute precision.
  const now = useNow(60_000);
  const stations = spanshRows(result);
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
          ? `${Date.parse(result.expires_at) < now ? 'Stale cache' : result.classification === 'CACHED' ? 'Cached report' : 'Community report'} · Retrieved ${formatTime(result.retrieved_at)}. ${result.warning ?? ''}`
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
          {stations.slice(0, 4).map((station) => (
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
          {!stations.length && (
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
