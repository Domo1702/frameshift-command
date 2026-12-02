import { useEffect, useState, type CSSProperties } from 'react';
import {
  Ship,
  Navigation,
  Fuel,
  Boxes,
  DoorOpen,
  Wrench,
  Droplet,
  Shell,
  Settings2,
  Monitor,
  LockKeyhole,
  UnlockKeyhole,
  X,
  ShoppingCart,
  BookOpen,
  CircleHelp,
} from 'lucide-react';
import {
  carrierServices,
  jumpStatus,
  ownedCarrier,
  serviceStatus,
  type Carrier,
  type CarrierSettings,
} from '../lib/carrier';
import { carrierAction, useCarrierView } from '../lib/carrier-client';
import type { Commander } from '../lib/types';
import { desktop } from '../lib/bridge';
import { CopyButton } from './MarketResults';
import { formatNumber } from '../lib/utils';
import './fleet-carrier.css';
import { tabId, useRoutedTab } from '../lib/routed-tab';
const carrierTabs = ['Overview', 'Services', 'Jump history'];

const serviceIcons: Record<string, typeof Ship> = {
  Repair: Wrench,
  Refuel: Droplet,
  Rearm: Shell,
  Shipyard: Ship,
  Outfitting: Settings2,
  Commodities: ShoppingCart,
  Exploration: BookOpen,
};
function ServiceTiles({
  carrier,
  compact = false,
  full = false,
}: {
  carrier: Carrier | null;
  compact?: boolean;
  full?: boolean;
}) {
  const services = compact
    ? carrierServices.filter((s) => ['Repair', 'Refuel', 'Rearm', 'Commodities'].includes(s.role))
    : full
      ? carrierServices
      : carrierServices.slice(0, 6);
  return (
    <div className={`carrier-services ${compact ? 'compact' : ''}`}>
      {services.map(({ role, name }) => {
        const Icon = serviceIcons[role] ?? CircleHelp,
          state = serviceStatus(carrier?.services[role]);
        return (
          <div
            className={`carrier-service state-${state.toLowerCase().replaceAll(' ', '-')}`}
            key={role}
            title={`${name}: ${state}`}
          >
            <Icon aria-hidden="true" size={compact ? 22 : 28} />
            <span>{name}</span>
            <small>{state}</small>
          </div>
        );
      })}
    </div>
  );
}
export function CarrierCountdown({
  carrier,
  overlay = false,
}: {
  carrier: Carrier | null;
  overlay?: boolean;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = window.setInterval(update, 500);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  const status = jumpStatus(carrier, now);
  return (
    <div className="carrier-countdown" role="group" aria-label="Carrier jump countdown">
      {overlay && <small>JUMP IN</small>}
      <strong className="carrier-clock" aria-label="Time remaining">
        {status.countdown}
      </strong>
      <span className="carrier-jump-label">{status.label}</span>
      {overlay && (
        <b className="carrier-destination">{carrier?.jump?.destination ?? 'Destination unknown'}</b>
      )}
      {status.progress !== null && (
        <progress aria-label="Scheduled jump preparation" max={1} value={status.progress} />
      )}
      <small>Scheduled departure · {status.departure}</small>
    </div>
  );
}
function OverlaySettings({
  settings,
  configure,
}: {
  settings: CarrierSettings;
  configure: (s: CarrierSettings) => Promise<void>;
}) {
  const [error, setError] = useState('');
  const update = (patch: Partial<CarrierSettings>) => void configure({ ...settings, ...patch });
  return (
    <section className="carrier-panel carrier-settings" aria-label="Carrier overlay settings">
      <h2>
        <Settings2 size={20} /> Overlay settings
      </h2>
      <div className="carrier-settings-grid">
        <label>
          <input
            type="checkbox"
            checked={settings.locked}
            onChange={(e) => update({ locked: e.target.checked, clickThrough: false })}
          />{' '}
          Lock position
        </label>
        <label>
          <input
            type="checkbox"
            checked={settings.clickThrough}
            onChange={(e) => update({ clickThrough: e.target.checked })}
          />{' '}
          Click through to game
        </label>
        <label>
          <input
            type="checkbox"
            checked={settings.services}
            onChange={(e) => update({ services: e.target.checked })}
          />{' '}
          Show services
        </label>
        <label>
          Width{' '}
          <select
            aria-label="Width"
            value={settings.width}
            onChange={(e) => update({ width: Number(e.target.value) })}
          >
            {[380, 420, 440].map((n) => (
              <option key={n} value={n}>
                {n} px
              </option>
            ))}
          </select>
        </label>
        <label>
          Text size{' '}
          <select
            aria-label="Text size"
            value={settings.scale}
            onChange={(e) => update({ scale: Number(e.target.value) })}
          >
            {[0.85, 1, 1.15].map((n) => (
              <option key={n} value={n}>
                {Math.round(n * 100)}%
              </option>
            ))}
          </select>
        </label>
        <label>
          Background opacity{' '}
          <select
            aria-label="Background opacity"
            value={settings.opacity}
            onChange={(e) => update({ opacity: Number(e.target.value) })}
          >
            {[0.35, 0.6, 0.8, 0.94, 1].map((n) => (
              <option key={n} value={n}>
                {Math.round(n * 100)}%
              </option>
            ))}
          </select>
        </label>
      </div>
      <button
        onClick={() =>
          void carrierAction('recover')
            .then(() => setError(''))
            .catch((e) => setError(String(e)))
        }
      >
        <UnlockKeyhole size={16} /> Unlock and recenter overlay
      </button>
      <button onClick={() => void carrierAction('top-right').catch((e) => setError(String(e)))}>
        Top right
      </button>
      <button onClick={() => void carrierAction('bottom-right').catch((e) => setError(String(e)))}>
        Bottom right
      </button>
      <p>
        Drag the overlay header to move it. Click-through disables its buttons; unlock it here. It
        stays above desktop windows while FrameShift is running.
      </p>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
export function FleetCarrier({
  c,
  demo,
  settingsRequest = 0,
}: {
  c?: Commander;
  demo: boolean;
  settingsRequest?: number;
}) {
  const view = useCarrierView();
  const carrier = ownedCarrier(c?.carrier);
  const [tab, setTab] = useState('Overview'),
    [showSettings, setShowSettings] = useState(settingsRequest > 0);
  // Each new settings request opens the settings.
  const [requestSeen, setRequestSeen] = useState(settingsRequest);
  if (requestSeen !== settingsRequest) {
    setRequestSeen(settingsRequest);
    if (settingsRequest) setShowSettings(true);
  }
  const count = (v: unknown, unit: string) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0
      ? `${formatNumber(v)} ${unit}`
      : 'Unknown';
  useRoutedTab('Fleet Carrier', tabId(tab), (id) => {
    const next = carrierTabs.find((t) => tabId(t) === id);
    if (next) setTab(next);
  });
  return (
    <div className="carrier-workspace">
      <header className="carrier-page-title">
        <Ship size={32} />
        <div>
          <h1>Fleet Carrier</h1>
          <p>Your carrier, scheduled jumps and available services</p>
        </div>
      </header>
      {demo && <p className="carrier-replay">SIMULATED REPLAY · separate from your live carrier</p>}
      <nav aria-label="Carrier views" className="carrier-tabs">
        {carrierTabs.map((name) => (
          <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
      </nav>
      {!c ? (
        <section className="carrier-panel">
          <h2>Select a Commander</h2>
          <p>Select an imported Commander to view their carrier.</p>
        </section>
      ) : !carrier ? (
        <section className="carrier-panel">
          <h2>No owned carrier recorded</h2>
          <p>
            Open your carrier management screen in Elite to refresh its details. Visiting another
            carrier does not establish ownership.
          </p>
        </section>
      ) : (
        <>
          <section className="carrier-hero" aria-label="Owned carrier">
            <div>
              <h2>
                {carrier.name ?? 'Carrier name unknown'}{' '}
                <small>· {carrier.callsign ?? 'Callsign unknown'}</small>
              </h2>
              <p>{carrier.location ?? 'Location unknown'}</p>
            </div>
          </section>
          {tab === 'Overview' && (
            <div className="carrier-overview">
              <section className="carrier-panel carrier-jump">
                <h2>
                  <Navigation size={20} /> Scheduled jump
                </h2>
                <p className="carrier-route">
                  {carrier.jump?.origin ?? 'Origin unknown'} <span>→</span>{' '}
                  {carrier.jump?.destination ?? 'Destination unknown'}
                </p>
                <CarrierCountdown carrier={carrier} />
                {carrier.jump?.destination && (
                  <CopyButton text={carrier.jump.destination} label="Copy destination" />
                )}
              </section>
              <aside className="carrier-stats">
                <div className="carrier-panel">
                  <Fuel size={28} />
                  <div>
                    <span>Tritium</span>
                    <strong>{count(carrier.stats?.FuelLevel, 't')}</strong>
                  </div>
                </div>
                <div className="carrier-panel">
                  <Boxes size={28} />
                  <div>
                    <span>Free capacity</span>
                    <strong>{count(carrier.stats?.SpaceUsage?.FreeSpace, 't')}</strong>
                  </div>
                </div>
                <div className="carrier-panel">
                  <DoorOpen size={28} />
                  <div>
                    <span>Docking access</span>
                    <strong>{carrier.stats?.DockingAccess ?? 'Unknown'}</strong>
                  </div>
                </div>
              </aside>
            </div>
          )}
          {tab !== 'Jump history' && (
            <section className="carrier-panel">
              <h2>
                <Wrench size={20} /> Available services
              </h2>
              <ServiceTiles carrier={carrier} full={tab === 'Services'} />
              <p className="carrier-note">
                Last recorded status ·{' '}
                {carrier.updated
                  ? new Date(carrier.updated).toLocaleString()
                  : 'Update time unknown'}
              </p>
            </section>
          )}
          {tab === 'Jump history' && (
            <section className="carrier-panel">
              <h2>Jump history</h2>
              <div className="carrier-history">
                {carrier.history.length ? (
                  carrier.history.map((row, i) => (
                    <div key={`${row.timestamp}:${i}`}>
                      <time>{new Date(row.timestamp ?? '').toLocaleString()}</time>
                      <strong>{row.destination ?? 'Destination unknown'}</strong>
                      <span>
                        {row.status === 'completed'
                          ? 'Confirmed'
                          : row.status === 'cancelled'
                            ? 'Cancelled'
                            : 'Requested'}
                      </span>
                    </div>
                  ))
                ) : (
                  <p>No recorded jump history.</p>
                )}
              </div>
            </section>
          )}
        </>
      )}
      <section className="carrier-panel carrier-controls">
        <label>
          <Monitor size={20} /> Show jump overlay{' '}
          <input
            type="checkbox"
            disabled={!desktop}
            checked={view.settings.visible}
            onChange={(e) => void view.configure({ ...view.settings, visible: e.target.checked })}
          />
        </label>
        <button onClick={() => setShowSettings((v) => !v)} aria-expanded={showSettings}>
          <Settings2 size={18} /> Overlay settings
        </button>
      </section>
      {!desktop && (
        <p className="carrier-note">
          The separate desktop overlay is available in the Windows app.
        </p>
      )}
      {showSettings && <OverlaySettings settings={view.settings} configure={view.configure} />}
      {view.error && <p role="alert">{view.error}</p>}
      <p className="carrier-note">
        The saved countdown continues when Elite closes. Changes and arrival await a new game
        update.
      </p>
    </div>
  );
}
export function CarrierOverlay() {
  const view = useCarrierView(),
    { carrier, settings } = view;
  const [error, setError] = useState('');
  const action = (name: 'settings' | 'drag') =>
    void carrierAction(name).catch((e) => setError(String(e)));
  return (
    <section
      className="carrier-floating"
      aria-label="Carrier jump overlay"
      style={
        {
          '--carrier-opacity': settings.opacity,
          '--carrier-scale': settings.scale,
        } as CSSProperties
      }
    >
      <header
        onPointerDown={(e) => {
          if (e.button === 0 && !settings.locked && !(e.target as Element).closest('button'))
            action('drag');
        }}
      >
        <Ship size={22} aria-hidden="true" />
        <strong>{carrier?.name ?? 'Fleet Carrier'}</strong>
        <button
          aria-label={settings.locked ? 'Unlock overlay position' : 'Lock overlay position'}
          onClick={() => void view.configure({ ...settings, locked: !settings.locked })}
        >
          {settings.locked ? <LockKeyhole size={16} /> : <UnlockKeyhole size={16} />}
        </button>
        <button aria-label="Open carrier overlay settings" onClick={() => action('settings')}>
          <Settings2 size={16} />
        </button>
        <button
          aria-label="Hide carrier overlay"
          onClick={() => void view.configure({ ...settings, visible: false })}
        >
          <X size={18} />
        </button>
      </header>
      {view.demo && <small className="carrier-replay">SIMULATED REPLAY</small>}
      {carrier ? (
        <CarrierCountdown carrier={carrier} overlay />
      ) : (
        <div className="carrier-overlay-empty">
          <Ship size={32} />
          <p>No owned carrier recorded for this Commander</p>
        </div>
      )}
      {settings.services && <ServiceTiles carrier={carrier} compact />}
      {(view.error || error) && <p role="alert">{view.error || error}</p>}
    </section>
  );
}
