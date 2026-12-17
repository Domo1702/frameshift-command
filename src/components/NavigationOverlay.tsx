import { useTranslation } from 'react-i18next';
import { isOneOf, keysOf } from '../lib/closed-sets';
import { useNow } from '../lib/use-now';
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
  const { t: l10n } = useTranslation('overlay');
  const { view, error, configure, action } = useNavigationHud();
  const s = view.settings;
  return (
    <article className="nav-panel">
      <header>
        <h2>
          <Settings2 size={20} />
          {l10n('navigationOverlaySettings.heading.navigationHud')}
        </h2>
        <span>
          {view.supported
            ? l10n('navigationOverlaySettings.text.windowsCompanion')
            : l10n('navigationOverlaySettings.text.availableDesktopApplication')}
        </span>
      </header>
      <p className="nav-note">{l10n('navigationOverlaySettings.text.movableResizableAlways')}</p>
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
          {l10n('navigationOverlaySettings.text.showHud')}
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
          {l10n('navigationOverlaySettings.text.lockPositionSize')}
        </label>
        <label className="nav-check">
          <input
            type="checkbox"
            checked={s.clickThrough}
            disabled={!view.supported}
            onChange={(e) => void configure({ ...s, clickThrough: e.target.checked })}
          />{' '}
          {l10n('navigationOverlaySettings.text.clickThrough')}
        </label>
        <button disabled={!view.supported} onClick={() => void action('recover')}>
          {l10n('navigationOverlaySettings.action.recoverUnlockHud')}
        </button>
      </div>
      <div className="nav-form">
        <label>
          {l10n('navigationOverlaySettings.text.mode')}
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
        <summary>{l10n('navigationOverlaySettings.text.optionalGlobalShortcuts')}</summary>
        <p className="nav-note">{l10n('navigationOverlaySettings.text.ctrlAltPlus')}</p>
        <div className="nav-actions">
          <label className="nav-check">
            <input
              disabled={!view.supported}
              type="checkbox"
              checked={s.hotkeys}
              onChange={(e) => void configure({ ...s, hotkeys: e.target.checked })}
            />{' '}
            {l10n('navigationOverlaySettings.text.enableGlobalShortcuts')}
          </label>
          <label>
            {l10n('navigationOverlaySettings.text.hideShow')}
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
            {l10n('navigationOverlaySettings.text.copyNext')}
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
  const { t: l10n } = useTranslation(['overlay', 'common']);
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
          <Compass size={18} />
          {l10n('navigationOverlay.text.navigation')}
          {view.demo ? l10n('navigationOverlay.text.replay') : ''}
        </span>
        <div>
          <button
            aria-label={l10n('navigationOverlay.accessible.openNavigationSettings')}
            onClick={() => void action('settings')}
          >
            <Settings2 size={14} />
          </button>
          <button
            aria-label={l10n('navigationOverlay.accessible.hideNavigationHud')}
            onClick={() => void action('hide')}
          >
            <X size={14} />
          </button>
        </div>
      </header>
      <section>
        <small>
          {r
            ? `${l10n(`routeLabels.${r.kind}`)} · ${l10n(`routeLabels.${r.status}`)}`
            : l10n('navigationOverlay.text.routeGuidance')}
        </small>
        <h1>{next?.system ?? l10n(r ? 'routeLabels.complete' : 'routeLabels.empty')}</h1>
        {r && (
          <p>
            {l10n('navigationOverlay.message.stopsComplete', {
              length: r.completed.length,
              value2: r.waypoints.length - 1,
              value3: ' ',
              value4: r.waypoints.length - r.next,
            })}
          </p>
        )}
        {mode === 'carrier' && r?.kind === 'carrier' && (
          <>
            <strong className="hud-countdown">
              {schedule?.label ?? l10n('navigationOverlay.text.noObservedDeparture')}
            </strong>
            <p>
              {l10n('navigationOverlay.text.tritiumEstimate')}{' '}
              {totals?.fuel == null
                ? l10n('common:status.unknown')
                : l10n('navigationOverlay.text.tRemaining', { value: totals.fuel.toFixed(0) })}
            </p>
            <p>{l10n('navigationOverlay.text.carrierArrivalRequires')}</p>
          </>
        )}
        {mode === 'ship' && r?.kind !== 'carrier' && (
          <>
            <p>
              {l10n('navigationOverlay.text.boost')}{' '}
              {view.telemetry?.boost
                ? l10n('navigationOverlay.text.observed', { value: view.telemetry.boost.value })
                : l10n('navigationOverlay.text.notConfirmed')}{' '}
              {l10n('navigationOverlay.text.fsd')}{' '}
              {view.telemetry?.fsd?.health != null
                ? `${Math.round(view.telemetry.fsd.health * 100)}%`
                : l10n('navigationOverlay.text.unknown')}
            </p>
            {next?.refuel && (
              <p className="hud-warning">{l10n('navigationOverlay.text.refuellingStop')}</p>
            )}
            {next?.neutron && (
              <p className="hud-warning">{l10n('navigationOverlay.text.neutronStopCheck')}</p>
            )}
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
            aria-label={l10n('navigationOverlay.accessible.previousWaypoint')}
            disabled={!r || r.next <= 1}
            onClick={() => void action('previous')}
          >
            <ArrowLeft size={16} />
          </button>
          <button disabled={!next} onClick={() => void action('copy')}>
            <Copy size={16} />
            {l10n('navigationOverlay.action.copyNext')}
          </button>
          <button
            disabled={!next}
            title={l10n('navigationOverlay.title.manuallyConfirmNext')}
            onClick={() => void action('confirm')}
          >
            <ArrowRight size={16} />
            {l10n('navigationOverlay.action.manualNext')}
          </button>
        </footer>
      )}
    </main>
  );
}
