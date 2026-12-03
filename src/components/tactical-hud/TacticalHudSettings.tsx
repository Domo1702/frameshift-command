import { isOneOf, keysOf } from '../../lib/closed-sets';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  hudCapabilities,
  hudExport,
  hudNotice,
  hudReplay,
  type ReplayFrame,
} from '../../lib/tactical-hud/client';
import { Crosshair, EyeOff, Play, RefreshCw, Square } from 'lucide-react';
import { desktop } from '../../lib/bridge';
import { download } from '../../lib/utils';
import {
  activities,
  anchors,
  contexts,
  decide,
  defaultLayout,
  defaults,
  hasPanelAngles,
  hotkeys,
  layoutPanels,
  menuNames,
  modeNames,
  modes,
  priorities,
  readConfig,
  tiltLimit,
  twistLimit,
  validProfileName,
  type Config,
  type Panel,
} from '../../lib/tactical-hud/model';
import {
  alerts,
  event,
  newSimulation,
  runScenario,
  type AlertId,
} from '../../lib/tactical-hud/simulation';
import { applyProduction, useHud } from '../../lib/tactical-hud/store';
import {
  applyPreset,
  categories,
  categoryKeys,
  presets,
  type Capability,
  type Category,
  type CategorySettings,
  type Notice,
  type NotificationSettings,
  type Production,
} from '../../lib/tactical-hud/production';
import { buildScene } from '../../lib/tactical-hud/skin';
import { Button } from '../ui/button';
import { HudPreview } from './HudPreview';
import { MiningIntelligence } from './MiningIntelligence';
import { ExobiologyIntelligence } from './ExobiologyIntelligence';
import { CombatIntelligence } from './CombatIntelligence';
import { AdaptiveHudSettings } from './AdaptiveHudSettings';
import { VrSettings } from './VrSettings';
import './tactical-hud.css';

const tabs = [
  'Overview',
  'Layout editor',
  'Notifications',
  'Visibility',
  'Diagnostics',
  'Mining Intelligence',
  'Exobiology Intelligence',
  'Combat Intelligence',
  'Adaptive HUD',
  'Virtual reality',
] as const;
const sizes = {
  '1920 × 1080': [1920, 1080],
  '2560 × 1440': [2560, 1440],
  '3840 × 2160': [3840, 2160],
  '3440 × 1440': [3440, 1440],
  '1280 × 1024': [1280, 1024],
} as const;
const panelLabels: Record<Panel, string> = {
  left: 'Left support panel',
  right: 'Right support panel',
  top: 'Top activity strip',
  bottom: 'Bottom information strip',
  'prospect-cue': 'Prospector advisory',
};
const optionNames = {
  galaxy: 'Hide in galaxy map',
  system: 'Hide in system map',
  services: 'Hide in station services',
  panels: 'Hide in cockpit side and role panels',
  communications: 'Hide in communications',
  scanners: 'Hide in FSS and DSS',
  other: 'Hide in Orrery and Codex',
  inactive: 'Hide when game loses focus',
  hyperspace: 'Hide during hyperspace charging',
  surface: 'Allow eligible exterior on-foot views',
  srv: 'Allow eligible SRV views',
};
const fixtureActions = {
  prospect: 'Prospect asteroid',
  cargo: 'Update cargo',
  limpet: 'Consume limpet',
  refine: 'Refine ore',
  sample: 'Log sample',
  navigate: 'Update surface position',
  target: 'Select target',
  scan: 'Update target scan',
  bounty: 'Award bounty',
  shields: 'Toggle shields',
} as const;
function Toggle({
  label,
  checked,
  change,
}: {
  label: string;
  checked: boolean;
  change: (checked: boolean) => void;
}) {
  return (
    <label className="tactical-hud-toggle">
      <input type="checkbox" checked={checked} onChange={(e) => change(e.target.checked)} />{' '}
      <span>{label}</span>
    </label>
  );
}
function Range({
  label,
  value,
  min,
  max,
  step,
  suffix,
  change,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  change: (value: number) => void;
}) {
  return (
    <label className="tactical-hud-range">
      <span>
        {label}{' '}
        <b>
          {value}
          {suffix}
        </b>
      </span>
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => change(e.target.valueAsNumber)}
      />
    </label>
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="tactical-hud-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function Readout({ values }: { values: ReadonlyArray<readonly [string, ReactNode]> }) {
  return (
    <dl className="tactical-hud-readout">
      {values.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
// WHY: default export because it is loaded with React.lazy, which needs one.
export default function TacticalHudSettings() {
  const {
    config,
    ready,
    simulation,
    previewMode,
    now,
    emergency,
    status,
    error,
    busy,
    production,
    update,
    setPreview,
    simulate,
    scenario,
    action,
  } = useHud();
  const [tab, setTab] = useState<(typeof tabs)[number]>('Overview');
  const openMiningLayout = useCallback(() => {
    setPreview('mining');
    setTab('Layout editor');
  }, [setPreview]);
  const openExobiologyLayout = useCallback(() => {
    setPreview('exobiology');
    setTab('Layout editor');
  }, [setPreview]);
  const openCombatLayout = useCallback(() => {
    setPreview('combat');
    setTab('Layout editor');
  }, [setPreview]);
  const [resolution, setResolution] = useState<keyof typeof sizes>('1920 × 1080');
  const [selectedPanel, setPanel] = useState<Panel>('left');
  const [alert, setAlert] = useState<AlertId>('material');
  const [profileName, setProfileName] = useState('');
  const [profile, setProfile] = useState('');
  const fullscreen = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [importMessage, setImportMessage] = useState('');
  const [capabilities, setCapabilities] = useState<Capability[]>([]);
  const [diagnosticsMessage, setDiagnosticsMessage] = useState('');
  const [diagnostics, setDiagnostics] = useState<{ data: unknown } | null>(null);
  const name = profileName.trim();
  const saveProfile =
    validProfileName(name) &&
    (Object.hasOwn(config.profiles, name) || Object.keys(config.profiles).length < 6);
  async function importSettings(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > 32768) throw Error();
      const value: unknown = JSON.parse(await file.text());
      if (!value || typeof value !== 'object' || !('version' in value) || value.version !== 1)
        throw Error();
      update((current) => ({ ...readConfig(value), enabled: current.enabled }));
      setImportMessage('HUD settings imported.');
    } catch {
      setImportMessage('Choose a supported Tactical HUD version 1 JSON file under 32 KiB.');
    }
  }
  const decision = decide(config, simulation.game, emergency, true);
  const scene = useMemo(
    () => buildScene(previewMode, config, simulation, now, true),
    [previewMode, config, simulation, now],
  );
  const panels = layoutPanels(previewMode);
  const panel = panels.includes(selectedPanel) ? selectedPanel : 'left';
  // Every panel of the mode has a position; `left` stands in should that ever change.
  const position = config.layouts[previewMode][panel] ?? config.layouts[previewMode].left;
  const set = <K extends keyof Config>(key: K, value: Config[K]) =>
    update((current) => ({ ...current, [key]: value }));
  function changePanel(key: Panel, next: Partial<typeof position>) {
    update((current) => {
      const mode = current.layouts[previewMode];
      const slot = mode[key];
      if (!slot) return current;
      return {
        ...current,
        layouts: { ...current.layouts, [previewMode]: { ...mode, [key]: { ...slot, ...next } } },
      };
    });
  }
  function trigger(type: Parameters<typeof event>[1], value?: unknown) {
    simulate(event(simulation, type, Date.now(), value));
  }
  async function reviewDiagnostics() {
    setDiagnosticsMessage('');
    try {
      setDiagnostics({ data: await hudExport() });
    } catch {
      setDiagnosticsMessage('Could not prepare Tactical HUD diagnostics.');
    }
  }
  return (
    <section className="tactical-hud">
      <header className="tactical-hud-header">
        <div className="tactical-hud-heading">
          <Crosshair size={23} aria-hidden="true" />
          <div>
            <h2>Tactical HUD</h2>
            <p>Experimental · Internal preview</p>
          </div>
        </div>
        <Toggle
          label="Enable Tactical HUD"
          checked={config.enabled}
          change={(enabled) => set('enabled', enabled)}
        />
      </header>
      <nav className="tactical-hud-tabs" aria-label="Tactical HUD settings">
        {tabs.map((item) => (
          <button type="button" key={item} aria-pressed={item === tab} onClick={() => setTab(item)}>
            {item}
          </button>
        ))}
      </nav>
      {(error || status.error) && (
        <p className="tactical-hud-error" role="alert">
          {error ?? status.error}
        </p>
      )}
      <div
        className="tactical-hud-workbench"
        data-spatial={tab === 'Virtual reality' ? '' : undefined}
        data-exobiology={
          ['Exobiology Intelligence', 'Combat Intelligence', 'Adaptive HUD'].includes(tab)
            ? ''
            : undefined
        }
      >
        <section className="tactical-hud-preview" aria-labelledby="tactical-hud-preview-heading">
          <div className="tactical-hud-preview-bar">
            <h3 id="tactical-hud-preview-heading">Cockpit preview</h3>
            <label className="tactical-hud-resolution">
              <span className="sr-only">Preview resolution</span>
              <select
                value={resolution}
                onChange={(e) => {
                  if (isOneOf(keysOf(sizes), e.target.value)) setResolution(e.target.value);
                }}
              >
                {keysOf(sizes).map((size) => (
                  <option key={size}>{size}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="tactical-hud-mode-row" role="group" aria-label="Preview activity">
            {activities.map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={mode === previewMode}
                onClick={() => setPreview(mode)}
              >
                {modeNames[mode]}
              </button>
            ))}
          </div>
          <HudPreview
            mode={previewMode}
            size={sizes[resolution]}
            cards={scene}
            decision={decision}
            move={(id, x, y) => {
              setPanel(id);
              changePanel(id, { x, y });
            }}
          />
          <div className="tactical-hud-preview-tools">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                fullscreen.current?.showModal();
                setExpanded(true);
              }}
            >
              Expand preview
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => scenario((s, c, at) => runScenario(s, previewMode, at, c))}
            >
              <Play size={14} /> Run scenario
            </Button>
            <Field label="Simulated game menu">
              <select
                value={simulation.game.guiFocus ?? 99}
                onChange={(e) => trigger('menu', Number(e.target.value))}
              >
                {menuNames.map((name, index) => (
                  <option value={index} key={name}>
                    {index === 0 ? 'Gameplay' : name}
                  </option>
                ))}
                <option value={99}>Unknown interface</option>
              </select>
            </Field>
          </div>
          <dialog
            ref={fullscreen}
            className="tactical-hud-enlarged"
            aria-label="Expanded cockpit preview"
            onClose={() => setExpanded(false)}
          >
            <button
              type="button"
              className="tactical-hud-close-preview"
              onClick={() => fullscreen.current?.close()}
            >
              Close preview
            </button>
            {expanded && (
              <HudPreview
                mode={previewMode}
                size={sizes[resolution]}
                cards={scene}
                decision={decision}
                move={(id, x, y) => {
                  setPanel(id);
                  changePanel(id, { x, y });
                }}
              />
            )}
          </dialog>
        </section>
        <section className="tactical-hud-inspector" aria-label={tab}>
          {tab === 'Overview' && (
            <>
              <details className="tactical-hud-setup">
                <summary>Set up the Tactical HUD</summary>
                <ol>
                  <li>Connect your game journal under Settings → Journal Connection.</li>
                  <li>
                    Use borderless or windowed mode for desktop. Open Virtual reality to choose
                    SteamVR or Automatic.
                  </li>
                  <li>
                    Enable the HUD and select Launch prototype test mode. Adjust placement in Layout
                    editor, activity selection in Adaptive HUD, and alerts in Notifications.
                  </li>
                  <li>
                    Check the emergency shortcut under Visibility, then select Start for live data.
                  </li>
                </ol>
                <p className="tactical-hud-note">
                  Voice integration is optional under Settings → Integrations. Open Diagnostics to
                  check a connection or renderer problem.
                </p>
              </details>
              <h3>Runtime</h3>
              <Field label="Requested overlay mode">
                <select
                  value={config.mode}
                  onChange={(e) => {
                    if (isOneOf(modes, e.target.value)) set('mode', e.target.value);
                  }}
                >
                  {modes.map((mode) => (
                    <option key={mode} value={mode}>
                      {modeNames[mode]}
                    </option>
                  ))}
                </select>
              </Field>
              <Readout
                values={[
                  ['Process', status.process],
                  ['Renderer', status.backend],
                  ['IPC', status.connection],
                  ['Game window', status.gameDetected ? 'Detected' : 'Waiting'],
                  [
                    'Effective mode',
                    status.test
                      ? modeNames[previewMode] + ' (desktop test)'
                      : modeNames[production?.adaptive?.layout ?? config.mode],
                  ],
                  ['Provider', status.test ? 'Demonstration' : 'Production journal'],
                  ['Production telemetry', production?.lifecycle ?? 'Disconnected'],
                  ['Visibility', status.reason],
                ]}
              />
              <Field label="Desktop test monitor">
                <input
                  type="number"
                  min="-1"
                  max="31"
                  value={config.monitor}
                  onChange={(e) => set('monitor', e.target.valueAsNumber)}
                />
              </Field>
              <small className="tactical-hud-note">
                Use −1 for the primary screen. Game mode follows the Elite Dangerous window.
              </small>
              <div className="tactical-hud-actions">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!desktop || !ready || busy || !config.enabled}
                  onClick={() => void action('start')}
                >
                  <Play size={14} /> Start
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!desktop || busy || !config.enabled}
                  onClick={() => void action('stop')}
                >
                  <Square size={14} /> Stop
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!desktop || busy || !config.enabled}
                  onClick={() => void action('restart')}
                >
                  <RefreshCw size={14} /> Restart
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!desktop || !ready || busy || !config.enabled}
                  onClick={() => void action('test')}
                >
                  Launch prototype test mode
                </Button>
              </div>
              <p className="tactical-hud-note">
                {desktop
                  ? 'Start uses the connected Elite Dangerous journal. Prototype test mode uses demonstration data.'
                  : 'The interactive preview is available here. Launch the FrameShift desktop app to start the native renderer.'}
              </p>
            </>
          )}
          {tab === 'Layout editor' && (
            <>
              <h3>{modeNames[previewMode]} layout</h3>
              <Field label="Panel to edit">
                <select
                  value={panel}
                  onChange={(e) => {
                    if (isOneOf(panels, e.target.value)) setPanel(e.target.value);
                  }}
                >
                  {panels.map((key) => (
                    <option key={key} value={key}>
                      {panelLabels[key]}
                    </option>
                  ))}
                </select>
              </Field>
              <Toggle
                label={'Show ' + panelLabels[panel].toLowerCase()}
                checked={position.enabled}
                change={(enabled) => changePanel(panel, { enabled })}
              />
              <Range
                label="Panel scale"
                value={Math.round(position.scale * 100)}
                min={65}
                max={130}
                step={1}
                suffix="%"
                change={(v) => changePanel(panel, { scale: v / 100 })}
              />
              <Range
                label="Panel opacity"
                value={Math.round(position.opacity * 100)}
                min={20}
                max={100}
                step={1}
                suffix="%"
                change={(v) => changePanel(panel, { opacity: v / 100 })}
              />
              {hasPanelAngles(panel) && (
                <>
                  <Range
                    label="Twist (Y axis)"
                    value={position.twist}
                    min={-twistLimit}
                    max={twistLimit}
                    step={0.1}
                    suffix="°"
                    change={(twist) => changePanel(panel, { twist })}
                  />
                  <Range
                    label="Tilt"
                    value={position.tilt}
                    min={-tiltLimit}
                    max={tiltLimit}
                    step={0.1}
                    suffix="°"
                    change={(tilt) => changePanel(panel, { tilt })}
                  />
                </>
              )}
              <div className="tactical-hud-inline">
                <Field label="Horizontal %">
                  <input
                    aria-label="Horizontal position"
                    type="number"
                    min="0"
                    max="100"
                    step=".5"
                    value={Math.round(position.x * 1000) / 10}
                    onChange={(e) => changePanel(panel, { x: e.target.valueAsNumber / 100 })}
                  />
                </Field>
                <Field label="Vertical %">
                  <input
                    aria-label="Vertical position"
                    type="number"
                    min="0"
                    max="100"
                    step=".5"
                    value={Math.round(position.y * 1000) / 10}
                    onChange={(e) => changePanel(panel, { y: e.target.valueAsNumber / 100 })}
                  />
                </Field>
              </div>
              <small className="tactical-hud-note">
                Drag a panel or use its arrow keys. Positions snap within cockpit-safe bounds.
              </small>
              <h3>Theme</h3>
              <Field label="HUD accent">
                <input
                  type="color"
                  value={config.accent}
                  onChange={(e) => set('accent', e.target.value)}
                />
              </Field>
              <Range
                label="HUD opacity"
                value={Math.round(config.opacity * 100)}
                min={20}
                max={100}
                step={1}
                suffix="%"
                change={(v) => set('opacity', v / 100)}
              />
              <Range
                label="Background opacity"
                value={Math.round(config.background * 100)}
                min={0}
                max={100}
                step={1}
                suffix="%"
                change={(v) => set('background', v / 100)}
              />
              <Range
                label="Font size at 1080p"
                value={config.fontSize}
                min={10}
                max={23}
                step={1}
                suffix=" px"
                change={(v) => set('fontSize', v)}
              />
              <Range
                label="Border thickness"
                value={config.border}
                min={0.5}
                max={3}
                step={0.1}
                suffix=" px"
                change={(v) => set('border', v)}
              />
              <Range
                label="Glow intensity"
                value={Math.round(config.glow * 100)}
                min={0}
                max={100}
                step={1}
                suffix="%"
                change={(v) => set('glow', v / 100)}
              />
              {previewMode === 'mining' && (
                <Range
                  label="Preview platinum threshold"
                  value={config.mineThreshold}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  change={(v) => set('mineThreshold', v)}
                />
              )}
              <h3>Notifications</h3>
              <Field label="Notification position">
                <select
                  value={config.notificationAnchor}
                  onChange={(e) => {
                    if (isOneOf(anchors, e.target.value)) set('notificationAnchor', e.target.value);
                  }}
                >
                  {anchors.map((value) => (
                    <option key={value} value={value}>
                      {value.replace('-', ' ')}
                    </option>
                  ))}
                </select>
              </Field>
              <Range
                label="Notification duration"
                value={config.notificationSeconds}
                min={1}
                max={15}
                step={1}
                suffix=" s"
                change={(v) => set('notificationSeconds', v)}
              />
              <Range
                label="Maximum simultaneous"
                value={config.notificationLimit}
                min={1}
                max={3}
                step={1}
                change={(v) => set('notificationLimit', v)}
              />
              <div className="tactical-hud-checks">
                {priorities.map((priority) => (
                  <Toggle
                    key={priority}
                    label={priority}
                    checked={config.priorities[priority]}
                    change={(enabled) =>
                      update((c) => ({
                        ...c,
                        priorities: { ...c.priorities, [priority]: enabled },
                      }))
                    }
                  />
                ))}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  update((c) => ({
                    ...c,
                    layouts: { ...c.layouts, [previewMode]: defaultLayout(previewMode) },
                  }))
                }
              >
                Restore this layout
              </Button>
              <h3>Layout profiles</h3>
              <Field label="Profile name">
                <input
                  value={profileName}
                  maxLength={24}
                  placeholder="e.g. Ultrawide"
                  onChange={(e) => setProfileName(e.target.value)}
                />
              </Field>
              <Button
                variant="outline"
                size="sm"
                disabled={!saveProfile}
                onClick={() => {
                  update((c) => ({ ...c, profiles: { ...c.profiles, [name]: c.layouts } }));
                  setProfile(name);
                }}
              >
                Save current layouts
              </Button>
              {Object.keys(config.profiles).length > 0 && (
                <>
                  <Field label="Saved profile">
                    <select value={profile} onChange={(e) => setProfile(e.target.value)}>
                      <option value="">Choose a profile</option>
                      {Object.keys(config.profiles).map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </Field>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!Object.hasOwn(config.profiles, profile)}
                    onClick={() =>
                      update((c) => ({ ...c, layouts: c.profiles[profile] ?? c.layouts }))
                    }
                  >
                    Load layouts
                  </Button>
                </>
              )}
              <Field label="Import HUD settings">
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => {
                    void importSettings(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </Field>
              {importMessage && <small role="status">{importMessage}</small>}
            </>
          )}
          {tab === 'Notifications' && (
            <NotificationControls
              config={config}
              production={production}
              setAnchor={(anchor) => set('notificationAnchor', anchor)}
              change={(apply) => update((c) => ({ ...c, notifications: apply(c.notifications) }))}
            />
          )}
          {tab === 'Visibility' && (
            <>
              <h3>Automatic suppression</h3>
              {contexts.map((context) => (
                <Toggle
                  key={context}
                  label={optionNames[context]}
                  checked={config.visibility[context]}
                  change={(value) =>
                    update((c) => ({ ...c, visibility: { ...c.visibility, [context]: value } }))
                  }
                />
              ))}
              <p className="tactical-hud-note">
                Minimised windows and unknown game states always hide. Escape menus and external
                cameras may have no distinct game signal.
              </p>
              <Field label="Emergency hide shortcut">
                <select value={config.hotkey} onChange={(e) => set('hotkey', e.target.value)}>
                  {hotkeys.map((binding) => (
                    <option key={binding} value={binding}>
                      {binding || 'Unassigned'}
                    </option>
                  ))}
                </select>
              </Field>
              {config.hotkey && status.connection === 'Connected' && !status.hotkeyReady && (
                <small role="status">Shortcut unavailable or already registered.</small>
              )}
              <div className="tactical-hud-actions">
                <Button variant="outline" size="sm" onClick={() => void action('hide')}>
                  <EyeOff size={14} /> Emergency hide
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!emergency}
                  onClick={() => void action('resume')}
                >
                  Resume when eligible
                </Button>
              </div>
            </>
          )}
          {tab === 'Mining Intelligence' && <MiningIntelligence openLayout={openMiningLayout} />}
          {tab === 'Exobiology Intelligence' && (
            <ExobiologyIntelligence openLayout={openExobiologyLayout} />
          )}
          {tab === 'Combat Intelligence' && <CombatIntelligence openLayout={openCombatLayout} />}
          {tab === 'Adaptive HUD' && <AdaptiveHudSettings />}
          {tab === 'Virtual reality' && <VrSettings />}
          {tab === 'Diagnostics' && (
            <>
              <details className="tactical-hud-setup">
                <summary>Compatibility and troubleshooting</summary>
                <ul>
                  <li>
                    For a missing or inactive game window, try borderless mode and focus Elite
                    Dangerous.
                  </li>
                  <li>
                    For disconnected telemetry, check the selected journal folder and the in-game
                    session.
                  </li>
                  <li>
                    On Linux, use X11 or an XWayland session with matching game-window detection.
                  </li>
                  <li>
                    For SteamVR status, open Virtual reality. For voice registration, open Settings
                    → Integrations → Elite Intel.
                  </li>
                  <li>If emergency hide is active, use Visibility → Resume when eligible.</li>
                </ul>
              </details>
              <h3>Production telemetry</h3>
              {production && (
                <Readout
                  values={[
                    ['Source lifecycle', production.lifecycle],
                    ['Journal directory', production.diagnostics.directory || '—'],
                    ['Journal file', production.diagnostics.journalFile || '—'],
                    ['Checkpoint', production.diagnostics.checkpoint + ' bytes'],
                    ['Latest event', production.diagnostics.lastEvent || '—'],
                    [
                      'Latest status',
                      production.diagnostics.statusAt
                        ? new Date(production.diagnostics.statusAt).toLocaleTimeString()
                        : '—',
                    ],
                    ['Events processed', production.diagnostics.processed],
                    ['Historical events', production.diagnostics.replayed],
                    [
                      'Ignored or invalid',
                      production.diagnostics.ignored + production.diagnostics.invalid,
                    ],
                    ['Duplicate or out of order', production.diagnostics.outOfOrder],
                    [
                      'Parse and access errors',
                      production.diagnostics.parseErrors + production.diagnostics.fileErrors,
                    ],
                    ['Rules evaluated', production.notifications.evaluated],
                    ['Notifications', production.notifications.generated],
                    [
                      'Aggregated or deduplicated',
                      production.notifications.aggregated + production.notifications.deduplicated,
                    ],
                    [
                      'Suppressed or expired',
                      production.notifications.suppressed + production.notifications.expired,
                    ],
                    [
                      'Active notifications',
                      production.active.filter((item) => item.expiresAt > now).length,
                    ],
                    ['State revision', production.revision],
                    [
                      'Latest processing time',
                      production.diagnostics.processingMs.toFixed(2) + ' ms',
                    ],
                  ]}
                />
              )}
              <div className="tactical-hud-actions">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!desktop}
                  onClick={() => {
                    if (diagnostics) setDiagnostics(null);
                    else void reviewDiagnostics();
                  }}
                >
                  {diagnostics ? 'Close support report' : 'Review support report'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!desktop}
                  onClick={() => {
                    if (capabilities.length) {
                      setCapabilities([]);
                      return;
                    }
                    void hudCapabilities().then(setCapabilities, () =>
                      setDiagnosticsMessage('Could not load telemetry capabilities.'),
                    );
                  }}
                >
                  {capabilities.length ? 'Hide capabilities' : 'Show capabilities'}
                </Button>
              </div>
              {diagnostics && (
                <div className="tactical-hud-support">
                  <label htmlFor="tactical-hud-support-json">Redacted diagnostic JSON</label>
                  <textarea
                    id="tactical-hud-support-json"
                    rows={9}
                    readOnly
                    value={JSON.stringify(diagnostics.data, null, 2)}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => download('tactical-hud-diagnostics.json', diagnostics.data)}
                  >
                    Download support report
                  </Button>
                </div>
              )}
              {diagnosticsMessage && (
                <p className="tactical-hud-error" role="alert">
                  {diagnosticsMessage}
                </p>
              )}
              {!!capabilities.length && (
                <ul className="tactical-hud-history">
                  {capabilities.map((item) => (
                    <li key={item.field}>
                      {item.field}{' '}
                      <span>
                        {item.classification} · {item.source} · {item.freshness}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {desktop && <JournalReplay />}
              <h3>Renderer diagnostics</h3>
              <Readout
                values={[
                  ['Process', status.process],
                  ['Backend', status.backend],
                  ['IPC', status.connection],
                  ['Last IPC result', status.ack],
                  [
                    'Acknowledgement',
                    status.ackMs === null ? '—' : status.ackMs.toFixed(1) + ' ms',
                  ],
                  [
                    'Game',
                    !status.gameDetected
                      ? 'Unavailable'
                      : status.minimized
                        ? 'Minimised'
                        : status.focused
                          ? 'Focused'
                          : 'Inactive',
                  ],
                  ['Live GuiFocus', status.guiFocus ?? 'Unknown'],
                  ['Live telemetry', status.telemetryStatus],
                  ['Decision', status.visible ? 'Visible' : 'Hidden'],
                  ['Reason', status.reason],
                  ['Last frame', status.frameMs.toFixed(2) + ' ms'],
                  ['Recent presents', status.fps + ' FPS'],
                  ['Working set', status.memoryMib + ' MiB'],
                  ['Preview GuiFocus', simulation.game.guiFocus ?? 'Unknown'],
                  ['Last demo event', simulation.last],
                ]}
              />
              <h3>Simulation controls</h3>
              <div className="tactical-hud-actions">
                {keysOf(fixtureActions).map((key) => (
                  <Button key={key} size="sm" variant="outline" onClick={() => trigger(key)}>
                    {fixtureActions[key]}
                  </Button>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => trigger(simulation.game.running ? 'disconnect' : 'connect')}
                >
                  {simulation.game.running ? 'Disconnect game' : 'Reconnect game'}
                </Button>
                <Button size="sm" variant="outline" onClick={() => trigger('missing')}>
                  Missing telemetry
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => trigger('visibility', 'focused')}
                >
                  Toggle game focus
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => trigger('visibility', 'minimized')}
                >
                  Toggle minimised
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => trigger('visibility', 'hyperspace')}
                >
                  Toggle hyperspace
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    simulate({ ...event(simulation, 'menu', Date.now()), value: 'invalid' })
                  }
                >
                  Malformed event
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    simulate({
                      ...event(simulation, 'alert', Date.now() - 10000, 'material'),
                      seq: simulation.seq,
                    })
                  }
                >
                  Delayed / duplicate event
                </Button>
                <Button size="sm" variant="outline" onClick={() => scenario(newSimulation)}>
                  Reset simulation
                </Button>
              </div>
              <Field label="Simulated notification">
                <select
                  value={alert}
                  onChange={(e) => {
                    if (isOneOf(keysOf(alerts), e.target.value)) setAlert(e.target.value);
                  }}
                >
                  {keysOf(alerts).map((id) => (
                    <option value={id} key={id}>
                      {alerts[id][1]}
                    </option>
                  ))}
                </select>
              </Field>
              <Button size="sm" variant="outline" onClick={() => trigger('alert', alert)}>
                Send notification
              </Button>
              <h3>Notification history</h3>
              {simulation.history.length > 0 ? (
                <ol className="tactical-hud-history">
                  {simulation.history.map((item) => (
                    <li key={item.id + item.at}>
                      {alerts[item.id][1]} <span>{item.detail}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="tactical-hud-note">No demo notifications received.</p>
              )}
            </>
          )}
        </section>
      </div>
      <footer className="tactical-hud-footer">
        <span>Demo telemetry stays separate from the live journal.</span>
        <Button variant="outline" size="sm" disabled={!ready} onClick={() => update(defaults)}>
          Restore HUD defaults
        </Button>
      </footer>
    </section>
  );
}

function NotificationControls({
  config,
  change,
  setAnchor,
  production,
}: {
  config: Config;
  change: (update: (current: NotificationSettings) => NotificationSettings) => void;
  setAnchor: (value: Config['notificationAnchor']) => void;
  production: Production | null;
}) {
  const [category, choose] = useState<Category>('safety');
  const [search, setSearch] = useState('');
  const [historyCategory, setHistoryCategory] = useState('');
  const [historyPriority, setHistoryPriority] = useState('');
  const [historySession, setHistorySession] = useState('');
  const [message, setMessage] = useState('');
  const settings = config.notifications;
  const rule = settings.categories[category];
  const patch = (next: Partial<NotificationSettings>) =>
    change((current) => ({ ...current, ...next }));
  function editRule(next: Partial<CategorySettings>) {
    change((current) => {
      const categories = {
        ...current.categories,
        [category]: { ...current.categories[category], ...next },
      };
      return { ...current, categories, customCategories: categories, preset: 'Custom' };
    });
  }
  const history = production?.history ?? [];
  const sessions = Array.from(new Set(history.map((item) => item.session)));
  const query = search.trim().toLocaleLowerCase();
  const matches = history.filter(
    (item) =>
      (!historyCategory || item.category === historyCategory) &&
      (!historyPriority || item.priority === historyPriority) &&
      (!historySession || item.session === historySession) &&
      (!query ||
        [item.title, visibleMessage(item), item.system, item.body]
          .filter(Boolean)
          .join(' ')
          .toLocaleLowerCase()
          .includes(query)),
  );
  function visibleMessage(item: Notice) {
    return settings.streamer && ['communications', 'wing'].includes(item.category)
      ? 'Details hidden'
      : item.message;
  }
  async function noticeAction(action: string, id = '') {
    try {
      applyProduction(await hudNotice(action, id));
      setMessage('');
    } catch {
      setMessage('Could not update notification history.');
    }
  }
  return (
    <>
      <h3>Live notifications</h3>
      <Field label="Notification preset">
        <select
          value={settings.preset}
          onChange={(e) => {
            const preset = e.target.value;
            if (isOneOf(presets, preset)) change((current) => applyPreset(current, preset));
          }}
        >
          {presets.map((preset) => (
            <option key={preset}>{preset}</option>
          ))}
        </select>
      </Field>
      <Toggle
        label="Show live notifications"
        checked={settings.visual}
        change={(visual) => patch({ visual })}
      />
      <Toggle
        label="Speak eligible notifications"
        checked={settings.voice}
        change={(voice) => patch({ voice })}
      />
      {settings.voice && (
        <small className="tactical-hud-note">
          Enable Other in Voice Announcements and choose a supported local voice.
        </small>
      )}
      <Toggle
        label="Compact notifications"
        checked={settings.compact}
        change={(compact) => patch({ compact })}
      />
      <Toggle
        label="Summarize missed warnings"
        checked={settings.missedSummary}
        change={(missedSummary) => patch({ missedSummary })}
      />
      <Toggle
        label="Streamer privacy"
        checked={settings.streamer}
        change={(streamer) => patch({ streamer })}
      />
      <Field label="Live notification position">
        <select
          value={config.notificationAnchor}
          onChange={(e) => {
            if (isOneOf(anchors, e.target.value)) setAnchor(e.target.value);
          }}
        >
          {anchors.map((anchor) => (
            <option key={anchor} value={anchor}>
              {anchor.replace('-', ' ')}
            </option>
          ))}
        </select>
      </Field>
      <Range
        label="Notification scale"
        value={Math.round(settings.scale * 100)}
        min={65}
        max={120}
        step={1}
        suffix="%"
        change={(v) => patch({ scale: v / 100 })}
      />
      <Range
        label="Notification opacity"
        value={Math.round(settings.opacity * 100)}
        min={20}
        max={100}
        step={1}
        suffix="%"
        change={(v) => patch({ opacity: v / 100 })}
      />
      <Range
        label="Maximum live notifications"
        value={settings.maxVisible}
        min={1}
        max={3}
        step={1}
        change={(maxVisible) => patch({ maxVisible })}
      />
      <h3>Display durations</h3>
      {priorities.map((priority) => (
        <Range
          key={priority}
          label={priority + ' duration'}
          min={1}
          max={15}
          step={1}
          suffix=" s"
          value={settings.durations[priority]}
          change={(v) =>
            change((current) => ({
              ...current,
              durations: { ...current.durations, [priority]: v },
            }))
          }
        />
      ))}
      <h3>Category rules</h3>
      <Field label="Notification category">
        <select
          value={category}
          onChange={(e) => {
            if (isOneOf(categoryKeys, e.target.value)) choose(e.target.value);
          }}
        >
          {categoryKeys.map((key) => (
            <option key={key} value={key}>
              {categories[key]}
            </option>
          ))}
        </select>
      </Field>
      <Toggle
        label="Category enabled"
        checked={rule.enabled}
        change={(enabled) => editRule({ enabled })}
      />
      <Toggle
        label="Show category in overlay"
        checked={rule.visual}
        change={(visual) => editRule({ visual })}
      />
      {[
        'safety',
        'combat',
        'missions',
        'navigation',
        'materials',
        'mining',
        'exobiology',
        'system',
      ].includes(category) && (
        <Toggle
          label="Speak this category"
          checked={rule.voice}
          change={(voice) => editRule({ voice })}
        />
      )}
      <Field label="Minimum priority">
        <select
          value={rule.minimum}
          onChange={(e) => {
            if (isOneOf(priorities, e.target.value)) editRule({ minimum: e.target.value });
          }}
        >
          {priorities.map((priority) => (
            <option key={priority}>{priority}</option>
          ))}
        </select>
      </Field>
      <Range
        label="Category cooldown"
        value={rule.cooldownSeconds}
        min={0}
        max={60}
        step={1}
        suffix=" s"
        change={(cooldownSeconds) => editRule({ cooldownSeconds })}
      />
      <Field label="Category duration">
        <select
          value={rule.durationSeconds ?? ''}
          onChange={(e) =>
            editRule({ durationSeconds: e.target.value ? Number(e.target.value) : null })
          }
        >
          <option value="">Use priority duration</option>
          {Array.from({ length: 15 }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1} seconds
            </option>
          ))}
        </select>
      </Field>
      <h3>Live notification history</h3>
      <Toggle
        label="Keep notification history"
        checked={settings.history}
        change={(history) => patch({ history })}
      />
      <Toggle
        label="Keep history across restarts"
        checked={settings.persist}
        change={(persist) => patch({ persist })}
      />
      <Range
        label="History retention"
        value={settings.days}
        min={1}
        max={30}
        step={1}
        suffix=" days"
        change={(days) => patch({ days })}
      />
      <Field label="Search notification history">
        <input
          type="search"
          value={search}
          maxLength={100}
          onChange={(e) => setSearch(e.target.value)}
        />
      </Field>
      <div className="tactical-hud-inline">
        <Field label="History category">
          <select value={historyCategory} onChange={(e) => setHistoryCategory(e.target.value)}>
            <option value="">All categories</option>
            {categoryKeys.map((key) => (
              <option key={key} value={key}>
                {categories[key]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="History priority">
          <select value={historyPriority} onChange={(e) => setHistoryPriority(e.target.value)}>
            <option value="">All priorities</option>
            {priorities.map((key) => (
              <option key={key}>{key}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="History session">
        <select value={historySession} onChange={(e) => setHistorySession(e.target.value)}>
          <option value="">All sessions</option>
          {sessions.map((session, index) => (
            <option key={session} value={session}>
              {session === production?.session
                ? 'Current session'
                : 'Previous session ' + (index + 1)}
            </option>
          ))}
        </select>
      </Field>
      <div className="tactical-hud-actions">
        <Button
          size="sm"
          variant="outline"
          disabled={!production?.active.length}
          onClick={() => void noticeAction('clear-active')}
        >
          Clear visible
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!history.length}
          onClick={() => void noticeAction('clear-history')}
        >
          Clear history
        </Button>
      </div>
      {message && (
        <p className="tactical-hud-error" role="alert">
          {message}
        </p>
      )}
      {matches.length ? (
        <ol className="tactical-hud-history">
          {matches.map((item) => (
            <li key={item.id}>
              <strong>{item.title}</strong>{' '}
              <time dateTime={new Date(item.createdAt).toISOString()}>
                {new Date(item.createdAt).toLocaleTimeString()}
              </time>
              <span>
                {[
                  categories[item.category],
                  item.priority,
                  item.system,
                  item.body,
                  item.dismissed
                    ? 'Dismissed'
                    : item.acknowledged
                      ? 'Read'
                      : item.suppressed
                        ? 'Visual delivery suppressed'
                        : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              {visibleMessage(item) && <span>{visibleMessage(item)}</span>}
              <div className="tactical-hud-actions">
                {!item.acknowledged && (
                  <button type="button" onClick={() => void noticeAction('read', item.id)}>
                    Mark read
                  </button>
                )}
                {production?.active.some((entry) => entry.id === item.id) && (
                  <button type="button" onClick={() => void noticeAction('dismiss', item.id)}>
                    Dismiss
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="tactical-hud-note">No matching live notifications.</p>
      )}
    </>
  );
}

const replayScenarios = [
  'Flight and missions',
  'Mining and signals',
  'Surface survey',
  'Combat and menus',
  'Combat intelligence',
  'Recovery and rotation',
];

function JournalReplay() {
  const [scenario, select] = useState(replayScenarios[0]);
  const [cursor, step] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [playing, play] = useState(false);
  const [frame, setFrame] = useState<ReplayFrame>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    void hudReplay(scenario, cursor).then(
      (next) => {
        if (active) {
          setFrame(next);
          setError(false);
        }
      },
      () => {
        if (active) {
          setError(true);
          play(false);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [scenario, cursor]);
  // Playback stops on the last frame.
  if (playing && frame && frame.cursor === cursor && frame.nextDelayMs === null) play(false);
  useEffect(() => {
    if (!playing || !frame || frame.cursor !== cursor || frame.nextDelayMs === null) return;
    const timer = window.setTimeout(() => step(cursor + 1), frame.nextDelayMs / speed);
    return () => window.clearTimeout(timer);
  }, [playing, frame, cursor, speed]);
  return (
    <>
      <h3>Journal replay · Demo data</h3>
      <Field label="Replay scenario">
        <select
          value={scenario}
          onChange={(e) => {
            play(false);
            setFrame(undefined);
            step(0);
            select(e.target.value);
          }}
        >
          {replayScenarios.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </Field>
      <Field label="Replay speed">
        <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          <option value={1}>Recorded speed</option>
          <option value={4}>4× faster</option>
          <option value={10}>10× faster</option>
        </select>
      </Field>
      <div className="tactical-hud-actions">
        <Button
          size="sm"
          variant="outline"
          disabled={!frame || frame.cursor === frame.total}
          onClick={() => play(!playing)}
        >
          {playing ? 'Pause replay' : 'Play replay'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!frame || frame.cursor !== cursor || frame.cursor === frame.total}
          onClick={() => {
            play(false);
            step(cursor + 1);
          }}
        >
          Step one event
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            play(false);
            step(0);
          }}
        >
          Reset replay
        </Button>
      </div>
      {error && <small role="alert">Could not load the journal replay.</small>}
      {frame && (
        <>
          <Readout
            values={[
              ['Progress', frame.cursor + ' / ' + frame.total],
              ['Last record', frame.last || '—'],
              ['Invalid records', frame.view.diagnostics.invalid],
              ['Duplicates', frame.view.diagnostics.outOfOrder],
            ]}
          />
          {frame.view.history.length > 0 && (
            <ol className="tactical-hud-history" aria-label="Replay notification history">
              {frame.view.history.map((notice) => (
                <li key={notice.id}>
                  {notice.title}
                  <span>{notice.suppressed ? 'Visual delivery suppressed' : notice.message}</span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </>
  );
}
