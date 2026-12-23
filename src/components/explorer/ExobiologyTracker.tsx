import { useTranslation } from 'react-i18next';
import { organicGameLabel, useGameTermLocale } from '../../localization/terminology/presentation';
import { useJournalGameTerms } from '../../localization/terminology/journal';
import { useEffect, useState } from 'react';
import { Compass, Minus, X } from 'lucide-react';
import type { Commander, Organic } from '../../lib/types';
import { exobiologyNavigation, known } from '../../lib/explorer';
import { sphericalNavigation } from '../../lib/surface-navigation';
import { surfaceWindow, useSurfaceState } from '../../lib/surface-client';
import { desktop } from '../../lib/bridge';
import { CopyText, Fact, Note, Status } from './ExplorerShared';
import './explorer.css';
import { localizedErrorText } from '../../lib/localized-text';
export function SamplingCompass({
  record,
  c,
  activeId,
  connected,
  compact = false,
}: {
  record?: Organic;
  c?: Commander | undefined;
  activeId?: string | null;
  connected: boolean;
  compact?: boolean;
}) {
  const { t: l10n } = useTranslation('overlay');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const nav = exobiologyNavigation(record, c, activeId, connected, now),
    live = nav.status === 'active' || nav.status === 'arrived';
  const { latitude, longitude } = nav;
  const position =
    live && latitude != null && longitude != null ? { latitude, longitude } : undefined;
  const samples = record?.samples ?? [];
  const scale = Math.max(1000, (nav.threshold ?? 500) * 2);
  return (
    <div className="ex-sampling">
      <div className="ex-compass">
        <svg
          viewBox="0 0 320 290"
          role="img"
          aria-label={l10n('samplingCompass.accessible.surfaceSamplingCompass')}
        >
          <defs>
            <radialGradient id="sampling-glow">
              <stop stopColor="#12374a" />
              <stop offset="1" stopColor="#041019" />
            </radialGradient>
          </defs>
          <rect width="320" height="290" fill="url(#sampling-glow)" />
          {[40, 80, 120].map((r) => (
            <circle
              key={r}
              cx="160"
              cy="145"
              r={r}
              fill="none"
              stroke="#21404c"
              strokeDasharray={r === 80 ? '4 5' : undefined}
            />
          ))}
          <path d="M160 20V270M30 145H290" stroke="#274b59" />
          <text x="154" y="18">
            N
          </text>
          <text x="294" y="150">
            E
          </text>
          <text x="154" y="285">
            S
          </text>
          <text x="12" y="150">
            W
          </text>
          {position &&
            samples.map((p, i) => {
              const projection = sphericalNavigation(
                position.latitude,
                position.longitude,
                p.latitude,
                p.longitude,
                c?.companion.Status?.PlanetRadius,
              );
              if (projection.distance == null || projection.bearing == null) return null;
              const angle = (projection.bearing * Math.PI) / 180;
              const d = Math.min(118, (projection.distance / scale) * 120);
              return (
                <g key={`${p.timestamp}:${i}`}>
                  <circle
                    cx={160 + Math.sin(angle) * d}
                    cy={145 - Math.cos(angle) * d}
                    r="10"
                    fill="#05352a"
                    stroke="#23e6a0"
                  />
                  <text x={156 + Math.sin(angle) * d} y={149 - Math.cos(angle) * d}>
                    {i + 1}
                  </text>
                </g>
              );
            })}
          {live ? (
            <path
              d="M160 128L150 158L160 152L170 158Z"
              transform={`rotate(${nav.heading ?? 0} 160 145)`}
              fill="#ff8500"
              stroke="#ffd190"
            />
          ) : (
            <text x="65" y="150">
              {l10n('samplingCompass.text.waitingForLive')}
            </text>
          )}
          <text x="14" y="255">
            {l10n('samplingCompass.message.northUp', { value: known(scale / 1000, ' km') })}
          </text>
        </svg>
      </div>
      <div className="ex-metrics">
        <Fact label={l10n('samplingCompass.label.heading')} value={known(nav.heading, '°')} />
        <Fact
          label={l10n('samplingCompass.label.recordedProgress')}
          value={
            record?.complete
              ? '3 / 3 · Analysed'
              : record?.progress != null
                ? `${record.progress} / 3`
                : 'Partial / unknown'
          }
        />
      </div>
      <Fact
        label={l10n('samplingCompass.label.currentCoordinates')}
        value={
          nav.latitude != null && nav.longitude != null
            ? `${known(nav.latitude)}, ${known(nav.longitude)}`
            : 'Unavailable'
        }
      />
      <Fact
        label={l10n('samplingCompass.label.nearestRecordedSample')}
        value={known(nav.distance, ' m')}
      />
      <Fact
        label={l10n('samplingCompass.label.minimumGenusSeparation')}
        value={known(nav.threshold, ' m')}
      />
      <Status kind={nav.sufficient ? 'good' : 'info'}>{nav.message}</Status>
      {compact ? (
        <details>
          <summary>{l10n('samplingCompass.text.guidanceLimitations')}</summary>
          <Note>{l10n('samplingCompass.text.onlyRecordedSample')}</Note>
        </details>
      ) : (
        <Note>{l10n('samplingCompass.text.onlyRecordedSample')}</Note>
      )}
      {nav.latitude != null && nav.longitude != null && (
        <CopyText
          value={`${nav.latitude}, ${nav.longitude}`}
          label={l10n('samplingCompass.label.copyCoordinates')}
        />
      )}
    </div>
  );
}
export function ExobiologyTracker() {
  const { t: l10n, i18n } = useTranslation('overlay');
  const termLocale = useGameTermLocale();
  const state = useSurfaceState(),
    [error, setError] = useState('');
  const c = state.snapshot?.state.commanders[state.commanderId];
  const record = c?.explorer?.organics[state.exobiologyId ?? c?.explorer?.active_sample ?? ''];
  const gameTerms = useJournalGameTerms([record?.evidence]);
  const act = (action: 'close' | 'minimize') =>
    void surfaceWindow(action, 'exobiology').catch((e) => setError(localizedErrorText(i18n, e)));
  return (
    <section
      className="explorer-operations ex-floating"
      aria-label={l10n('exobiologyTracker.accessible.exobiologyTracker')}
    >
      <header>
        <h1>
          <Compass size={20} />
          {l10n('exobiologyTracker.heading.exobiologyTracker')}
        </h1>
        {desktop && (
          <div>
            <button
              aria-label={l10n('exobiologyTracker.accessible.minimizeExobiologyTracker')}
              onClick={() => act('minimize')}
            >
              <Minus size={16} />
            </button>
            <button
              aria-label={l10n('exobiologyTracker.accessible.closeExobiologyTracker')}
              onClick={() => act('close')}
            >
              <X size={16} />
            </button>
          </div>
        )}
      </header>
      {state.snapshot?.demo && <Status>{l10n('exobiologyTracker.text.simulatedReplay')}</Status>}
      <h2>{record?.body || l10n('exobiologyTracker.heading.noBodySelected')}</h2>
      <h3>
        {record
          ? organicGameLabel(termLocale, record, gameTerms)
          : l10n('exobiologyTracker.heading.selectObservedOrganism')}
      </h3>
      <SamplingCompass
        compact
        record={record}
        c={c}
        activeId={state.snapshot?.state.active}
        connected={
          state.snapshot?.demo === true || state.snapshot?.connection.status === 'Watching'
        }
      />
      {(error || state.error) && <p role="alert">{error || state.error}</p>}
    </section>
  );
}
