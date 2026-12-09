import { useTranslation } from 'react-i18next';
import { useNow } from './records';
import { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Copy,
  Upload,
  Download,
  Route,
  Settings2,
  Play,
  Pause,
  X,
  Check,
  ArrowLeft,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import type { Commander } from '../lib/types';
import {
  navigationAction,
  type NavigationAction,
  useNavigationActionPending,
} from '../lib/navigation-action';
import { ownedCarrier } from '../lib/carrier';
import {
  currentRoute,
  distance,
  downloadPlan,
  emptyNavigation,
  routeTotals,
  NavigationPlanError,
  scheduleStatus,
  type RoutePlan,
} from '../lib/navigation-plan';
import { formatters } from '../localization/formatters';
import { useGameTermLocale } from '../localization/terminology/presentation';
import { NavigationOverlaySettings } from './NavigationOverlay';
import { importNavigationFile, type NavigationImport } from '../lib/navigation-import';
import './navigation-simple.css';
import { displayLocale } from '../lib/utils';

const fmt = (n: number | null | undefined, unit = '') =>
  n == null ? '—' : `${n.toLocaleString(displayLocale(), { maximumFractionDigits: 1 })}${unit}`;
const routeStatus = (r: RoutePlan, active: boolean) =>
  active
    ? r.status === 'completed'
      ? 'navigationWorkspace.status.completed'
      : 'navigationWorkspace.status.tracking'
    : r.status === 'paused'
      ? 'navigationWorkspace.status.paused'
      : r.status === 'completed'
        ? 'navigationWorkspace.status.completed'
        : 'navigationWorkspace.status.saved';
export function NavigationWorkspace({
  c,
  demo,
  settingsRequest = 0,
}: {
  c?: Commander;
  demo: boolean;
  settingsRequest?: number;
}) {
  const { t: l10n } = useTranslation('navigation');
  const format = formatters(useGameTermLocale());
  /** A refused route names its reason in the catalogue; anything else keeps its own text. */
  const failure = (e: unknown) =>
    e instanceof NavigationPlanError
      ? l10n(e.key, {
          ...Object.fromEntries(
            Object.entries(e.values).map(([k, v]) => [
              k,
              typeof v === 'number' ? format.integer(v) : v,
            ]),
          ),
          defaultValue: e.message,
        })
      : String(e);
  const [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [acting, setActing] = useState(false),
    [reading, setReading] = useState(false);
  // Busy also while Elite Intel runs a route action, so the screen never acts on state about to change.
  const busy = useNavigationActionPending() || acting;
  const [selected, setSelected] = useState<string | null>(null),
    [settings, setSettings] = useState(false);
  const [pending, setPending] = useState<{ scope: string; result: NavigationImport } | null>(null);
  const file = useRef<HTMLInputElement>(null),
    generation = useRef(0),
    scope = `${demo}:${c?.id}`,
    scopeRef = useRef(scope);
  const n = c?.navigation ?? emptyNavigation(),
    active = currentRoute(n),
    route = n.routes.find((r) => r.id === selected) ?? active ?? n.routes[0];
  const now = useNow();
  // Each new request from elsewhere opens the settings.
  const [shownSettingsRequest, setShownSettingsRequest] = useState<number>();
  if (settingsRequest !== shownSettingsRequest) {
    setShownSettingsRequest(settingsRequest);
    if (settingsRequest) setSettings(true);
  }
  // Another commander or mode starts clean; work still in flight for the old one is ignored.
  const [shownScope, setShownScope] = useState(scope);
  if (shownScope !== scope) {
    setShownScope(scope);
    setPending(null);
    setSelected(null);
    setError('');
    setMessage('');
    setActing(false);
    setReading(false);
  }
  useEffect(() => {
    const tickets = generation;
    scopeRef.current = scope;
    tickets.current++;
    return () => {
      tickets.current++;
      if (scopeRef.current === scope) scopeRef.current = '';
    };
  }, [scope]);
  async function act(request: NavigationAction) {
    if (!c) return false;
    const owner = scope;
    setActing(true);
    setError('');
    setMessage('');
    try {
      await navigationAction({ commanderId: c.id, demo, request });
      return true;
    } catch (e) {
      if (scopeRef.current === owner) setError(String(e));
      return false;
    } finally {
      if (scopeRef.current === owner) setActing(false);
    }
  }
  async function copy(system: string) {
    const owner = scope;
    try {
      await navigator.clipboard.writeText(system);
      if (scopeRef.current === owner) setMessage(l10n('navigationWorkspace.message.systemCopied'));
    } catch {
      if (scopeRef.current === owner)
        setError(l10n('navigationWorkspace.message.clipboardUnavailable'));
    }
  }
  async function readFile(f?: File) {
    if (!f) return;
    const owner = scope,
      ticket = ++generation.current;
    setReading(true);
    setError('');
    setMessage('');
    setPending(null);
    try {
      if (f.size > 2_000_000)
        throw new NavigationPlanError('Import exceeds 2 MB', 'routePlan.error.tooLarge', {
          size: '2 MB',
        });
      const text = await f.text();
      if (owner !== scopeRef.current || ticket !== generation.current) return;
      const result = importNavigationFile(text);
      if (result.chooseKind)
        throw new NavigationPlanError(
          'This CSV does not identify the route type. Download the Spansh JSON file instead.',
          'navigationWorkspace.message.csvKindUnknown',
        );
      result.plan.name = f.name.replace(/\.(json|csv)$/i, '').slice(0, 120) || result.plan.name;
      setPending({ scope: owner, result });
    } catch (e) {
      if (owner === scopeRef.current && ticket === generation.current) setError(failure(e));
    } finally {
      if (owner === scopeRef.current && ticket === generation.current) setReading(false);
    }
  }
  async function saveImport(track: boolean) {
    if (!pending || pending.scope !== scope) return;
    const owner = scope,
      ticket = generation.current,
      plan = pending.result.plan;
    if (
      !(await act({ action: 'save', value: plan })) ||
      owner !== scopeRef.current ||
      ticket !== generation.current
    )
      return;
    setPending(null);
    setSelected(plan.id);
    if (track) {
      if ((await act({ action: 'track', value: plan.id })) && owner === scopeRef.current)
        setMessage(l10n('navigationWorkspace.message.routeSavedTracking'));
    } else setMessage(l10n('navigationWorkspace.message.routeSaved'));
  }
  const imported = pending?.scope === scope ? pending.result : null;
  const tracking = !!route && route.id === active?.id;
  // A finished route can be tracked again from the start, by this button or by Elite Intel.
  const finished = !!route && route.next >= route.waypoints.length;
  const total = route ? route.waypoints.length - 1 : 0,
    reached = route ? new Set(route.completed.map((x) => x.index)).size : 0;
  const totals = route ? routeTotals(route, n.settings) : null;
  const schedule = tracking ? scheduleStatus(n, route, now) : null;
  return (
    <section
      className="nav-workspace nav-simple"
      aria-label={l10n('navigationWorkspace.accessible.navigationWorkspace')}
    >
      <header className="nav-heading">
        <div>
          <h1>
            <Compass aria-hidden />
            {l10n('navigationWorkspace.heading.routePlanner')}
          </h1>
          <p>{l10n('navigationWorkspace.text.importSpanshFile')}</p>
        </div>
        <div className="nav-actions">
          <button
            className="primary"
            disabled={!c || busy || reading}
            onClick={() => file.current?.click()}
          >
            <Upload size={17} />
            {reading
              ? l10n('navigationWorkspace.action.readingFile')
              : l10n('navigationWorkspace.action.importSpanshFile')}
          </button>
          <button
            aria-label={l10n('navigationWorkspace.accessible.routeOverlaySettings')}
            aria-expanded={settings}
            onClick={() => setSettings(!settings)}
          >
            <Settings2 size={18} />
          </button>
          <input
            ref={file}
            hidden
            type="file"
            accept=".json,.csv,application/json,text/csv"
            aria-label={l10n('navigationWorkspace.accessible.navigationRouteFile')}
            onChange={(e) => {
              void readFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      </header>
      {demo && <p className="nav-note">{l10n('navigationWorkspace.text.replaySeparateLive')}</p>}
      {error && (
        <p role="alert" className="nav-warning">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="nav-message">
          {message}
        </p>
      )}
      {settings && (
        <div className="nav-simple-settings">
          <button onClick={() => setSettings(false)}>
            <X size={15} />
            {l10n('navigationWorkspace.action.closeOverlaySettings')}
          </button>
          <NavigationOverlaySettings />
        </div>
      )}
      {!c ? (
        <p className="nav-note">{l10n('navigationWorkspace.text.selectCommanderImport')}</p>
      ) : (
        <div className="nav-simple-grid">
          <aside
            className="nav-panel nav-library"
            aria-label={l10n('navigationWorkspace.accessible.savedRoutes')}
          >
            <header>
              <h2>
                <Route size={18} />
                {l10n('navigationWorkspace.heading.savedRoutes')}
              </h2>
              <span>{n.routes.length} / 20</span>
            </header>
            <div className="nav-library-list">
              {n.routes.length ? (
                n.routes.map((r) => (
                  <button
                    key={r.id}
                    disabled={busy || reading}
                    className="nav-saved"
                    aria-pressed={!imported && r.id === route?.id}
                    onClick={() => {
                      setSelected(r.id);
                      setPending(null);
                      setMessage('');
                    }}
                  >
                    <strong>{r.name}</strong>
                    <span>
                      {r.waypoints[0].system} → {r.waypoints.at(-1)?.system}
                    </span>
                    <small>
                      {l10n('navigationWorkspace.message.routeSummary', {
                        count: r.waypoints.length - 1,
                        displayCount: r.waypoints.length - 1,
                        status: l10n(routeStatus(r, r.id === active?.id)),
                      })}
                    </small>
                  </button>
                ))
              ) : (
                <p className="nav-note">{l10n('navigationWorkspace.text.importedRoutesWill')}</p>
              )}
            </div>
          </aside>
          <div className="nav-tracker">
            {imported ? (
              <article
                className="nav-panel"
                role="region"
                aria-label={l10n('navigationWorkspace.accessible.importedRoutePreview')}
              >
                <header>
                  <h2>{l10n('navigationWorkspace.heading.importRoute')}</h2>
                  <span>
                    {l10n('navigationWorkspace.message.stopCount', {
                      count: imported.plan.waypoints.length - 1,
                      displayCount: imported.plan.waypoints.length - 1,
                    })}
                  </span>
                </header>
                <label className="nav-simple-name">
                  {l10n('navigationWorkspace.text.routeName')}
                  <input
                    aria-label={l10n('navigationWorkspace.accessible.importedRouteName')}
                    maxLength={120}
                    value={imported.plan.name}
                    onChange={(e) =>
                      setPending({
                        scope,
                        result: { ...imported, plan: { ...imported.plan, name: e.target.value } },
                      })
                    }
                  />
                </label>
                <p className="nav-simple-endpoints">
                  {imported.plan.waypoints[0].system}
                  <span>→</span>
                  {imported.plan.waypoints.at(-1)?.system}
                </p>
                <p className="nav-note">
                  {l10n('navigationWorkspace.message.importSummary', {
                    kind:
                      imported.plan.kind === 'carrier'
                        ? l10n('navigationWorkspace.text.fleetCarrierJumps')
                        : l10n('navigationWorkspace.text.shipWaypoints'),
                    format: imported.format,
                  })}
                </p>
                <RouteRows
                  key={imported.plan.id}
                  plan={imported.plan}
                  onCopy={(system) => void copy(system)}
                />
                <details className="nav-file-details">
                  <summary>{l10n('navigationWorkspace.text.fileDetails')}</summary>
                  {imported.warnings.map((w) => (
                    <p className="nav-note" key={w}>
                      {w}
                    </p>
                  ))}
                </details>
                <div className="nav-actions">
                  <button
                    className="primary"
                    disabled={busy || !imported.plan.name.trim()}
                    onClick={() => void saveImport(true)}
                  >
                    <Play size={16} />
                    {l10n('navigationWorkspace.action.saveTrack')}
                  </button>
                  <button
                    disabled={busy || !imported.plan.name.trim()}
                    onClick={() => void saveImport(false)}
                  >
                    {l10n('navigationWorkspace.action.saveForLater')}
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => {
                      generation.current++;
                      setPending(null);
                    }}
                  >
                    {l10n('navigationWorkspace.action.cancelImport')}
                  </button>
                </div>
              </article>
            ) : route ? (
              <>
                <article className="nav-panel nav-route-hero">
                  <header>
                    <div>
                      <h2>{route.name}</h2>
                      <p className="nav-simple-endpoints">
                        {route.waypoints[0].system}
                        <span>→</span>
                        {route.waypoints.at(-1)?.system}
                      </p>
                    </div>
                    <span className="nav-status">{l10n(routeStatus(route, tracking))}</span>
                  </header>
                  {active && !tracking && (
                    <button className="nav-show-active" onClick={() => setSelected(active.id)}>
                      {l10n('navigationWorkspace.message.showTrackingRoute', { name: active.name })}
                    </button>
                  )}
                  <div className="nav-next-system">
                    <small>
                      {route.next >= route.waypoints.length
                        ? l10n('navigationWorkspace.text.destinationReached')
                        : l10n('navigationWorkspace.text.nextSystem')}
                    </small>
                    <h3>{route.waypoints[route.next]?.system ?? route.waypoints.at(-1)?.system}</h3>
                    <div className="nav-actions">
                      {route.waypoints[route.next] && (
                        <button
                          className="primary"
                          onClick={() => void copy(route.waypoints[route.next].system)}
                        >
                          <Copy size={16} />
                          {l10n('navigationWorkspace.action.copyNextSystem')}
                        </button>
                      )}
                      {tracking && !finished ? (
                        <>
                          <button disabled={busy} onClick={() => void act({ action: 'pause' })}>
                            <Pause size={16} />
                            {l10n('navigationWorkspace.action.pause')}
                          </button>
                          <button disabled={busy} onClick={() => void act({ action: 'confirm' })}>
                            <Check size={16} />
                            {l10n('navigationWorkspace.action.markReached')}
                          </button>
                        </>
                      ) : (
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() => void act({ action: 'track', value: route.id })}
                        >
                          {finished ? <RotateCcw size={16} /> : <Play size={16} />}
                          {finished
                            ? l10n('navigationWorkspace.action.restartRoute')
                            : route.status === 'paused'
                              ? l10n('navigationWorkspace.action.resumeRoute')
                              : l10n('navigationWorkspace.action.trackRoute')}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="nav-simple-progress">
                    <span>
                      {l10n('navigationWorkspace.message.stopsReached', { reached, total })}
                    </span>
                    <b>{total ? Math.round((reached / total) * 100) : 0}%</b>
                    <progress max={Math.max(1, total)} value={reached} />
                    <span>
                      {l10n('navigationWorkspace.message.remaining', {
                        value: Math.max(0, total - reached),
                      })}
                    </span>
                    <small>
                      {l10n('navigationWorkspace.message.remaining', {
                        value: fmt(totals?.distance, ' LY'),
                      })}
                    </small>
                  </div>
                  {route.granularity === 'waypoints' && (
                    <p className="nav-note">
                      {l10n('navigationWorkspace.text.waypointsOnlyIntermediate')}
                    </p>
                  )}
                  {tracking && (
                    <p className="nav-note">
                      {l10n('navigationWorkspace.text.progressUpdatesArrive')}
                    </p>
                  )}
                  {tracking && schedule && (
                    <p className="nav-note">
                      {l10n(schedule.message.key, schedule.message.values ?? {})}
                    </p>
                  )}
                  {route.kind !== 'carrier' &&
                    route.ship_id &&
                    route.ship_id !== c.current_ship && (
                      <p className="nav-warning">
                        {l10n('navigationWorkspace.text.routeLinkedAnother')}
                      </p>
                    )}
                  {route.kind === 'carrier' &&
                    route.carrier_id &&
                    ownedCarrier(c.carrier)?.id &&
                    route.carrier_id !== ownedCarrier(c.carrier)?.id && (
                      <p className="nav-warning">
                        {l10n('navigationWorkspace.text.routeLinkedDifferent')}
                      </p>
                    )}
                  {tracking && n.telemetry?.warning && (
                    <div className="nav-warning">
                      {n.telemetry.warning.text}
                      <button onClick={() => void act({ action: 'dismiss_warning' })}>
                        {l10n('navigationWorkspace.action.dismiss')}
                      </button>
                    </div>
                  )}
                  {route.kind === 'carrier' && route.carrier_id && !ownedCarrier(c.carrier)?.id && (
                    <p className="nav-note">{l10n('navigationWorkspace.text.waitingForCarrier')}</p>
                  )}
                </article>
                <RouteRows
                  key={`rows:${route.id}`}
                  plan={route}
                  onCopy={(system) => void copy(system)}
                />
                <RouteActions
                  key={`actions:${route.id}`}
                  plan={route}
                  tracking={tracking}
                  busy={busy}
                  act={act}
                />
              </>
            ) : (
              <article className="nav-panel nav-empty">
                <Upload size={32} />
                <h2>{l10n('navigationWorkspace.heading.importRouteBegin')}</h2>
                <p>{l10n('navigationWorkspace.text.downloadCompletedSpansh')}</p>
                <button
                  className="primary"
                  disabled={busy || reading}
                  onClick={() => file.current?.click()}
                >
                  {l10n('navigationWorkspace.action.importSpanshFile')}
                </button>
              </article>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
export function RouteRows({
  plan: r,
  onCopy,
}: {
  plan: RoutePlan;
  onCopy: (name: string) => void;
}) {
  const { t: l10n } = useTranslation('navigation');
  const [limit, setLimit] = useState(50);
  return (
    <article
      className="nav-panel nav-itinerary"
      aria-label={l10n('routeRows.accessible.routeStops')}
    >
      <header>
        <h2>{l10n('routeRows.heading.routeStops')}</h2>
        <span>
          {l10n('routeRows.message.systemCount', {
            count: r.waypoints.length,
            displayCount: r.waypoints.length,
          })}
        </span>
      </header>
      <div className="nav-route-list" role="list">
        {r.waypoints.slice(0, limit).map((w, i) => {
          const done = r.completed.find((d) => d.index === i);
          return (
            <div
              role="listitem"
              key={i}
              className={`nav-route-row ${i === r.next ? 'is-next' : ''}`}
            >
              <span className="nav-index">{i}</span>
              <div>
                <strong>{w.system}</strong>
                <small>
                  {i === 0
                    ? l10n('routeRows.text.start')
                    : done
                      ? done.method === 'manual'
                        ? l10n('routeRows.text.markedReached')
                        : l10n('routeRows.text.arrived')
                      : i === r.next
                        ? l10n('routeRows.text.next')
                        : i < r.next
                          ? l10n('routeRows.text.skipped')
                          : l10n('routeRows.text.upcoming')}
                  {w.neutron ? l10n('routeRows.text.neutronStop') : ''}
                  {w.refuel ? l10n('routeRows.text.refuelStop') : ''}
                </small>
              </div>
              <span className="nav-leg-distance">
                {i ? fmt(distance(r.waypoints[i - 1], w), ' LY') : '—'}
              </span>
              <button
                aria-label={l10n('routeRows.accessible.copy', { system: w.system })}
                title={l10n('routeRows.title.copySystem')}
                onClick={() => onCopy(w.system)}
              >
                <Copy size={16} />
              </button>
            </div>
          );
        })}
      </div>
      {r.waypoints.length > limit && (
        <button onClick={() => setLimit((l) => l + 50)}>{l10n('routeRows.action.showMore')}</button>
      )}
    </article>
  );
}
function RouteActions({
  plan: r,
  tracking,
  busy,
  act,
}: {
  plan: RoutePlan;
  tracking: boolean;
  busy: boolean;
  act: (request: NavigationAction) => Promise<boolean>;
}) {
  const { t: l10n } = useTranslation(['navigation', 'common']);
  const [name, setName] = useState(r.name),
    [next, setNext] = useState<number | null>(null);
  const nextStop = next ?? Math.min(r.next, r.waypoints.length - 1);
  return (
    <details className="nav-panel nav-route-actions">
      <summary>{l10n('routeActions.text.routeActions')}</summary>
      <div className="nav-actions">
        <label>
          {l10n('routeActions.text.routeName')}
          <input
            aria-label={l10n('routeActions.accessible.savedRouteName')}
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button
          disabled={busy || name === r.name || !name.trim()}
          onClick={() => void act({ action: 'rename', value: { id: r.id, name } })}
        >
          {l10n('routeActions.action.rename')}
        </button>
        <button onClick={() => downloadPlan(r)}>
          <Download size={15} />
          {l10n('common:actions.export')}
        </button>
        <button
          disabled={busy || tracking}
          onClick={() => void act({ action: 'delete', value: r.id })}
        >
          <Trash2 size={15} />
          {l10n('common:actions.delete')}
        </button>
      </div>
      {tracking && (
        <div className="nav-actions">
          <button disabled={busy || r.next <= 1} onClick={() => void act({ action: 'previous' })}>
            <ArrowLeft size={15} />
            {l10n('routeActions.action.previousStop')}
          </button>
          <label>
            {l10n('routeActions.text.correctNextStop')}
            <select
              aria-label={l10n('routeActions.accessible.correctNextStop')}
              value={nextStop}
              onChange={(e) => setNext(Number(e.target.value))}
            >
              {r.waypoints.slice(1).map((w, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}. {w.system}
                </option>
              ))}
            </select>
          </label>
          <button
            disabled={busy}
            onClick={() =>
              void act({ action: 'set_next', value: nextStop }).then((done) => {
                if (done) setNext(null);
              })
            }
          >
            {l10n('routeActions.action.setNextStop')}
          </button>
        </div>
      )}
    </details>
  );
}
