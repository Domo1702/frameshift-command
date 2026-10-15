import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Binary,
  Box,
  Boxes,
  Building2,
  CircleDot,
  CircleHelp,
  Cpu,
  Crosshair,
  Database,
  Dna,
  Fuel,
  Gem,
  Hammer,
  Hexagon,
  LifeBuoy,
  Map,
  Mountain,
  Network,
  Orbit,
  Package,
  ScanLine,
  Ship,
  Users,
  Wrench,
  Star,
  type LucideIcon,
} from 'lucide-react';
import type { Commander, Page, ProviderResult } from '../lib/types';
import { currentStation, stationKind, stationTypeKey } from '../lib/station-location';
import { matchStationReport, stationServices } from '../lib/station-services';
import { stationBackground } from '../lib/console-artwork';
import { command } from '../lib/bridge';
import { formatNumber, formatTime, humanize } from '../lib/utils';
import { useApp } from '../lib/store';
import { Panel } from './ui/panel';
import { LocationArtwork } from './LocationArtwork';
import { ConsoleArtworkStatus } from './ConsoleArtworkStatus';

const serviceIcons: Record<string, LucideIcon> = {
  repair: Wrench,
  fuel: Fuel,
  rearm: Crosshair,
  outfitting: Hammer,
  ship: Ship,
  market: Package,
  missions: ScanLine,
  contacts: Users,
  map: Map,
  biology: Dna,
  factors: Building2,
  rescue: LifeBuoy,
  trader: Database,
  technology: Cpu,
};
const label = (value: unknown) =>
  typeof value === 'string' && value.trim()
    ? humanize(value.replace(/^\$(?:government|economy)_/i, ''))
    : 'Unknown';
function StationServiceTile({
  service,
}: {
  service: { id: string; label: string; icon: string; available: boolean; page?: string };
}) {
  const navigate = useApp((s) => s.setPage);
  const Icon = service.label.startsWith('Raw Material')
    ? Gem
    : service.label.startsWith('Manufactured Material')
      ? Boxes
      : service.label.startsWith('Encoded Material')
        ? Binary
        : service.label.startsWith('Guardian Technology')
          ? Hexagon
          : (serviceIcons[service.icon] ?? CircleHelp);
  const content = (
    <>
      <Icon size={23} aria-hidden="true" />
      <span>{service.label}</span>
    </>
  );
  return (
    <li data-service={service.id} className={service.available ? 'available' : 'not-listed'}>
      {service.available && service.page ? (
        <button onClick={() => navigate(service.page as Page)} title={`Open ${service.page}`}>
          {content}
        </button>
      ) : (
        <span
          title={
            service.available
              ? service.label
              : 'Not listed in the available observation; availability is unknown'
          }
        >
          {content}
          {!service.available && <small>Not listed</small>}
        </span>
      )}
    </li>
  );
}
export function DockedLocation({
  c,
  demo,
  externalEnabled,
}: {
  c?: Commander;
  demo: boolean;
  externalEnabled: boolean;
}) {
  const station = currentStation(c, demo),
    favoriteStations = useApp((s) => s.favoriteStations),
    toggleFavorite = useApp((s) => s.toggleFavoriteStation),
    showUnavailable = useApp((s) => s.showUnavailableServices);
  const system = station?.StarSystem ?? '';
  const reports = useQuery({
    queryKey: ['EDSM', 'stations', system, externalEnabled],
    queryFn: () =>
      command<ProviderResult>('query_galaxy', { kind: 'stations', system, refresh: false }),
    enabled: externalEnabled && !demo && !!station,
    staleTime: 60 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  if (!station)
    return (
      <Panel title="CURRENT LOCATION — NOT DOCKED" icon={Building2} className="location-undocked">
        <div className="undocked-location">
          <ScanLine size={18} aria-hidden="true" />
          <span>
            {c?.system?.StarSystem
              ? `${c.system.StarSystem} · No current docked station observation`
              : 'Awaiting location telemetry'}
          </span>
        </div>
      </Panel>
    );
  const report = externalEnabled && !demo ? matchStationReport(reports.data, station) : null;
  const stationType = station.StationType ?? report?.row.type;
  const services = stationServices(station, report),
    type = stationKind(stationType);
  const economies = Array.isArray(station.StationEconomies)
    ? [
        ...new Set(
          station.StationEconomies.map((e) => label(e.Name_Localised ?? e.Name)).filter(
            (v) => v !== 'Unknown',
          ),
        ),
      ].join(' / ')
    : '';
  const arrivalDistance = station.DistFromStarLS ?? report?.row.distanceToArrival;
  const stationIcons: Record<string, LucideIcon> = {
    coriolis: Box,
    orbis: Orbit,
    ocellus: CircleDot,
    outpost: Network,
    asteroidbase: Mountain,
    fleetcarrier: Ship,
  };
  const icon =
    type === 'surface' ? Building2 : (stationIcons[stationTypeKey(stationType)] ?? CircleHelp);
  const StationIcon = icon;
  const facts = [
    [
      'Faction',
      label(
        station.StationFaction?.Name ??
          station.StationFaction ??
          report?.row.controllingFaction?.name,
      ),
    ],
    ['Allegiance', label(station.StationAllegiance ?? report?.row.allegiance)],
    [
      'Government',
      label(
        station.StationGovernment_Localised ?? station.StationGovernment ?? report?.row.government,
      ),
    ],
    [
      'Economy',
      economies ||
        label(station.StationEconomy_Localised ?? station.StationEconomy ?? report?.row.economy),
    ],
  ];
  const pads = station.LandingPads;
  const stationFavoriteKey = `${station.StarSystem}:${station.MarketID ?? station.StationName}`;
  const traderServices = services.primary.filter((s) =>
    ['materialtrader', 'techbroker'].includes(s.id),
  );
  const regular = services.primary.filter((s) => !['materialtrader', 'techbroker'].includes(s.id));
  const tradersTile = {
    id: 'traders',
    label: 'Traders',
    icon: 'trader',
    page: 'Traders',
    available: traderServices.some((s) => s.available),
  };
  const serviceOrder = [
    'repair',
    'refuel',
    'rearm',
    'outfitting',
    'shipyard',
    'commodities',
    'missions',
    'contacts',
    'traders',
    'exploration',
    'crewlounge',
    'facilitator',
  ];
  const mainServices = [...regular, tradersTile].sort(
    (a, b) =>
      (serviceOrder.includes(a.id) ? serviceOrder.indexOf(a.id) : 100) -
      (serviceOrder.includes(b.id) ? serviceOrder.indexOf(b.id) : 100),
  );
  return (
    <Panel
      title={station.OnFoot === true ? 'CURRENT LOCATION — ON FOOT' : 'STATION DOCKED AT'}
      icon={Building2}
      className="docked-location-panel"
      action={<ConsoleArtworkStatus kind="station" />}
    >
      <div
        className={`docked-location-content location-${type}`}
        data-station={station.StationName}
      >
        <LocationArtwork
          src={stationBackground(c, { ...station, StationType: stationType })}
          className="docked-location-art"
          fallback={null}
        />
        <div className="docked-location-foreground">
          <div className="docked-station-heading">
            <span className="station-type-icon">
              <StationIcon size={29} aria-hidden="true" />
            </span>
            <div>
              <div className="reference-station-title">
                <h3>{station.StationName}</h3>
                <button
                  className="system-favorite"
                  aria-label={`${favoriteStations.includes(stationFavoriteKey) ? 'Unstar' : 'Star'} station ${station.StationName}`}
                  aria-pressed={favoriteStations.includes(stationFavoriteKey)}
                  onClick={() => toggleFavorite(stationFavoriteKey)}
                >
                  <Star
                    size={17}
                    fill={favoriteStations.includes(stationFavoriteKey) ? 'currentColor' : 'none'}
                  />
                </button>
              </div>
              <p
                title={
                  !station.StationType && report
                    ? 'Station type from EDSM community report'
                    : 'Station type from journal'
                }
              >
                <strong>
                  {['coriolis', 'orbis', 'ocellus'].includes(stationTypeKey(stationType))
                    ? `${label(stationTypeKey(stationType))} Starport`
                    : label(stationType)}
                </strong>
                <span>
                  {' '}
                  |{' '}
                  {station.Body && station.Body !== station.StationName
                    ? `${type === 'surface' ? 'On' : 'Orbiting'} ${station.Body}`
                    : station.StarSystem}
                </span>
              </p>
            </div>
            <div className="station-arrival-distance">
              <span>From arrival star</span>
              <strong>
                {typeof arrivalDistance === 'number' &&
                Number.isFinite(arrivalDistance) &&
                arrivalDistance >= 0
                  ? `${formatNumber(arrivalDistance)} Ls`
                  : 'Unknown'}
              </strong>
            </div>
          </div>
          <dl className="docked-station-facts">
            {facts.map(([key, value]) => (
              <div key={key} className={key === 'Economy' ? 'station-extra-fact' : undefined}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
            {station.StationState && (
              <div className="station-extra-fact">
                <dt>Station state</dt>
                <dd>{label(station.StationState)}</dd>
              </div>
            )}
            {pads && (
              <div className="station-extra-fact">
                <dt>Landing pads</dt>
                <dd>
                  {['Small', 'Medium', 'Large']
                    .filter(
                      (size) =>
                        typeof pads[size] === 'number' &&
                        Number.isInteger(pads[size]) &&
                        pads[size] >= 0,
                    )
                    .map((size) => `${size[0]} ${pads[size]}`)
                    .join(' · ') || 'Unknown'}
                </dd>
              </div>
            )}
            {station.Taxi === true && (
              <div className="station-extra-fact">
                <dt>Transport</dt>
                <dd>Taxi arrival</dd>
              </div>
            )}
          </dl>
          <div className="docked-services-heading">
            <h4>Station services</h4>
            <small>
              {services.known
                ? demo
                  ? 'Simulated record'
                  : services.fromJournal
                    ? 'Journal Confirmed'
                    : 'Community Reported'
                : 'Services unknown'}
            </small>
          </div>
          {services.known ? (
            <>
              <ul className="docked-services" aria-label="Station services">
                {mainServices
                  .filter((s) => s.available || showUnavailable)
                  .map((service) => (
                    <StationServiceTile key={service.id} service={service} />
                  ))}
              </ul>
              <h4 className="reference-traders-heading">Available Traders &amp; Services</h4>
              <ul
                className="docked-services reference-trader-services"
                aria-label="Available traders and services"
              >
                {traderServices
                  .filter((s) => s.available || showUnavailable)
                  .map((service) => (
                    <StationServiceTile key={service.id} service={service} />
                  ))}
                {services.other.map((service) => (
                  <StationServiceTile key={service.id} service={{ ...service, icon: 'other' }} />
                ))}
                {!traderServices.some((s) => s.available) && !services.other.length && (
                  <li className="station-traders-unknown">
                    <span>No trader service recorded</span>
                  </li>
                )}
              </ul>
            </>
          ) : (
            <p className="station-services-unknown">
              No verified service list available. Facilities are not inferred from station type.
            </p>
          )}
          {services.known &&
            !services.primary.some((s) => s.available) &&
            !services.other.length && (
              <p className="station-services-unknown">No services listed in this observation.</p>
            )}
          <div className="station-evidence">
            <span>Journal · {formatTime(station.evidence?.observed_at)}</span>
            {station.services_evidence && (
              <span>Services recorded {formatTime(station.services_evidence.observed_at)}</span>
            )}
            {report && (
              <span title={report.source.warning}>
                EDSM Community Reported ·{' '}
                {formatTime(report.row.updateTime?.information ?? report.source.retrieved_at)}
              </span>
            )}
            {reports.isFetching && <span role="status">Checking opted-in station reports…</span>}
            {externalEnabled && reports.isError && (
              <span>Community data unavailable · journal retained</span>
            )}
            <span className="station-artwork-caption">
              Thematic{' '}
              {type === 'surface' ? 'surface' : type === 'orbital' ? 'orbital' : 'location'}{' '}
              illustration
            </span>
          </div>
        </div>
      </div>
    </Panel>
  );
}
