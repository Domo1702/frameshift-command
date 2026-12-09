import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Compass, Flag, MapPin, Navigation, Pin, Minus, X, Maximize2 } from 'lucide-react';
import { materialBySymbol } from '../lib/catalog';
import {
  useSurfaceState,
  surfaceWindow,
  saveSurfaceSettings,
  trackSurface,
} from '../lib/surface-client';
import { surfaceNavigation } from '../lib/surface-navigation';
import { desktop } from '../lib/bridge';
import { formatNumber } from '../lib/utils';
import { useDisplayFormat } from '../localization/use-display-format';
import { englishLocale } from '../localization/locale-registry';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
import { MaterialArtwork } from './MaterialArtwork';
import { localizedErrorText } from '../lib/localized-text';

export function SurfaceTracker({ preview = false }: { preview?: boolean }) {
  const { t: l10n, i18n } = useTranslation('overlay');
  const { t } = useTranslation('overlay');
  const locale = useGameTermLocale();
  const format = useDisplayFormat();
  const quantity = locale === englishLocale ? formatNumber : format.decimal;
  const state = useSurfaceState(),
    [now, setNow] = useState(() => Date.now()),
    [error, setError] = useState('');
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const c = state.snapshot?.state.commanders[state.commanderId];
  const nav = surfaceNavigation(state.target, c, {
    now,
    activeId: state.snapshot?.state.active,
    arrival: state.settings.arrival,
    connected: state.snapshot?.demo || state.snapshot?.connection.status === 'Watching',
  });
  const live = nav.status === 'active' || nav.status === 'arrived';
  const material = materialBySymbol.get(state.target?.materialId ?? '');
  const direction = l10n(
    nav.turn != null && nav.turn < 0 ? 'surfaceLabels.left' : 'surfaceLabels.right',
  );
  const action = (fn: () => Promise<unknown>) =>
    void fn().catch((e) => setError(localizedErrorText(i18n, e)));
  return (
    <section
      className={`surface-tracker ${state.settings.compact ? 'surface-compact' : ''}`}
      aria-label={t('surface.title')}
    >
      <header>
        <h1>
          <Compass size={20} /> {t('surface.title')}
        </h1>
        <div>
          <button
            title={l10n('surfaceTracker.title.compactMode')}
            aria-label={l10n('surfaceTracker.accessible.toggleCompactTracker')}
            aria-pressed={state.settings.compact}
            onClick={() =>
              action(() =>
                saveSurfaceSettings({ ...state.settings, compact: !state.settings.compact }),
              )
            }
          >
            <Maximize2 size={16} />
          </button>
          {desktop && !preview && (
            <>
              <button
                aria-label={l10n('surfaceTracker.accessible.minimizeTracker')}
                onClick={() => action(() => surfaceWindow('minimize'))}
              >
                <Minus size={16} />
              </button>
              <button
                aria-label={l10n('surfaceTracker.accessible.closeTrackerWindow')}
                onClick={() => action(() => surfaceWindow('close'))}
              >
                <X size={16} />
              </button>
            </>
          )}
        </div>
      </header>
      {state.snapshot?.demo && (
        <p className="surface-demo">{l10n('surfaceTracker.text.simulatedReplayNo')}</p>
      )}
      <div className="surface-target">
        {material && (
          <MaterialArtwork symbol={material.symbol} category={material.category} eager />
        )}
        <div className="surface-target-details">
          <strong>
            {material
              ? gameLabel(locale, 'material', material.symbol, material.name)
              : l10n('surfaceTracker.text.noTrackedMaterial')}
          </strong>
          <span>
            {state.target?.systemName ?? l10n('surfaceTracker.text.selectLocationMaterials')}
          </span>
          <span>
            {state.target?.bodyName} {state.target?.siteName && `· ${state.target.siteName}`}
          </span>
        </div>
      </div>
      <p className={`surface-status status-${nav.status}`} role="status">
        {l10n(`surfaceLabels.${nav.messageKey}`)}
      </p>
      {state.target && (
        <p className="surface-compact-summary">
          {state.target?.bodyName} ·{' '}
          {live && nav.distance != null
            ? nav.distance < 1000
              ? `${quantity(nav.distance)} m`
              : l10n('surfaceTracker.text.km', { value: quantity(nav.distance / 1000) })
            : l10n('surfaceTracker.text.distanceUnavailable')}
        </p>
      )}
      {nav.body && nav.status === 'wrong-body' && (
        <p className="subtle">{l10n('surfaceTracker.message.currentBody', { body: nav.body })}</p>
      )}
      <div
        className={`surface-compass ${live ? '' : 'inactive'}`}
        aria-label={l10n('surfaceTracker.accessible.planetaryNavigationCompass')}
      >
        <svg
          viewBox="0 0 240 240"
          role="img"
          aria-label={
            live && nav.turn != null
              ? l10n('surfaceTracker.accessible.turnDegrees', {
                  value: Math.abs(nav.turn).toFixed(0),
                  value2: direction,
                })
              : l10n('surfaceTracker.accessible.noActiveDirection')
          }
        >
          <circle cx="120" cy="120" r="107" />
          <circle className="compass-inner" cx="120" cy="120" r="91" />
          {Array.from({ length: 36 }, (_, i) => (
            <line
              key={i}
              x1="120"
              y1={i % 3 === 0 ? '15' : '20'}
              x2="120"
              y2="28"
              transform={`rotate(${i * 10} 120 120)`}
            />
          ))}
          <g
            className="compass-cardinals"
            transform={`rotate(${live ? -(nav.heading ?? 0) : 0} 120 120)`}
          >
            {['N', 'E', 'S', 'W'].map((name, i) => (
              <text
                key={name}
                x="120"
                y="46"
                textAnchor="middle"
                transform={`rotate(${i * 90} 120 120)`}
              >
                {name}
              </text>
            ))}
          </g>
          <path className="compass-forward" d="M120 61 L128 83 L120 78 L112 83 Z" />
          {live && nav.turn != null && (
            <g transform={`rotate(${nav.turn} 120 120)`}>
              <path className="compass-target" d="M120 14 L128 29 L120 23 L112 29 Z" />
              <path className="compass-arrow" d="M120 77 L139 131 L120 119 L101 131 Z" />
            </g>
          )}
        </svg>
        <div className="compass-readout">
          <strong>{live && nav.heading != null ? `${nav.heading.toFixed(0)}°` : '—'}</strong>
          <small>{l10n('surfaceTracker.text.currentHeading')}</small>
          <b>{live && nav.bearing != null ? `${nav.bearing.toFixed(0)}°` : '—'}</b>
          <small>{l10n('surfaceTracker.text.targetBearing')}</small>
        </div>
      </div>
      <p className="surface-turn">
        {!live
          ? l10n('surfaceTracker.text.guidanceInactive')
          : nav.status === 'arrived'
            ? l10n('surfaceTracker.text.coordinatesReachedInspect')
            : nav.turn == null
              ? l10n('surfaceTracker.text.bearingIndeterminateAt')
              : Math.abs(nav.turn) < 3
                ? l10n('surfaceTracker.text.proceedStraight')
                : l10n('surfaceTracker.text.turn', {
                    value: direction,
                    value2: Math.abs(nav.turn).toFixed(0),
                  })}
      </p>
      <dl className="surface-readings">
        <div>
          <dt>
            <Navigation size={16} />
            {l10n('surfaceTracker.text.currentCoordinates')}
          </dt>
          <dd>
            {live && nav.latitude != null && nav.longitude != null
              ? [format.fixed(nav.latitude, 4), format.fixed(nav.longitude, 4)].join(
                  locale === englishLocale ? ', ' : ' · ',
                )
              : l10n('surfaceTracker.text.unavailable')}
          </dd>
        </div>
        <div>
          <dt>
            <Flag size={16} />
            {l10n('surfaceTracker.text.targetCoordinates')}
          </dt>
          <dd>
            {state.target
              ? [
                  format.fixed(state.target.latitude, 4),
                  format.fixed(state.target.longitude, 4),
                ].join(locale === englishLocale ? ', ' : ' · ')
              : l10n('surfaceTracker.text.noTarget')}
          </dd>
        </div>
        <div>
          <dt>
            <MapPin size={16} />
            {l10n('surfaceTracker.text.surfaceDistance')}
          </dt>
          <dd>
            {live && nav.distance != null
              ? nav.distance < 1000
                ? `${quantity(nav.distance)} m`
                : l10n('surfaceTracker.text.km', { value: quantity(nav.distance / 1000) })
              : l10n('surfaceTracker.text.distanceUnavailable')}
          </dd>
        </div>
        <div className="surface-altitude">
          <dt>{l10n('surfaceTracker.text.altitude')}</dt>
          <dd>
            {live && nav.altitude != null
              ? `${quantity(nav.altitude)} m`
              : l10n('surfaceTracker.text.unavailable')}
          </dd>
        </div>
      </dl>
      <p className="surface-freshness">
        {nav.timestamp
          ? [
              nav.age != null
                ? l10n('surfaceLabels.elapsed', { seconds: format.integer(Math.floor(nav.age)) })
                : l10n('surfaceLabels.invalidTime'),
              l10n(`surfaceLabels.${live && nav.contextKey ? nav.contextKey : 'inactive'}`),
            ].join(' · ')
          : l10n('surfaceTracker.text.awaitingStatusJson')}
        {nav.status === 'arrived' && l10n('surfaceLabels.proximity')}
      </p>
      <details className="surface-options">
        <summary>{l10n('surfaceTracker.text.trackerSettings')}</summary>
        <label>
          <input
            type="checkbox"
            checked={state.settings.alwaysOnTop}
            onChange={(e) =>
              action(() =>
                saveSurfaceSettings({ ...state.settings, alwaysOnTop: e.target.checked }),
              )
            }
          />
          <Pin size={14} />
          {l10n('surfaceTracker.text.alwaysTop')}
        </label>
        <label>
          <input
            type="checkbox"
            checked={state.settings.restore}
            onChange={(e) =>
              action(() => saveSurfaceSettings({ ...state.settings, restore: e.target.checked }))
            }
          />{' '}
          {l10n('surfaceTracker.text.restoreWindowApp')}
        </label>
        <label>
          {l10n('surfaceTracker.text.arrivalThresholdM')}
          <input
            type="number"
            min="10"
            max="1000"
            value={state.settings.arrival}
            onChange={(e) => {
              const arrival = Number(e.target.value);
              if (arrival >= 10 && arrival <= 1000)
                action(() => saveSurfaceSettings({ ...state.settings, arrival }));
            }}
          />
        </label>
      </details>
      <footer>
        <button
          disabled={!state.target}
          onClick={() =>
            action(() => trackSurface(state.commanderId, state.snapshot?.demo ?? true, null))
          }
        >
          {l10n('surfaceTracker.action.stopTracking')}
        </button>
        <span>{l10n('surfaceTracker.text.replaceTargetMaterials')}</span>
      </footer>
      {(error || state.error) && <p role="alert">{error || state.error}</p>}
    </section>
  );
}
export function SurfaceTrackerLauncher() {
  const { t: l10n, i18n } = useTranslation('overlay');
  const state = useSurfaceState(),
    checked = useRef(false),
    [error, setError] = useState('');
  useEffect(() => {
    if (!state.snapshot || checked.current) return;
    checked.current = true;
    if (desktop && state.settings.restore && state.target)
      void surfaceWindow('open').catch((e) => setError(localizedErrorText(i18n, e)));
  }, [state.snapshot, state.settings.restore, state.target, i18n]);
  if (!state.target) return null;
  return (
    <div className="surface-launcher">
      <button
        onClick={() =>
          void surfaceWindow('open').catch((e) => setError(localizedErrorText(i18n, e)))
        }
      >
        <Compass size={16} />
        {l10n('surfaceTrackerLauncher.action.surfaceTracker')}{' '}
        {materialBySymbol.get(state.target.materialId)?.name ??
          l10n('surfaceTrackerLauncher.action.target')}
      </button>
      {error && <span role="status">{error}</span>}
    </div>
  );
}
