import { useTranslation } from 'react-i18next';
import { useState, type ReactNode } from 'react';
import {
  Box,
  Building2,
  Crosshair,
  Fuel,
  Globe2,
  Hexagon,
  MapPin,
  Network,
  Orbit,
  Radar,
  Ship,
  Star,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { LocationArtwork } from '../LocationArtwork';
import { StudioModal } from '../studio/StudioModal';
import { CandidateSystemName } from '../Nearby';
import { formatNumber, formatTime } from '../../lib/utils';
import {
  bodyCounts,
  serviceLabel,
  sourceDescription,
  sourceLabel,
  stationArtwork,
  systemArtwork,
  type BodyIntel,
  type FactionIntel,
  type Origin,
  type StationIntel,
  type SystemIntel,
} from '../../lib/system-intelligence';
import { type Destination } from '../../lib/system-workspace';
import { coordinates, orderMissionStops } from '../../lib/routes';
import type { Commander } from '../../lib/types';

export const serviceIcons: Record<string, LucideIcon> = {
  repair: Wrench,
  refuel: Fuel,
  rearm: Crosshair,
  outfitting: Wrench,
  shipyard: Ship,
  commodities: Box,
  materialtrader: Network,
  raw: Network,
  manufactured: Network,
  encoded: Network,
  techbroker: Hexagon,
  facilitator: Building2,
  exploration: Globe2,
  missions: MapPin,
};
const hiddenServices = new Set([
  'dock',
  'autodock',
  'flightcontroller',
  'stationoperations',
  'stationmenu',
  'missionsgenerated',
  'ondockmission',
]);
export function SourceNote({ origin }: { origin: Origin }) {
  const { t: l10n } = useTranslation('exploration');
  return (
    <small className="sys-source" title={sourceDescription(origin)}>
      {sourceLabel(origin)}
      {l10n('sourceNote.text.observed')}
      {formatTime(origin.observed)}
      <span>{l10n('sourceNote.message.retrieved', { value: formatTime(origin.retrieved) })}</span>
    </small>
  );
}
export function IntelPanel({
  title,
  icon: Icon = Hexagon,
  extra,
  children,
  className = '',
}: {
  title: string;
  icon?: LucideIcon;
  extra?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`sys-panel ${className}`}>
      <header>
        <h2>
          <Icon size={18} />
          {title}
        </h2>
        {extra}
      </header>
      {children}
    </section>
  );
}
export function ServiceIcons({ station }: { station: StationIntel }) {
  const { t: l10n } = useTranslation(['exploration', 'common']);
  const entries = Object.entries(station.services).filter(
    ([id, status]) =>
      status !== 'absent' &&
      !hiddenServices.has(id) &&
      !['raw', 'manufactured', 'encoded'].includes(id),
  );
  return (
    <span className="sys-service-icons">
      {entries.length ? (
        entries.slice(0, 6).map(([id, status]) => {
          const Icon = serviceIcons[id] ?? Hexagon;
          return (
            <span
              key={id}
              title={`${serviceLabel(id)} · ${status} · ${sourceDescription(station.serviceOrigins?.[id] ?? station.origin)}`}
              aria-label={`${serviceLabel(id)} ${status}`}
              data-service={id}
            >
              <Icon size={17} />
            </span>
          );
        })
      ) : (
        <small>{l10n('common:status.unknown')}</small>
      )}
      {entries.length > 6 && (
        <small
          title={entries
            .slice(6)
            .map(([id]) => serviceLabel(id))
            .join(', ')}
        >
          +{entries.length - 6}
        </small>
      )}
    </span>
  );
}
export function SystemBanner({
  system,
  bookmarked,
  onBookmark,
}: {
  system: SystemIntel;
  bookmarked: boolean;
  onBookmark: () => void;
}) {
  const { t: l10n } = useTranslation('exploration');
  return (
    <section className="sys-selected-banner">
      <LocationArtwork src={systemArtwork(system.name)} />
      <div>
        <div className="sys-title-line">
          <Hexagon size={28} />
          <h2>{system.name}</h2>
          <button
            aria-label={l10n(
              bookmarked
                ? 'systemBanner.accessible.savedSystem'
                : 'systemBanner.accessible.bookmarkSystem',
              { name: system.name },
            )}
            aria-pressed={bookmarked}
            onClick={onBookmark}
          >
            <Star size={21} fill={bookmarked ? 'currentColor' : 'none'} />
          </button>
        </div>
        <p>
          {l10n('systemBanner.message.systemIntelligence', {
            value: String(system.facts['Primary economy']?.value ?? 'Economy unknown'),
          })}
        </p>
        <dl>
          {[
            [
              'Distance from reference',
              system.distance == null ? 'Unknown' : `${formatNumber(system.distance)} LY`,
            ],
            [
              'Population',
              typeof system.facts.Population?.value === 'number'
                ? formatNumber(system.facts.Population.value)
                : 'Unknown',
            ],
            ['Security', system.facts.Security?.value ?? 'Unknown'],
            ['Allegiance', system.facts.Allegiance?.value ?? 'Unknown'],
          ].map(([key, value]) => (
            <div key={String(key)}>
              <dt>{key}</dt>
              <dd>{String(value)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <small className="sys-art-label">{l10n('systemBanner.text.illustrativeArtwork')}</small>
    </section>
  );
}
export function Overview({ system }: { system: SystemIntel }) {
  const { t: l10n } = useTranslation(['exploration', 'common']);
  return (
    <IntelPanel title={l10n('overview.title.systemOverview')}>
      <dl className="sys-facts">
        {[
          'Allegiance',
          'Government',
          'Primary economy',
          'Secondary economy',
          'Security',
          'Population',
          'Controlling faction',
          'Permit required',
          'Primary star',
          'Coordinates',
          ...(system.facts['Power presence'] ? ['Power presence'] : []),
        ].map((label) => {
          const fact = system.facts[label];
          const v = fact?.value;
          return (
            <div
              key={label}
              title={
                fact
                  ? sourceDescription(fact.origin)
                  : l10n('overview.title.noObservationAvailable')
              }
            >
              <dt>{label}</dt>
              <dd>
                {v == null
                  ? l10n('common:status.unknown')
                  : typeof v === 'boolean'
                    ? v
                      ? l10n('overview.text.yes')
                      : l10n('overview.text.no')
                    : Array.isArray(v)
                      ? v.map((n) => formatNumber(n)).join(', ')
                      : typeof v === 'number'
                        ? formatNumber(v)
                        : v}
                {fact && <small>{fact.origin.provider}</small>}
              </dd>
            </div>
          );
        })}
      </dl>
    </IntelPanel>
  );
}
export function StationsPanel({
  system,
  onStation,
}: {
  system: SystemIntel;
  onStation: (s: StationIntel) => void;
}) {
  const { t: l10n } = useTranslation(['exploration', 'common']);
  return (
    <IntelPanel
      title={l10n('stationsPanel.title.stationsServices')}
      icon={Building2}
      extra={
        <small>{l10n('stationsPanel.message.known', { length: system.stations.length })}</small>
      }
      className="sys-stations"
    >
      <div
        className="sys-table-scroll"
        tabIndex={0}
        aria-label={l10n('stationsPanel.accessible.stationsSelectedSystem')}
      >
        <table>
          <thead>
            <tr>
              <th>{l10n('stationsPanel.text.station')}</th>
              <th>{l10n('stationsPanel.text.arrival')}</th>
              <th>{l10n('stationsPanel.text.typePads')}</th>
              <th>{l10n('stationsPanel.text.services')}</th>
              <th>
                <span className="sr-only">{l10n('stationsPanel.text.details')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {system.stations.map((s) => (
              <tr key={s.id}>
                <td>
                  <button className="sys-station-name" onClick={() => onStation(s)}>
                    <LocationArtwork src={stationArtwork(s)} />
                    <span>
                      <strong>{s.name}</strong>
                      <small>{s.system}</small>
                    </span>
                  </button>
                </td>
                <td>
                  {s.arrival == null
                    ? l10n('common:status.unknown')
                    : l10n('stationsPanel.text.ls', { value: formatNumber(s.arrival) })}
                </td>
                <td>
                  {s.type ?? l10n('common:status.unknown')}
                  <small>
                    {l10n('stationsPanel.text.pad')}
                    {s.pad ?? l10n('common:status.unknown')}
                  </small>
                </td>
                <td>
                  <ServiceIcons station={s} />
                </td>
                <td>
                  <button
                    aria-label={l10n('stationsPanel.accessible.detailsFor', { name: s.name })}
                    onClick={() => onStation(s)}
                  >
                    ›
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!system.stations.length && (
          <p className="sys-empty">{l10n('stationsPanel.text.noStationRecords')}</p>
        )}
      </div>
    </IntelPanel>
  );
}
export function FactionsPanel({
  system,
  onFaction,
}: {
  system: SystemIntel;
  onFaction: (f: FactionIntel) => void;
}) {
  const { t: l10n } = useTranslation(['exploration', 'common']);
  return (
    <IntelPanel
      title={l10n('factionsPanel.title.localFactionsBgs')}
      icon={Hexagon}
      extra={
        <small>{l10n('factionsPanel.message.known', { length: system.factions.length })}</small>
      }
    >
      <div
        className="sys-table-scroll"
        tabIndex={0}
        aria-label={l10n('factionsPanel.accessible.factionObservations')}
      >
        <table>
          <thead>
            <tr>
              <th>{l10n('factionsPanel.text.faction')}</th>
              <th>{l10n('factionsPanel.text.influence')}</th>
              <th>{l10n('factionsPanel.text.reportedState')}</th>
            </tr>
          </thead>
          <tbody>
            {system.factions.map((f) => (
              <tr key={f.name}>
                <td>
                  <button onClick={() => onFaction(f)}>
                    {f.controlling && <Star size={12} />} {f.name}
                  </button>
                </td>
                <td>
                  {f.influence == null
                    ? l10n('common:status.unknown')
                    : `${formatNumber(f.influence * 100)}%`}
                </td>
                <td>{f.state ?? l10n('common:status.unknown')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!system.factions.length && (
          <p className="sys-empty">{l10n('factionsPanel.text.noFactionObservations')}</p>
        )}
      </div>
    </IntelPanel>
  );
}
export function BodiesPanel({
  system,
  onBody,
}: {
  system: SystemIntel;
  onBody: (b: BodyIntel) => void;
}) {
  const { t: l10n } = useTranslation(['exploration', 'common']);
  const counts = bodyCounts(system.bodies);
  return (
    <IntelPanel title={l10n('bodiesPanel.title.bodiesExploration')} icon={Orbit}>
      <div className="sys-counts">
        {Object.entries(counts).map(([key, value]) => (
          <div key={key}>
            <small>{key}</small>
            <strong>{system.bodies.length ? value : '—'}</strong>
          </div>
        ))}
      </div>
      <small className="sys-coverage">
        {l10n('bodiesPanel.text.knownRecords')}
        {system.surveyCount != null
          ? l10n('bodiesPanel.text.journalSurveyBodies', { surveyCount: system.surveyCount })
          : ''}
        {l10n('bodiesPanel.text.completenessUnknown')}
      </small>
      <div className="sys-body-list">
        {system.bodies.slice(0, 100).map((body) => (
          <button key={body.id} onClick={() => onBody(body)}>
            <Orbit size={17} />
            <strong>{body.name}</strong>
            <span>{body.subtype ?? body.type ?? l10n('bodiesPanel.text.typeUnknown')}</span>
            <small>
              {body.arrival == null
                ? l10n('common:status.unknown')
                : l10n('bodiesPanel.text.ls', { value: formatNumber(body.arrival) })}
            </small>
          </button>
        ))}
        {!system.bodies.length && (
          <p className="sys-empty">{l10n('bodiesPanel.text.noRecordedBody')}</p>
        )}
      </div>
      {system.bodies.length > 100 && <small>{l10n('bodiesPanel.text.firstKnownBodies')}</small>}
    </IntelPanel>
  );
}
function Details({ items }: { items: [string, unknown, Origin?][] }) {
  const { t: l10n } = useTranslation(['exploration', 'common']);
  return (
    <dl className="sys-facts">
      {items.map(([key, value, origin]) => (
        <div key={key} title={origin ? sourceDescription(origin) : undefined}>
          <dt>{key}</dt>
          <dd>
            {value == null || value === ''
              ? l10n('common:status.unknown')
              : typeof value === 'boolean'
                ? value
                  ? l10n('details.text.yes')
                  : l10n('details.text.no')
                : typeof value === 'object'
                  ? JSON.stringify(value)
                  : typeof value === 'string' ||
                      typeof value === 'number' ||
                      typeof value === 'bigint'
                    ? String(value)
                    : l10n('common:status.unknown')}
          </dd>
        </div>
      ))}
    </dl>
  );
}
export function StationDialog({
  station,
  system,
  onClose,
  onCommodities,
  onOutfitting,
  onRoute,
  onBookmark,
}: {
  station: StationIntel;
  system: SystemIntel;
  onClose: () => void;
  onCommodities: () => void;
  onOutfitting: () => void;
  onRoute: () => void;
  onBookmark: () => void;
}) {
  const { t: l10n } = useTranslation(['exploration', 'common']);
  const ids = [
    ...new Set([
      'repair',
      'rearm',
      'refuel',
      'shipyard',
      'outfitting',
      'commodities',
      'materialtrader',
      'techbroker',
      ...Object.keys(station.services).filter((id) => !hiddenServices.has(id)),
    ]),
  ];
  return (
    <StudioModal
      title={l10n('stationDialog.title.stationDetails')}
      onClose={onClose}
      actions={
        <>
          <button className="sys-primary" onClick={onCommodities}>
            <Box size={17} />
            {l10n('stationDialog.action.openCommoditiesHere')}
          </button>
          <button onClick={onOutfitting}>
            <Wrench size={17} />
            {l10n('stationDialog.action.openOutfittingSearch')}
          </button>
          <button onClick={onRoute}>
            <MapPin size={17} />
            {l10n('stationDialog.action.addDestinationRoute')}
          </button>
          <button onClick={onClose}>{l10n('common:actions.close')}</button>
        </>
      }
    >
      <div className="sys-station-hero">
        <LocationArtwork src={stationArtwork(station)} />
        <small>{l10n('stationDialog.text.illustrativeStationArtwork')}</small>
      </div>
      <div className="sys-station-identity">
        <Building2 size={28} />
        <div>
          <h3>{station.name}</h3>
          <CandidateSystemName name={station.system} compact />
        </div>
        <button
          aria-label={l10n('stationDialog.accessible.saveStation', { name: station.name })}
          onClick={onBookmark}
        >
          <Star size={18} />
        </button>
      </div>
      <div className="sys-modal-facts">
        <Details
          items={[
            ['Station type', station.type, station.fieldOrigins?.type ?? station.origin],
            [
              'Arrival distance',
              station.arrival == null ? undefined : `${formatNumber(station.arrival)} Ls`,
              station.fieldOrigins?.arrival ?? station.origin,
            ],
            ['Largest reported pad', station.pad, station.fieldOrigins?.pad ?? station.origin],
            [
              'Controlling faction',
              station.faction,
              station.fieldOrigins?.faction ?? station.origin,
            ],
          ]}
        />
        <Details
          items={[
            ['Allegiance', station.allegiance, station.fieldOrigins?.allegiance ?? station.origin],
            ['Government', station.government, station.fieldOrigins?.government ?? station.origin],
            ['Economy', station.economy, station.fieldOrigins?.economy ?? station.origin],
            [
              'System security',
              station.security ?? system.facts.Security?.value,
              station.security
                ? (station.fieldOrigins?.security ?? station.origin)
                : system.facts.Security?.origin,
            ],
          ]}
        />
      </div>
      <h4>
        <Hexagon size={18} />
        {l10n('stationDialog.heading.availableServices')}
      </h4>
      <div className="sys-service-grid">
        {ids.map((id) => {
          const Icon = serviceIcons[id] ?? Hexagon;
          const status = station.services[id];
          return (
            <div
              key={id}
              data-service={id}
              title={sourceDescription(station.serviceOrigins?.[id] ?? station.origin)}
              className={status === 'observed' || status === 'reported' ? 'available' : 'uncertain'}
            >
              <Icon size={25} />
              <span>
                {serviceLabel(id)}
                <small>
                  {status === 'absent'
                    ? l10n('stationDialog.text.reportedUnavailable')
                    : status === 'observed'
                      ? l10n('stationDialog.text.journalObservation')
                      : status === 'reported'
                        ? l10n('stationDialog.text.communityReported')
                        : l10n('stationDialog.text.notReportedUnknown')}
                </small>
              </span>
            </div>
          );
        })}
      </div>
      <SourceNote origin={station.origin} />
      {station.otherOrigins?.map((origin, i) => (
        <SourceNote key={i} origin={origin} />
      ))}
    </StudioModal>
  );
}
export function FactionDialog({
  faction,
  onClose,
  onHge,
  system,
}: {
  faction: FactionIntel;
  system: string;
  onClose: () => void;
  onHge: () => void;
}) {
  const { t: l10n } = useTranslation(['exploration', 'common']);
  return (
    <StudioModal
      title={l10n('factionDialog.title.factionDetails')}
      onClose={onClose}
      actions={
        <>
          <button onClick={onHge}>
            <Radar size={17} />
            {l10n('factionDialog.action.checkHgePotential')}
          </button>
          <button onClick={onClose}>{l10n('common:actions.close')}</button>
        </>
      }
    >
      <h3>{faction.name}</h3>
      <p>
        {system}
        {faction.controlling ? l10n('factionDialog.text.controllingFaction') : ''}
      </p>
      <Details
        items={[
          ['Allegiance', faction.allegiance],
          ['Government', faction.government],
          [
            'Influence',
            faction.influence == null ? undefined : `${formatNumber(faction.influence * 100)}%`,
          ],
          ['Reported state', faction.state],
        ]}
      />
      <SourceNote origin={faction.origin} />
      <p>{l10n('factionDialog.text.factionConditionsCan')}</p>
    </StudioModal>
  );
}
export function BodyDialog({
  body,
  onClose,
  onMining,
  onMaterials,
}: {
  body: BodyIntel;
  onClose: () => void;
  onMining: () => void;
  onMaterials: () => void;
}) {
  const { t: l10n } = useTranslation(['exploration', 'common']);
  return (
    <StudioModal
      title={l10n('bodyDialog.title.bodyDetails')}
      onClose={onClose}
      actions={
        <>
          {body.rings?.length ? (
            <button onClick={onMining}>{l10n('bodyDialog.action.openMining')}</button>
          ) : null}
          {body.materials?.length ? (
            <button onClick={onMaterials}>{l10n('bodyDialog.action.engineeringMaterials')}</button>
          ) : null}
          <button onClick={onClose}>{l10n('common:actions.close')}</button>
        </>
      }
    >
      <h3>{body.name}</h3>
      <Details
        items={[
          ['Type', body.subtype ?? body.type, body.fieldOrigins?.subtype ?? body.origin],
          [
            'Distance from arrival',
            body.arrival == null ? undefined : `${formatNumber(body.arrival)} Ls`,
            body.fieldOrigins?.arrival ?? body.origin,
          ],
          ['Landable', body.landable, body.fieldOrigins?.landable ?? body.origin],
          [
            'Gravity',
            body.gravity == null ? undefined : `${formatNumber(body.gravity)} g`,
            body.fieldOrigins?.gravity ?? body.origin,
          ],
          ['Atmosphere', body.atmosphere, body.fieldOrigins?.atmosphere ?? body.origin],
        ]}
      />
      <h4>{l10n('bodyDialog.heading.knownRings')}</h4>
      {body.rings?.length ? (
        body.rings.map((ring, i) => (
          <p key={i}>
            {ring.name ?? l10n('bodyDialog.text.unnamedRing')} ·{' '}
            {ring.type ?? l10n('bodyDialog.text.typeUnknown')}
          </p>
        ))
      ) : (
        <p>{l10n('bodyDialog.text.noRingObservations')}</p>
      )}
      <SourceNote origin={body.origin} />
      {body.otherOrigins?.map((origin, i) => (
        <SourceNote key={i} origin={origin} />
      ))}
      <p>{l10n('bodyDialog.text.onlyKnownScan')}</p>
    </StudioModal>
  );
}
export function ItineraryDialog({
  destinations,
  c,
  onClose,
  onChange,
}: {
  destinations: Destination[];
  c?: Commander;
  onClose: () => void;
  onChange: (d: Destination[]) => void;
}) {
  const { t: l10n } = useTranslation(['exploration', 'common']);
  const [message, setMessage] = useState('');
  const start = coordinates(c?.system?.StarPos);
  function optimize() {
    const stops = destinations.flatMap((d) =>
      d.coords
        ? [{ system: d.id, coords: d.coords, source: 'Local destination', missionCount: 0 }]
        : [],
    );
    if (!start || stops.length !== destinations.length) return;
    const ordered = orderMissionStops(start, stops);
    onChange(
      ordered.stops.flatMap((s) => {
        const d = destinations.find((d) => d.id === s.system);
        return d ? [d] : [];
      }),
    );
    setMessage(
      `Ordered route: ${formatNumber(ordered.distance)} LY between known coordinates; individual jump routing is not modelled.`,
    );
  }
  return (
    <StudioModal
      title={l10n('itineraryDialog.title.localDestinationItinerary')}
      onClose={onClose}
      actions={
        <>
          <button
            disabled={!start || !destinations.length || destinations.some((d) => !d.coords)}
            onClick={optimize}
          >
            {l10n('itineraryDialog.action.orderByTravel')}
          </button>
          <button onClick={onClose}>{l10n('common:actions.close')}</button>
        </>
      }
    >
      <p>{l10n('itineraryDialog.text.localPlanningOnly')}</p>
      {destinations.map((d, i) => (
        <div className="sys-itinerary-row" key={d.id}>
          <strong>
            {i + 1}. {d.station ?? d.system}
          </strong>
          {d.station && <small>{d.system}</small>}
          <CandidateSystemName name={d.system} compact />
          <button
            aria-label={l10n('itineraryDialog.accessible.removeDestination', {
              value: d.station ?? d.system,
            })}
            onClick={() => onChange(destinations.filter((v) => v.id !== d.id))}
          >
            {l10n('common:actions.remove')}
          </button>
        </div>
      ))}
      {!destinations.length && <p>{l10n('itineraryDialog.text.noDestinationsAdded')}</p>}
      {message && <p role="status">{message}</p>}
    </StudioModal>
  );
}
