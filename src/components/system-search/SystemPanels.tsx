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
  return (
    <small className="sys-source" title={sourceDescription(origin)}>
      {sourceLabel(origin)} · Observed {formatTime(origin.observed)}
      <span>Retrieved {formatTime(origin.retrieved)}</span>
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
        <small>Unknown</small>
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
  return (
    <section className="sys-selected-banner">
      <LocationArtwork src={systemArtwork(system.name)} />
      <div>
        <div className="sys-title-line">
          <Hexagon size={28} />
          <h2>{system.name}</h2>
          <button
            aria-label={`${bookmarked ? 'Saved' : 'Bookmark'} system ${system.name}`}
            aria-pressed={bookmarked}
            onClick={onBookmark}
          >
            <Star size={21} fill={bookmarked ? 'currentColor' : 'none'} />
          </button>
        </div>
        <p>
          {String(system.facts['Primary economy']?.value ?? 'Economy unknown')} · System
          intelligence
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
      <small className="sys-art-label">Illustrative artwork</small>
    </section>
  );
}
export function Overview({ system }: { system: SystemIntel }) {
  return (
    <IntelPanel title="System Overview">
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
              title={fact ? sourceDescription(fact.origin) : 'No observation available'}
            >
              <dt>{label}</dt>
              <dd>
                {v == null
                  ? 'Unknown'
                  : typeof v === 'boolean'
                    ? v
                      ? 'Yes'
                      : 'No'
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
  return (
    <IntelPanel
      title="Stations & Services"
      icon={Building2}
      extra={<small>{system.stations.length} known</small>}
      className="sys-stations"
    >
      <div className="sys-table-scroll" tabIndex={0} aria-label="Stations in selected system">
        <table>
          <thead>
            <tr>
              <th>Station</th>
              <th>Arrival</th>
              <th>Type / Pads</th>
              <th>Services</th>
              <th>
                <span className="sr-only">Details</span>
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
                <td>{s.arrival == null ? 'Unknown' : `${formatNumber(s.arrival)} Ls`}</td>
                <td>
                  {s.type ?? 'Unknown'}
                  <small>Pad {s.pad ?? 'Unknown'}</small>
                </td>
                <td>
                  <ServiceIcons station={s} />
                </td>
                <td>
                  <button aria-label={`Details for ${s.name}`} onClick={() => onStation(s)}>
                    ›
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!system.stations.length && (
          <p className="sys-empty">
            No station records for this system. Enable EDSM or search Stations & Services for
            community reports.
          </p>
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
  return (
    <IntelPanel
      title="Local Factions (BGS)"
      icon={Hexagon}
      extra={<small>{system.factions.length} known</small>}
    >
      <div className="sys-table-scroll" tabIndex={0} aria-label="Faction observations">
        <table>
          <thead>
            <tr>
              <th>Faction</th>
              <th>Influence</th>
              <th>Reported state</th>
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
                <td>{f.influence == null ? 'Unknown' : `${formatNumber(f.influence * 100)}%`}</td>
                <td>{f.state ?? 'Unknown'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!system.factions.length && (
          <p className="sys-empty">No faction observations for this system.</p>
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
  const counts = bodyCounts(system.bodies);
  return (
    <IntelPanel title="Bodies & Exploration" icon={Orbit}>
      <div className="sys-counts">
        {Object.entries(counts).map(([key, value]) => (
          <div key={key}>
            <small>{key}</small>
            <strong>{system.bodies.length ? value : '—'}</strong>
          </div>
        ))}
      </div>
      <small className="sys-coverage">
        Known records
        {system.surveyCount != null ? ` · Journal survey: ${system.surveyCount} bodies` : ''};
        completeness unknown
      </small>
      <div className="sys-body-list">
        {system.bodies.slice(0, 100).map((body) => (
          <button key={body.id} onClick={() => onBody(body)}>
            <Orbit size={17} />
            <strong>{body.name}</strong>
            <span>{body.subtype ?? body.type ?? 'Type unknown'}</span>
            <small>{body.arrival == null ? 'Unknown' : `${formatNumber(body.arrival)} Ls`}</small>
          </button>
        ))}
        {!system.bodies.length && <p className="sys-empty">No recorded body details.</p>}
      </div>
      {system.bodies.length > 100 && <small>First 100 known bodies shown.</small>}
    </IntelPanel>
  );
}
function Details({ items }: { items: [string, unknown, Origin?][] }) {
  return (
    <dl className="sys-facts">
      {items.map(([key, value, origin]) => (
        <div key={key} title={origin ? sourceDescription(origin) : undefined}>
          <dt>{key}</dt>
          <dd>
            {value == null || value === ''
              ? 'Unknown'
              : typeof value === 'boolean'
                ? value
                  ? 'Yes'
                  : 'No'
                : typeof value === 'object'
                  ? JSON.stringify(value)
                  : typeof value === 'string' ||
                      typeof value === 'number' ||
                      typeof value === 'bigint'
                    ? String(value)
                    : 'Unknown'}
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
      title="Station Details"
      onClose={onClose}
      actions={
        <>
          <button className="sys-primary" onClick={onCommodities}>
            <Box size={17} />
            Open Commodities Here
          </button>
          <button onClick={onOutfitting}>
            <Wrench size={17} />
            Open Outfitting Search
          </button>
          <button onClick={onRoute}>
            <MapPin size={17} />
            Add Destination / Route
          </button>
          <button onClick={onClose}>Close</button>
        </>
      }
    >
      <div className="sys-station-hero">
        <LocationArtwork src={stationArtwork(station)} />
        <small>Illustrative station artwork</small>
      </div>
      <div className="sys-station-identity">
        <Building2 size={28} />
        <div>
          <h3>{station.name}</h3>
          <CandidateSystemName name={station.system} compact />
        </div>
        <button aria-label={`Save station ${station.name}`} onClick={onBookmark}>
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
        Available Services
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
                    ? 'Reported unavailable'
                    : status === 'observed'
                      ? 'Journal observation'
                      : status === 'reported'
                        ? 'Community reported'
                        : 'Not reported · unknown'}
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
  return (
    <StudioModal
      title="Faction Details"
      onClose={onClose}
      actions={
        <>
          <button onClick={onHge}>
            <Radar size={17} />
            Check HGE Potential
          </button>
          <button onClick={onClose}>Close</button>
        </>
      }
    >
      <h3>{faction.name}</h3>
      <p>
        {system}
        {faction.controlling ? ' · Controlling faction' : ''}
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
      <p>
        Faction conditions can support a prediction. They do not confirm an emission or guarantee a
        material.
      </p>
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
  return (
    <StudioModal
      title="Body Details"
      onClose={onClose}
      actions={
        <>
          {body.rings?.length ? <button onClick={onMining}>Open in Mining</button> : null}
          {body.materials?.length ? (
            <button onClick={onMaterials}>Engineering Materials</button>
          ) : null}
          <button onClick={onClose}>Close</button>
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
      <h4>Known rings</h4>
      {body.rings?.length ? (
        body.rings.map((ring, i) => (
          <p key={i}>
            {ring.name ?? 'Unnamed ring'} · {ring.type ?? 'Type unknown'}
          </p>
        ))
      ) : (
        <p>No ring observations.</p>
      )}
      <SourceNote origin={body.origin} />
      {body.otherOrigins?.map((origin, i) => (
        <SourceNote key={i} origin={origin} />
      ))}
      <p>Only known scan or community records are shown. Unreported bodies are not counted.</p>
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
      title="Local Destination Itinerary"
      onClose={onClose}
      actions={
        <>
          <button
            disabled={!start || !destinations.length || destinations.some((d) => !d.coords)}
            onClick={optimize}
          >
            Order by Travel Distance
          </button>
          <button onClick={onClose}>Close</button>
        </>
      }
    >
      <p>
        Local planning only. Copy each system into the game; this does not set an in-game route.
        Maximum 20 destinations.
      </p>
      {destinations.map((d, i) => (
        <div className="sys-itinerary-row" key={d.id}>
          <strong>
            {i + 1}. {d.station ?? d.system}
          </strong>
          {d.station && <small>{d.system}</small>}
          <CandidateSystemName name={d.system} compact />
          <button
            aria-label={`Remove destination ${d.station ?? d.system}`}
            onClick={() => onChange(destinations.filter((v) => v.id !== d.id))}
          >
            Remove
          </button>
        </div>
      ))}
      {!destinations.length && <p>No destinations added.</p>}
      {message && <p role="status">{message}</p>}
    </StudioModal>
  );
}
