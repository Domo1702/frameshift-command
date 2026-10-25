import { useEffect, useState } from 'react';
import { Database, FolderOpen, Play, RefreshCw, Settings2, ShieldCheck } from 'lucide-react';
import { open, save } from '@tauri-apps/plugin-dialog';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { command, desktop } from '../lib/bridge';
import { applicationVersion } from '../lib/build-info';
import type { JournalRecord, Snapshot } from '../lib/types';
import { errorText } from '../lib/utils';
import { useApp } from '../lib/store';
import { Button } from './ui/button';
import { Panel } from './ui/panel';
import { ViewHeading } from './Inventory';
import { UpdateSettings } from './AppUpdates';
import { ExplorerOverlaySettings } from './explorer/ExplorerOverlaySettings';
import { ExobiologySettings } from './explorer/ExobiologySettings';
import { PowerplaySettings } from './powerplay/PowerplaySettings';
import './powerplay/powerplay-intelligence.css';
export type Preferences = {
  external: boolean;
  spansh: boolean;
  ai: boolean;
  model: string;
  keyConfigured: boolean;
};
export function Settings({
  initialSection = 'Settings',
  snapshot,
  preferences,
  update,
}: {
  initialSection?: 'Settings' | 'Data';
  snapshot: Snapshot | null;
  preferences: Preferences;
  update: (p: Partial<Preferences>) => void;
}) {
  const [section, setSection] = useState(initialSection);
  const [directory, setDirectory] = useState(snapshot?.connection.directory ?? ''),
    [key, setKey] = useState(''),
    [diagnostics, setDiagnostics] = useState<JournalRecord | null>(null),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [topmost, setTopmost] = useState(false);
  const setError = useApp((s) => s.setError),
    compact = useApp((s) => s.compact),
    setCompact = useApp((s) => s.setCompact);
  const textSize = useApp((s) => s.textSize),
    setTextSize = useApp((s) => s.setTextSize),
    navigation = useApp((s) => s.navigation),
    setNavigation = useApp((s) => s.setNavigation);
  const arrivalAlerts = useApp((s) => s.arrivalAlerts),
    setArrivalAlerts = useApp((s) => s.setArrivalAlerts);
  useEffect(() => {
    if (!directory)
      void command<string | null>('detect_directory')
        .then((path) => {
          if (path) setDirectory(path);
        })
        .catch((e) => setError(errorText(e)));
  }, []);
  async function action(fn: () => Promise<unknown>, success?: string) {
    setBusy(true);
    try {
      await fn();
      if (success) setNotice(success);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function preference(key: string, value: unknown, state: Partial<Preferences>) {
    await command('set_preference', { key, value });
    update(state);
  }
  return (
    <>
      <ViewHeading
        eyebrow="LOCAL-FIRST CONFIGURATION"
        title="Settings"
        detail="Connect your journals, choose your privacy settings, and manage local data."
      />
      <div className="settings-sections" role="group" aria-label="Settings sections">
        {(['Settings', 'Data'] as const).map((name) => (
          <Button
            key={name}
            variant={section === name ? 'default' : 'outline'}
            aria-pressed={section === name}
            onClick={() => setSection(name)}
          >
            {name === 'Data' ? <Database size={15} /> : <Settings2 size={15} />}
            {name}
          </Button>
        ))}
      </div>
      {section === 'Settings' ? (
        <div className="settings-grid">
          <Panel title="Powerplay Intelligence" icon={Settings2}>
            <PowerplaySettings />
          </Panel>
          <Panel title="Exobiology Intelligence" icon={Settings2}>
            <div className="explorer-operations">
              <ExobiologySettings />
            </div>
          </Panel>
          <Panel title="Explorer Game Notifications" icon={Settings2}>
            <ExplorerOverlaySettings />
          </Panel>
          <Panel title="Journal Connection" icon={FolderOpen}>
            <label className="field">
              Elite Dangerous journal directory
              <input
                aria-label="Journal directory"
                value={directory}
                onChange={(e) => setDirectory(e.target.value)}
                placeholder="Saved Games\Frontier Developments\Elite Dangerous"
              />
            </label>
            <div className="button-row">
              <Button
                variant="outline"
                disabled={!desktop || busy}
                onClick={() =>
                  action(async () => {
                    const selected = await open({
                      directory: true,
                      multiple: false,
                      title: 'Select Elite Dangerous journal folder',
                    });
                    if (typeof selected === 'string') setDirectory(selected);
                  })
                }
              >
                <FolderOpen size={15} />
                Browse
              </Button>
              <Button
                disabled={!desktop || !directory.trim() || busy}
                onClick={() =>
                  action(
                    () => command('connect_journal', { directory: directory.trim() }),
                    'Import started. Your journal files remain read-only.',
                  )
                }
              >
                Import & watch
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  action(() => command('disconnect_journal'), 'Journal watcher disconnected.')
                }
              >
                Disconnect
              </Button>
            </div>
            <p className="subtle">
              Status: {snapshot?.connection.status ?? 'Starting'} · Importing historical records may
              take a moment. The watcher processes appends and file rotation.
            </p>
            {snapshot?.connection.message && (
              <p className="error-line">{snapshot.connection.message}</p>
            )}
          </Panel>
          <Panel title="Display, Replay & Window" icon={Play}>
            <label className="field">
              Text size
              <select
                aria-label="Interface text size"
                value={textSize}
                onChange={(e) => setTextSize(e.target.value as typeof textSize)}
              >
                <option value="standard">Standard</option>
                <option value="large">Large · recommended for side monitors</option>
                <option value="extra-large">Extra large</option>
              </select>
            </label>
            <label className="field">
              Navigation layout
              <select
                aria-label="Navigation layout"
                value={navigation}
                onChange={(e) => setNavigation(e.target.value as typeof navigation)}
              >
                <option value="auto">Automatic · compact on portrait screens</option>
                <option value="expanded">Full sidebar</option>
                <option value="rail">Icon rail</option>
              </select>
            </label>
            <p className="muted">
              Deterministic replay uses a separate simulated state, so your actual inventory is kept
              separate.
            </p>
            <div className="button-row">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  action(
                    () => command('start_demo'),
                    'Simulated replay loaded. Reconnect the journal folder to return to real records.',
                  )
                }
              >
                <Play size={15} />
                Start simulated replay
              </Button>
              <Button
                variant="outline"
                disabled={!snapshot?.demo || !snapshot.state.active || busy}
                onClick={() =>
                  action(
                    () => command('advance_demo'),
                    'Replay advanced: system, materials, and HGE observation updated.',
                  )
                }
              >
                Advance replay
              </Button>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={compact}
                onChange={(e) => setCompact(e.target.checked)}
              />
              Compact interface
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={arrivalAlerts}
                onChange={(e) => setArrivalAlerts(e.target.checked)}
              />
              Show system arrival alerts
            </label>
            <p className="subtle">
              Discoveries appear in the centre for three seconds, then stay below dashboard AI
              Search until your next system jump. Amber identifies predicted or ordinary
              discoveries; red requires a journal-confirmed HGE or validated Pristine hotspot.
              Recorded signals may expire. Spansh opt-in adds clearly labelled community reports.
            </p>
            <label className="check">
              <input
                type="checkbox"
                checked={topmost}
                disabled={!desktop || busy}
                onChange={(e) =>
                  action(async () => {
                    await getCurrentWindow().setAlwaysOnTop(e.target.checked);
                    setTopmost(e.target.checked);
                  })
                }
              />
              Always on top (this session)
            </label>
            <p className="subtle">The window can be resized and moved to another monitor.</p>
          </Panel>
          <Panel title="Privacy & Galaxy Providers" icon={ShieldCheck}>
            <label className="check">
              <input
                type="checkbox"
                checked={preferences.external}
                onChange={(e) =>
                  action(() =>
                    preference('external_opt_in', e.target.checked, { external: e.target.checked }),
                  )
                }
              />
              Allow EDSM system lookups
            </label>
            <p className="subtle">
              Sends queried system names to EDSM. It does not upload your journal, inventory,
              commander identity, or history. Requests refresh on system changes; cached results
              expire after six hours.
            </p>
            <label className="check">
              <input
                type="checkbox"
                checked={preferences.spansh}
                onChange={(e) =>
                  action(() =>
                    preference('spansh_opt_in', e.target.checked, { spansh: e.target.checked }),
                  )
                }
              />
              Allow Spansh nearby searches
            </label>
            <p className="subtle">
              Searches share the reference system, radius and selected filters with Spansh. Enabling
              this also searches all eight HGE materials automatically after journal jumps, at your
              selected HGE range (100 LY by default, up to 5,000 LY), including while another tab is
              open. No journals, inventory or commander identity are uploaded. Search cache lasts
              one hour; market and component seller caches last fifteen minutes. Source observation
              dates remain visible.
            </p>
            <label className="check">
              <input
                type="checkbox"
                checked={preferences.ai}
                onChange={(e) =>
                  action(() => preference('ai_opt_in', e.target.checked, { ai: e.target.checked }))
                }
              />
              Allow on-demand AI sharing of commander context
            </label>
            <p className="subtle">
              Your submitted question and requested local records are sent to OpenAI. Requests use
              store:false. No request occurs on game events. Inara and EDDN uploads are not
              implemented.
            </p>
          </Panel>
          <Panel title="Optional OpenAI Assistant" icon={ShieldCheck}>
            <label className="field">
              API key
              <input
                type="password"
                autoComplete="off"
                aria-label="OpenAI API key"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="Stored in Windows Credential Manager"
              />
            </label>
            <div className="button-row">
              <Button
                disabled={!desktop || !key.trim() || busy}
                onClick={() =>
                  action(async () => {
                    await command('set_api_key', { key });
                    setKey('');
                    update({ keyConfigured: true });
                  }, 'API key stored in Windows Credential Manager.')
                }
              >
                Store key securely
              </Button>
              <Button
                variant="ghost"
                disabled={!desktop || !preferences.keyConfigured || busy}
                onClick={() =>
                  action(async () => {
                    await command('set_api_key', { key: '' });
                    update({ keyConfigured: false });
                  }, 'Stored API key removed.')
                }
              >
                Remove key
              </Button>
            </div>
            <span className="evidence">
              {preferences.keyConfigured ? 'Key configured' : 'No API key'}
            </span>
            <label className="field">
              Model
              <select
                aria-label="AI model"
                value={preferences.model}
                onChange={(e) =>
                  action(() => preference('ai_model', e.target.value, { model: e.target.value }))
                }
              >
                <option>gpt-6-luna</option>
                <option>gpt-6.1-sol</option>
              </select>
            </label>
            <p className="subtle">
              All journal, inventory, and planning functionality works without an AI key.
            </p>
          </Panel>
          <Panel title="Build Information" icon={Settings2}>
            <div className="data-lines">
              <div>
                <span>Application</span>
                <strong>FrameShift Command {applicationVersion}</strong>
              </div>
              <div>
                <span>Runtime</span>
                <strong>
                  {desktop
                    ? 'Tauri 2 · Windows native backend'
                    : 'Browser preview · simulated only'}
                </strong>
              </div>
              <div>
                <span>Audio</span>
                <strong>Text only</strong>
              </div>
            </div>
            <p className="subtle">
              Includes journal tracking, nearby Spansh searches, trader conversions, HGE candidate
              rules, engineering budgets, SLEF interchange, mission stop planning and reviewed AI
              drafts. Full calculation parity, advanced combat/heat optimization and gameplay
              verification remain tracked in docs/PROGRESS.md.
            </p>
          </Panel>
          <UpdateSettings />
        </div>
      ) : (
        <div className="settings-grid" aria-label="Local Data">
          <Panel title="Database & Diagnostics" icon={Database}>
            <div className="button-row">
              <Button
                variant="outline"
                disabled={!desktop || busy}
                onClick={() =>
                  action(async () => {
                    const path = await save({
                      title: 'Export SQLite backup',
                      defaultPath: 'frameshift-backup.sqlite',
                      filters: [{ name: 'SQLite backup', extensions: ['sqlite'] }],
                    });
                    if (path) {
                      await command('export_backup', { path });
                      setNotice('Consistent SQLite backup exported.');
                    }
                  })
                }
              >
                Export SQLite backup
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  action(async () => setDiagnostics(await command<JournalRecord>('diagnostics')))
                }
              >
                <RefreshCw size={14} />
                Read diagnostics
              </Button>
            </div>
            {diagnostics && (
              <div className="diagnostics">
                <p>Database: {diagnostics.database_path}</p>
                <p>
                  {diagnostics.events_processed} journal events processed ·{' '}
                  {diagnostics.errors?.length ?? 0} recent parse warnings
                </p>
                {diagnostics.errors?.map((e: JournalRecord, i: number) => (
                  <p className="error-line" key={i}>
                    {e.message} · {e.source} @ {e.position}
                  </p>
                ))}
                <details>
                  <summary>Full diagnostics</summary>
                  <pre>{JSON.stringify(diagnostics, null, 2)}</pre>
                </details>
              </div>
            )}
            <p className="subtle">
              SQLite uses atomic transactions and a startup integrity check. A corrupt database is
              preserved; restore a backup or move it aside and reimport. Detailed instructions are
              in README.
            </p>
          </Panel>
        </div>
      )}
      {notice && (
        <div className="info-banner" role="status">
          {notice}
        </div>
      )}
    </>
  );
}
