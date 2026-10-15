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
    navigate = useApp((s) => s.setPage),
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
  return (
    <Panel
      title={station.OnFoot === true ? 'CURRENT LOCATION — ON FOOT' : 'STATION DOCKED AT'}
      icon={Building2}
      className="docked-location-panel"
      action={
        <span className="station-observation-status">
          {demo ? 'Simulated journal' : 'Journal observation'}
        </span>
      }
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
              <h3>{station.StationName}</h3>
              <p
                title={
                  !station.StationType && report
                    ? 'Station type from EDSM community report'
                    : 'Station type from journal'
                }
              >
                {label(stationType)}
                <span> · {station.StarSystem}</span>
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
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
            {station.StationState && (
              <div>
                <dt>Station state</dt>
                <dd>{label(station.StationState)}</dd>
              </div>
            )}
            {pads && (
              <div>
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
              <div>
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
            <ul className="docked-services" aria-label="Station services">
              {services.primary
                .filter((s) => s.available || showUnavailable)
                .map((service) => {
                  const Icon = service.label.startsWith('Raw Material')
                    ? Gem
                    : service.label.startsWith('Manufactured Material')
                      ? Boxes
                      : service.label.startsWith('Encoded Material')
                        ? Binary
                        : service.label.startsWith('Guardian Technology')
                          ? Hexagon
                          : (serviceIcons[service.icon] ?? CircleHelp);
                  const page = 'page' in service ? (service.page as Page) : undefined;
                  const content = (
                    <>
                      <Icon size={18} aria-hidden="true" />
                      <span>{service.label}</span>
                    </>
                  );
                  return (
                    <li key={service.id} className={service.available ? 'available' : 'not-listed'}>
                      {service.available && page ? (
                        <button onClick={() => navigate(page)} title={`Open ${page}`}>
                          {content}
                          <ArrowRight size={12} />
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
                })}
              {services.other.map((service) => (
                <li key={service.id} className="available other-service">
                  <span>
                    <CircleHelp size={18} aria-hidden="true" />
                    {service.label}
                  </span>
                </li>
              ))}
            </ul>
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
