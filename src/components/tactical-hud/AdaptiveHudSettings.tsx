import { useTranslation } from 'react-i18next';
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
import { activities, decide, demoGame, modes, type Config } from '../../lib/tactical-hud/model';
import { journalEventText, modeText, reasonText, tCopy } from '../../lib/tactical-hud/copy';
import { productionScene } from '../../lib/tactical-hud/live-scene';
import { applyProduction, useHud } from '../../lib/tactical-hud/store';
import { Button } from '../ui/button';
import { HudPreview } from './HudPreview';
import { displayLocale } from '../../lib/utils';

const presets = [
  'Intelligent Balanced',
  'Minimal',
  'Combat Focused',
  'Exploration Focused',
  'Manual Control',
] as const;
const presetKeys = {
  'Intelligent Balanced': 'intelligentBalanced',
  Minimal: 'minimal',
  'Combat Focused': 'combatFocused',
  'Exploration Focused': 'explorationFocused',
  'Manual Control': 'manualControl',
} as const satisfies Record<(typeof presets)[number], string>;
const views = ['Status', 'Detection', 'Layouts', 'Replay'] as const;
const viewKeys = {
  Status: 'status',
  Detection: 'detection',
  Layouts: 'layouts',
  Replay: 'replay',
} as const satisfies Record<(typeof views)[number], string>;
const scenarios = ['Adaptive mining', 'Adaptive exobiology'] as const;
/** An activity name (`activityNames`) in the display language. */
const activityText = (activity: keyof typeof activityNames) =>
  tCopy(`hudTerms.activity.${activity}`);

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
  const { t: l10n } = useTranslation('overlay');
  return (
    <>
      <Readings
        rows={[
          [
            l10n('activityReadout.label.vehicle'),
            tCopy(`hudTerms.vehicle.${data.context.vehicle}`),
          ],
          [
            l10n('activityReadout.label.movement'),
            tCopy(`hudTerms.movement.${data.context.movement}`),
          ],
          [l10n('activityReadout.label.detectedActivity'), activityText(data.activity)],
          [
            l10n('activityReadout.label.pendingActivity'),
            data.candidate ? activityText(data.candidate) : l10n('activityReadout.value.none'),
          ],
          [
            l10n('activityReadout.label.confidence'),
            tCopy(`hudTerms.confidence.${data.confidence}`),
          ],
          [l10n('activityReadout.label.requestedMode'), modeText(data.requested)],
          [
            l10n('activityReadout.label.effectiveLayout'),
            data.hybrid ? tCopy('hudTerms.interruption.hybrid') : modeText(data.layout),
          ],
          [
            l10n('activityReadout.label.playerSelection'),
            data.temporaryMode
              ? l10n('adaptiveHudSettings.message.temporary', {
                  value: modeText(data.temporaryMode),
                })
              : data.requested === 'automatic'
                ? modeText('automatic')
                : l10n('activityReadout.value.manualLock'),
          ],
          [
            l10n('activityReadout.label.previousActivity'),
            data.previousActivity
              ? activityText(data.previousActivity)
              : l10n('activityReadout.value.none'),
          ],
          [
            l10n('activityReadout.label.layoutProfile'),
            data.layoutProfile ?? l10n('adaptiveHudSettings.option.currentLayout'),
          ],
          [l10n('activityReadout.label.visibility'), visibility],
          [l10n('activityReadout.label.reason'), data.reason],
        ]}
      />
      {data.evidence.length > 0 && (
        <details>
          <summary>{l10n('activityReadout.text.activityEvidence')}</summary>
          <ul className="tactical-combat-entries">
            {data.evidence.map((entry) => (
              <li key={entry.source}>
                <strong>{entry.explanation}</strong>
                <small>
                  {entry.source.split(' / ').map(journalEventText).join(' / ')} ·{' '}
                  {new Date(entry.observedAt).toLocaleTimeString(displayLocale())}
                </small>
              </li>
            ))}
          </ul>
        </details>
      )}
      {data.history.length > 0 && (
        <details>
          <summary>{l10n('activityReadout.text.activityTransitionHistory')}</summary>
          <ul className="tactical-combat-entries">
            {data.history.map((entry) => (
              <li key={entry.at + ':' + entry.from + ':' + entry.to}>
                <strong>
                  {activityText(entry.from)} → {activityText(entry.to)}
                </strong>
                <small>
                  {entry.reason} · {new Date(entry.at).toLocaleTimeString(displayLocale())}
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
  const { t: l10n } = useTranslation(['overlay', 'common']);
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
      <h3>{l10n('adaptiveReplay.heading.adaptiveReplayDemo')}</h3>
      {!desktop && <p>{l10n('adaptiveReplay.text.runReplayFrameshift')}</p>}
      <label className="tactical-hud-field">
        <span>{l10n('adaptiveReplay.text.replayScenario')}</span>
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
                ? l10n('adaptiveReplay.option.miningAttackTravel')
                : l10n('adaptiveReplay.option.stationPlanetarySampling')}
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
          {running ? l10n('adaptiveReplay.action.pause') : l10n('adaptiveReplay.action.play')}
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
          {l10n('adaptiveReplay.action.step')}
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
          {l10n('common:actions.reset')}
        </Button>
      </div>
      <label>
        <input type="checkbox" checked={menu} onChange={(event) => setMenu(event.target.checked)} />{' '}
        {l10n('adaptiveReplay.text.simulateGalaxyMap')}
      </label>
      {query.isError && <p role="alert">{l10n('adaptiveReplay.text.adaptiveReplayCould')}</p>}
      {frame && adaptive && mode !== 'automatic' && (
        <>
          <p role="status">
            {l10n('adaptiveReplay.message.frame', {
              cursor: frame.cursor,
              total: frame.total,
              last: frame.last ? journalEventText(frame.last) : '',
            })}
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
  const { t: l10n } = useTranslation('overlay');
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
      setMessage(
        error instanceof Error
          ? error.message
          : l10n('adaptiveHudSettings.message.temporaryFailed'),
      );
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
      <nav
        className="tactical-hud-tabs"
        aria-label={l10n('adaptiveHudSettings.accessible.adaptiveHudViews')}
      >
        {views.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={view === item}
            onClick={() => setView(item)}
          >
            {l10n(`adaptiveHudSettings.view.${viewKeys[item]}`)}
          </button>
        ))}
      </nav>
      {view === 'Status' && (
        <>
          <label className="tactical-hud-field">
            <span>{l10n('adaptiveHudSettings.text.requestedHudMode')}</span>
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
                    ? modeText(mode)
                    : l10n('adaptiveHudSettings.message.lock', { value: modeText(mode) })}
                </option>
              ))}
            </select>
          </label>
          {production?.adaptive ? (
            <ActivityReadout
              data={production.adaptive}
              visibility={
                status.visible
                  ? l10n('tacticalHudSettings.value.visible')
                  : reasonText(status.reason)
              }
            />
          ) : (
            <p>{l10n('adaptiveHudSettings.text.adaptiveStatusAppears')}</p>
          )}
          {desktop && config.mode !== 'disabled' && (
            <>
              <label className="tactical-hud-field">
                <span>{l10n('adaptiveHudSettings.text.temporaryLayout')}</span>
                <select
                  value={tempMode}
                  onChange={(event) => {
                    if (isOneOf(adaptiveLayouts, event.target.value))
                      setTempMode(event.target.value);
                  }}
                >
                  {adaptiveLayouts.map((mode) => (
                    <option key={mode} value={mode}>
                      {modeText(mode)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="tactical-hud-actions">
                <Button size="sm" disabled={saving} onClick={() => void temporary(tempMode)}>
                  {l10n('adaptiveHudSettings.action.showForSeconds')}
                </Button>
                {production?.adaptive?.temporaryMode && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={saving}
                    onClick={() => void temporary(null)}
                  >
                    {l10n('adaptiveHudSettings.action.endTemporaryLayout')}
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
            <span>{l10n('adaptiveHudSettings.text.adaptivePreset')}</span>
            <select
              value={preset}
              onChange={(event) => {
                if (isOneOf(presets, event.target.value)) setPreset(event.target.value);
              }}
            >
              {presets.map((name) => (
                <option key={name} value={name}>
                  {l10n(`adaptiveHudSettings.preset.${presetKeys[name]}`)}
                </option>
              ))}
            </select>
          </label>
          <Button size="sm" variant="outline" onClick={applyPreset}>
            {l10n('adaptiveHudSettings.action.applyPreset')}
          </Button>
          <div className="tactical-combat-fields">
            <label className="tactical-hud-field">
              <span>{l10n('adaptiveHudSettings.text.combatInterruption')}</span>
              <select
                value={config.adaptive.interruption}
                onChange={(event) => {
                  const value = event.target.value;
                  if (isOneOf(keysOf(interruptionNames), value)) set('interruption', value);
                }}
              >
                {keysOf(interruptionNames).map((value) => (
                  <option key={value} value={value}>
                    {tCopy(`hudTerms.interruption.${value}`)}
                  </option>
                ))}
              </select>
            </label>
            {adaptiveToggles.map(([key]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={config.adaptive[key]}
                  onChange={(event) => set(key, event.target.checked)}
                />{' '}
                {l10n(`adaptiveHudSettings.toggle.${key}`)}
              </label>
            ))}
          </div>
          <details>
            <summary>{l10n('adaptiveHudSettings.text.transitionTiming')}</summary>
            <div className="tactical-combat-fields">
              {timingFields.map(([key, , min, max]) => (
                <label key={key} className="tactical-hud-field">
                  <span>
                    {l10n('adaptiveHudSettings.message.seconds', {
                      label: l10n(`adaptiveHudSettings.timing.${key}`),
                    })}
                  </span>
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
            <span>{l10n('adaptiveHudSettings.text.fallbackLayout')}</span>
            <select
              value={config.adaptive.fallback}
              onChange={(event) => {
                const layout = event.target.value;
                if (layout === 'minimal' || layout === 'notifications') set('fallback', layout);
              }}
            >
              <option value="notifications">
                {l10n('adaptiveHudSettings.option.notifications')}
              </option>
              <option value="minimal">{l10n('adaptiveHudSettings.option.minimal')}</option>
            </select>
          </label>
          {adaptiveActivities
            .filter((activity) => activity !== 'unknown')
            .map((activity) => (
              <details key={activity}>
                <summary>{activityText(activity)}</summary>
                <label className="tactical-hud-field">
                  <span>
                    {l10n('adaptiveHudSettings.message.layout', { value: activityText(activity) })}
                  </span>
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
                    <option value="">{l10n('adaptiveHudSettings.option.default')}</option>
                    {adaptiveLayouts.map((mode) => (
                      <option key={mode} value={mode}>
                        {modeText(mode)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="tactical-hud-field">
                  <span>
                    {l10n('adaptiveHudSettings.message.layoutProfile', {
                      value: activityText(activity),
                    })}
                  </span>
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
                    <option value="">{l10n('adaptiveHudSettings.option.currentLayout')}</option>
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
