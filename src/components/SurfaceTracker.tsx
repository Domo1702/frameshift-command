import { useEffect, useRef, useState } from 'react';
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
import { MaterialArtwork } from './MaterialArtwork';

export function SurfaceTracker({ preview = false }: { preview?: boolean }) {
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
  const action = (fn: () => Promise<unknown>) => void fn().catch((e) => setError(String(e)));
  return (
    <section
      className={`surface-tracker ${state.settings.compact ? 'surface-compact' : ''}`}
      aria-label="Surface Tracker"
    >
      <header>
        <h1>
          <Compass size={20} /> Surface Tracker
        </h1>
        <div>
          <button
            title="Compact mode"
            aria-label="Toggle compact tracker"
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
                aria-label="Minimize tracker"
                onClick={() => action(() => surfaceWindow('minimize'))}
              >
                <Minus size={16} />
              </button>
              <button
                aria-label="Close tracker window"
                onClick={() => action(() => surfaceWindow('close'))}
              >
                <X size={16} />
              </button>
            </>
          )}
        </div>
      </header>
      {state.snapshot?.demo && (
        <p className="surface-demo">SIMULATED REPLAY · no live navigation</p>
      )}
      <div className="surface-target">
        {material && (
          <MaterialArtwork symbol={material.symbol} category={material.category} eager />
        )}
        <div className="surface-target-details">
          <strong>{material?.name ?? 'No tracked material'}</strong>
          <span>{state.target?.systemName ?? 'Select a location in Materials'}</span>
          <span>
            {state.target?.bodyName} {state.target?.siteName && `· ${state.target.siteName}`}
          </span>
        </div>
      </div>
      <p className={`surface-status status-${nav.status}`} role="status">
        {nav.message}
      </p>
      {state.target && (
        <p className="surface-compact-summary">
          {state.target?.bodyName} ·{' '}
          {live && nav.distance != null
            ? nav.distance < 1000
              ? `${formatNumber(nav.distance)} m`
              : `${formatNumber(nav.distance / 1000)} km`
            : 'Distance unavailable'}
        </p>
      )}
      {nav.body && nav.status === 'wrong-body' && (
        <p className="subtle">Current body: {nav.body}</p>
      )}
      <div
        className={`surface-compass ${live ? '' : 'inactive'}`}
        aria-label="Planetary navigation compass"
      >
        <svg
          viewBox="0 0 240 240"
          role="img"
          aria-label={
            live && nav.turn != null
              ? `Turn ${Math.abs(nav.turn).toFixed(0)} degrees ${nav.turn < 0 ? 'left' : 'right'}`
              : 'No active direction'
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
          <small>Current heading</small>
          <b>{live && nav.bearing != null ? `${nav.bearing.toFixed(0)}°` : '—'}</b>
          <small>Target bearing</small>
        </div>
      </div>
      <p className="surface-turn">
        {!live
          ? 'Guidance inactive'
          : nav.status === 'arrived'
            ? 'Coordinates reached · inspect the area'
            : nav.turn == null
              ? 'Bearing indeterminate at coincident / opposite coordinates'
              : Math.abs(nav.turn) < 3
                ? 'Proceed straight'
                : `Turn ${nav.turn < 0 ? 'left' : 'right'} ${Math.abs(nav.turn).toFixed(0)}°`}
      </p>
      <dl className="surface-readings">
        <div>
          <dt>
            <Navigation size={16} /> Current coordinates
          </dt>
          <dd>
            {live && nav.latitude != null && nav.longitude != null
              ? `${nav.latitude.toFixed(4)}, ${nav.longitude.toFixed(4)}`
              : 'Unavailable'}
          </dd>
        </div>
        <div>
          <dt>
            <Flag size={16} /> Target coordinates
          </dt>
          <dd>
            {state.target
              ? `${state.target.latitude.toFixed(4)}, ${state.target.longitude.toFixed(4)}`
              : 'No target'}
          </dd>
        </div>
        <div>
          <dt>
            <MapPin size={16} /> Surface distance
          </dt>
          <dd>
            {live && nav.distance != null
              ? nav.distance < 1000
                ? `${formatNumber(nav.distance)} m`
                : `${formatNumber(nav.distance / 1000)} km`
              : 'Distance unavailable'}
          </dd>
        </div>
        <div className="surface-altitude">
          <dt>Altitude</dt>
          <dd>
            {live && nav.altitude != null ? `${formatNumber(nav.altitude)} m` : 'Unavailable'}
          </dd>
        </div>
      </dl>
      <p className="surface-freshness">
        {nav.timestamp
          ? `${nav.age != null ? Math.floor(nav.age) + 's since telemetry' : 'Invalid telemetry time'} · ${live ? nav.context : 'inactive'}`
          : 'Awaiting Status.json'}
        {nav.status === 'arrived' && ' · Deposits are not confirmed by proximity'}
      </p>
      <details className="surface-options">
        <summary>Tracker settings</summary>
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
          <Pin size={14} /> Always on top
        </label>
        <label>
          <input
            type="checkbox"
            checked={state.settings.restore}
            onChange={(e) =>
              action(() => saveSurfaceSettings({ ...state.settings, restore: e.target.checked }))
            }
          />{' '}
          Restore window on app start
        </label>
        <label>
          Arrival threshold (m)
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
          Stop tracking
        </button>
        <span>Replace target in Materials</span>
      </footer>
      {(error || state.error) && <p role="alert">{error || state.error}</p>}
    </section>
  );
}
export function SurfaceTrackerLauncher() {
  const state = useSurfaceState(),
    checked = useRef(false),
    [error, setError] = useState('');
  useEffect(() => {
    if (!state.snapshot || checked.current) return;
    checked.current = true;
    if (desktop && state.settings.restore && state.target)
      void surfaceWindow('open').catch((e) => setError(String(e)));
  }, [state.snapshot, state.settings.restore, state.target]);
  if (!state.target) return null;
  return (
    <div className="surface-launcher">
      <button onClick={() => void surfaceWindow('open').catch((e) => setError(String(e)))}>
        <Compass size={16} /> Surface Tracker ·{' '}
        {materialBySymbol.get(state.target.materialId)?.name ?? 'Target'}
      </button>
      {error && <span role="status">{error}</span>}
    </div>
  );
}
