import { useTranslation } from 'react-i18next';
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
import { download, displayLocale } from '../../lib/utils';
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
import { hudNoticeCopy } from '../../lib/tactical-hud/copy';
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
  const { t: l10n, i18n } = useTranslation('overlay');
  const {
    config,
    ready,
    simulation,
    previewMode,
    now,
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
  const decision = decide(config, simulation.game, status.emergency, true);
  const locale = i18n.language;
  const scene = useMemo(
    () => buildScene(previewMode, config, simulation, now, true, locale),
    [previewMode, config, simulation, now, locale],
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
            <h2>{l10n('tacticalHudSettings.heading.tacticalHud')}</h2>
            <p>{l10n('tacticalHudSettings.text.experimentalInternalPreview')}</p>
          </div>
        </div>
        <Toggle
          label={l10n('tacticalHudSettings.label.enableTacticalHud')}
          checked={config.enabled}
          change={(enabled) => set('enabled', enabled)}
        />
      </header>
      <nav
        className="tactical-hud-tabs"
        aria-label={l10n('tacticalHudSettings.accessible.tacticalHudSettings')}
      >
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
            <h3 id="tactical-hud-preview-heading">
              {l10n('tacticalHudSettings.heading.cockpitPreview')}
            </h3>
            <label className="tactical-hud-resolution">
              <span className="sr-only">{l10n('tacticalHudSettings.text.previewResolution')}</span>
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
          <div
            className="tactical-hud-mode-row"
            role="group"
            aria-label={l10n('tacticalHudSettings.accessible.previewActivity')}
          >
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
              {l10n('tacticalHudSettings.action.expandPreview')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => scenario((s, c, at) => runScenario(s, previewMode, at, c))}
            >
              <Play size={14} />
              {l10n('tacticalHudSettings.action.runScenario')}
            </Button>
            <Field label={l10n('tacticalHudSettings.label.simulatedGameMenu')}>
              <select
                value={simulation.game.guiFocus ?? 99}
                onChange={(e) => trigger('menu', Number(e.target.value))}
              >
                {menuNames.map((name, index) => (
                  <option value={index} key={name}>
                    {index === 0 ? l10n('tacticalHudSettings.option.gameplay') : name}
                  </option>
                ))}
                <option value={99}>{l10n('tacticalHudSettings.option.unknownInterface')}</option>
              </select>
            </Field>
          </div>
          <dialog
            ref={fullscreen}
            className="tactical-hud-enlarged"
            aria-label={l10n('tacticalHudSettings.accessible.expandedCockpitPreview')}
            onClose={() => setExpanded(false)}
          >
            <button
              type="button"
              className="tactical-hud-close-preview"
              onClick={() => fullscreen.current?.close()}
            >
              {l10n('tacticalHudSettings.action.closePreview')}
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
                <summary>{l10n('tacticalHudSettings.text.setUpTactical')}</summary>
                <ol>
                  <li>{l10n('tacticalHudSettings.text.connectGameJournal')}</li>
                  <li>{l10n('tacticalHudSettings.text.useBorderlessWindowed')}</li>
                  <li>{l10n('tacticalHudSettings.text.enableHudSelect')}</li>
                  <li>{l10n('tacticalHudSettings.text.checkEmergencyShortcut')}</li>
                </ol>
                <p className="tactical-hud-note">
                  {l10n('tacticalHudSettings.text.voiceIntegrationOptional')}
                </p>
              </details>
              <h3>{l10n('tacticalHudSettings.heading.runtime')}</h3>
              <Field label={l10n('tacticalHudSettings.label.requestedOverlayMode')}>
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
              <Field label={l10n('tacticalHudSettings.label.desktopTestMonitor')}>
                <input
                  type="number"
                  min="-1"
                  max="31"
                  value={config.monitor}
                  onChange={(e) => set('monitor', e.target.valueAsNumber)}
                />
              </Field>
              <small className="tactical-hud-note">
                {l10n('tacticalHudSettings.text.useForPrimary')}
              </small>
              <div className="tactical-hud-actions">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!desktop || !ready || busy || !config.enabled}
                  onClick={() => void action('start')}
                >
                  <Play size={14} />
                  {l10n('tacticalHudSettings.action.start')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!desktop || busy || !config.enabled}
                  onClick={() => void action('stop')}
                >
                  <Square size={14} />
                  {l10n('tacticalHudSettings.action.stop')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!desktop || busy || !config.enabled}
                  onClick={() => void action('restart')}
                >
                  <RefreshCw size={14} />
                  {l10n('tacticalHudSettings.action.restart')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!desktop || !ready || busy || !config.enabled}
                  onClick={() => void action('test')}
                >
                  {l10n('tacticalHudSettings.action.launchPrototypeTest')}
                </Button>
              </div>
              <p className="tactical-hud-note">
                {desktop
                  ? l10n('tacticalHudSettings.text.startUsesConnected')
                  : l10n('tacticalHudSettings.text.interactivePreviewAvailable')}
              </p>
            </>
          )}
          {tab === 'Layout editor' && (
            <>
              <h3>
                {l10n('tacticalHudSettings.message.layout', { value: modeNames[previewMode] })}
              </h3>
              <Field label={l10n('tacticalHudSettings.label.panelEdit')}>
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
                label={l10n('tacticalHudSettings.label.panelScale')}
                value={Math.round(position.scale * 100)}
                min={65}
                max={130}
                step={1}
                suffix="%"
                change={(v) => changePanel(panel, { scale: v / 100 })}
              />
              <Range
                label={l10n('tacticalHudSettings.label.panelOpacity')}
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
                    label={l10n('tacticalHudSettings.label.twistYAxis')}
                    value={position.twist}
                    min={-twistLimit}
                    max={twistLimit}
                    step={0.1}
                    suffix="°"
                    change={(twist) => changePanel(panel, { twist })}
                  />
                  <Range
                    label={l10n('tacticalHudSettings.label.tilt')}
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
                <Field label={l10n('tacticalHudSettings.label.horizontal')}>
                  <input
                    aria-label={l10n('tacticalHudSettings.accessible.horizontalPosition')}
                    type="number"
                    min="0"
                    max="100"
                    step=".5"
                    value={Math.round(position.x * 1000) / 10}
                    onChange={(e) => changePanel(panel, { x: e.target.valueAsNumber / 100 })}
                  />
                </Field>
                <Field label={l10n('tacticalHudSettings.label.vertical')}>
                  <input
                    aria-label={l10n('tacticalHudSettings.accessible.verticalPosition')}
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
                {l10n('tacticalHudSettings.text.dragPanelUse')}
              </small>
              <h3>{l10n('tacticalHudSettings.heading.theme')}</h3>
              <Field label={l10n('tacticalHudSettings.label.hudAccent')}>
                <input
                  type="color"
                  value={config.accent}
                  onChange={(e) => set('accent', e.target.value)}
                />
              </Field>
              <Range
                label={l10n('tacticalHudSettings.label.hudOpacity')}
                value={Math.round(config.opacity * 100)}
                min={20}
                max={100}
                step={1}
                suffix="%"
                change={(v) => set('opacity', v / 100)}
              />
              <Range
                label={l10n('tacticalHudSettings.label.backgroundOpacity')}
                value={Math.round(config.background * 100)}
                min={0}
                max={100}
                step={1}
                suffix="%"
                change={(v) => set('background', v / 100)}
              />
              <Range
                label={l10n('tacticalHudSettings.label.fontSizeAt')}
                value={config.fontSize}
                min={10}
                max={23}
                step={1}
                suffix=" px"
                change={(v) => set('fontSize', v)}
              />
              <Range
                label={l10n('tacticalHudSettings.label.borderThickness')}
                value={config.border}
                min={0.5}
                max={3}
                step={0.1}
                suffix=" px"
                change={(v) => set('border', v)}
              />
              <Range
                label={l10n('tacticalHudSettings.label.glowIntensity')}
                value={Math.round(config.glow * 100)}
                min={0}
                max={100}
                step={1}
                suffix="%"
                change={(v) => set('glow', v / 100)}
              />
              {previewMode === 'mining' && (
                <Range
                  label={l10n('tacticalHudSettings.label.previewPlatinumThreshold')}
                  value={config.mineThreshold}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  change={(v) => set('mineThreshold', v)}
                />
              )}
              <h3>{l10n('tacticalHudSettings.heading.notifications')}</h3>
              <Field label={l10n('tacticalHudSettings.label.notificationPosition')}>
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
                label={l10n('tacticalHudSettings.label.notificationDuration')}
                value={config.notificationSeconds}
                min={1}
                max={15}
                step={1}
                suffix=" s"
                change={(v) => set('notificationSeconds', v)}
              />
              <Range
                label={l10n('tacticalHudSettings.label.maximumSimultaneous')}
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
                {l10n('tacticalHudSettings.action.restoreLayout')}
              </Button>
              <h3>{l10n('tacticalHudSettings.heading.layoutProfiles')}</h3>
              <Field label={l10n('tacticalHudSettings.label.profileName')}>
                <input
                  value={profileName}
                  maxLength={24}
                  placeholder={l10n('tacticalHudSettings.placeholder.eGUltrawide')}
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
                {l10n('tacticalHudSettings.action.saveCurrentLayouts')}
              </Button>
              {Object.keys(config.profiles).length > 0 && (
                <>
                  <Field label={l10n('tacticalHudSettings.label.savedProfile')}>
                    <select value={profile} onChange={(e) => setProfile(e.target.value)}>
                      <option value="">{l10n('tacticalHudSettings.option.chooseProfile')}</option>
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
                    {l10n('tacticalHudSettings.action.loadLayouts')}
                  </Button>
                </>
              )}
              <Field label={l10n('tacticalHudSettings.label.importHudSettings')}>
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
              <h3>{l10n('tacticalHudSettings.heading.automaticSuppression')}</h3>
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
                {l10n('tacticalHudSettings.text.minimisedWindowsUnknown')}
              </p>
              <Field label={l10n('tacticalHudSettings.label.emergencyHideShortcut')}>
                <select value={config.hotkey} onChange={(e) => set('hotkey', e.target.value)}>
                  {hotkeys.map((binding) => (
                    <option key={binding} value={binding}>
                      {binding || l10n('tacticalHudSettings.option.unassigned')}
                    </option>
                  ))}
                </select>
              </Field>
              {config.hotkey && status.connection === 'Connected' && !status.hotkeyReady && (
                <small role="status">
                  {l10n('tacticalHudSettings.text.shortcutUnavailableAlready')}
                </small>
              )}
              <div className="tactical-hud-actions">
                <Button variant="outline" size="sm" onClick={() => void action('hide')}>
                  <EyeOff size={14} />
                  {l10n('tacticalHudSettings.action.emergencyHide')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!status.emergency}
                  onClick={() => void action('resume')}
                >
                  {l10n('tacticalHudSettings.action.resumeEligible')}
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
                <summary>{l10n('tacticalHudSettings.text.compatibilityTroubleshooting')}</summary>
                <ul>
                  <li>{l10n('tacticalHudSettings.text.forMissingInactive')}</li>
                  <li>{l10n('tacticalHudSettings.text.forDisconnectedTelemetry')}</li>
                  <li>{l10n('tacticalHudSettings.text.linuxUseX11')}</li>
                  <li>{l10n('tacticalHudSettings.text.forSteamvrStatus')}</li>
                  <li>{l10n('tacticalHudSettings.text.emergencyHideActive')}</li>
                </ul>
              </details>
              <h3>{l10n('tacticalHudSettings.heading.productionTelemetry')}</h3>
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
                        ? new Date(production.diagnostics.statusAt).toLocaleTimeString(
                            displayLocale(),
                          )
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
                  {diagnostics
                    ? l10n('tacticalHudSettings.action.closeSupportReport')
                    : l10n('tacticalHudSettings.action.reviewSupportReport')}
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
                  {capabilities.length
                    ? l10n('tacticalHudSettings.action.hideCapabilities')
                    : l10n('tacticalHudSettings.action.showCapabilities')}
                </Button>
              </div>
              {diagnostics && (
                <div className="tactical-hud-support">
                  <label htmlFor="tactical-hud-support-json">
                    {l10n('tacticalHudSettings.text.redactedDiagnosticJson')}
                  </label>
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
                    {l10n('tacticalHudSettings.action.downloadSupportReport')}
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
              <h3>{l10n('tacticalHudSettings.heading.rendererDiagnostics')}</h3>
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
              <h3>{l10n('tacticalHudSettings.heading.simulationControls')}</h3>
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
                  {simulation.game.running
                    ? l10n('tacticalHudSettings.action.disconnectGame')
                    : l10n('tacticalHudSettings.action.reconnectGame')}
                </Button>
                <Button size="sm" variant="outline" onClick={() => trigger('missing')}>
                  {l10n('tacticalHudSettings.action.missingTelemetry')}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => trigger('visibility', 'focused')}
                >
                  {l10n('tacticalHudSettings.action.toggleGameFocus')}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => trigger('visibility', 'minimized')}
                >
                  {l10n('tacticalHudSettings.action.toggleMinimised')}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => trigger('visibility', 'hyperspace')}
                >
                  {l10n('tacticalHudSettings.action.toggleHyperspace')}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    simulate({ ...event(simulation, 'menu', Date.now()), value: 'invalid' })
                  }
                >
                  {l10n('tacticalHudSettings.action.malformedEvent')}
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
                  {l10n('tacticalHudSettings.action.delayedDuplicateEvent')}
                </Button>
                <Button size="sm" variant="outline" onClick={() => scenario(newSimulation)}>
                  {l10n('tacticalHudSettings.action.resetSimulation')}
                </Button>
              </div>
              <Field label={l10n('tacticalHudSettings.label.simulatedNotification')}>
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
                {l10n('tacticalHudSettings.action.sendNotification')}
              </Button>
              <h3>{l10n('tacticalHudSettings.heading.notificationHistory')}</h3>
              {simulation.history.length > 0 ? (
                <ol className="tactical-hud-history">
                  {simulation.history.map((item) => (
                    <li key={item.id + item.at}>
                      {alerts[item.id][1]} <span>{item.detail}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="tactical-hud-note">
                  {l10n('tacticalHudSettings.text.noDemoNotifications')}
                </p>
              )}
            </>
          )}
        </section>
      </div>
      <footer className="tactical-hud-footer">
        <span>{l10n('tacticalHudSettings.text.demoTelemetryStays')}</span>
        <Button variant="outline" size="sm" disabled={!ready} onClick={() => update(defaults)}>
          {l10n('tacticalHudSettings.action.restoreHudDefaults')}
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
  const { t: l10n } = useTranslation('overlay');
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
      <h3>{l10n('notificationControls.heading.liveNotifications')}</h3>
      <Field label={l10n('notificationControls.label.notificationPreset')}>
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
        label={l10n('notificationControls.label.showLiveNotifications')}
        checked={settings.visual}
        change={(visual) => patch({ visual })}
      />
      <Toggle
        label={l10n('notificationControls.label.speakEligibleNotifications')}
        checked={settings.voice}
        change={(voice) => patch({ voice })}
      />
      {settings.voice && (
        <small className="tactical-hud-note">
          {l10n('notificationControls.text.enableOtherVoice')}
        </small>
      )}
      <Toggle
        label={l10n('notificationControls.label.compactNotifications')}
        checked={settings.compact}
        change={(compact) => patch({ compact })}
      />
      <Toggle
        label={l10n('notificationControls.label.summarizeMissedWarnings')}
        checked={settings.missedSummary}
        change={(missedSummary) => patch({ missedSummary })}
      />
      <Toggle
        label={l10n('notificationControls.label.streamerPrivacy')}
        checked={settings.streamer}
        change={(streamer) => patch({ streamer })}
      />
      <Field label={l10n('notificationControls.label.liveNotificationPosition')}>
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
        label={l10n('notificationControls.label.notificationScale')}
        value={Math.round(settings.scale * 100)}
        min={65}
        max={120}
        step={1}
        suffix="%"
        change={(v) => patch({ scale: v / 100 })}
      />
      <Range
        label={l10n('notificationControls.label.notificationOpacity')}
        value={Math.round(settings.opacity * 100)}
        min={20}
        max={100}
        step={1}
        suffix="%"
        change={(v) => patch({ opacity: v / 100 })}
      />
      <Range
        label={l10n('notificationControls.label.maximumLiveNotifications')}
        value={settings.maxVisible}
        min={1}
        max={3}
        step={1}
        change={(maxVisible) => patch({ maxVisible })}
      />
      <h3>{l10n('notificationControls.heading.displayDurations')}</h3>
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
      <h3>{l10n('notificationControls.heading.categoryRules')}</h3>
      <Field label={l10n('notificationControls.label.notificationCategory')}>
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
        label={l10n('notificationControls.label.categoryEnabled')}
        checked={rule.enabled}
        change={(enabled) => editRule({ enabled })}
      />
      <Toggle
        label={l10n('notificationControls.label.showCategoryOverlay')}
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
          label={l10n('notificationControls.label.speakCategory')}
          checked={rule.voice}
          change={(voice) => editRule({ voice })}
        />
      )}
      <Field label={l10n('notificationControls.label.minimumPriority')}>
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
        label={l10n('notificationControls.label.categoryCooldown')}
        value={rule.cooldownSeconds}
        min={0}
        max={60}
        step={1}
        suffix=" s"
        change={(cooldownSeconds) => editRule({ cooldownSeconds })}
      />
      <Field label={l10n('notificationControls.label.categoryDuration')}>
        <select
          value={rule.durationSeconds ?? ''}
          onChange={(e) =>
            editRule({ durationSeconds: e.target.value ? Number(e.target.value) : null })
          }
        >
          <option value="">{l10n('notificationControls.option.usePriorityDuration')}</option>
          {Array.from({ length: 15 }, (_, i) => (
            <option key={i} value={i + 1}>
              {l10n('notificationControls.message.seconds', { value: i + 1 })}
            </option>
          ))}
        </select>
      </Field>
      <h3>{l10n('notificationControls.heading.liveNotificationHistory')}</h3>
      <Toggle
        label={l10n('notificationControls.label.keepNotificationHistory')}
        checked={settings.history}
        change={(history) => patch({ history })}
      />
      <Toggle
        label={l10n('notificationControls.label.keepHistoryAcross')}
        checked={settings.persist}
        change={(persist) => patch({ persist })}
      />
      <Range
        label={l10n('notificationControls.label.historyRetention')}
        value={settings.days}
        min={1}
        max={30}
        step={1}
        suffix=" days"
        change={(days) => patch({ days })}
      />
      <Field label={l10n('notificationControls.label.searchNotificationHistory')}>
        <input
          type="search"
          value={search}
          maxLength={100}
          onChange={(e) => setSearch(e.target.value)}
        />
      </Field>
      <div className="tactical-hud-inline">
        <Field label={l10n('notificationControls.label.historyCategory')}>
          <select value={historyCategory} onChange={(e) => setHistoryCategory(e.target.value)}>
            <option value="">{l10n('notificationControls.option.allCategories')}</option>
            {categoryKeys.map((key) => (
              <option key={key} value={key}>
                {categories[key]}
              </option>
            ))}
          </select>
        </Field>
        <Field label={l10n('notificationControls.label.historyPriority')}>
          <select value={historyPriority} onChange={(e) => setHistoryPriority(e.target.value)}>
            <option value="">{l10n('notificationControls.option.allPriorities')}</option>
            {priorities.map((key) => (
              <option key={key}>{key}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label={l10n('notificationControls.label.historySession')}>
        <select value={historySession} onChange={(e) => setHistorySession(e.target.value)}>
          <option value="">{l10n('notificationControls.option.allSessions')}</option>
          {sessions.map((session, index) => (
            <option key={session} value={session}>
              {session === production?.session
                ? l10n('notificationControls.option.currentSession')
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
          {l10n('notificationControls.action.clearVisible')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!history.length}
          onClick={() => void noticeAction('clear-history')}
        >
          {l10n('notificationControls.action.clearHistory')}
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
                {new Date(item.createdAt).toLocaleTimeString(displayLocale())}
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
                    {l10n('notificationControls.action.markRead')}
                  </button>
                )}
                {production?.active.some((entry) => entry.id === item.id) && (
                  <button type="button" onClick={() => void noticeAction('dismiss', item.id)}>
                    {l10n('notificationControls.action.dismiss')}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="tactical-hud-note">{l10n('notificationControls.text.noMatchingLive')}</p>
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
  const { t: l10n } = useTranslation('overlay');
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
      <h3>{l10n('journalReplay.heading.journalReplayDemo')}</h3>
      <Field label={l10n('journalReplay.label.replayScenario')}>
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
      <Field label={l10n('journalReplay.label.replaySpeed')}>
        <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          <option value={1}>{l10n('journalReplay.option.recordedSpeed')}</option>
          <option value={4}>{l10n('journalReplay.option.faster', { rate: 4 })}</option>
          <option value={10}>{l10n('journalReplay.option.faster', { rate: 10 })}</option>
        </select>
      </Field>
      <div className="tactical-hud-actions">
        <Button
          size="sm"
          variant="outline"
          disabled={!frame || frame.cursor === frame.total}
          onClick={() => play(!playing)}
        >
          {playing
            ? l10n('journalReplay.action.pauseReplay')
            : l10n('journalReplay.action.playReplay')}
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
          {l10n('journalReplay.action.stepOneEvent')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            play(false);
            step(0);
          }}
        >
          {l10n('journalReplay.action.resetReplay')}
        </Button>
      </div>
      {error && <small role="alert">{l10n('journalReplay.text.couldNotLoad')}</small>}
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
            <ol
              className="tactical-hud-history"
              aria-label={l10n('journalReplay.accessible.replayNotificationHistory')}
            >
              {frame.view.history.map((notice) => (
                <li key={notice.id}>
                  {hudNoticeCopy(notice).title}
                  <span>
                    {notice.suppressed
                      ? l10n('journalReplay.text.visualDeliverySuppressed')
                      : hudNoticeCopy(notice).detail}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </>
  );
}
