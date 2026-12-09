import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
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
import { formatNumber, displayLocale } from '../lib/utils';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
import { localizedText, type CatalogueKey } from '../lib/localized-text';
import { spelledOut } from '../lib/catalog';
import './fleet-carrier.css';
import { tabId, useRoutedTab } from '../lib/routed-tab';
const carrierTabs = ['Overview', 'Services', 'Jump history'] as const;
/** The tab buttons' names; the tabs themselves stay English, as Elite Intel opens them by id. */
const carrierTabLabels = {
  Overview: 'fleetCarrier.tab.overview',
  Services: 'fleetCarrier.tab.services',
  'Jump history': 'fleetCarrier.tab.jumpHistory',
} as const;

const serviceIcons: Record<string, typeof Ship> = {
  Repair: Wrench,
  Refuel: Droplet,
  Rearm: Shell,
  Shipyard: Ship,
  Outfitting: Settings2,
  Commodities: ShoppingCart,
  Exploration: BookOpen,
};
/** The services' names; a service's role is the journal's and stays English. Pioneer Supplies keeps its own name. */
const serviceNames: Partial<Record<string, CatalogueKey>> = {
  Repair: 'common:stationServices.label.repair',
  Refuel: 'common:stationServices.label.refuel',
  Rearm: 'common:stationServices.label.rearm',
  Shipyard: 'common:stationServices.label.shipyard',
  Outfitting: 'common:stationServices.label.outfitting',
  Commodities: 'commander:shipTerms.carrier.service.market',
  Exploration: 'common:stationServices.label.exploration',
  VoucherRedemption: 'commander:shipTerms.carrier.service.redemptionOffice',
  VistaGenomics: 'common:stationServices.label.genomics',
  Bartender: 'commander:shipTerms.carrier.service.bartender',
};
/** {@link serviceStatus}'s states, which also name the tiles' styles, in words. */
const serviceStates: Record<string, CatalogueKey> = {
  Active: 'commander:shipTerms.carrier.state.active',
  Suspended: 'commander:shipTerms.carrier.state.suspended',
  'Not installed': 'commander:shipTerms.carrier.state.notInstalled',
  Unknown: 'common:status.unknown',
};
/** The journal's docking access settings (`squadronfriends`) in words. */
const dockingAccess: Record<string, CatalogueKey> = {
  all: 'commander:shipTerms.carrier.dockingAccess.all',
  none: 'commander:shipTerms.carrier.dockingAccess.none',
  friends: 'commander:shipTerms.carrier.dockingAccess.friends',
  squadron: 'commander:shipTerms.carrier.dockingAccess.squadron',
  squadronfriends: 'commander:shipTerms.carrier.dockingAccess.squadronFriends',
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
  const { i18n } = useTranslation();
  const services = compact
    ? carrierServices.filter((s) => ['Repair', 'Refuel', 'Rearm', 'Commodities'].includes(s.role))
    : full
      ? carrierServices
      : carrierServices.slice(0, 6);
  return (
    <div className={`carrier-services ${compact ? 'compact' : ''}`}>
      {services.map(({ role, name: english }) => {
        const Icon = serviceIcons[role] ?? CircleHelp,
          state = serviceStatus(carrier?.services[role]);
        const nameKey = serviceNames[role],
          stateKey = serviceStates[state];
        const name = nameKey ? localizedText(i18n, { key: nameKey }) : english;
        const stateText = stateKey ? localizedText(i18n, { key: stateKey }) : state;
        return (
          <div
            className={`carrier-service state-${state.toLowerCase().replaceAll(' ', '-')}`}
            key={role}
            title={`${name}: ${stateText}`}
          >
            <Icon aria-hidden="true" size={compact ? 22 : 28} />
            <span>{name}</span>
            <small>{stateText}</small>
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
  const { t: l10n } = useTranslation('trade');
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
    <div
      className="carrier-countdown"
      role="group"
      aria-label={l10n('carrierCountdown.accessible.carrierJumpCountdown')}
    >
      {overlay && <small>{l10n('carrierCountdown.text.jump')}</small>}
      <strong
        className="carrier-clock"
        aria-label={l10n('carrierCountdown.accessible.timeRemaining')}
      >
        {status.countdown}
      </strong>
      <span className="carrier-jump-label">{status.label}</span>
      {overlay && (
        <b className="carrier-destination">
          {carrier?.jump?.destination ?? l10n('carrierCountdown.text.destinationUnknown')}
        </b>
      )}
      {status.progress !== null && (
        <progress
          aria-label={l10n('carrierCountdown.accessible.scheduledJumpPreparation')}
          max={1}
          value={status.progress}
        />
      )}
      <small>
        {l10n('carrierCountdown.message.scheduledDeparture', { departure: status.departure })}
      </small>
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
  const { t: l10n } = useTranslation('trade');
  const [error, setError] = useState('');
  const update = (patch: Partial<CarrierSettings>) => void configure({ ...settings, ...patch });
  return (
    <section
      className="carrier-panel carrier-settings"
      aria-label={l10n('overlaySettings.accessible.carrierOverlaySettings')}
    >
      <h2>
        <Settings2 size={20} />
        {l10n('overlaySettings.heading.overlaySettings')}
      </h2>
      <div className="carrier-settings-grid">
        <label>
          <input
            type="checkbox"
            checked={settings.locked}
            onChange={(e) => update({ locked: e.target.checked, clickThrough: false })}
          />{' '}
          {l10n('overlaySettings.text.lockPosition')}
        </label>
        <label>
          <input
            type="checkbox"
            checked={settings.clickThrough}
            onChange={(e) => update({ clickThrough: e.target.checked })}
          />{' '}
          {l10n('overlaySettings.text.clickThroughGame')}
        </label>
        <label>
          <input
            type="checkbox"
            checked={settings.services}
            onChange={(e) => update({ services: e.target.checked })}
          />{' '}
          {l10n('overlaySettings.text.showServices')}
        </label>
        <label>
          {l10n('overlaySettings.text.width')}{' '}
          <select
            aria-label={l10n('overlaySettings.accessible.width')}
            value={settings.width}
            onChange={(e) => update({ width: Number(e.target.value) })}
          >
            {[380, 420, 440].map((n) => (
              <option key={n} value={n}>
                {l10n('overlaySettings.message.px', { n })}
              </option>
            ))}
          </select>
        </label>
        <label>
          {l10n('overlaySettings.text.textSize')}{' '}
          <select
            aria-label={l10n('overlaySettings.accessible.textSize')}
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
          {l10n('overlaySettings.text.backgroundOpacity')}{' '}
          <select
            aria-label={l10n('overlaySettings.accessible.backgroundOpacity')}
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
        <UnlockKeyhole size={16} />
        {l10n('overlaySettings.action.unlockRecenterOverlay')}
      </button>
      <button onClick={() => void carrierAction('top-right').catch((e) => setError(String(e)))}>
        {l10n('overlaySettings.action.topRight')}
      </button>
      <button onClick={() => void carrierAction('bottom-right').catch((e) => setError(String(e)))}>
        {l10n('overlaySettings.action.bottomRight')}
      </button>
      <p>{l10n('overlaySettings.text.dragOverlayHeader')}</p>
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
  const { t: l10n } = useTranslation(['trade', 'common']);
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
      : l10n('common:status.unknown');
  const termLocale = useGameTermLocale();
  const { i18n } = useTranslation();
  const accessText = (value?: string | null) => {
    const key = value ? dockingAccess[value.toLowerCase()] : undefined;
    return key
      ? localizedText(i18n, { key })
      : value
        ? spelledOut(value)
        : l10n('common:status.unknown');
  };
  useRoutedTab('Fleet Carrier', tabId(tab), (id) => {
    const next = carrierTabs.find((t) => tabId(t) === id);
    if (next) setTab(next);
  });
  return (
    <div className="carrier-workspace">
      <header className="carrier-page-title">
        <Ship size={32} />
        <div>
          <h1>{l10n('fleetCarrier.heading.fleetCarrier')}</h1>
          <p>{l10n('fleetCarrier.text.carrierScheduledJumps')}</p>
        </div>
      </header>
      {demo && (
        <p className="carrier-replay">{l10n('fleetCarrier.text.simulatedReplaySeparate')}</p>
      )}
      <nav aria-label={l10n('fleetCarrier.accessible.carrierViews')} className="carrier-tabs">
        {carrierTabs.map((name) => (
          <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
            {l10n(carrierTabLabels[name])}
          </button>
        ))}
      </nav>
      {!c ? (
        <section className="carrier-panel">
          <h2>{l10n('fleetCarrier.heading.selectCommander')}</h2>
          <p>{l10n('fleetCarrier.text.selectImportedCommander')}</p>
        </section>
      ) : !carrier ? (
        <section className="carrier-panel">
          <h2>{l10n('fleetCarrier.heading.noOwnedCarrier')}</h2>
          <p>{l10n('fleetCarrier.text.openCarrierManagement')}</p>
        </section>
      ) : (
        <>
          <section
            className="carrier-hero"
            aria-label={l10n('fleetCarrier.accessible.ownedCarrier')}
          >
            <div>
              <h2>
                {carrier.name ?? l10n('fleetCarrier.heading.carrierNameUnknown')}{' '}
                <small>· {carrier.callsign ?? l10n('fleetCarrier.text.callsignUnknown')}</small>
              </h2>
              <p>{carrier.location ?? l10n('fleetCarrier.text.locationUnknown')}</p>
            </div>
          </section>
          {tab === 'Overview' && (
            <div className="carrier-overview">
              <section className="carrier-panel carrier-jump">
                <h2>
                  <Navigation size={20} />
                  {l10n('fleetCarrier.heading.scheduledJump')}
                </h2>
                <p className="carrier-route">
                  {carrier.jump?.origin ?? l10n('fleetCarrier.text.originUnknown')} <span>→</span>{' '}
                  {carrier.jump?.destination ?? l10n('fleetCarrier.text.destinationUnknown')}
                </p>
                <CarrierCountdown carrier={carrier} />
                {carrier.jump?.destination && (
                  <CopyButton
                    text={carrier.jump.destination}
                    label={l10n('fleetCarrier.label.copyDestination')}
                  />
                )}
              </section>
              <aside className="carrier-stats">
                <div className="carrier-panel">
                  <Fuel size={28} />
                  <div>
                    <span>{gameLabel(termLocale, 'commodity', 'Tritium')}</span>
                    <strong>{count(carrier.stats?.FuelLevel, 't')}</strong>
                  </div>
                </div>
                <div className="carrier-panel">
                  <Boxes size={28} />
                  <div>
                    <span>{l10n('fleetCarrier.text.freeCapacity')}</span>
                    <strong>{count(carrier.stats?.SpaceUsage?.FreeSpace, 't')}</strong>
                  </div>
                </div>
                <div className="carrier-panel">
                  <DoorOpen size={28} />
                  <div>
                    <span>{l10n('fleetCarrier.text.dockingAccess')}</span>
                    <strong>{accessText(carrier.stats?.DockingAccess)}</strong>
                  </div>
                </div>
              </aside>
            </div>
          )}
          {tab !== 'Jump history' && (
            <section className="carrier-panel">
              <h2>
                <Wrench size={20} />
                {l10n('fleetCarrier.heading.availableServices')}
              </h2>
              <ServiceTiles carrier={carrier} full={tab === 'Services'} />
              <p className="carrier-note">
                {l10n('fleetCarrier.text.lastRecordedStatus')}{' '}
                {carrier.updated
                  ? new Date(carrier.updated).toLocaleString(displayLocale())
                  : l10n('fleetCarrier.text.updateTimeUnknown')}
              </p>
            </section>
          )}
          {tab === 'Jump history' && (
            <section className="carrier-panel">
              <h2>{l10n('fleetCarrier.heading.jumpHistory')}</h2>
              <div className="carrier-history">
                {carrier.history.length ? (
                  carrier.history.map((row, i) => (
                    <div key={`${row.timestamp}:${i}`}>
                      <time>{new Date(row.timestamp ?? '').toLocaleString(displayLocale())}</time>
                      <strong>
                        {row.destination ?? l10n('fleetCarrier.text.destinationUnknown')}
                      </strong>
                      <span>
                        {row.status === 'completed'
                          ? l10n('fleetCarrier.text.confirmed')
                          : row.status === 'cancelled'
                            ? l10n('fleetCarrier.text.cancelled')
                            : l10n('fleetCarrier.text.requested')}
                      </span>
                    </div>
                  ))
                ) : (
                  <p>{l10n('fleetCarrier.text.noRecordedJump')}</p>
                )}
              </div>
            </section>
          )}
        </>
      )}
      <section className="carrier-panel carrier-controls">
        <label>
          <Monitor size={20} />
          {l10n('fleetCarrier.text.showJumpOverlay')}{' '}
          <input
            type="checkbox"
            disabled={!desktop}
            checked={view.settings.visible}
            onChange={(e) => void view.configure({ ...view.settings, visible: e.target.checked })}
          />
        </label>
        <button onClick={() => setShowSettings((v) => !v)} aria-expanded={showSettings}>
          <Settings2 size={18} />
          {l10n('fleetCarrier.action.overlaySettings')}
        </button>
      </section>
      {!desktop && (
        <p className="carrier-note">{l10n('fleetCarrier.text.separateDesktopOverlay')}</p>
      )}
      {showSettings && <OverlaySettings settings={view.settings} configure={view.configure} />}
      {view.error && <p role="alert">{view.error}</p>}
      <p className="carrier-note">{l10n('fleetCarrier.text.savedCountdownContinues')}</p>
    </div>
  );
}
export function CarrierOverlay() {
  const { t: l10n } = useTranslation('trade');
  const view = useCarrierView(),
    { carrier, settings } = view;
  const [error, setError] = useState('');
  const action = (name: 'settings' | 'drag') =>
    void carrierAction(name).catch((e) => setError(String(e)));
  return (
    <section
      className="carrier-floating"
      aria-label={l10n('carrierOverlay.accessible.carrierJumpOverlay')}
      style={{ '--carrier-opacity': settings.opacity, '--carrier-scale': settings.scale }}
    >
      <header
        onPointerDown={(e) => {
          const onButton = e.target instanceof Element && e.target.closest('button');
          if (e.button === 0 && !settings.locked && !onButton) action('drag');
        }}
      >
        <Ship size={22} aria-hidden="true" />
        <strong>{carrier?.name ?? l10n('carrierOverlay.text.fleetCarrier')}</strong>
        <button
          aria-label={
            settings.locked
              ? l10n('carrierOverlay.accessible.unlockOverlayPosition')
              : l10n('carrierOverlay.accessible.lockOverlayPosition')
          }
          onClick={() => void view.configure({ ...settings, locked: !settings.locked })}
        >
          {settings.locked ? <LockKeyhole size={16} /> : <UnlockKeyhole size={16} />}
        </button>
        <button
          aria-label={l10n('carrierOverlay.accessible.openCarrierOverlay')}
          onClick={() => action('settings')}
        >
          <Settings2 size={16} />
        </button>
        <button
          aria-label={l10n('carrierOverlay.accessible.hideCarrierOverlay')}
          onClick={() => void view.configure({ ...settings, visible: false })}
        >
          <X size={18} />
        </button>
      </header>
      {view.demo && (
        <small className="carrier-replay">{l10n('carrierOverlay.text.simulatedReplay')}</small>
      )}
      {carrier ? (
        <CarrierCountdown carrier={carrier} overlay />
      ) : (
        <div className="carrier-overlay-empty">
          <Ship size={32} />
          <p>{l10n('carrierOverlay.text.noOwnedCarrier')}</p>
        </div>
      )}
      {settings.services && <ServiceTiles carrier={carrier} compact />}
      {(view.error || error) && <p role="alert">{view.error || error}</p>}
    </section>
  );
}
