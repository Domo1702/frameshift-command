import { useTranslation } from 'react-i18next';
import { gameLabel, useGameTermLocale } from '../../localization/terminology/presentation';
import { isOneOf } from '../../lib/closed-sets';
import { useRef, useState } from 'react';
import { Download, FileUp, MapPin, Plus, Trash2, RefreshCw } from 'lucide-react';
import type { Commander } from '../../lib/types';
import { coordinates, distance } from '../../lib/routes';
import {
  CsvRouteError,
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
const routeModeLabels = {
  'In-game Route': 'explorerRoute.option.inGameRoute',
  'Imported CSV': 'explorerRoute.option.importedCsv',
  'Saved Destinations': 'explorerRoute.option.savedDestinations',
} as const satisfies Record<RouteMode, string>;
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
  const { t: l10n } = useTranslation(['exploration', 'common']);
  const termLocale = useGameTermLocale();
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
      if (file.size > 5_000_000)
        throw new CsvRouteError('CSV exceeds 5 MB', 'explorerRoute.message.csvTooLarge');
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
      onError(e instanceof CsvRouteError ? l10n(e.key, { ...e.values }) : String(e));
    }
  }
  const stopList = (
    <ExplorerPanel
      className="ex-route-stops"
      title={l10n('explorerRoute.title.routeStops', { length: route.length })}
      actions={
        <button
          aria-label={l10n('explorerRoute.accessible.retryEdsmRoute')}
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
              {[
                '#',
                l10n('explorerRoute.text.columnSystemStar'),
                l10n('explorerRoute.text.columnVisit'),
                l10n('explorerRoute.text.columnCopy'),
              ].map((t, i) => (
                <th key={i}>{t}</th>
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
                      <PriorDiscovery
                        body={waypointDiscovery(r, index)}
                        context={l10n('explorerRoute.text.arrivalStar')}
                      />
                    )}
                    <small>
                      {gameLabel(termLocale, 'starClass', r.starClass) ||
                        l10n('explorerRoute.text.unknownStar')}{' '}
                      · {known(start && r.coords ? distance(start, r.coords) : undefined, ' LY')}
                    </small>
                    {r.body && (
                      <small className="ex-route-body">
                        {r.body} <PriorDiscovery body={waypointBody(r, index)} />
                      </small>
                    )}
                  </td>
                  <td>
                    <Status kind={matchesWaypoint(r, c) ? 'orange' : r.visited ? 'good' : 'info'}>
                      {matchesWaypoint(r, c)
                        ? l10n('explorerRoute.text.current')
                        : r.visited
                          ? l10n('explorerRoute.text.visited')
                          : l10n('explorerRoute.text.unvisited')}
                    </Status>
                  </td>
                  <td>
                    <CopyText value={r.system} label={l10n('explorerRoute.label.copy')} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="ex-pagination">
        <button disabled={!p} onClick={() => setPage(p - 1)}>
          {l10n('explorerRoute.action.previous')}
        </button>
        <span>
          {p + 1} / {Math.max(1, Math.ceil(route.length / 14))}
        </span>
        <button disabled={(p + 1) * 14 >= route.length} onClick={() => setPage(p + 1)}>
          {l10n('common:actions.next')}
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
            title={l10n('explorerRoute.title.routeFile')}
            actions={<FileUp size={18} />}
          >
            <label>
              {l10n('explorerRoute.text.routeMode')}
              <select
                aria-label={l10n('explorerRoute.accessible.routeMode')}
                value={session.mode}
                onChange={(e) => {
                  if (!isOneOf(routeModes, e.target.value)) return;
                  update({ mode: e.target.value, waypoint: 0 });
                  setPage(0);
                }}
              >
                {routeModes.map((m) => (
                  <option key={m} value={m}>
                    {l10n(routeModeLabels[m])}
                  </option>
                ))}
              </select>
            </label>
            <h3>
              {session.mode === 'Imported CSV'
                ? session.importedName
                : session.mode === 'In-game Route'
                  ? l10n('explorerRoute.heading.eliteDangerousPlotted')
                  : l10n('explorerRoute.heading.localDestinationList')}
            </h3>
            <Fact
              label={l10n('explorerRoute.label.recordedArrivalsWaypoints')}
              value={`${progress.visited} / ${route.length}`}
            />
            <MiniProgress value={progress.visited} max={route.length} />
            <div className="ex-actions">
              <button onClick={() => input.current?.click()}>
                <FileUp size={15} />
                {l10n('explorerRoute.action.importCsv')}
              </button>
              <input
                ref={input}
                type="file"
                accept=".csv,text/csv"
                aria-label={l10n('explorerRoute.accessible.importSpanshCsv')}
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
                {l10n('explorerRoute.action.exportRoute')}
              </button>
            </div>
            <details>
              <summary>{l10n('explorerRoute.text.routeSourceBehavior')}</summary>
              <Note>
                {session.mode === 'In-game Route'
                  ? l10n('explorerRoute.text.detectedReadOnly')
                  : l10n('explorerRoute.text.routeLocalPlan')}
              </Note>
            </details>
          </ExplorerPanel>
          {stopList}
          <ExplorerPanel title={l10n('explorerRoute.title.savedDestinations')}>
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
                {l10n('explorerRoute.text.systemName')}
                <input
                  aria-label={l10n('explorerRoute.accessible.manualDestinationSystem')}
                  value={manual}
                  maxLength={250}
                  onChange={(e) => setManual(e.target.value)}
                />
              </label>
              <button disabled={!manual.trim()}>
                <Plus size={15} />
                {l10n('explorerRoute.action.addDestination')}
              </button>
            </form>
            <Note>{l10n('explorerRoute.text.savedDestinationsNever')}</Note>
          </ExplorerPanel>
        </div>
        <div>
          <ExplorerPanel
            title={l10n('explorerRoute.title.routeOverview')}
            actions={<Status kind="good">{l10n('explorerRoute.text.journalDriven')}</Status>}
          >
            <div className="ex-route-art">
              <div>
                <span>{l10n('explorerRoute.text.currentSystem')}</span>
                <h2>
                  <MapPin size={21} />
                  {c?.system?.StarSystem || l10n('common:status.unknown')}
                </h2>
              </div>
              <svg
                viewBox="0 0 450 90"
                role="img"
                aria-label={l10n('explorerRoute.accessible.schematicRouteProgress')}
              >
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
                <span>{l10n('explorerRoute.text.nextWaypoint')}</span>
                <h3>
                  {progress.next?.system ||
                    (!route.length
                      ? l10n('explorerRoute.text.noRouteDetected')
                      : l10n('explorerRoute.text.noRemainingWaypoint'))}
                </h3>
                <small>{l10n('explorerRoute.text.schematicIllustrationNot')}</small>
              </div>
            </div>
            <div className="ex-metrics">
              <Fact label={l10n('explorerRoute.label.remainingJumps')} value={progress.remaining} />
              <Fact
                label={l10n('explorerRoute.label.routeDistanceRemaining')}
                value={known(progress.distance, ' LY')}
              />
              <Fact
                label={l10n('explorerRoute.label.finalDestination')}
                value={progress.final?.system}
              />
            </div>
            {!route.length && <Note>{l10n('explorerRoute.text.noActiveGame')}</Note>}
          </ExplorerPanel>
          <ExplorerPanel
            title={l10n('explorerRoute.title.selectedWaypoint')}
            actions={
              w && <CopyText value={w.system} label={l10n('explorerRoute.label.copySystem')} />
            }
          >
            {w ? (
              <>
                <h3>{w.system}</h3>
                <div className="ex-facts-grid">
                  <Fact
                    label={l10n('explorerRoute.label.starClass')}
                    value={gameLabel(termLocale, 'starClass', w.starClass)}
                  />
                  <Fact
                    label={l10n('explorerRoute.label.previousLeg')}
                    value={known(
                      w.coords && previousCoords ? distance(w.coords, previousCoords) : undefined,
                      ' LY',
                    )}
                  />
                  <Fact
                    label={l10n('explorerRoute.label.livePosition')}
                    value={known(start && w.coords ? distance(start, w.coords) : undefined, ' LY')}
                  />
                  <Fact
                    label={l10n('explorerRoute.label.visitStatus')}
                    value={
                      matchesWaypoint(w, c)
                        ? l10n('explorerRoute.text.currentLocation')
                        : w.visited
                          ? l10n('explorerRoute.text.arrivalRecorded')
                          : l10n('explorerRoute.text.notRecordedOnRoute')
                    }
                  />
                  <Fact
                    label={l10n('explorerRoute.label.knownPersonalBodies')}
                    value={
                      system
                        ? (index.bodies.get(String(system.id))?.length ?? 0)
                        : l10n('common:status.unknown')
                    }
                  />
                  <Fact label={l10n('explorerRoute.label.targetBody')} value={w.body} />
                  <Fact
                    label={
                      w.body
                        ? l10n('explorerRoute.label.priorDiscovery')
                        : l10n('explorerRoute.label.arrivalStarDiscovery')
                    }
                    value={
                      <PriorDiscovery
                        body={waypointDiscovery(w, index)}
                        label
                        context={w.body ? undefined : l10n('explorerRoute.text.arrivalStar')}
                      />
                    }
                  />
                  <Fact
                    label={l10n('explorerRoute.label.coverage')}
                    value={
                      system
                        ? l10n('explorerRoute.text.partialCoverage')
                        : l10n('explorerRoute.text.noObservations')
                    }
                  />
                </div>
                {w.note && <p>{w.note}</p>}
                <div className="ex-actions">
                  <button
                    onClick={() => openSystemSearch({ system: w.system, returnTo: 'Explorer' })}
                  >
                    {l10n('explorerRoute.action.openSystemSearch')}
                  </button>
                  <button disabled={!system} onClick={() => onSystem(String(system?.id))}>
                    {l10n('explorerRoute.action.inspectKnownBodies')}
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
                      {l10n('explorerRoute.action.removeDestination')}
                    </button>
                  )}
                </div>
                <Note>
                  {l10n('explorerRoute.text.navrouteNote', {
                    observed: system?.visited_at || l10n('common:status.unknown'),
                  })}
                </Note>
              </>
            ) : (
              <Note>{l10n('explorerRoute.text.selectWaypointInspect')}</Note>
            )}
          </ExplorerPanel>
        </div>
      </div>
    </>
  );
}
