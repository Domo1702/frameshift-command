import { isOneOf } from '../../lib/closed-sets';
import { useRef, useState } from 'react';
import { Download, FileUp, MapPin, Plus, Trash2, RefreshCw } from 'lucide-react';
import type { Commander } from '../../lib/types';
import { coordinates, distance } from '../../lib/routes';
import {
  known,
  matchesWaypoint,
  parseCsv,
  routeCsv,
  routeProgress,
  type ExplorerIndex,
  type Waypoint,
} from '../../lib/explorer';
import { exportCsv, type ExplorerSession, type RouteMode } from '../../lib/explorer-workspace';
import { openSystemSearch } from '../../lib/system-workspace';
import { ExplorerPanel, Note, Status, Fact, CopyText, MiniProgress } from './ExplorerShared';
import { waypointBody, waypointDiscovery } from '../../lib/explorer-summary';
import { PriorDiscovery } from './PriorDiscovery';
import { RouteKnowledgeStatus } from './RouteKnowledgeStatus';
import type { useRouteKnowledge } from '../../lib/use-route-knowledge';

const routeModes = [
  'In-game Route',
  'Imported CSV',
  'Saved Destinations',
] as const satisfies readonly RouteMode[];
export function ExplorerRoute({
  c,
  route,
  session,
  index,
  knowledge,
  update,
  onSystem,
  onError,
}: {
  c?: Commander;
  route: Waypoint[];
  session: ExplorerSession;
  index: ExplorerIndex;
  knowledge: ReturnType<typeof useRouteKnowledge>;
  update: (p: Partial<ExplorerSession>) => void;
  onSystem: (id: string) => void;
  onError: (error: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [manual, setManual] = useState(''),
    [page, setPage] = useState(0);
  const selected = Math.min(session.waypoint, Math.max(0, route.length - 1)),
    w = route[selected],
    previousCoords = route[selected - 1]?.coords,
    progress = routeProgress(route, c);
  const system =
    w && (index.systems.get(w.address ?? '') ?? index.byName.get(w.system.trim().toLowerCase()));
  const p = Math.min(page, Math.max(0, Math.ceil(route.length / 14) - 1));
  const start = coordinates(c?.system?.StarPos);
  async function importFile(file: File) {
    try {
      if (file.size > 5_000_000) throw new Error('CSV exceeds 5 MB');
      const route = parseCsv(await file.text());
      update({
        imported: route,
        importedName: file.name,
        importedAt: new Date().toISOString(),
        mode: 'Imported CSV',
        waypoint: 0,
      });
      setPage(0);
    } catch (e) {
      onError(String(e));
    }
  }
  const stopList = (
    <ExplorerPanel
      className="ex-route-stops"
      title={`Route Stops (${route.length})`}
      actions={
        <button
          aria-label="Retry EDSM route checks"
          disabled={!knowledge.enabled || knowledge.busy}
          onClick={knowledge.refresh}
        >
          <RefreshCw size={14} />
        </button>
      }
    >
      <div className="ex-table-wrap">
        <table>
          <thead>
            <tr>
              {['#', 'System / Star', 'Visit', 'Copy'].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {route.slice(p * 14, p * 14 + 14).map((r, j) => {
              const i = p * 14 + j;
              return (
                <tr key={`${r.system}:${i}`} className={selected === i ? 'ex-selected' : ''}>
                  <td>{i + 1}</td>
                  <td
                    className={`ex-route-destination ex-route-${knowledge.get(r).state}`}
                    data-edsm={knowledge.get(r).state}
                  >
                    <button className="ex-text-button" onClick={() => update({ waypoint: i })}>
                      {matchesWaypoint(r, c) && <MapPin size={15} />} {r.system}
                    </button>
                    <RouteKnowledgeStatus status={knowledge.get(r)} />
                    {!r.body && (
                      <PriorDiscovery body={waypointDiscovery(r, index)} context="Arrival star" />
                    )}
                    <small>
                      {r.starClass || 'Unknown star'} ·{' '}
                      {known(start && r.coords ? distance(start, r.coords) : undefined, ' LY')}
                    </small>
                    {r.body && (
                      <small className="ex-route-body">
                        {r.body} <PriorDiscovery body={waypointBody(r, index)} />
                      </small>
                    )}
                  </td>
                  <td>
                    <Status kind={matchesWaypoint(r, c) ? 'orange' : r.visited ? 'good' : 'info'}>
                      {matchesWaypoint(r, c) ? 'Current' : r.visited ? 'Visited' : 'Unvisited'}
                    </Status>
                  </td>
                  <td>
                    <CopyText value={r.system} label="Copy" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="ex-pagination">
        <button disabled={!p} onClick={() => setPage(p - 1)}>
          Previous
        </button>
        <span>
          {p + 1} / {Math.max(1, Math.ceil(route.length / 14))}
        </span>
        <button disabled={(p + 1) * 14 >= route.length} onClick={() => setPage(p + 1)}>
          Next
        </button>
      </div>
    </ExplorerPanel>
  );
  return (
    <>
      <div className="ex-route-grid">
        <div>
          <ExplorerPanel
            className="ex-route-file"
            title="Route File"
            actions={<FileUp size={18} />}
          >
            <label>
              Route mode
              <select
                aria-label="Route mode"
                value={session.mode}
                onChange={(e) => {
                  if (!isOneOf(routeModes, e.target.value)) return;
                  update({ mode: e.target.value, waypoint: 0 });
                  setPage(0);
                }}
              >
                {routeModes.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <h3>
              {session.mode === 'Imported CSV'
                ? session.importedName
                : session.mode === 'In-game Route'
                  ? 'Elite Dangerous plotted route'
                  : 'Local destination list'}
            </h3>
            <Fact
              label="Recorded arrivals / waypoints"
              value={`${progress.visited} / ${route.length}`}
            />
            <MiniProgress value={progress.visited} max={route.length} />
            <div className="ex-actions">
              <button onClick={() => input.current?.click()}>
                <FileUp size={15} />
                Import CSV
              </button>
              <input
                ref={input}
                type="file"
                accept=".csv,text/csv"
                aria-label="Import Spansh CSV"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void importFile(f);
                  e.target.value = '';
                }}
              />
              <button
                disabled={!route.length}
                onClick={() => exportCsv('frameshift-exploration-route.csv', routeCsv(route))}
              >
                <Download size={15} />
                Export route
              </button>
            </div>
            <details>
              <summary>Route source & behavior</summary>
              <Note>
                {session.mode === 'In-game Route'
                  ? 'Detected read-only from NavRoute.json. Plot or clear the route in Elite Dangerous.'
                  : 'This route is a local plan. It has not been plotted in Elite Dangerous.'}
              </Note>
            </details>
          </ExplorerPanel>
          {stopList}
          <ExplorerPanel title="Saved Destinations">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!manual.trim()) return;
                update({
                  destinations: [
                    ...session.destinations,
                    { system: manual.trim(), addedAt: new Date().toISOString() },
                  ],
                  mode: 'Saved Destinations',
                });
                setManual('');
              }}
            >
              <label>
                System name
                <input
                  aria-label="Manual destination system"
                  value={manual}
                  maxLength={250}
                  onChange={(e) => setManual(e.target.value)}
                />
              </label>
              <button disabled={!manual.trim()}>
                <Plus size={15} />
                Add destination
              </button>
            </form>
            <Note>Saved destinations never change the game's route.</Note>
          </ExplorerPanel>
        </div>
        <div>
          <ExplorerPanel
            title="Route Overview"
            actions={<Status kind="good">Journal driven</Status>}
          >
            <div className="ex-route-art">
              <div>
                <span>Current system</span>
                <h2>
                  <MapPin size={21} />
                  {c?.system?.StarSystem || 'Unknown'}
                </h2>
              </div>
              <svg viewBox="0 0 450 90" role="img" aria-label="Schematic route progress">
                <path
                  d="M15 65 L90 35 L170 70 L260 30 L350 50 L430 15"
                  fill="none"
                  stroke="#f88b21"
                  strokeWidth="2"
                  strokeDasharray="6 5"
                />
                {[15, 90, 170, 260, 350, 430].map((x, i) => (
                  <circle
                    key={x}
                    cx={x}
                    cy={[65, 35, 70, 30, 50, 15][i]}
                    r="5"
                    fill="#05121c"
                    stroke={i < 3 ? '#39dbed' : '#ff8500'}
                    strokeWidth="2"
                  />
                ))}
              </svg>
              <div>
                <span>Next waypoint</span>
                <h3>
                  {progress.next?.system ||
                    (!route.length ? 'No route detected' : 'No remaining waypoint')}
                </h3>
                <small>Schematic illustration · not a spatial map</small>
              </div>
            </div>
            <div className="ex-metrics">
              <Fact label="Remaining jumps" value={progress.remaining} />
              <Fact label="Route distance remaining" value={known(progress.distance, ' LY')} />
              <Fact label="Final destination" value={progress.final?.system} />
            </div>
            {!route.length && (
              <Note>
                No active in-game route detected. Plot a route in the game's Galaxy Map, import a
                CSV, or create saved destinations.
              </Note>
            )}
          </ExplorerPanel>
          <ExplorerPanel
            title="Selected Waypoint"
            actions={w && <CopyText value={w.system} label="Copy system" />}
          >
            {w ? (
              <>
                <h3>{w.system}</h3>
                <div className="ex-facts-grid">
                  <Fact label="Star class" value={w.starClass} />
                  <Fact
                    label="Previous leg"
                    value={known(
                      w.coords && previousCoords ? distance(w.coords, previousCoords) : undefined,
                      ' LY',
                    )}
                  />
                  <Fact
                    label="From live position"
                    value={known(start && w.coords ? distance(start, w.coords) : undefined, ' LY')}
                  />
                  <Fact
                    label="Visit status"
                    value={
                      matchesWaypoint(w, c)
                        ? 'Current location'
                        : w.visited
                          ? 'Journal arrival recorded'
                          : 'Not recorded on this route'
                    }
                  />
                  <Fact
                    label="Known personal bodies"
                    value={system ? (index.bodies.get(String(system.id))?.length ?? 0) : 'Unknown'}
                  />
                  <Fact label="Target body" value={w.body} />
                  <Fact
                    label={w.body ? 'Prior discovery' : 'Arrival star discovery'}
                    value={
                      <PriorDiscovery
                        body={waypointDiscovery(w, index)}
                        label
                        context={w.body ? undefined : 'Arrival star'}
                      />
                    }
                  />
                  <Fact
                    label="Coverage"
                    value={
                      system ? 'Partial personal journal coverage' : 'Unknown — no observations'
                    }
                  />
                </div>
                {w.note && <p>{w.note}</p>}
                <div className="ex-actions">
                  <button
                    onClick={() => openSystemSearch({ system: w.system, returnTo: 'Explorer' })}
                  >
                    Open System Search
                  </button>
                  <button disabled={!system} onClick={() => onSystem(String(system?.id))}>
                    Inspect known bodies
                  </button>
                  {session.mode === 'Saved Destinations' && (
                    <button
                      onClick={() =>
                        update({
                          destinations: session.destinations.filter((_, i) => i !== selected),
                          waypoint: 0,
                        })
                      }
                    >
                      <Trash2 size={15} />
                      Remove destination
                    </button>
                  )}
                </div>
                <Note>
                  NavRoute supplies waypoints, not a planet or organism catalogue. Missing data is
                  Unknown. Journal observed {system?.visited_at || 'Unknown'}.
                </Note>
              </>
            ) : (
              <Note>Select a waypoint to inspect its recorded evidence.</Note>
            )}
          </ExplorerPanel>
        </div>
      </div>
    </>
  );
}
