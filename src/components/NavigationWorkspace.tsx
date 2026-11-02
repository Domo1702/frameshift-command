import { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Copy,
  ExternalLink,
  Upload,
  Download,
  Route,
  Settings2,
  AlertTriangle,
  Play,
  Pause,
  X,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import type { Commander } from '../lib/types';
import { command } from '../lib/bridge';
import { ownedCarrier } from '../lib/carrier';
import { shipName } from '../lib/catalog';
import { statusTelemetry, shipOperational } from '../lib/operations';
import { useApp } from '../lib/store';
import {
  carrierFuel,
  currentRoute,
  distance,
  downloadPlan,
  emptyNavigation,
  importPlan,
  manualPlan,
  navigationEvents,
  routeTotals,
  scheduleStatus,
  tritiumBudget,
  type NavigationKind,
  type NavigationSettings,
  type RoutePlan,
} from '../lib/navigation-plan';
import { NavigationOverlaySettings } from './NavigationOverlay';
import { importNavigationFile, type NavigationImport } from '../lib/navigation-import';
const sections = [
  'Active route',
  'Fleet Carrier planner',
  'Neutron / Galaxy planner',
  'Saved routes',
  'Route history',
  'Settings',
] as const;
const fmt = (v: number | null | undefined, unit = '') =>
  v == null ? 'Unknown' : `${v.toLocaleString(undefined, { maximumFractionDigits: 1 })}${unit}`;
function useClock() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
export function NavigationWorkspace({
  c,
  demo,
  settingsRequest = 0,
}: {
  c?: Commander;
  demo: boolean;
  settingsRequest?: number;
}) {
  const [section, setSection] = useState<(typeof sections)[number]>('Active route');
  useEffect(() => {
    if (settingsRequest) setSection('Settings');
  }, [settingsRequest]);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const readGeneration = useRef(0);
  const importKind = useRef<NavigationKind>('neutron');
  const [pendingImport, setPendingImport] = useState<{
    scope: string;
    text: string;
    at: string;
    result: NavigationImport;
  } | null>(null);
  const now = useClock();
  const n = c?.navigation ?? emptyNavigation(),
    r = currentRoute(n);
  const scope = `${demo}:${c?.id}`;
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  useEffect(() => {
    readGeneration.current++;
    setPendingImport(null);
    setError('');
    setMessage('');
    setBusy(false);
  }, [scope]);
  async function act(action: string, value: unknown = null) {
    if (!c) return false;
    const ticket = scope;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await command('navigation_action', { commanderId: c.id, demo, action, value });
      if (scopeRef.current === ticket) setMessage('Saved');
      return true;
    } catch (e) {
      if (scopeRef.current === ticket) setError(String(e));
      return false;
    } finally {
      if (scopeRef.current === ticket) setBusy(false);
    }
  }
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setMessage('System copied');
    } catch {
      setError('Clipboard unavailable. Select the system name to copy it manually.');
    }
  }
  async function readFile(f?: File) {
    if (!f) return;
    const ticket = ++readGeneration.current,
      owner = scope;
    setPendingImport(null);
    setError('');
    try {
      if (f.size > 2_000_000) throw Error('Import exceeds 2 MB');
      const text = await f.text(),
        at = new Date().toISOString();
      if (readGeneration.current !== ticket || scopeRef.current !== owner) return;
      const result = importNavigationFile(text, importKind.current, at);
      setPendingImport({ scope: owner, text, at, result });
    } catch (e) {
      if (readGeneration.current === ticket && scopeRef.current === owner) setError(String(e));
    }
  }
  function openImport(kind: NavigationKind) {
    importKind.current = kind;
    file.current?.click();
  }
  const imported = pendingImport?.scope === scope ? pendingImport : null;
  const importedGameRoute = () => {
    try {
      const raw = c?.explorer?.route?.Route;
      if (!Array.isArray(raw)) throw Error('No indexed in-game route is available');
      const plan = manualPlan(
        'In-game plotted route',
        'galaxy',
        raw.map((w) => w.StarSystem),
        c,
      );
      plan.source = 'In-game NavRoute';
      plan.waypoints = raw.map((w) => ({
        system: w.StarSystem,
        address: String(w.SystemAddress),
        coords: w.StarPos,
        neutron: w.StarClass === 'N',
        refuel: false,
      }));
      return act('save', plan);
    } catch (e) {
      setError(String(e));
    }
  };
  return (
    <section className="nav-workspace" aria-label="Navigation workspace">
      <header className="nav-heading">
        <div>
          <h1>
            <Compass aria-hidden /> Navigation
          </h1>
          <p>Route guidance · ship and carrier travel</p>
        </div>
        <button
          disabled={!c || busy}
          onClick={() => openImport(section === 'Fleet Carrier planner' ? 'carrier' : 'neutron')}
        >
          <Upload size={16} /> Import route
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
      </header>
      <nav className="nav-tabs" aria-label="Navigation sections">
        {sections.map((s) => (
          <button
            key={s}
            aria-current={s === section ? 'page' : undefined}
            onClick={() => setSection(s)}
          >
            {s}
          </button>
        ))}
      </nav>
      {demo && (
        <p className="nav-note">
          Replay · routes and progress are isolated from your live Commander.
        </p>
      )}
      {!c ? (
        <p className="nav-note">Select an imported Commander to save and track routes.</p>
      ) : (
        <>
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
          {imported && (
            <article className="nav-panel" role="region" aria-label="Imported route preview">
              <header>
                <h2>Review imported route</h2>
                <span>
                  {imported.result.format} · {imported.result.plan.kind}
                </span>
              </header>
              <div className="nav-form">
                <label>
                  Imported route name
                  <input
                    maxLength={120}
                    value={imported.result.plan.name}
                    onChange={(e) =>
                      setPendingImport({
                        ...imported,
                        result: {
                          ...imported.result,
                          plan: { ...imported.result.plan, name: e.target.value },
                        },
                      })
                    }
                  />
                </label>
                {imported.result.chooseKind && (
                  <label>
                    CSV route type
                    <select
                      value={imported.result.plan.kind}
                      onChange={(e) => {
                        try {
                          setPendingImport({
                            ...imported,
                            result: importNavigationFile(
                              imported.text,
                              e.target.value as NavigationKind,
                              imported.at,
                            ),
                          });
                        } catch (e) {
                          setError(String(e));
                        }
                      }}
                    >
                      <option value="neutron">Neutron waypoints</option>
                      <option value="carrier">Fleet Carrier jumps</option>
                    </select>
                  </label>
                )}
              </div>
              <p className="nav-note">
                {imported.result.plan.waypoints.length} systems ·{' '}
                {imported.result.plan.waypoints[0].system} →{' '}
                {imported.result.plan.waypoints.at(-1)?.system}. Nothing is saved or activated until
                you choose Save.
              </p>
              {imported.result.warnings.map((warning) => (
                <p className="nav-note" key={warning}>
                  {warning}
                </p>
              ))}
              <RouteRows key={imported.result.plan.id} plan={imported.result.plan} onCopy={copy} />
              <label className="nav-check">
                <input
                  type="checkbox"
                  checked={imported.result.plan.reviewed}
                  onChange={(e) =>
                    setPendingImport({
                      ...imported,
                      result: {
                        ...imported.result,
                        plan: { ...imported.result.plan, reviewed: e.target.checked },
                      },
                    })
                  }
                />
                I reviewed range, fuel/load, permits and a safe exit from boosted destinations.
              </label>
              <div className="nav-actions">
                <button
                  className="primary"
                  disabled={busy}
                  onClick={async () => {
                    try {
                      const plan = {
                        ...importPlan(
                          JSON.stringify({
                            format: 'frameshift-navigation',
                            version: 1,
                            route: imported.result.plan,
                          }),
                        ),
                        reviewed: imported.result.plan.reviewed,
                      };
                      const owner = scope;
                      const generation = readGeneration.current;
                      if ((await act('save', plan)) && scopeRef.current === owner && readGeneration.current === generation) {
                        setPendingImport(null);
                        setSection('Saved routes');
                      }
                    } catch (e) {
                      setError(String(e));
                    }
                  }}
                >
                  Save imported route
                </button>
                <button disabled={busy} onClick={() => setPendingImport(null)}>
                  Cancel import
                </button>
              </div>
            </article>
          )}
          {section === 'Active route' && (
            <>
              {r ? (
                <>
                  <article className="nav-panel">
                    <header>
                      <h2>
                        <Route size={20} />
                        {r.name}
                      </h2>
                      <span className="nav-status">{r.status}</span>
                    </header>
                    <div className="nav-route-hero">
                      <div>
                        <small>NEXT WAYPOINT</small>
                        <h2>{r.waypoints[r.next]?.system ?? 'Route complete'}</h2>
                        <p>
                          {r.waypoints[0].system} → {r.waypoints.at(-1)?.system}
                        </p>
                        {r.waypoints[r.next] && (
                          <button
                            className="primary"
                            onClick={() => copy(r.waypoints[r.next].system)}
                          >
                            <Copy size={16} /> Copy next waypoint
                          </button>
                        )}
                      </div>
                      <div>
                        <p>
                          {r.kind === 'carrier'
                            ? 'Carrier'
                            : shipName(c.ships[r.ship_id ?? c.current_ship ?? '']?.Ship ?? '')}{' '}
                          · {r.source}
                        </p>
                        <p>
                          Confirmed {r.completed.filter((x) => x.method === 'confirmed').length} ·
                          Manual {r.completed.filter((x) => x.method === 'manual').length} ·{' '}
                          {r.waypoints.length - r.next} stops remaining
                        </p>
                        <progress max={r.waypoints.length - 1} value={r.completed.length} />
                        <p>{scheduleStatus(n, r, now)?.label}</p>
                      </div>
                    </div>
                    <div className="nav-actions">
                      <button
                        disabled={busy || r.status === 'completed'}
                        onClick={() => act('pause')}
                      >
                        <Pause size={15} /> Pause
                      </button>
                      <button disabled={busy} onClick={() => act('cancel')}>
                        <X size={15} /> Cancel guidance
                      </button>
                      <button disabled={busy || r.next <= 1} onClick={() => act('previous')}>
                        <ArrowLeft size={15} /> Previous
                      </button>
                      <button
                        disabled={busy || r.next >= r.waypoints.length}
                        onClick={() => act('confirm')}
                      >
                        <ArrowRight size={15} /> Manually confirm next
                      </button>
                      <button onClick={() => downloadPlan(r)}>
                        <Download size={15} /> Export
                      </button>
                      <button
                        onClick={() =>
                          setSection(
                            r.kind === 'carrier'
                              ? 'Fleet Carrier planner'
                              : 'Neutron / Galaxy planner',
                          )
                        }
                      >
                        Replan
                      </button>
                    </div>
                  </article>
                  <RouteSummary plan={r} settings={n.settings} c={c} now={now} />
                  {r.kind !== 'carrier' && r.ship_id && r.ship_id !== c.current_ship && (
                    <p className="nav-warning">
                      Guidance is bound to another ship. Switch back to that ship or duplicate the
                      plan for the current ship; its jumps will not advance this route.
                    </p>
                  )}
                  {r.kind === 'carrier' &&
                    r.carrier_id &&
                    r.carrier_id !== ownedCarrier(c.carrier)?.id && (
                      <p className="nav-warning">
                        This plan belongs to a different carrier. Arrival tracking requires the
                        matching owned carrier.
                      </p>
                    )}
                  {n.telemetry?.warning && (
                    <div className="nav-warning">
                      <AlertTriangle size={18} />
                      <span>{n.telemetry.warning.text}</span>
                      <button onClick={() => act('dismiss_warning')}>Dismiss</button>
                    </div>
                  )}
                  {r.kind !== 'carrier' && (
                    <p className="nav-note">
                      Boost:{' '}
                      {n.telemetry?.boost
                        ? `${n.telemetry.boost.value}× observed`
                        : 'Not currently confirmed'}{' '}
                      · FSD:{' '}
                      {fmt(
                        n.telemetry?.fsd?.health != null ? n.telemetry.fsd.health * 100 : null,
                        '%',
                      )}{' '}
                      (last observed)
                      {r.waypoints[r.next]?.neutron
                        ? ' · Next stop is marked for boosting; check fuel, permits and an unboosted escape route.'
                        : ''}
                    </p>
                  )}
                  <RouteRows plan={r} onCopy={copy} onSelect={(i) => act('set_next', i)} />
                </>
              ) : (
                <article className="nav-panel nav-empty">
                  <Compass size={32} />
                  <h2>No active route</h2>
                  <p>
                    Create an ordered plan or import a saved route, review it, then activate
                    guidance.
                  </p>
                  <div className="nav-actions">
                    <button onClick={() => setSection('Fleet Carrier planner')}>
                      Plan carrier travel
                    </button>
                    <button onClick={() => setSection('Neutron / Galaxy planner')}>
                      Plan ship travel
                    </button>
                    <button onClick={importedGameRoute}>Import in-game route</button>
                    <button onClick={() => setSection('Saved routes')}>
                      Saved routes ({n.routes.length})
                    </button>
                  </div>
                </article>
              )}
              <NavigationOverlaySettings />
            </>
          )}
          {(section === 'Fleet Carrier planner' || section === 'Neutron / Galaxy planner') && (
            <RouteEditor
              key={section}
              c={c}
              kind={section === 'Fleet Carrier planner' ? 'carrier' : 'neutron'}
              settings={n.settings}
              demo={demo}
              busy={busy}
              onSave={async (p) => {
                await act('save', p);
              }}
              onError={setError}
              onImport={() =>
                openImport(section === 'Fleet Carrier planner' ? 'carrier' : 'neutron')
              }
            />
          )}
          {section === 'Saved routes' && (
            <article className="nav-panel">
              <header>
                <h2>Saved routes</h2>
                <span>{n.routes.length} / 20</span>
              </header>
              {!n.routes.length && <p>No saved routes. Import or create a plan to begin.</p>}
              {n.routes.map((plan) => (
                <SavedRoute
                  key={plan.id}
                  plan={plan}
                  active={r?.id === plan.id}
                  busy={busy}
                  onAction={act}
                />
              ))}
            </article>
          )}
          {section === 'Route history' && (
            <article className="nav-panel">
              <header>
                <h2>Route history</h2>
                <span>Latest 100 events · this Commander</span>
              </header>
              {!n.history.length && <p>No route activity yet.</p>}
              {n.history.map((row, i) => (
                <div className="nav-history" key={`${row.timestamp}:${i}`}>
                  <time>
                    {row.timestamp ? new Date(row.timestamp).toLocaleString() : 'Unknown time'}
                  </time>
                  <strong>{row.kind ?? row.action}</strong>
                  <span>{row.detail?.system ?? row.detail?.action ?? row.detail?.id ?? ''}</span>
                </div>
              ))}
            </article>
          )}
          {section === 'Settings' && (
            <NavigationPreferences
              key={`${c.id}:${JSON.stringify(n.settings)}`}
              settings={n.settings}
              busy={busy}
              onSave={async (v) => {
                await act('settings', v);
              }}
            />
          )}
        </>
      )}
    </section>
  );
}
function RouteSummary({
  plan: r,
  settings: s,
  c,
  now,
}: {
  plan: RoutePlan;
  settings: NavigationSettings;
  c: Commander;
  now: number;
}) {
  const watching = useApp(
    (state) =>
      state.snapshot?.connection.status === 'Watching' &&
      state.snapshot.state.active === c.id &&
      !state.snapshot.demo,
  );
  const ship = shipOperational(c),
    status = statusTelemetry(c, watching, !watching, now);
  const t = routeTotals(r, s),
    fuel = carrierFuel(c.navigation ?? emptyNavigation(), now),
    budget = tritiumBudget(t.fuel, fuel.tank, s.cargo_tritium, s.reserve);
  return (
    <article className="nav-panel">
      <div className="nav-metrics">
        <div>
          <small>Remaining distance</small>
          <strong>{fmt(t.distance, ' LY')}</strong>
        </div>
        <div>
          <small>{r.granularity === 'jumps' ? 'Remaining jumps' : 'Remaining stops'}</small>
          <strong>{t.jumps ?? `${t.stops} stops · jumps unknown`}</strong>
        </div>
        <div>
          <small>Estimated travel time</small>
          <strong>{fmt(t.minutes, ' min')}</strong>
        </div>
        {r.kind === 'carrier' && (
          <>
            <div>
              <small>Estimated Tritium use</small>
              <strong>{fmt(t.fuel, ' t')}</strong>
            </div>
            <div>
              <small>Tank / cargo Tritium</small>
              <strong>
                {fmt(fuel.tank, ' t')} / {fmt(s.cargo_tritium, ' t')}
              </strong>
            </div>
            <div>
              <small>Margin after reserve</small>
              <strong>{fmt(budget.margin, ' t')}</strong>
            </div>
          </>
        )}
        {r.kind !== 'carrier' && (
          <>
            <div>
              <small>Ship fuel · {status.label}</small>
              <strong>
                {fmt(status.fuel, ' t')} / {fmt(ship.fuelCapacity, ' t')}
              </strong>
            </div>
            <div>
              <small>Ship cargo / capacity</small>
              <strong>
                {fmt(status.cargo, ' t')} / {fmt(ship.capacity, ' t')}
              </strong>
            </div>
            <div>
              <small>Recorded maximum jump range</small>
              <strong>{fmt(ship.ship?.MaxJumpRange, ' LY')}</strong>
            </div>
          </>
        )}
      </div>
      <details className="nav-assumptions">
        <summary>Timing, fuel and route evidence</summary>
        <p className="nav-note">
          {r.kind === 'carrier'
            ? `Timing assumption: ${s.preparation_minutes} min preparation + ${s.transit_minutes} min transit per jump, ${s.cooldown_minutes} min between jumps. Actual departure comes from the jump request.`
            : `Timing assumption: ${s.ship_seconds} seconds per known jump. Neutron waypoints can span multiple ordinary jumps.`}
        </p>
        {r.kind === 'carrier' && (
          <>
            <p className="nav-note">
              {fuel.source} tank {fuel.stale ? '· stale / date unknown' : '· last observed'}{' '}
              {fuel.at ?? ''}. Cargo Tritium is separately entered; ship cargo is not carrier fuel.{' '}
              {s.cargo_load != null ? `Recorded carrier load: ${fmt(s.cargo_load, ' t')}. ` : ''}
              Fuel estimates:{' '}
              {r.fuel_basis || 'not supplied; no unverified fuel formula is applied'}.
            </p>
          </>
        )}
      </details>
      {r.kind !== 'carrier' &&
        s.ship_reserve != null &&
        status.fuel != null &&
        status.fuel < s.ship_reserve && (
          <p className="nav-warning">
            Ship fuel is below your {fmt(s.ship_reserve, ' t')} reserve. Review refuelling before
            the next leg.
          </p>
        )}
      {r.waypoints
        .slice(Math.max(1, r.next))
        .some((w, i) => distance(r.waypoints[Math.max(1, r.next) + i - 1], w) == null) && (
        <p className="nav-note">
          Some leg distances are unknown. Range and travel feasibility remain unverified.
        </p>
      )}
      {r.kind === 'carrier' && (
        <>
          {(budget.deficit ?? 0) > 0 && (
            <p className="nav-warning">
              At least {fmt(budget.deficit, ' t')} additional Tritium is required for this estimate
              and reserve.
            </p>
          )}
          {(budget.transfer ?? 0) > 0 && (
            <p className="nav-note">
              {fmt(budget.transfer, ' t')} exceeds the recorded tank including reserve; check tank
              transfers and capacity between jumps.
            </p>
          )}
        </>
      )}
    </article>
  );
}
export function RouteRows({
  plan: r,
  onCopy,
  onSelect,
}: {
  plan: RoutePlan;
  onCopy: (s: string) => void;
  onSelect?: (i: number) => void;
}) {
  const [limit, setLimit] = useState(50);
  let cumulative = 0,
    known = true;
  return (
    <article className="nav-panel">
      <header>
        <h2>Ordered waypoints</h2>
        <span>
          {r.granularity === 'waypoints'
            ? 'Sparse stops · intermediate jumps may be omitted'
            : 'Every planned jump'}
        </span>
      </header>
      <div className="nav-route-list" role="list">
        {r.waypoints.slice(0, limit).map((w, i) => {
          const d = i ? distance(r.waypoints[i - 1], w) : 0;
          known = known && d != null;
          cumulative += d ?? 0;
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
                    ? 'Origin'
                    : done
                      ? `${done.method} · ${new Date(done.at).toLocaleTimeString()}`
                      : i === r.next
                        ? 'Next waypoint'
                        : 'Planned'}
                  {w.neutron ? ' · Neutron stop' : ''}
                  {w.refuel ? ' · Refuel stop' : ''}
                </small>
              </div>
              <div>
                <span>{fmt(d, ' LY')}</span>
                <small>
                  Σ {known ? fmt(cumulative, ' LY') : 'Unknown'}
                  {w.fuel != null ? ` · ${fmt(w.fuel, ' t')}` : ''}
                </small>
              </div>
              <div className="nav-actions">
                <button
                  aria-label={`Copy ${w.system}`}
                  title="Copy system"
                  onClick={() => onCopy(w.system)}
                >
                  <Copy size={16} />
                </button>
                {i > 0 && onSelect && (
                  <button aria-label={`Set waypoint ${i} as next`} onClick={() => onSelect(i)}>
                    Set next
                  </button>
                )}
              </div>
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
function SavedRoute({
  plan: r,
  active,
  busy,
  onAction,
}: {
  plan: RoutePlan;
  active: boolean;
  busy: boolean;
  onAction: (action: string, value: unknown) => Promise<unknown>;
}) {
  const [name, setName] = useState(r.name);
  return (
    <div className="nav-saved">
      <div>
        <input
          aria-label={`Name for ${r.name}`}
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          disabled={busy || name === r.name}
          onClick={() => onAction('rename', { id: r.id, name })}
        >
          Rename
        </button>
        <p>
          {r.waypoints[0].system} → {r.waypoints.at(-1)?.system}
        </p>
        <small>
          {r.kind} · {r.waypoints.length - 1} stops · {r.status} · {r.source}
        </small>
      </div>
      <div className="nav-actions">
        <button disabled={busy || active || !r.reviewed} onClick={() => onAction('activate', r.id)}>
          <Play size={15} /> Resume
        </button>
        {!r.reviewed && (
          <button
            disabled={busy || active}
            onClick={() => onAction('save', { ...r, reviewed: true })}
          >
            Reviewed safety · enable guidance
          </button>
        )}
        <button onClick={() => downloadPlan(r)}>Export</button>
        <button
          disabled={busy}
          onClick={() => onAction('duplicate', { id: r.id, new_id: crypto.randomUUID() })}
        >
          Duplicate
        </button>
        <button
          disabled={busy || (r.kind !== 'carrier' && r.granularity === 'waypoints')}
          onClick={() => onAction('reverse', { id: r.id, new_id: crypto.randomUUID() })}
        >
          Reverse
        </button>
        <button disabled={busy || active} onClick={() => onAction('delete', r.id)}>
          Delete
        </button>
      </div>
      <details>
        <summary>Review route, provenance and safety</summary>
        <p>
          Configured jump-range limit: {fmt(r.range, ' LY')}. Source date:{' '}
          {r.source_at || 'not supplied'}.
        </p>
        <p>
          Review permits, leg distances, fuel/load assumptions, boosted arrival and unboosted escape
          range. Imported or reversed plans require review before use. Guidance does not operate the
          game.
        </p>
        <RouteRows plan={r} onCopy={(s) => void navigator.clipboard.writeText(s)} />
      </details>
    </div>
  );
}
function RouteEditor({
  c,
  kind: initial,
  settings: s,
  demo,
  busy,
  onSave,
  onError,
  onImport,
}: {
  c: Commander;
  kind: NavigationKind;
  settings: NavigationSettings;
  demo: boolean;
  busy: boolean;
  onSave: (p: RoutePlan) => Promise<void>;
  onError: (s: string) => void;
  onImport: () => void;
}) {
  const carrier = ownedCarrier(c.carrier),
    [kind, setKind] = useState(initial),
    [name, setName] = useState(''),
    [origin, setOrigin] = useState(
      initial === 'carrier'
        ? s.manual_carrier_location || carrier?.location || ''
        : s.manual_ship_location || c.system?.StarSystem || '',
    ),
    [destination, setDestination] = useState(''),
    [via, setVia] = useState(''),
    [range, setRange] = useState<number | null>(
      initial === 'carrier'
        ? s.carrier_range
        : (s.ship_range ?? c.ships[c.current_ship ?? '']?.MaxJumpRange ?? null),
    ),
    [draft, setDraft] = useState<RoutePlan | null>(null),
    [address, setAddress] = useState(''),
    [lookup, setLookup] = useState(''),
    [result, setResult] = useState('');
  const cancel = useRef(''),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (cancel.current)
        void command('navigation_cancel_lookup', {
          commanderId: c.id,
          requestId: cancel.current,
        }).catch(() => {});
    };
  }, [c.id]);
  function create() {
    try {
      setDraft(
        manualPlan(
          name || `${origin} → ${destination}`,
          kind,
          [origin, ...via.split('\n').filter((x) => x.trim()), destination],
          c,
          range,
        ),
      );
    } catch (e) {
      onError(String(e));
    }
  }
  async function external() {
    try {
      await command('navigation_open_planner', { kind });
    } catch (e) {
      onError(String(e));
    }
  }
  async function resolve() {
    const id = crypto.randomUUID();
    cancel.current = id;
    setLookup(id);
    try {
      const v = await command<{
        system: string;
        coords: [number, number, number];
        address: string;
        cached: boolean;
      }>('navigation_lookup', { commanderId: c.id, demo, address, requestId: id });
      if (!alive.current || cancel.current !== id) return;
      setResult(`${v.system} · ${v.coords.join(', ')}${v.cached ? ' · cached' : ''}`);
      setDraft((p) =>
        p
          ? {
              ...p,
              waypoints: p.waypoints.map((w) =>
                w.system.toLowerCase() === v.system.toLowerCase()
                  ? { ...w, coords: v.coords, address: v.address }
                  : w,
              ),
            }
          : p,
      );
    } catch (e) {
      if (alive.current && cancel.current === id) onError(String(e));
    } finally {
      if (alive.current && cancel.current === id) {
        cancel.current = '';
        setLookup('');
      }
    }
  }
  return (
    <>
      <article className="nav-panel">
        <header>
          <h2>
            {initial === 'carrier'
              ? 'Fleet Carrier route planner'
              : 'Neutron / Galaxy route planner'}
          </h2>
          <button onClick={external}>
            <ExternalLink size={16} /> Open official Spansh planner
          </button>
        </header>
        <p className="nav-note">
          Automatic route calculation is unavailable here. Calculate the route on Spansh, download
          JSON (recommended) or English CSV, then import it below. FrameShift tracks the imported
          itinerary. You can also build an ordered plan manually.
        </p>
        <button className="primary" disabled={busy} onClick={onImport}>
          <Upload size={16} /> Import Spansh JSON / CSV
        </button>
        <div className="nav-form">
          {initial !== 'carrier' && (
            <label>
              Planner
              <select
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as NavigationKind);
                  setDraft(null);
                }}
              >
                <option value="neutron">Neutron waypoints</option>
                <option value="galaxy">Galaxy jump list</option>
              </select>
            </label>
          )}
          <label>
            Route name
            <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            {initial === 'carrier' ? 'Carrier origin (override)' : 'Ship origin (override)'}
            <input value={origin} maxLength={200} onChange={(e) => setOrigin(e.target.value)} />
          </label>
          <label>
            Destination
            <input
              value={destination}
              maxLength={200}
              onChange={(e) => setDestination(e.target.value)}
            />
          </label>
          <label>
            Jump-range limit (LY)
            <input
              type="number"
              min="1"
              max={initial === 'carrier' ? 500 : 10000}
              value={range ?? ''}
              onChange={(e) => setRange(e.target.value ? Number(e.target.value) : null)}
            />
          </label>
          <label className="nav-span">
            Intermediate systems · one per line
            <textarea
              value={via}
              maxLength={100000}
              rows={3}
              onChange={(e) => setVia(e.target.value)}
              placeholder="Enter the planned jump systems in order"
            />
          </label>
        </div>
        <p className="nav-note">
          {initial === 'carrier'
            ? `Owned carrier: ${carrier?.name ?? 'not identified'} · ship location: ${c.system?.StarSystem ?? 'unknown'}. These locations are independent.`
            : 'A neutron waypoint is not necessarily a single jump. No boost multiplier, injection or exit feasibility is assumed. Choose and verify those preferences in the official planner.'}{' '}
          Ordered plans do not automatically find intermediate systems.
        </p>
        <button className="primary" onClick={create}>
          Review ordered plan
        </button>
      </article>
      {draft && (
        <article className="nav-panel">
          <header>
            <h2>Review and complete missing values</h2>
          </header>
          <p className="nav-note">
            Leg distance is derived from known coordinates where available. Enter verified distances
            for other legs. Fuel is optional and requires its source and date.
          </p>
          <div className="nav-form">
            <label>
              Fuel estimate basis
              <input
                maxLength={300}
                value={draft.fuel_basis}
                onChange={(e) => setDraft({ ...draft, fuel_basis: e.target.value })}
              />
            </label>
            <label>
              Source date
              <input
                type="datetime-local"
                value={draft.source_at ? draft.source_at.slice(0, 16) : ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    source_at: e.target.value ? new Date(e.target.value).toISOString() : '',
                  })
                }
              />
            </label>
          </div>
          {draft.waypoints.map((w, i) => (
            <div key={i} className="nav-edit-leg">
              <strong>
                {i} · {w.system}
              </strong>
              {i > 0 && (
                <>
                  <label>
                    Leg LY
                    <input
                      type="number"
                      min="0"
                      max="200000"
                      value={w.distance ?? ''}
                      placeholder={fmt(distance(draft.waypoints[i - 1], w))}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          waypoints: draft.waypoints.map((x, j) =>
                            j === i
                              ? { ...x, distance: e.target.value ? Number(e.target.value) : null }
                              : x,
                          ),
                        })
                      }
                    />
                  </label>
                  {kind === 'carrier' ? (
                    <label>
                      Tritium estimate (t)
                      <input
                        type="number"
                        min="0"
                        value={w.fuel ?? ''}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            waypoints: draft.waypoints.map((x, j) =>
                              j === i
                                ? { ...x, fuel: e.target.value ? Number(e.target.value) : null }
                                : x,
                            ),
                          })
                        }
                      />
                    </label>
                  ) : (
                    <>
                      <label>
                        <input
                          type="checkbox"
                          checked={w.neutron}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              waypoints: draft.waypoints.map((x, j) =>
                                j === i ? { ...x, neutron: e.target.checked } : x,
                              ),
                            })
                          }
                        />{' '}
                        Neutron
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={w.refuel}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              waypoints: draft.waypoints.map((x, j) =>
                                j === i ? { ...x, refuel: e.target.checked } : x,
                              ),
                            })
                          }
                        />{' '}
                        Refuel
                      </label>
                    </>
                  )}
                </>
              )}
            </div>
          ))}
          <label className="nav-check">
            <input
              type="checkbox"
              checked={draft.reviewed}
              onChange={(e) => setDraft({ ...draft, reviewed: e.target.checked })}
            />{' '}
            I reviewed range, fuel/load, permits and a safe exit from boosted destinations.
          </label>
          <button
            disabled={busy}
            className="primary"
            onClick={() => {
              try {
                const plan = {
                  ...importPlan(
                    JSON.stringify({ format: 'frameshift-navigation', version: 1, route: draft }),
                  ),
                  reviewed: draft.reviewed,
                };
                void onSave(plan);
              } catch (e) {
                onError(String(e));
              }
            }}
          >
            Save route
          </button>
        </article>
      )}
      <article className="nav-panel">
        <header>
          <h2>Optional system coordinate lookup</h2>
        </header>
        <p className="nav-note">
          Sends only the entered numeric system address to Spansh. Requires existing Spansh consent
          plus Navigation network access in Settings. Replay is offline. Matching draft rows receive
          verified coordinates.
        </p>
        <div className="nav-actions">
          <label>
            System address
            <input
              inputMode="numeric"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </label>
          <button disabled={demo || !s.network || !!lookup} onClick={resolve}>
            Look up system
          </button>
          {lookup && (
            <button
              onClick={() => {
                void command('navigation_cancel_lookup', { commanderId: c.id, requestId: lookup });
                cancel.current = '';
                setLookup('');
              }}
            >
              Cancel lookup
            </button>
          )}
        </div>
        {result && <p role="status">{result}</p>}
      </article>
    </>
  );
}
function NavigationPreferences({
  settings: original,
  busy,
  onSave,
}: {
  settings: NavigationSettings;
  busy: boolean;
  onSave: (s: NavigationSettings) => Promise<void>;
}) {
  const [s, set] = useState(original);
  const fields: [keyof NavigationSettings, string, number, number][] = [
    ['carrier_range', 'Carrier range limit (LY)', 1, 500],
    ['ship_range', 'Ship range (LY)', 1, 10000],
    ['ship_reserve', 'Ship fuel reserve (t)', 0, 100000],
    ['tank', 'Manual carrier tank Tritium (t)', 0, 100000],
    ['cargo_tritium', 'Separate carrier cargo Tritium (t)', 0, 100000],
    ['cargo_load', 'Carrier cargo/load (t)', 0, 100000],
    ['reserve', 'Tritium reserve (t)', 0, 25000],
    ['preparation_minutes', 'Preparation estimate (minutes)', 0, 120],
    ['transit_minutes', 'Transit estimate (minutes)', 0, 60],
    ['cooldown_minutes', 'Between-jump cooldown estimate (minutes)', 0, 120],
    ['ship_seconds', 'Ship jump estimate (seconds)', 1, 3600],
    ['fsd_threshold', 'FSD health warning threshold (0–1)', 0, 1],
  ];
  return (
    <>
      <article className="nav-panel">
        <header>
          <h2>
            <Settings2 size={20} /> Navigation settings
          </h2>
        </header>
        <label className="nav-check">
          <input
            type="checkbox"
            checked={s.network}
            onChange={(e) => set({ ...s, network: e.target.checked })}
          />{' '}
          Enable optional documented Spansh lookups · existing provider consent still applies
        </label>
        <div className="nav-form">
          {fields.map(([key, title, min, max]) => (
            <label key={key}>
              {title}
              <input
                type="number"
                min={min}
                max={max}
                step="any"
                value={(s[key] as number) ?? ''}
                onChange={(e) =>
                  set({ ...s, [key]: e.target.value ? Number(e.target.value) : null })
                }
              />
            </label>
          ))}
          <label>
            Manual carrier location
            <input
              maxLength={200}
              value={s.manual_carrier_location}
              onChange={(e) => set({ ...s, manual_carrier_location: e.target.value })}
            />
          </label>
          <label>
            Manual ship location
            <input
              maxLength={200}
              value={s.manual_ship_location}
              onChange={(e) => set({ ...s, manual_ship_location: e.target.value })}
            />
          </label>
        </div>
        <p className="nav-note">
          Blank fuel/cargo values mean unknown. Saving dates manual inputs; confirm them again when
          load changes. Timing is a planning assumption, not an observed cooldown.
        </p>
        <button
          disabled={busy}
          className="primary"
          onClick={() => onSave({ ...s, values_at: new Date().toISOString() })}
        >
          Save settings
        </button>
      </article>
      <article className="nav-panel">
        <header>
          <h2>Announcements and notifications</h2>
        </header>
        <p className="nav-note">
          All start off. Existing global notification/game-overlay and generic voice settings also
          apply. Historical and replay events are silent.
        </p>
        <div className="nav-notification-row">
          <strong>Event</strong>
          <span>App popup</span>
          <span>Game overlay</span>
          <span>Voice</span>
        </div>
        {navigationEvents.map((kind) => (
          <div className="nav-notification-row" key={kind}>
            <span>{kind === 'calculated' ? 'Plan saved' : kind}</span>
            {(['notifications', 'game', 'voice'] as const).map((key) => (
              <label key={key}>
                <input
                  aria-label={`${kind} ${key}`}
                  type="checkbox"
                  checked={!!s[key][kind]}
                  onChange={(e) => set({ ...s, [key]: { ...s[key], [kind]: e.target.checked } })}
                />
              </label>
            ))}
          </div>
        ))}
        <button disabled={busy} onClick={() => onSave(s)}>
          Save announcements
        </button>
      </article>
      <NavigationOverlaySettings />
    </>
  );
}
