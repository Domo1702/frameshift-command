import { ArrowRight, Footprints, Leaf, MapPin } from 'lucide-react';
import { useMemo } from 'react';
import type { Commander, JournalRecord } from '../../lib/types';
import {
  biologicalSignals,
  bodyEstimate,
  earnings,
  known,
  routeProgress,
  type ExplorerIndex,
  type Waypoint,
} from '../../lib/explorer';
import {
  ExplorerPanel,
  Fact,
  Note,
  Status,
  BodyArt,
  CopyText,
  MiniProgress,
} from './ExplorerShared';
export function ExplorerOverview({
  c,
  index,
  bodies,
  route,
  system,
  onRoute,
  onBodies,
  onBody,
  onBiology,
  onHistory,
}: {
  c?: Commander;
  index: ExplorerIndex;
  bodies: JournalRecord[];
  route: Waypoint[];
  system?: JournalRecord;
  onRoute: () => void;
  onBodies: () => void;
  onBody: (b: JournalRecord) => void;
  onBiology: () => void;
  onHistory: () => void;
}) {
  const progress = routeProgress(route, c),
    values = useMemo(() => earnings(index), [index]);
  const notable = [...bodies]
    .sort(
      (a, b) =>
        (biologicalSignals(b) ?? 0) - (biologicalSignals(a) ?? 0) ||
        (bodyEstimate(b) ?? 0) - (bodyEstimate(a) ?? 0),
    )
    .slice(0, 3);
  const scanned = bodies.filter((b) => b.scanned_at).length,
    mapped = bodies.filter((b) => b.mapped_at).length,
    bio = bodies.reduce((n, b) => n + (biologicalSignals(b) ?? 0), 0);
  return (
    <>
      <div className="ex-overview-grid">
        <ExplorerPanel
          title="Exploration Route"
          actions={
            <button onClick={onRoute}>
              Route Planner <ArrowRight size={15} />
            </button>
          }
        >
          <h3>{progress.final?.system || 'No active in-game route detected'}</h3>
          <span className="ex-muted">Automatic · Elite Dangerous NavRoute</span>
          <div className="ex-route-target">
            <MapPin size={25} />
            <div>
              <small>Next waypoint</small>
              <h3>{progress.next?.system || 'No next waypoint'}</h3>
            </div>
          </div>
          <Fact label="Remaining jumps" value={progress.remaining} />
          <Fact label="Remaining route distance" value={known(progress.distance, ' LY')} />
          <Fact label="Actual recorded arrivals" value={`${progress.visited} / ${route.length}`} />
          <MiniProgress value={progress.visited} max={route.length} />
          {route.length > 0 ? (
            <CopyText
              value={progress.next?.system || progress.final?.system || ''}
              label="Copy system"
            />
          ) : (
            <Note>
              Plot a route in-game, import Spansh CSV or save local destinations in Active Route.
            </Note>
          )}
          <h3>Upcoming systems</h3>
          <ul className="ex-compact-list">
            {route
              .slice(
                progress.current >= 0 ? progress.current + 1 : 0,
                progress.current >= 0 ? progress.current + 4 : 3,
              )
              .map((r, i) => (
                <li key={`${r.system}:${i}`}>
                  <span>{r.system}</span>
                  <small>{r.starClass || 'Unknown star class'}</small>
                </li>
              ))}
          </ul>
        </ExplorerPanel>
        <ExplorerPanel
          title="System Intelligence"
          actions={<Status kind="good">Journal confirmed</Status>}
        >
          <div className="ex-system-hero">
            <BodyArt body={{ body: system?.name || c?.system?.StarSystem }} />
            <div>
              <h2>{system?.name || c?.system?.StarSystem || 'Unknown system'}</h2>
              <p>{bodies.find((b) => b.StarType)?.StarType || 'Unknown primary star class'}</p>
              <Fact
                label="Position"
                value={
                  Array.isArray(system?.coords)
                    ? system.coords.map((n: number) => known(n)).join(' / ')
                    : 'Unknown'
                }
              />
              <Fact
                label="Survey coverage"
                value={system?.fss_complete ? 'FSS completion recorded' : 'Partial / unknown'}
              />
            </div>
          </div>
          <div className="ex-metrics">
            <Fact label="Known total bodies" value={known(system?.total_bodies)} />
            <Fact label="Personally scanned" value={scanned} />
            <Fact label="Personally mapped" value={mapped} />
            <Fact label="Biological signals" value={bio || 'Unknown'} />
          </div>
          <header className="ex-subhead">
            <h3>Notable observed bodies</h3>
            <button onClick={onBodies}>View all bodies</button>
          </header>
          <div className="ex-notable">
            {notable.map((b) => (
              <button key={b.key} className="ex-notable-card" onClick={() => onBody(b)}>
                <BodyArt body={b} />
                <strong>{b.body || `Body ${b.BodyID}`}</strong>
                <small>{b.PlanetClass || b.StarType || 'Unknown class'}</small>
                <Status kind={biologicalSignals(b) ? 'good' : 'info'}>
                  {biologicalSignals(b)
                    ? `${biologicalSignals(b)} biological signals`
                    : b.mapped_at
                      ? 'Mapped'
                      : b.scanned_at
                        ? 'Scanned'
                        : 'Observation'}
                </Status>
                <span>{known(bodyEstimate(b), ' Cr base est.')}</span>
              </button>
            ))}
          </div>
          {!bodies.length && (
            <Note>
              No body observations for this system. FSS/DSS scans populate this workspace.
            </Note>
          )}
        </ExplorerPanel>
        <ExplorerPanel title="Exobiology Assistant" actions={<Leaf size={18} />}>
          <div className="ex-landscape">
            <BodyArt body={notable[0]} />
            <span>Thematic artwork</span>
          </div>
          <Fact label="Known biological signals" value={bio || 'Unknown'} />
          <Fact
            label="Recorded organisms"
            value={bodies.reduce(
              (n, b) =>
                n +
                (index.organics.get(`${b.explorer_system_key ?? b.system_address}:${b.BodyID}`)
                  ?.length ?? 0),
              0,
            )}
          />
          <Fact
            label="Scan opportunities"
            value={bodies.filter((b) => biologicalSignals(b) && !b.mapped_at).length}
          />
          <Note>
            Signals establish biological activity, not exact species or variants. Open a body to
            review evidence and sampling progress.
          </Note>
          <button onClick={onBiology}>
            <Footprints size={16} />
            Open Exobiology
          </button>
        </ExplorerPanel>
      </div>
      <div className="ex-bottom-grid">
        <ExplorerPanel title="Recorded Estimates">
          <Fact
            label="Cartographic base estimates after last sale/loss"
            value={known(values.cartographic, ' Cr')}
          />
          <Fact
            label="Completed organic base estimates after last sale/loss"
            value={known(values.organic, ' Cr')}
          />
          <Note>
            {values.unknown} observations lack a supported estimate. Estimates before the latest
            relevant sale/loss are excluded because journal sales cannot reliably identify every
            unsold body. These totals are conservative, not an exact ledger.
          </Note>
        </ExplorerPanel>
        <ExplorerPanel title="Confirmed Sales">
          <Fact label="Cartographic proceeds" value={known(values.cartographicSales, ' Cr')} />
          <Fact
            label="Organic proceeds, including recorded bonuses"
            value={known(values.organicSales, ' Cr')}
          />
          <button onClick={onHistory}>
            Open History & Discoveries <ArrowRight size={15} />
          </button>
        </ExplorerPanel>
        <ExplorerPanel title="Recent Activity">
          <ul className="ex-compact-list">
            {index.history.slice(0, 4).map((r) => (
              <li key={r.id}>
                <strong>{r.event}</strong>
                <span>{r.body || r.species || r.system || 'Journal event'}</span>
                <small>{r.timestamp}</small>
              </li>
            ))}
          </ul>
          {!index.history.length && <Note>No recorded exploration activity yet.</Note>}
        </ExplorerPanel>
      </div>
    </>
  );
}
