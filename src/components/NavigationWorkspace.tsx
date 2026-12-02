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
  scheduleStatus,
  type RoutePlan,
} from '../lib/navigation-plan';
import { NavigationOverlaySettings } from './NavigationOverlay';
import { importNavigationFile, type NavigationImport } from '../lib/navigation-import';
import './navigation-simple.css';

const fmt = (n: number | null | undefined, unit = '') =>
  n == null ? '—' : `${n.toLocaleString(undefined, { maximumFractionDigits: 1 })}${unit}`;
const routeStatus = (r: RoutePlan, active: boolean) =>
  active
    ? r.status === 'completed'
      ? 'Completed'
      : 'Tracking'
    : r.status === 'paused'
      ? 'Paused'
      : r.status === 'completed'
        ? 'Completed'
        : 'Saved';
export function NavigationWorkspace({
  c,
  demo,
  settingsRequest = 0,
}: {
  c?: Commander;
  demo: boolean;
  settingsRequest?: number;
}) {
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
      if (scopeRef.current === owner) setMessage('System copied');
    } catch {
      if (scopeRef.current === owner)
        setError('Clipboard unavailable. Select the system name to copy it manually.');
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
      if (f.size > 2_000_000) throw Error('Import exceeds 2 MB');
      const text = await f.text();
      if (owner !== scopeRef.current || ticket !== generation.current) return;
      const result = importNavigationFile(text);
      if (result.chooseKind)
        throw Error(
          'This CSV does not identify the route type. Download the Spansh JSON file instead.',
        );
      result.plan.name = f.name.replace(/\.(json|csv)$/i, '').slice(0, 120) || result.plan.name;
      setPending({ scope: owner, result });
    } catch (e) {
      if (owner === scopeRef.current && ticket === generation.current) setError(String(e));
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
        setMessage('Route saved and tracking');
    } else setMessage('Route saved');
  }
  const imported = pending?.scope === scope ? pending.result : null;
  const tracking = !!route && route.id === active?.id;
  // A finished route can be tracked again from the start, by this button or by Elite Intel.
  const finished = !!route && route.next >= route.waypoints.length;
  const total = route ? route.waypoints.length - 1 : 0,
    reached = route ? new Set(route.completed.map((x) => x.index)).size : 0;
  const totals = route ? routeTotals(route, n.settings) : null;
  return (
    <section className="nav-workspace nav-simple" aria-label="Navigation workspace">
      <header className="nav-heading">
        <div>
          <h1>
            <Compass aria-hidden />
            Route Planner
          </h1>
          <p>Import a Spansh file and follow your route.</p>
        </div>
        <div className="nav-actions">
          <button
            className="primary"
            disabled={!c || busy || reading}
            onClick={() => file.current?.click()}
          >
            <Upload size={17} />
            {reading ? 'Reading file…' : 'Import Spansh file'}
          </button>
          <button
            aria-label="Route overlay settings"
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
            aria-label="Navigation route file"
            onChange={(e) => {
              void readFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      </header>
      {demo && <p className="nav-note">Replay · separate from your live routes.</p>}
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
            Close overlay settings
          </button>
          <NavigationOverlaySettings />
        </div>
      )}
      {!c ? (
        <p className="nav-note">Select a Commander to import and track routes.</p>
      ) : (
        <div className="nav-simple-grid">
          <aside className="nav-panel nav-library" aria-label="Saved routes">
            <header>
              <h2>
                <Route size={18} />
                Saved routes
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
                      {r.waypoints.length - 1} stops · {routeStatus(r, r.id === active?.id)}
                    </small>
                  </button>
                ))
              ) : (
                <p className="nav-note">Your imported routes will be saved here.</p>
              )}
            </div>
          </aside>
          <div className="nav-tracker">
            {imported ? (
              <article className="nav-panel" role="region" aria-label="Imported route preview">
                <header>
                  <h2>Import route</h2>
                  <span>{imported.plan.waypoints.length - 1} stops</span>
                </header>
                <label className="nav-simple-name">
                  Route name
                  <input
                    aria-label="Imported route name"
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
                  {imported.plan.kind === 'carrier' ? 'Fleet Carrier jumps' : 'Ship waypoints'} ·{' '}
                  {imported.format}. Your current route stays unchanged until you choose to track
                  this one.
                </p>
                <RouteRows
                  key={imported.plan.id}
                  plan={imported.plan}
                  onCopy={(system) => void copy(system)}
                />
                <details className="nav-file-details">
                  <summary>File details</summary>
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
                    Save &amp; track
                  </button>
                  <button
                    disabled={busy || !imported.plan.name.trim()}
                    onClick={() => void saveImport(false)}
                  >
                    Save for later
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => {
                      generation.current++;
                      setPending(null);
                    }}
                  >
                    Cancel import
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
                    <span className="nav-status">{routeStatus(route, tracking)}</span>
                  </header>
                  {active && !tracking && (
                    <button className="nav-show-active" onClick={() => setSelected(active.id)}>
                      Show tracking route: {active.name}
                    </button>
                  )}
                  <div className="nav-next-system">
                    <small>
                      {route.next >= route.waypoints.length ? 'DESTINATION REACHED' : 'NEXT SYSTEM'}
                    </small>
                    <h3>{route.waypoints[route.next]?.system ?? route.waypoints.at(-1)?.system}</h3>
                    <div className="nav-actions">
                      {route.waypoints[route.next] && (
                        <button
                          className="primary"
                          onClick={() => void copy(route.waypoints[route.next].system)}
                        >
                          <Copy size={16} />
                          Copy next system
                        </button>
                      )}
                      {tracking && !finished ? (
                        <>
                          <button disabled={busy} onClick={() => void act({ action: 'pause' })}>
                            <Pause size={16} />
                            Pause
                          </button>
                          <button disabled={busy} onClick={() => void act({ action: 'confirm' })}>
                            <Check size={16} />
                            Mark reached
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
                            ? 'Restart route'
                            : route.status === 'paused'
                              ? 'Resume route'
                              : 'Track route'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="nav-simple-progress">
                    <span>
                      {reached} / {total} stops reached
                    </span>
                    <b>{total ? Math.round((reached / total) * 100) : 0}%</b>
                    <progress max={Math.max(1, total)} value={reached} />
                    <span>{Math.max(0, total - reached)} remaining</span>
                    <small>{fmt(totals?.distance, ' LY')} remaining</small>
                  </div>
                  {route.granularity === 'waypoints' && (
                    <p className="nav-note">
                      Waypoints only · intermediate jumps may not appear in the file.
                    </p>
                  )}
                  {tracking && (
                    <p className="nav-note">
                      Progress updates when you arrive. Use Mark reached only to correct a missed
                      arrival.
                    </p>
                  )}
                  {tracking && scheduleStatus(n, route, now) && (
                    <p className="nav-note">{scheduleStatus(n, route, now)?.label}</p>
                  )}
                  {route.kind !== 'carrier' &&
                    route.ship_id &&
                    route.ship_id !== c.current_ship && (
                      <p className="nav-warning">
                        This route is linked to another ship. Switch to that ship to continue
                        tracking.
                      </p>
                    )}
                  {route.kind === 'carrier' &&
                    route.carrier_id &&
                    ownedCarrier(c.carrier)?.id &&
                    route.carrier_id !== ownedCarrier(c.carrier)?.id && (
                      <p className="nav-warning">This route is linked to a different carrier.</p>
                    )}
                  {tracking && n.telemetry?.warning && (
                    <div className="nav-warning">
                      {n.telemetry.warning.text}
                      <button onClick={() => void act({ action: 'dismiss_warning' })}>
                        Dismiss
                      </button>
                    </div>
                  )}
                  {route.kind === 'carrier' && route.carrier_id && !ownedCarrier(c.carrier)?.id && (
                    <p className="nav-note">Waiting for your carrier to be identified.</p>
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
                <h2>Import a route to begin</h2>
                <p>Download your completed Spansh route as JSON or CSV, then import it here.</p>
                <button
                  className="primary"
                  disabled={busy || reading}
                  onClick={() => file.current?.click()}
                >
                  Import Spansh file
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
  const [limit, setLimit] = useState(50);
  return (
    <article className="nav-panel nav-itinerary" aria-label="Route stops">
      <header>
        <h2>Route stops</h2>
        <span>{r.waypoints.length} systems</span>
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
                    ? 'Start'
                    : done
                      ? done.method === 'manual'
                        ? 'Marked reached'
                        : 'Arrived'
                      : i === r.next
                        ? 'Next'
                        : i < r.next
                          ? 'Skipped'
                          : 'Upcoming'}
                  {w.neutron ? ' · Neutron stop' : ''}
                  {w.refuel ? ' · Refuel stop' : ''}
                </small>
              </div>
              <span className="nav-leg-distance">
                {i ? fmt(distance(r.waypoints[i - 1], w), ' LY') : '—'}
              </span>
              <button
                aria-label={`Copy ${w.system}`}
                title="Copy system"
                onClick={() => onCopy(w.system)}
              >
                <Copy size={16} />
              </button>
            </div>
          );
        })}
      </div>
      {r.waypoints.length > limit && (
        <button onClick={() => setLimit((l) => l + 50)}>Show 50 more</button>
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
  const [name, setName] = useState(r.name),
    [next, setNext] = useState<number | null>(null);
  const nextStop = next ?? Math.min(r.next, r.waypoints.length - 1);
  return (
    <details className="nav-panel nav-route-actions">
      <summary>Route actions</summary>
      <div className="nav-actions">
        <label>
          Route name
          <input
            aria-label="Saved route name"
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button
          disabled={busy || name === r.name || !name.trim()}
          onClick={() => void act({ action: 'rename', value: { id: r.id, name } })}
        >
          Rename
        </button>
        <button onClick={() => downloadPlan(r)}>
          <Download size={15} />
          Export
        </button>
        <button
          disabled={busy || tracking}
          onClick={() => void act({ action: 'delete', value: r.id })}
        >
          <Trash2 size={15} />
          Delete
        </button>
      </div>
      {tracking && (
        <div className="nav-actions">
          <button disabled={busy || r.next <= 1} onClick={() => void act({ action: 'previous' })}>
            <ArrowLeft size={15} />
            Previous stop
          </button>
          <label>
            Correct next stop
            <select
              aria-label="Correct next stop"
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
            Set next stop
          </button>
        </div>
      )}
    </details>
  );
}
