import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { queryEdsm } from '../lib/edsm';
import {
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
import type { Commander, Page } from '../lib/types';
import { currentStation, stationKind, stationTypeKey } from '../lib/station-location';
import { matchStationReport, stationServices } from '../lib/station-services';
import { record, text } from '../lib/source-row';
import { stationBackground } from '../lib/console-artwork';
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
type ServiceTile = { id: string; label: string; icon: string; available: boolean; page?: Page };
function StationServiceTile({ service }: { service: ServiceTile }) {
  const { t: l10n } = useTranslation('dashboard');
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
        <button
          onClick={() => service.page && navigate(service.page)}
          title={l10n('stationServiceTile.title.open', { page: service.page })}
        >
          {content}
        </button>
      ) : (
        <span
          title={
            service.available ? service.label : l10n('stationServiceTile.title.notListedAvailable')
          }
        >
          {content}
          {!service.available && <small>{l10n('stationServiceTile.text.notListed')}</small>}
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
  const { t: l10n } = useTranslation(['dashboard', 'common']);
  const station = currentStation(c, demo),
    favoriteStations = useApp((s) => s.favoriteStations),
    toggleFavorite = useApp((s) => s.toggleFavoriteStation),
    showUnavailable = useApp((s) => s.showUnavailableServices);
  const system = station?.StarSystem ?? '';
  const reports = useQuery({
    queryKey: ['EDSM', 'stations', system, externalEnabled],
    queryFn: () => queryEdsm('stations', system),
    enabled: externalEnabled && !demo && !!station,
    staleTime: 60 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  if (!station)
    return (
      <Panel
        title={l10n('dockedLocation.title.currentLocationNot')}
        icon={Building2}
        className="location-undocked"
      >
        <div className="undocked-location">
          <ScanLine size={18} aria-hidden="true" />
          <span>
            {c?.system?.StarSystem
              ? l10n('dockedLocation.text.noCurrentDocked', { StarSystem: c.system.StarSystem })
              : l10n('dockedLocation.text.awaitingLocationTelemetry')}
          </span>
        </div>
      </Panel>
    );
  const report = externalEnabled && !demo ? matchStationReport(reports.data, station) : null;
  const stationType = station.StationType ?? text(report?.row.type);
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
      label(station.StationFaction?.Name ?? record(report?.row.controllingFaction)?.name),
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
  const tradersTile: ServiceTile = {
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
      title={
        station.OnFoot === true
          ? l10n('dockedLocation.title.currentLocationFoot')
          : l10n('dockedLocation.title.stationDockedAt')
      }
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
                  aria-label={l10n(
                    favoriteStations.includes(stationFavoriteKey)
                      ? 'dockedLocation.accessible.unstarStation'
                      : 'dockedLocation.accessible.starStation',
                    { StationName: station.StationName },
                  )}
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
                    ? l10n('dockedLocation.title.stationTypeEdsm')
                    : l10n('dockedLocation.title.stationTypeJournal')
                }
              >
                <strong>
                  {['coriolis', 'orbis', 'ocellus'].includes(stationTypeKey(stationType))
                    ? l10n('dockedLocation.text.starport', {
                        value: label(stationTypeKey(stationType)),
                      })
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
              <span>{l10n('dockedLocation.text.arrivalStar')}</span>
              <strong>
                {typeof arrivalDistance === 'number' &&
                Number.isFinite(arrivalDistance) &&
                arrivalDistance >= 0
                  ? l10n('dockedLocation.text.ls', {
                      arrivalDistance: formatNumber(arrivalDistance),
                    })
                  : l10n('common:status.unknown')}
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
                <dt>{l10n('dockedLocation.text.stationState')}</dt>
                <dd>{label(station.StationState)}</dd>
              </div>
            )}
            {pads && (
              <div className="station-extra-fact">
                <dt>{l10n('dockedLocation.text.landingPads')}</dt>
                <dd>
                  {(['Small', 'Medium', 'Large'] as const)
                    .filter((size) => Number.isInteger(pads[size]) && pads[size] >= 0)
                    .map((size) => `${size[0]} ${pads[size]}`)
                    .join(' · ') || l10n('common:status.unknown')}
                </dd>
              </div>
            )}
            {station.Taxi === true && (
              <div className="station-extra-fact">
                <dt>{l10n('dockedLocation.text.transport')}</dt>
                <dd>{l10n('dockedLocation.text.taxiArrival')}</dd>
              </div>
            )}
          </dl>
          <div className="docked-services-heading">
            <h4>{l10n('dockedLocation.heading.stationServices')}</h4>
            <small>
              {services.known
                ? demo
                  ? l10n('dockedLocation.text.simulatedRecord')
                  : services.fromJournal
                    ? l10n('dockedLocation.text.journalConfirmed')
                    : l10n('dockedLocation.text.communityReported')
                : l10n('dockedLocation.text.servicesUnknown')}
            </small>
          </div>
          {services.known ? (
            <>
              <ul
                className="docked-services"
                aria-label={l10n('dockedLocation.accessible.stationServices')}
              >
                {mainServices
                  .filter((s) => s.available || showUnavailable)
                  .map((service) => (
                    <StationServiceTile key={service.id} service={service} />
                  ))}
              </ul>
              <h4 className="reference-traders-heading">
                {l10n('dockedLocation.heading.availableTradersServices')}
              </h4>
              <ul
                className="docked-services reference-trader-services"
                aria-label={l10n('dockedLocation.accessible.availableTradersServices')}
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
                    <span>{l10n('dockedLocation.text.noTraderService')}</span>
                  </li>
                )}
              </ul>
            </>
          ) : (
            <p className="station-services-unknown">
              {l10n('dockedLocation.text.noVerifiedService')}
            </p>
          )}
          {services.known &&
            !services.primary.some((s) => s.available) &&
            !services.other.length && (
              <p className="station-services-unknown">
                {l10n('dockedLocation.text.noServicesListed')}
              </p>
            )}
          <div className="station-evidence">
            <span>
              {l10n('dockedLocation.message.journal', {
                value: formatTime(station.evidence?.observed_at),
              })}
            </span>
            {station.services_evidence && (
              <span>
                {l10n('dockedLocation.message.servicesRecorded', {
                  value: formatTime(station.services_evidence.observed_at),
                })}
              </span>
            )}
            {report && (
              <span title={report.source.warning ?? undefined}>
                {l10n('dockedLocation.message.edsmCommunityReported', {
                  value: ' ',
                  value2: formatTime(
                    text(record(report.row.updateTime)?.information) ?? report.source.retrieved_at,
                  ),
                })}
              </span>
            )}
            {reports.isFetching && (
              <span role="status">{l10n('dockedLocation.text.checkingOptedStation')}</span>
            )}
            {externalEnabled && reports.isError && (
              <span>{l10n('dockedLocation.text.communityDataUnavailable')}</span>
            )}
            <span className="station-artwork-caption">
              {l10n('dockedLocation.text.thematic')}{' '}
              {type === 'surface'
                ? l10n('dockedLocation.text.surface')
                : type === 'orbital'
                  ? l10n('dockedLocation.text.orbital')
                  : l10n('dockedLocation.text.location')}{' '}
              {l10n('dockedLocation.text.illustration')}
            </span>
          </div>
        </div>
      </div>
    </Panel>
  );
}
