import { useEffect, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { desktop } from '../../lib/bridge';
import { isOneOf, keysOf } from '../../lib/closed-sets';
import type { AdaptiveHudSettings as Settings } from '../../lib/generated/AdaptiveHudSettings';
import type { AdaptiveHudView } from '../../lib/generated/AdaptiveHudView';
import type { HudMode } from '../../lib/generated/HudMode';
import {
  activityNames,
  adaptiveActivities,
  adaptiveLayouts,
  adaptiveToggles,
  defaultAdaptive,
  interruptionNames,
  timingFields,
} from '../../lib/tactical-hud/adaptive';
import { adaptiveOverride, adaptiveReplay } from '../../lib/tactical-hud/client';
import {
  activities,
  decide,
  demoGame,
  modeNames,
  modes,
  type Config,
} from '../../lib/tactical-hud/model';
import { productionScene } from '../../lib/tactical-hud/live-scene';
import { applyProduction, useHud } from '../../lib/tactical-hud/store';
import { Button } from '../ui/button';
import { HudPreview } from './HudPreview';

const presets = [
  'Intelligent Balanced',
  'Minimal',
  'Combat Focused',
  'Exploration Focused',
  'Manual Control',
] as const;
const views = ['Status', 'Detection', 'Layouts', 'Replay'] as const;
const scenarios = ['Adaptive mining', 'Adaptive exobiology'] as const;
const vehicles = {
  unknown: 'Unknown',
  mainShip: 'Main ship',
  fighter: 'Ship-launched fighter',
  srv: 'SRV',
  planetaryFoot: 'On foot on planet',
  stationFoot: 'On foot in station',
  unsupported: 'Unsupported',
} as const;
const movements = {
  unknown: 'Unknown',
  normalSpace: 'Normal space',
  landed: 'Landed',
  docked: 'Docked',
  supercruise: 'Supercruise',
  hyperspace: 'Hyperspace',
  surface: 'Surface',
} as const;

function Readings({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="tactical-hud-readout">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ActivityReadout({ data, visibility }: { data: AdaptiveHudView; visibility: string }) {
  return (
    <>
      <Readings
        rows={[
          ['Vehicle', vehicles[data.context.vehicle]],
          ['Movement', movements[data.context.movement]],
          ['Detected activity', activityNames[data.activity]],
          ['Pending activity', data.candidate ? activityNames[data.candidate] : 'None'],
          ['Confidence', data.confidence],
          ['Requested mode', modeNames[data.requested]],
          [
            'Effective layout',
            data.hybrid ? 'Hybrid defensive assistance' : modeNames[data.layout],
          ],
          [
            'Player selection',
            data.temporaryMode
              ? 'Temporary ' + modeNames[data.temporaryMode]
              : data.requested === 'automatic'
                ? 'Automatic'
                : 'Manual lock',
          ],
          [
            'Previous activity',
            data.previousActivity ? activityNames[data.previousActivity] : 'None',
          ],
          ['Layout profile', data.layoutProfile ?? 'Current layout'],
          ['Visibility', visibility],
          ['Reason', data.reason],
        ]}
      />
      {data.evidence.length > 0 && (
        <details>
          <summary>Activity evidence</summary>
          <ul className="tactical-combat-entries">
            {data.evidence.map((entry) => (
              <li key={entry.source}>
                <strong>{entry.explanation}</strong>
                <small>
                  {entry.source} · {new Date(entry.observedAt).toLocaleTimeString()}
                </small>
              </li>
            ))}
          </ul>
        </details>
      )}
      {data.history.length > 0 && (
        <details>
          <summary>Activity transition history</summary>
          <ul className="tactical-combat-entries">
            {data.history.map((entry) => (
              <li key={entry.at + ':' + entry.from + ':' + entry.to}>
                <strong>
                  {activityNames[entry.from]} → {activityNames[entry.to]}
                </strong>
                <small>
                  {entry.reason} · {new Date(entry.at).toLocaleTimeString()}
                </small>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function AdaptiveReplay({ config }: { config: Config }) {
  const [scenario, setScenario] = useState<(typeof scenarios)[number]>('Adaptive mining');
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [menu, setMenu] = useState(false);
  const query = useQuery({
    queryKey: ['adaptive-hud-replay', scenario, cursor, config.mode, config.adaptive],
    queryFn: () => adaptiveReplay(scenario, cursor, config.mode, config.adaptive),
    enabled: desktop && cursor > 0,
  });
  const frame = query.data;
  const nextDelay = frame?.nextDelayMs;
  const running = playing && nextDelay != null;
  useEffect(() => {
    if (!running || frame?.cursor !== cursor) return;
    const timer = window.setTimeout(() => setCursor(cursor + 1), Math.min(3000, nextDelay));
    return () => window.clearTimeout(timer);
  }, [running, cursor, frame?.cursor, nextDelay]);
  const adaptive = frame?.view.adaptive;
  const mode = adaptive?.layout ?? 'notifications';
  const previewMode = isOneOf(activities, mode) ? mode : 'notifications';
  const context = adaptive?.context;
  const visibility = decide(
    { ...config, enabled: true, mode },
    {
      ...demoGame(),
      valid: context?.guiFocus != null,
      guiFocus: menu ? 6 : (context?.guiFocus ?? 0),
      supported:
        context?.vehicle !== 'unsupported' &&
        context?.vehicle !== 'stationFoot' &&
        context?.vehicle !== 'unknown',
      surface: context?.vehicle === 'planetaryFoot',
      srv: context?.vehicle === 'srv',
      hyperspace: context?.movement === 'hyperspace',
    },
    false,
    true,
  );
  const profile = adaptive?.layoutProfile;
  const layouts =
    profile && Object.hasOwn(config.profiles, profile) ? config.profiles[profile] : config.layouts;
  return (
    <>
      <h3>Adaptive replay · Demo data</h3>
      {!desktop && <p>Run replay in the FrameShift desktop app.</p>}
      <label className="tactical-hud-field">
        <span>Replay scenario</span>
        <select
          value={scenario}
          onChange={(event) => {
            if (isOneOf(scenarios, event.target.value)) {
              setScenario(event.target.value);
              setPlaying(false);
              setCursor(0);
            }
          }}
        >
          {scenarios.map((value) => (
            <option key={value} value={value}>
              {value === 'Adaptive mining'
                ? 'Mining, attack and travel'
                : 'Station and planetary sampling'}
            </option>
          ))}
        </select>
      </label>
      <div className="tactical-hud-actions">
        <Button
          size="sm"
          disabled={!desktop || (frame?.nextDelayMs === null && cursor > 0)}
          onClick={() => {
            if (cursor === 0) setCursor(1);
            setPlaying(!running);
          }}
        >
          {running ? 'Pause' : 'Play'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!desktop || query.isFetching || frame?.nextDelayMs === null}
          onClick={() => {
            setPlaying(false);
            setCursor(cursor + 1);
          }}
        >
          Step
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!cursor}
          onClick={() => {
            setPlaying(false);
            setCursor(0);
          }}
        >
          Reset
        </Button>
      </div>
      <label>
        <input type="checkbox" checked={menu} onChange={(event) => setMenu(event.target.checked)} />{' '}
        Simulate the galaxy map
      </label>
      {query.isError && <p role="alert">Adaptive replay could not be loaded.</p>}
      {frame && adaptive && mode !== 'automatic' && (
        <>
          <p role="status">
            Frame {frame.cursor} of {frame.total} · {frame.last}
          </p>
          <HudPreview
            mode={previewMode}
            size={[1672, 941]}
            decision={visibility}
            cards={productionScene(
              mode,
              { ...config, layouts },
              frame.view,
              frame.simulatedAt ?? frame.view.sessionMs,
            )}
            move={() => undefined}
          />
          <ActivityReadout data={adaptive} visibility={visibility} />
        </>
      )}
    </>
  );
}

export function AdaptiveHudSettings() {
  const config = useHud((s) => s.config);
  const production = useHud((s) => s.production);
  const status = useHud((s) => s.status);
  const update = useHud((s) => s.update);
  const [view, setView] = useState<(typeof views)[number]>('Status');
  const [preset, setPreset] = useState<(typeof presets)[number]>('Intelligent Balanced');
  const [tempMode, setTempMode] = useState<HudMode>('mining');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    update((current) => ({ ...current, adaptive: { ...current.adaptive, [key]: value } }));
  const temporary = async (mode: HudMode | null) => {
    if (saving) return;
    setSaving(true);
    setMessage('');
    try {
      applyProduction(await adaptiveOverride(mode));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not change the temporary layout.');
    } finally {
      setSaving(false);
    }
  };
  const applyPreset = () =>
    update((current) => {
      if (preset === 'Manual Control')
        return {
          ...current,
          mode: current.mode === 'automatic' ? 'notifications' : current.mode,
          adaptive: { ...current.adaptive, manualDefence: false },
        };
      const adaptive = {
        ...defaultAdaptive(),
        contextualNotices: true,
        mappings: current.adaptive.mappings,
        layoutProfiles: current.adaptive.layoutProfiles,
      };
      if (preset === 'Minimal')
        Object.assign(adaptive, {
          fallback: 'minimal',
          interruption: 'notifications',
          minimumSeconds: 20,
        });
      if (preset === 'Combat Focused')
        Object.assign(adaptive, {
          interruption: 'combat',
          combatSeconds: 45,
          confirmationSeconds: 1,
        });
      if (preset === 'Exploration Focused')
        Object.assign(adaptive, { exobiologySeconds: 420, interruption: 'notifications' });
      return { ...current, mode: 'automatic', adaptive };
    });
  return (
    <div className="tactical-combat-intel">
      <nav className="tactical-hud-tabs" aria-label="Adaptive HUD views">
        {views.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={view === item}
            onClick={() => setView(item)}
          >
            {item}
          </button>
        ))}
      </nav>
      {view === 'Status' && (
        <>
          <label className="tactical-hud-field">
            <span>Requested HUD mode</span>
            <select
              value={config.mode}
              onChange={(event) => {
                const mode = event.target.value;
                if (isOneOf(modes, mode)) update((current) => ({ ...current, mode }));
              }}
            >
              {modes.map((mode) => (
                <option key={mode} value={mode}>
                  {mode === 'automatic' || mode === 'disabled'
                    ? modeNames[mode]
                    : 'Lock ' + modeNames[mode]}
                </option>
              ))}
            </select>
          </label>
          {production?.adaptive ? (
            <ActivityReadout
              data={production.adaptive}
              visibility={status.visible ? 'Visible' : status.reason}
            />
          ) : (
            <p>Adaptive status appears when the desktop journal connection is available.</p>
          )}
          {desktop && config.mode !== 'disabled' && (
            <>
              <label className="tactical-hud-field">
                <span>Temporary layout</span>
                <select
                  value={tempMode}
                  onChange={(event) => {
                    if (isOneOf(adaptiveLayouts, event.target.value))
                      setTempMode(event.target.value);
                  }}
                >
                  {adaptiveLayouts.map((mode) => (
                    <option key={mode} value={mode}>
                      {modeNames[mode]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="tactical-hud-actions">
                <Button size="sm" disabled={saving} onClick={() => void temporary(tempMode)}>
                  Show for 60 seconds
                </Button>
                {production?.adaptive?.temporaryMode && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={saving}
                    onClick={() => void temporary(null)}
                  >
                    End temporary layout
                  </Button>
                )}
              </div>
            </>
          )}
          {message && <p role="alert">{message}</p>}
        </>
      )}
      {view === 'Detection' && (
        <>
          <label className="tactical-hud-field">
            <span>Adaptive preset</span>
            <select
              value={preset}
              onChange={(event) => {
                if (isOneOf(presets, event.target.value)) setPreset(event.target.value);
              }}
            >
              {presets.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <Button size="sm" variant="outline" onClick={applyPreset}>
            Apply preset
          </Button>
          <div className="tactical-combat-fields">
            <label className="tactical-hud-field">
              <span>Combat interruption</span>
              <select
                value={config.adaptive.interruption}
                onChange={(event) => {
                  const value = event.target.value;
                  if (isOneOf(keysOf(interruptionNames), value)) set('interruption', value);
                }}
              >
                {keysOf(interruptionNames).map((value) => (
                  <option key={value} value={value}>
                    {interruptionNames[value]}
                  </option>
                ))}
              </select>
            </label>
            {adaptiveToggles.map(([key, label]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={config.adaptive[key]}
                  onChange={(event) => set(key, event.target.checked)}
                />{' '}
                {label}
              </label>
            ))}
          </div>
          <details>
            <summary>Transition timing</summary>
            <div className="tactical-combat-fields">
              {timingFields.map(([key, label, min, max]) => (
                <label key={key} className="tactical-hud-field">
                  <span>{label} (seconds)</span>
                  <input
                    type="number"
                    min={min}
                    max={max}
                    value={config.adaptive[key]}
                    onChange={(event) => set(key, Number(event.target.value))}
                  />
                </label>
              ))}
            </div>
          </details>
        </>
      )}
      {view === 'Layouts' && (
        <>
          <label className="tactical-hud-field">
            <span>Fallback layout</span>
            <select
              value={config.adaptive.fallback}
              onChange={(event) => {
                const layout = event.target.value;
                if (layout === 'minimal' || layout === 'notifications') set('fallback', layout);
              }}
            >
              <option value="notifications">Notifications</option>
              <option value="minimal">Minimal</option>
            </select>
          </label>
          {adaptiveActivities
            .filter((activity) => activity !== 'unknown')
            .map((activity) => (
              <details key={activity}>
                <summary>{activityNames[activity]}</summary>
                <label className="tactical-hud-field">
                  <span>{activityNames[activity]} layout</span>
                  <select
                    value={config.adaptive.mappings[activity] ?? ''}
                    onChange={(event) => {
                      const mappings = { ...config.adaptive.mappings };
                      if (isOneOf(adaptiveLayouts, event.target.value))
                        mappings[activity] = event.target.value;
                      else delete mappings[activity];
                      set('mappings', mappings);
                    }}
                  >
                    <option value="">Default</option>
                    {adaptiveLayouts.map((mode) => (
                      <option key={mode} value={mode}>
                        {modeNames[mode]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="tactical-hud-field">
                  <span>{activityNames[activity]} layout profile</span>
                  <select
                    value={config.adaptive.layoutProfiles[activity] ?? ''}
                    onChange={(event) => {
                      const profiles = { ...config.adaptive.layoutProfiles };
                      if (Object.hasOwn(config.profiles, event.target.value))
                        profiles[activity] = event.target.value;
                      else delete profiles[activity];
                      set('layoutProfiles', profiles);
                    }}
                  >
                    <option value="">Current layout</option>
                    {Object.keys(config.profiles).map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
              </details>
            ))}
        </>
      )}
      {view === 'Replay' && <AdaptiveReplay config={config} />}
    </div>
  );
}
