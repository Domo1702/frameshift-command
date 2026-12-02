import { isOneOf, keysOf } from '../lib/closed-sets';
import { useNow } from './records';
import { ArrowLeft, ArrowRight, Compass, Copy, Settings2, X } from 'lucide-react';
import { useNavigationHud, type HudSettings } from '../lib/navigation-overlay';
import { emptyNavigation, routeTotals, scheduleStatus } from '../lib/navigation-plan';
import '../navigation-workspace.css';

const modeLabels: Record<HudSettings['mode'], string> = {
  minimal: 'Minimal navigation',
  ship: 'Neutron / ship navigation',
  carrier: 'Fleet Carrier navigation',
};
export function NavigationOverlaySettings() {
  const { view, error, configure, action } = useNavigationHud();
  const s = view.settings;
  return (
    <article className="nav-panel">
      <header>
        <h2>
          <Settings2 size={20} /> Navigation HUD
        </h2>
        <span>{view.supported ? 'Windows companion' : 'Available in the desktop application'}</span>
      </header>
      <p className="nav-note">
        Movable, resizable and always on top. Use borderless-windowed gameplay. Exclusive fullscreen
        can cover desktop overlays; switch to borderless if the HUD is not visible. No game process
        hooks are used.
      </p>
      {error && (
        <p role="alert" className="nav-warning">
          {error}
        </p>
      )}
      <div className="nav-actions">
        <label className="nav-check">
          <input
            type="checkbox"
            checked={s.visible}
            disabled={!view.supported}
            onChange={(e) => void configure({ ...s, visible: e.target.checked })}
          />{' '}
          Show HUD
        </label>
        <label className="nav-check">
          <input
            type="checkbox"
            checked={s.locked}
            disabled={!view.supported}
            onChange={(e) =>
              void configure({
                ...s,
                locked: e.target.checked,
                clickThrough: e.target.checked ? s.clickThrough : false,
              })
            }
          />{' '}
          Lock position and size
        </label>
        <label className="nav-check">
          <input
            type="checkbox"
            checked={s.clickThrough}
            disabled={!view.supported}
            onChange={(e) => void configure({ ...s, clickThrough: e.target.checked })}
          />{' '}
          Click through
        </label>
        <button disabled={!view.supported} onClick={() => void action('recover')}>
          Recover / unlock HUD
        </button>
      </div>
      <div className="nav-form">
        <label>
          Mode
          <select
            value={s.mode}
            disabled={!view.supported}
            onChange={(e) => {
              if (isOneOf(keysOf(modeLabels), e.target.value))
                void configure({ ...s, mode: e.target.value });
            }}
          >
            {keysOf(modeLabels).map((mode) => (
              <option key={mode} value={mode}>
                {modeLabels[mode]}
              </option>
            ))}
          </select>
        </label>
        {(
          [
            ['opacity', 'Background opacity', 0.2, 1, 0.05],
            ['scale', 'Content scale', 0.75, 1.5, 0.05],
            ['fontSize', 'Font size', 12, 24, 1],
            ['width', 'Window width', 320, 700, 10],
            ['height', 'Window height', 160, 600, 10],
          ] as const
        ).map(([key, title, min, max, step]) => (
          <label key={key}>
            {title} · {s[key]}
            <input
              disabled={!view.supported}
              type="range"
              min={min}
              max={max}
              step={step}
              value={s[key]}
              onChange={(e) => void configure({ ...s, [key]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
      <details>
        <summary>Optional global shortcuts</summary>
        <p className="nav-note">
          Ctrl+Alt plus one uppercase letter or digit. Defaults: Ctrl+Alt+N hide/show, Ctrl+Alt+C
          copy next system. Conflicts are reported; shortcuts start disabled.
        </p>
        <div className="nav-actions">
          <label className="nav-check">
            <input
              disabled={!view.supported}
              type="checkbox"
              checked={s.hotkeys}
              onChange={(e) => void configure({ ...s, hotkeys: e.target.checked })}
            />{' '}
            Enable global shortcuts
          </label>
          <label>
            Hide/show
            <input
              disabled={!view.supported}
              defaultValue={s.toggleKey}
              key={s.toggleKey}
              onBlur={(e) => {
                if (e.target.value !== s.toggleKey)
                  void configure({ ...s, toggleKey: e.target.value });
              }}
            />
          </label>
          <label>
            Copy next
            <input
              disabled={!view.supported}
              defaultValue={s.copyKey}
              key={s.copyKey}
              onBlur={(e) => {
                if (e.target.value !== s.copyKey) void configure({ ...s, copyKey: e.target.value });
              }}
            />
          </label>
        </div>
      </details>
    </article>
  );
}
export function NavigationOverlay() {
  const { view, error, action } = useNavigationHud(),
    now = useNow();
  const { settings: s, route: r } = view;
  const n = {
    ...emptyNavigation(),
    telemetry: view.telemetry ?? null,
    settings: view.preferences ?? emptyNavigation().settings,
  };
  const next = r?.waypoints[r.next];
  const mode = s.mode;
  const schedule = scheduleStatus(n, r ?? undefined, now);
  const totals = r ? routeTotals(r, n.settings) : null;
  return (
    <main
      className="navigation-hud"
      style={{ '--hud-opacity': s.opacity, '--hud-font': `${s.fontSize * s.scale}px` }}
    >
      <header
        onPointerDown={(e) => {
          if (e.target === e.currentTarget && !s.locked) void action('drag');
        }}
      >
        <span>
          <Compass size={18} /> NAVIGATION {view.demo ? '· REPLAY' : ''}
        </span>
        <div>
          <button aria-label="Open Navigation settings" onClick={() => void action('settings')}>
            <Settings2 size={14} />
          </button>
          <button aria-label="Hide Navigation HUD" onClick={() => void action('hide')}>
            <X size={14} />
          </button>
        </div>
      </header>
      <section>
        <small>{r ? `${r.kind.toUpperCase()} · ${r.status}` : 'ROUTE GUIDANCE'}</small>
        <h1>{next?.system ?? (r ? 'Route complete' : 'No active route')}</h1>
        {r && (
          <p>
            {r.completed.length} / {r.waypoints.length - 1} stops complete ·{' '}
            {r.waypoints.length - r.next} remaining
          </p>
        )}
        {mode === 'carrier' && r?.kind === 'carrier' && (
          <>
            <strong className="hud-countdown">
              {schedule?.label ?? 'No observed departure scheduled'}
            </strong>
            <p>
              Tritium estimate:{' '}
              {totals?.fuel == null ? 'Unknown' : `${totals.fuel.toFixed(0)} t remaining`}
            </p>
            <p>Carrier arrival requires confirmation.</p>
          </>
        )}
        {mode === 'ship' && r?.kind !== 'carrier' && (
          <>
            <p>
              Boost:{' '}
              {view.telemetry?.boost ? `${view.telemetry.boost.value}× observed` : 'Not confirmed'}{' '}
              · FSD{' '}
              {view.telemetry?.fsd?.health != null
                ? `${Math.round(view.telemetry.fsd.health * 100)}%`
                : 'unknown'}
            </p>
            {next?.refuel && <p className="hud-warning">Refuelling stop</p>}
            {next?.neutron && <p className="hud-warning">Neutron stop · check escape range</p>}
            {view.telemetry?.warning && (
              <p className="hud-warning">{view.telemetry.warning.text}</p>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
      {!s.clickThrough && (
        <footer>
          <button
            aria-label="Previous waypoint"
            disabled={!r || r.next <= 1}
            onClick={() => void action('previous')}
          >
            <ArrowLeft size={16} />
          </button>
          <button disabled={!next} onClick={() => void action('copy')}>
            <Copy size={16} /> Copy next
          </button>
          <button
            disabled={!next}
            title="Manually confirm next waypoint"
            onClick={() => void action('confirm')}
          >
            <ArrowRight size={16} /> Manual next
          </button>
        </footer>
      )}
    </main>
  );
}
