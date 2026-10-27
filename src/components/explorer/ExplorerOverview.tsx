import { MapPin } from 'lucide-react';
import type { Commander, JournalRecord } from '../../lib/types';
import {
  earnings,
  biologicalSignals,
  known,
  routeProgress,
  type ExplorerIndex,
  type Waypoint,
} from '../../lib/explorer';
import type { ExplorerSession } from '../../lib/explorer-workspace';
import {
  ExplorerPanel,
  Fact,
  Note,
  Status,
  BodyArt,
  CopyText,
  MiniProgress,
} from './ExplorerShared';
import { ExobiologyIntelligence } from './ExobiologyIntelligence';
import { useExobiologyCommunity } from '../../lib/use-exobiology-community';
import { intelligencePreferences } from '../../lib/exobiology-prefs';
import './exobiology-intelligence.css';
import { ExplorerSimpleOverview } from './ExplorerSimpleOverview';

export type ExplorerOverviewProps = Parameters<typeof ExplorerDetailedOverview>[0];
export function ExplorerOverview(props: ExplorerOverviewProps) {
  return props.session.overviewDetails ? (
    <>
      <div className="ex-overview-back">
        <button onClick={() => props.update({ overviewDetails: false })}>
          ← Back to simple overview
        </button>
      </div>
      <ExplorerDetailedOverview {...props} />
    </>
  ) : (
    <ExplorerSimpleOverview {...props} />
  );
}

function ExplorerDetailedOverview({
  c,
  demo,
  index,
  bodies,
  route,
  system,
  session,
  update,
  onRoute,
  onBody,
  onBiologyBody,
  onHistory,
  onSettings,
}: {
  c?: Commander;
  demo: boolean;
  index: ExplorerIndex;
  bodies: JournalRecord[];
  route: Waypoint[];
  system?: JournalRecord;
  session: ExplorerSession;
  update: (patch: Partial<ExplorerSession>) => void;
  onRoute: () => void;
  onBody: (body: JournalRecord) => void;
  onBiologyBody: (body: JournalRecord) => void;
  onHistory: () => void;
  onSettings: () => void;
  onAllBodies: () => void;
}) {
  const progress = routeProgress(route, c),
    values = earnings(index);
  const community = useExobiologyCommunity(c, demo, intelligencePreferences(session.intelligence));
  const counts = bodies.map((b) => biologicalSignals(b)).filter((n): n is number => n != null);
  const primary = bodies.find(
    (b) => b.StarType && (!b.Parents?.length || b.DistanceFromArrivalLS === 0),
  );
  const name = String(c?.system?.StarSystem || 'Unknown system');
  const routeName =
    session.mode === 'Imported CSV'
      ? session.importedName
      : session.mode === 'Saved Destinations'
        ? 'Saved destinations'
        : 'Elite Dangerous plotted route';
  return (
    <div className="ex-overview-v2">
      <div className="ex-intelligence-top">
        <ExplorerPanel
          title="Current System"
          className="ex-current-system-v2"
          actions={
            <Status>{system?.fss_complete ? 'FSS complete' : 'Partial / unknown survey'}</Status>
          }
        >
          <div className="ex-current-system-content">
            <div>
              <h3>{name}</h3>
              <div className="ex-current-facts">
                <Fact
                  label="Primary star"
                  value={
                    primary
                      ? `${primary.StarType}${primary.Subclass ?? ''} ${primary.Luminosity ?? ''}`.trim()
                      : 'Unknown'
                  }
                />
                <Fact label="Allegiance" value={c?.system?.SystemAllegiance || 'Unknown'} />
                <Fact label="Population" value={known(c?.system?.Population)} />
                <Fact label="Recorded bodies" value={bodies.length} />
                <Fact label="Known total bodies" value={known(system?.total_bodies)} />
                <Fact
                  label="Landable · journal"
                  value={bodies.filter((b) => b.Landable === true).length}
                />
                <Fact
                  label="Biological signals"
                  value={counts.length ? counts.reduce((a, b) => a + b, 0) : 'Unknown'}
                />
                <Fact
                  label="Community info"
                  value={
                    community.loading
                      ? 'Loading…'
                      : community.data
                        ? community.data.classification === 'CACHED'
                          ? 'Canonn cached'
                          : 'Canonn reports'
                        : community.consent
                          ? 'Not loaded'
                          : 'Provider off'
                  }
                />
              </div>
              <CopyText value={name === 'Unknown system' ? '' : name} label="Copy system" />
            </div>
            <BodyArt body={primary ?? bodies[0]} />
          </div>
        </ExplorerPanel>
        <ExplorerPanel
          title="Route Progress"
          className="ex-route-progress-v2"
          actions={<button onClick={onRoute}>Switch / Manage Route</button>}
        >
          <div className="ex-route-progress-content">
            <div>
              <h3>{route.length ? routeName : 'No active route'}</h3>
              <div className="ex-route-progress-label">
                <span>
                  {progress.visited} / {route.length} recorded arrivals
                </span>
                <strong>
                  {route.length ? Math.round((progress.visited / route.length) * 100) : 0}%
                </strong>
              </div>
              <MiniProgress value={progress.visited} max={route.length} />
              <div className="ex-route-current">
                <MapPin size={21} />
                <div>
                  <small>Current system</small>
                  <strong>{name}</strong>
                </div>
              </div>
              <Fact label="Next system" value={progress.next?.system || 'No next waypoint'} />
              <Fact label="Remaining systems" value={progress.remaining} />
              <Fact label="Remaining route distance" value={known(progress.distance, ' LY')} />
              {!!progress.next?.system && (
                <CopyText value={progress.next.system} label="Copy next system" />
              )}
              {!route.length && (
                <small>Plot a route in-game, import Spansh CSV or use saved destinations.</small>
              )}
            </div>
            <svg
              viewBox="0 0 180 150"
              role="img"
              aria-label="Schematic route progress"
              className="ex-route-schematic"
            >
              <title>Schematic waypoint sequence; not a star map</title>
              <polyline
                points="16,117 48,48 80,82 116,30 162,54"
                fill="none"
                stroke="#34596b"
                strokeWidth="2"
              />
              {route
                .slice(Math.max(0, progress.current), Math.max(0, progress.current) + 5)
                .map((r, i) => (
                  <circle
                    key={`${r.system}:${i}`}
                    cx={[16, 48, 80, 116, 162][i]}
                    cy={[117, 48, 82, 30, 54][i]}
                    r={r.current ? 7 : 4}
                    fill={r.current ? '#ffb43b' : '#32d8e9'}
                  >
                    <title>{r.system}</title>
                  </circle>
                ))}
              <text x="90" y="145" textAnchor="middle" fill="#91acbc" fontSize="10">
                Waypoint sequence · schematic
              </text>
            </svg>
          </div>
        </ExplorerPanel>
      </div>
      <ExobiologyIntelligence
        c={c}
        community={community}
        bodies={bodies}
        index={index}
        session={session}
        update={update}
        onDetails={onBody}
        onBiology={onBiologyBody}
        onSettings={onSettings}
      />
      <details className="ex-recorded-ledger">
        <summary>Exploration earnings & recent activity</summary>
        <div className="ex-bottom-grid">
          <ExplorerPanel title="Recorded Estimates">
            <Fact label="Cartographic base estimate" value={known(values.cartographic, ' Cr')} />
            <Fact label="Completed organic base estimate" value={known(values.organic, ' Cr')} />
            <Note>
              {values.unknown} observations lack a supported estimate. Pre-sale/loss observations
              are excluded; estimates are not an exact unsold ledger.
            </Note>
          </ExplorerPanel>
          <ExplorerPanel title="Confirmed Sales">
            <Fact label="Cartographic proceeds" value={known(values.cartographicSales, ' Cr')} />
            <Fact
              label="Confirmed organic earnings · sales incl. bonuses"
              value={known(values.organicSales, ' Cr')}
            />
            <button onClick={onHistory}>Open History & Discoveries</button>
          </ExplorerPanel>
          <ExplorerPanel title="Recent Activity">
            <ul className="ex-compact-list">
              {index.history.slice(0, 4).map((r) => (
                <li key={r.id}>
                  <strong>{r.event}</strong>
                  <span>{r.body || r.species || r.system}</span>
                  <small>{r.timestamp}</small>
                </li>
              ))}
            </ul>
            {!index.history.length && <Note>No exploration activity recorded yet.</Note>}
          </ExplorerPanel>
        </div>
      </details>
    </div>
  );
}
