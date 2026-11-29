import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Crosshair, EyeOff, Play, RefreshCw, Square } from 'lucide-react';
import { desktop } from '../../lib/bridge';
import {
  activities, anchors, contexts, decide, defaultLayout, defaults, hasPanelAngles, hotkeys, layoutPanels, menuNames,
  modeNames, modes, priorities, readConfig, tiltLimit, twistLimit, validProfileName, type Config, type Panel,
} from '../../lib/tactical-hud/model';
import { alerts, event, newSimulation, runScenario, type AlertId } from '../../lib/tactical-hud/simulation';
import { useHud } from '../../lib/tactical-hud/store';
import { buildScene } from '../../lib/tactical-hud/skin';
import { Button } from '../ui/button';
import { HudPreview } from './HudPreview';
import './tactical-hud.css';

const tabs = ['Overview', 'Layout editor', 'Visibility', 'Diagnostics'] as const;
const sizes = {
  '1920 × 1080': [1920, 1080], '2560 × 1440': [2560, 1440], '3840 × 2160': [3840, 2160],
  '3440 × 1440': [3440, 1440], '1280 × 1024': [1280, 1024],
} as const;
const panelLabels: Record<Panel, string> = {
  left: 'Left support panel', right: 'Right support panel', top: 'Top activity strip', bottom: 'Bottom information strip',
  'prospect-cue': 'Prospector advisory',
};
const optionNames = {
  galaxy: 'Hide in galaxy map', system: 'Hide in system map', services: 'Hide in station services',
  panels: 'Hide in cockpit side and role panels', communications: 'Hide in communications',
  scanners: 'Hide in FSS and DSS', other: 'Hide in Orrery and Codex', inactive: 'Hide when game loses focus',
  hyperspace: 'Hide during hyperspace charging', surface: 'Allow eligible exterior on-foot views',
};
const fixtureActions = {
  prospect: 'Prospect asteroid', cargo: 'Update cargo', limpet: 'Consume limpet', refine: 'Refine ore',
  sample: 'Log sample', navigate: 'Update surface position', target: 'Select target', scan: 'Update target scan',
  bounty: 'Award bounty', shields: 'Toggle shields',
} as const;
function Toggle({ label, checked, change }: { label: string; checked: boolean; change: (checked: boolean) => void }) {
  return <label className="tactical-hud-toggle"><input type="checkbox" checked={checked} onChange={(e) => change(e.target.checked)} /> <span>{label}</span></label>;
}
function Range({ label, value, min, max, step, suffix, change }: {
  label: string; value: number; min: number; max: number; step: number; suffix?: string; change: (value: number) => void;
}) {
  return <label className="tactical-hud-range"><span>{label} <b>{value}{suffix}</b></span>
    <input type="range" value={value} min={min} max={max} step={step} onChange={(e) => change(e.target.valueAsNumber)} />
  </label>;
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="tactical-hud-field"><span>{label}</span>{children}</label>;
}
function Readout({ values }: { values: ReadonlyArray<readonly [string, ReactNode]> }) {
  return <dl className="tactical-hud-readout">{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
export default function TacticalHudSettings() {
  const { config, ready, simulation, previewMode, now, emergency, status, error, busy, update, setPreview, simulate, scenario, action } = useHud();
  const [tab, setTab] = useState<(typeof tabs)[number]>('Overview');
  const [resolution, setResolution] = useState<keyof typeof sizes>('1920 × 1080');
  const [selectedPanel, setPanel] = useState<Panel>('left');
  const [alert, setAlert] = useState<AlertId>('material');
  const [profileName, setProfileName] = useState('');
  const [profile, setProfile] = useState('');
  const fullscreen = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [importMessage, setImportMessage] = useState('');
  const name = profileName.trim();
  const saveProfile = validProfileName(name) && (Object.hasOwn(config.profiles, name) || Object.keys(config.profiles).length < 6);
  async function importSettings(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > 32768) throw Error();
      const value: unknown = JSON.parse(await file.text());
      if (!value || typeof value !== 'object' || !('version' in value) || value.version !== 1) throw Error();
      update((current) => ({ ...readConfig(value), enabled: current.enabled }));
      setImportMessage('HUD settings imported.');
    } catch { setImportMessage('Choose a supported Tactical HUD version 1 JSON file under 32 KiB.'); }
  }
  const decision = decide(config, simulation.game, emergency, true);
  const scene = useMemo(() => buildScene(previewMode, config, simulation, now, true), [previewMode, config, simulation, now]);
  const panels = layoutPanels(previewMode);
  const panel = panels.includes(selectedPanel) ? selectedPanel : 'left';
  const position = config.layouts[previewMode][panel]!;
  const set = <K extends keyof Config>(key: K, value: Config[K]) => update((current) => ({ ...current, [key]: value }));
  function changePanel(key: Panel, next: Partial<typeof position>) {
    update((current) => {
      const mode = current.layouts[previewMode];
      const slot = mode[key];
      if (!slot) return current;
      return { ...current, layouts: { ...current.layouts, [previewMode]: { ...mode, [key]: { ...slot, ...next } } } };
    });
  }
  function trigger(type: Parameters<typeof event>[1], value?: unknown) {
    simulate(event(simulation, type, Date.now(), value));
  }
  return (
    <section className="tactical-hud">
      <header className="tactical-hud-header">
        <div className="tactical-hud-heading"><Crosshair size={23} aria-hidden="true" /><div>
          <h2>Tactical HUD</h2><p>Experimental · Phase 0</p>
        </div></div>
        <Toggle label="Enable Tactical HUD" checked={config.enabled} change={(enabled) => set('enabled', enabled)} />
      </header>
      <nav className="tactical-hud-tabs" aria-label="Tactical HUD settings">
        {tabs.map((item) => <button type="button" key={item} aria-pressed={item === tab} onClick={() => setTab(item)}>{item}</button>)}
      </nav>
      {(error || status.error) && <p className="tactical-hud-error" role="alert">{error ?? status.error}</p>}
      <div className="tactical-hud-workbench">
        <section className="tactical-hud-preview" aria-labelledby="tactical-hud-preview-heading">
          <div className="tactical-hud-preview-bar">
            <h3 id="tactical-hud-preview-heading">Cockpit preview</h3>
            <label className="tactical-hud-resolution"><span className="sr-only">Preview resolution</span>
              <select value={resolution} onChange={(e) => setResolution(e.target.value as keyof typeof sizes)}>
                {Object.keys(sizes).map((size) => <option key={size}>{size}</option>)}
              </select></label>
          </div>
          <div className="tactical-hud-mode-row" role="group" aria-label="Preview activity">
            {activities.map((mode) => <button key={mode} type="button" aria-pressed={mode === previewMode}
              onClick={() => setPreview(mode)}>{modeNames[mode]}</button>)}
          </div>
          <HudPreview mode={previewMode} size={sizes[resolution]} cards={scene} decision={decision}
            move={(id, x, y) => { setPanel(id); changePanel(id, { x, y }); }} />
          <div className="tactical-hud-preview-tools">
            <Button variant="outline" size="sm" onClick={() => {
              fullscreen.current?.showModal();
              setExpanded(true);
            }}>Expand preview</Button>
            <Button variant="outline" size="sm" onClick={() => scenario((s, c, at) => runScenario(s, previewMode, at, c))}>
              <Play size={14} /> Run scenario
            </Button>
            <Field label="Simulated game menu">
              <select value={simulation.game.guiFocus ?? 99} onChange={(e) => trigger('menu', Number(e.target.value))}>
                {menuNames.map((name, index) => <option value={index} key={name}>{index === 0 ? 'Gameplay' : name}</option>)}
                <option value={99}>Unknown interface</option>
              </select>
            </Field>
          </div>
          <dialog ref={fullscreen} className="tactical-hud-enlarged" aria-label="Expanded cockpit preview" onClose={() => setExpanded(false)}>
            <button type="button" className="tactical-hud-close-preview" onClick={() => fullscreen.current?.close()}>Close preview</button>
            {expanded && <HudPreview mode={previewMode} size={sizes[resolution]} cards={scene} decision={decision}
              move={(id, x, y) => { setPanel(id); changePanel(id, { x, y }); }} />}
          </dialog>
        </section>
        <section className="tactical-hud-inspector" aria-label={tab}>
          {tab === 'Overview' && <>
            <h3>Runtime</h3>
            <Field label="Requested overlay mode">
              <select value={config.mode} onChange={(e) => set('mode', e.target.value as Config['mode'])}>
                {modes.map((mode) => <option key={mode} value={mode}>{modeNames[mode]}</option>)}
              </select>
            </Field>
            <Readout values={[
              ['Process', status.process], ['Renderer', status.backend], ['IPC', status.connection],
              ['Game window', status.gameDetected ? 'Detected' : 'Waiting'], ['Effective mode', status.test ? modeNames[previewMode] + ' (desktop test)'
                : modeNames[config.mode === 'automatic' ? simulation.recent : config.mode]],
              ['Visibility', status.reason],
            ]} />
            <Field label="Desktop test monitor">
              <input type="number" min="-1" max="31" value={config.monitor} onChange={(e) => set('monitor', e.target.valueAsNumber)} />
            </Field>
            <small className="tactical-hud-note">Use −1 for the primary screen. Game mode follows the Elite Dangerous window.</small>
            <div className="tactical-hud-actions">
              <Button variant="outline" size="sm" disabled={!desktop || !ready || busy || !config.enabled} onClick={() => void action('start')}><Play size={14} /> Start</Button>
              <Button variant="outline" size="sm" disabled={!desktop || busy || !config.enabled} onClick={() => void action('stop')}><Square size={14} /> Stop</Button>
              <Button variant="outline" size="sm" disabled={!desktop || busy || !config.enabled} onClick={() => void action('restart')}><RefreshCw size={14} /> Restart</Button>
              <Button variant="outline" size="sm" disabled={!desktop || !ready || busy || !config.enabled} onClick={() => void action('test')}>Launch prototype test mode</Button>
            </div>
            <p className="tactical-hud-note">{desktop
              ? 'Game mode uses Elite Dangerous visibility signals with simulated gameplay content.'
              : 'The interactive preview is available here. Launch the FrameShift desktop app to start the native renderer.'}</p>
          </>}
          {tab === 'Layout editor' && <>
            <h3>{modeNames[previewMode]} layout</h3>
            <Field label="Panel to edit"><select value={panel} onChange={(e) => setPanel(e.target.value as Panel)}>
              {panels.map((key) => <option key={key} value={key}>{panelLabels[key]}</option>)}
            </select></Field>
            <Toggle label={'Show ' + panelLabels[panel].toLowerCase()} checked={position.enabled} change={(enabled) => changePanel(panel, { enabled })} />
            <Range label="Panel scale" value={Math.round(position.scale * 100)} min={65} max={130} step={1} suffix="%" change={(v) => changePanel(panel, { scale: v / 100 })} />
            <Range label="Panel opacity" value={Math.round(position.opacity * 100)} min={20} max={100} step={1} suffix="%" change={(v) => changePanel(panel, { opacity: v / 100 })} />
            {hasPanelAngles(panel) && <>
              <Range label="Twist (Y axis)" value={position.twist} min={-twistLimit} max={twistLimit} step={.1} suffix="°" change={(twist) => changePanel(panel, { twist })} />
              <Range label="Tilt" value={position.tilt} min={-tiltLimit} max={tiltLimit} step={.1} suffix="°" change={(tilt) => changePanel(panel, { tilt })} />
            </>}
            <div className="tactical-hud-inline">
              <Field label="Horizontal %"><input aria-label="Horizontal position" type="number" min="0" max="100" step=".5" value={Math.round(position.x * 1000) / 10}
                onChange={(e) => changePanel(panel, { x: e.target.valueAsNumber / 100 })} /></Field>
              <Field label="Vertical %"><input aria-label="Vertical position" type="number" min="0" max="100" step=".5" value={Math.round(position.y * 1000) / 10}
                onChange={(e) => changePanel(panel, { y: e.target.valueAsNumber / 100 })} /></Field>
            </div>
            <small className="tactical-hud-note">Drag a panel or use its arrow keys. Positions snap within cockpit-safe bounds.</small>
            <h3>Theme</h3>
            <Field label="HUD accent"><input type="color" value={config.accent} onChange={(e) => set('accent', e.target.value)} /></Field>
            <Range label="HUD opacity" value={Math.round(config.opacity * 100)} min={20} max={100} step={1} suffix="%" change={(v) => set('opacity', v / 100)} />
            <Range label="Background opacity" value={Math.round(config.background * 100)} min={0} max={100} step={1} suffix="%" change={(v) => set('background', v / 100)} />
            <Range label="Font size at 1080p" value={config.fontSize} min={10} max={23} step={1} suffix=" px" change={(v) => set('fontSize', v)} />
            <Range label="Border thickness" value={config.border} min={.5} max={3} step={.1} suffix=" px" change={(v) => set('border', v)} />
            <Range label="Glow intensity" value={Math.round(config.glow * 100)} min={0} max={100} step={1} suffix="%" change={(v) => set('glow', v / 100)} />
            {previewMode === 'mining' && <Range label="Platinum mine threshold" value={config.mineThreshold} min={0} max={100} step={1} suffix="%" change={(v) => set('mineThreshold', v)} />}
            <h3>Notifications</h3>
            <Field label="Notification position">
              <select value={config.notificationAnchor} onChange={(e) => set('notificationAnchor', e.target.value as Config['notificationAnchor'])}>
                {anchors.map((value) => <option key={value} value={value}>{value.replace('-', ' ')}</option>)}
              </select>
            </Field>
            <Range label="Notification duration" value={config.notificationSeconds} min={1} max={15} step={1} suffix=" s" change={(v) => set('notificationSeconds', v)} />
            <Range label="Maximum simultaneous" value={config.notificationLimit} min={1} max={3} step={1} change={(v) => set('notificationLimit', v)} />
            <div className="tactical-hud-checks">
              {priorities.map((priority) => <Toggle key={priority} label={priority} checked={config.priorities[priority]}
                change={(enabled) => update((c) => ({ ...c, priorities: { ...c.priorities, [priority]: enabled } }))} />)}
            </div>
            <Button variant="outline" size="sm" onClick={() => update((c) => ({ ...c, layouts: { ...c.layouts, [previewMode]: defaultLayout(previewMode) } }))}>Restore this layout</Button>
            <h3>Layout profiles</h3>
            <Field label="Profile name"><input value={profileName} maxLength={24} placeholder="e.g. Ultrawide" onChange={(e) => setProfileName(e.target.value)} /></Field>
            <Button variant="outline" size="sm" disabled={!saveProfile} onClick={() => {
              update((c) => ({ ...c, profiles: { ...c.profiles, [name]: c.layouts } }));
              setProfile(name);
            }}>Save current layouts</Button>
            {Object.keys(config.profiles).length > 0 && <>
              <Field label="Saved profile"><select value={profile} onChange={(e) => setProfile(e.target.value)}>
                <option value="">Choose a profile</option>
                {Object.keys(config.profiles).map((item) => <option key={item}>{item}</option>)}
              </select></Field>
              <Button variant="outline" size="sm" disabled={!Object.hasOwn(config.profiles, profile)} onClick={() =>
                update((c) => ({ ...c, layouts: c.profiles[profile] ?? c.layouts }))}>Load layouts</Button>
            </>}
            <Field label="Import HUD settings"><input type="file" accept=".json,application/json" onChange={(e) => {
              void importSettings(e.target.files?.[0]); e.target.value = '';
            }} /></Field>
            {importMessage && <small role="status">{importMessage}</small>}
          </>}
          {tab === 'Visibility' && <>
            <h3>Automatic suppression</h3>
            {contexts.map((context) => <Toggle key={context} label={optionNames[context]} checked={config.visibility[context]}
              change={(value) => update((c) => ({ ...c, visibility: { ...c.visibility, [context]: value } }))} />)}
            <p className="tactical-hud-note">Minimised windows and unknown game states always hide. Escape menus and external cameras may have no distinct game signal.</p>
            <Field label="Emergency hide shortcut">
              <select value={config.hotkey} onChange={(e) => set('hotkey', e.target.value)}>
                {hotkeys.map((binding) => <option key={binding} value={binding}>{binding || 'Unassigned'}</option>)}
              </select>
            </Field>
            {config.hotkey && status.connection === 'Connected' && !status.hotkeyReady && <small role="status">Shortcut unavailable or already registered.</small>}
            <div className="tactical-hud-actions">
              <Button variant="outline" size="sm" onClick={() => void action('hide')}><EyeOff size={14} /> Emergency hide</Button>
              <Button variant="outline" size="sm" disabled={!emergency} onClick={() => void action('resume')}>Resume when eligible</Button>
            </div>
          </>}
          {tab === 'Diagnostics' && <>
            <h3>Renderer diagnostics</h3>
            <Readout values={[
              ['Process', status.process], ['Backend', status.backend], ['IPC', status.connection], ['Last IPC result', status.ack],
              ['Acknowledgement', status.ackMs === null ? '—' : status.ackMs.toFixed(1) + ' ms'],
              ['Game', !status.gameDetected ? 'Unavailable' : status.minimized ? 'Minimised' : status.focused ? 'Focused' : 'Inactive'],
              ['Live GuiFocus', status.guiFocus ?? 'Unknown'], ['Live telemetry', status.telemetryStatus], ['Decision', status.visible ? 'Visible' : 'Hidden'],
              ['Reason', status.reason], ['Last frame', status.frameMs.toFixed(2) + ' ms'],
              ['Recent presents', status.fps + ' FPS'], ['Working set', status.memoryMib + ' MiB'],
              ['Preview GuiFocus', simulation.game.guiFocus ?? 'Unknown'], ['Last demo event', simulation.last],
            ]} />
            <h3>Simulation controls</h3>
            <div className="tactical-hud-actions">
              {Object.entries(fixtureActions).map(([key, label]) => <Button key={key} size="sm" variant="outline"
                onClick={() => trigger(key as keyof typeof fixtureActions)}>{label}</Button>)}
              <Button size="sm" variant="outline" onClick={() => trigger(simulation.game.running ? 'disconnect' : 'connect')}>
                {simulation.game.running ? 'Disconnect game' : 'Reconnect game'}</Button>
              <Button size="sm" variant="outline" onClick={() => trigger('missing')}>Missing telemetry</Button>
              <Button size="sm" variant="outline" onClick={() => trigger('visibility', 'focused')}>Toggle game focus</Button>
              <Button size="sm" variant="outline" onClick={() => trigger('visibility', 'minimized')}>Toggle minimised</Button>
              <Button size="sm" variant="outline" onClick={() => trigger('visibility', 'hyperspace')}>Toggle hyperspace</Button>
              <Button size="sm" variant="outline" onClick={() => simulate({ ...event(simulation, 'menu', Date.now()), value: 'invalid' })}>Malformed event</Button>
              <Button size="sm" variant="outline" onClick={() => simulate({ ...event(simulation, 'alert', Date.now() - 10000, 'material'), seq: simulation.seq })}>Delayed / duplicate event</Button>
              <Button size="sm" variant="outline" onClick={() => scenario(newSimulation)}>Reset simulation</Button>
            </div>
            <Field label="Simulated notification">
              <select value={alert} onChange={(e) => setAlert(e.target.value as AlertId)}>
                {(Object.keys(alerts) as AlertId[]).map((id) => <option value={id} key={id}>{alerts[id][1]}</option>)}
              </select>
            </Field>
            <Button size="sm" variant="outline" onClick={() => trigger('alert', alert)}>Send notification</Button>
            <h3>Notification history</h3>
            {simulation.history.length > 0
              ? <ol className="tactical-hud-history">{simulation.history.map((item) => <li key={item.id + item.at}>{alerts[item.id][1]} <span>{item.detail}</span></li>)}</ol>
              : <p className="tactical-hud-note">No demo notifications received.</p>}
          </>}
        </section>
      </div>
      <footer className="tactical-hud-footer">
        <span>Demo telemetry stays separate from the live journal.</span>
        <Button variant="outline" size="sm" disabled={!ready} onClick={() => update(defaults)}>Restore HUD defaults</Button>
      </footer>
    </section>
  );
}
