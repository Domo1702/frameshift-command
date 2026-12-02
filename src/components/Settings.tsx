import { isOneOf } from '../lib/closed-sets';
import {
  advanceDemo,
  connectJournal,
  detectJournalDirectory,
  disconnectJournal,
  startDemo,
} from '../lib/journal-connection';
import { setAssistantKey } from '../lib/assistant';
import { exportBackup, readDiagnostics } from '../lib/database';
import { lazy, Suspense, useEffect, useId, useState, type ReactNode } from 'react';
import { savePreference } from '../lib/preferences';
import { useRoutedTab } from '../lib/routed-tab';
import {
  Bell,
  ChevronRight,
  Crosshair,
  Database,
  Download,
  FolderOpen,
  Mic,
  Monitor,
  Play,
  Plug,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Square,
} from 'lucide-react';
import { open, save } from '@tauri-apps/plugin-dialog';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { desktop } from '../lib/bridge';
import { applicationVersion } from '../lib/build-info';
import type { Snapshot } from '../lib/types';
import { errorText } from '../lib/utils';
import { navigationLayouts, textSizes, useApp } from '../lib/store';
import type { Diagnostics } from '../lib/generated/Diagnostics';
import { Button } from './ui/button';
import { UpdateSettings } from './AppUpdates';
import { NotificationSettingsPanel } from './Notifications';
import { VoiceSettingsPanel } from './VoiceSettings';
import { ExobiologySettings } from './explorer/ExobiologySettings';
import { PowerplaySettings } from './powerplay/PowerplaySettings';
import { EliteIntelSettings } from './EliteIntelIntegration';
import { useQueryClient } from '@tanstack/react-query';
import { setConsent, type ConsentKey } from '../lib/consent';
import './powerplay/powerplay-intelligence.css';
import './settings.css';
import { aiModel, aiModels } from '../lib/ai-models';

const textSizeLabels: Record<(typeof textSizes)[number], string> = {
  standard: 'Standard',
  large: 'Large',
  'extra-large': 'Extra large',
};
const navigationLabels: Record<(typeof navigationLayouts)[number], string> = {
  auto: 'Automatic',
  expanded: 'Full sidebar',
  rail: 'Icon rail',
};
export type Preferences = {
  external: boolean;
  spansh: boolean;
  ai: boolean;
  model: import('../lib/generated/AiModel').AiModel;
  keyConfigured: boolean;
};
const TacticalHudSettings = lazy(() => import('./tactical-hud/TacticalHudSettings'));
const tacticalSection = 'Tactical HUD — Experimental';
const categories = [
  { name: 'Journal Connection', icon: FolderOpen },
  { name: 'Display & Replay', icon: Monitor },
  { name: 'Notifications & Overlay', icon: Bell },
  { name: tacticalSection, icon: Crosshair },
  { name: 'Voice Announcements', icon: Mic },
  { name: 'Providers & Privacy', icon: ShieldCheck },
  { name: 'Integrations', icon: Plug },
  { name: 'Data & Updates', icon: Database },
] as const;
type Category = (typeof categories)[number]['name'];

type SettingsGroup = {
  title: string;
  summary?: string;
  icon: typeof Settings2;
  content: ReactNode;
  embedded?: boolean;
};

function SettingsDisclosure({
  group,
  expanded,
  toggle,
}: {
  group: SettingsGroup;
  expanded: boolean;
  toggle: () => void;
}) {
  const id = useId();
  const { icon: Icon } = group;
  return (
    <section className="settings-disclosure">
      <h3>
        <button
          type="button"
          id={`${id}-trigger`}
          aria-controls={id}
          aria-label={group.title}
          aria-describedby={group.summary && !expanded ? `${id}-summary` : undefined}
          aria-expanded={expanded}
          onClick={toggle}
        >
          <Icon size={19} aria-hidden="true" />
          <span>
            <strong>{group.title}</strong>
            {group.summary && !expanded && <small id={`${id}-summary`}>{group.summary}</small>}
          </span>
          <ChevronRight size={18} className="settings-chevron" aria-hidden="true" />
        </button>
      </h3>
      <div
        id={id}
        role="region"
        aria-labelledby={`${id}-trigger`}
        hidden={!expanded}
        className={`settings-disclosure-body${group.embedded ? ' settings-embedded' : ''}`}
      >
        {expanded && group.content}
      </div>
    </section>
  );
}

export function Settings({
  initialSection = 'Journal Connection',
  snapshot,
  preferences,
  update,
}: {
  initialSection?: Category;
  snapshot: Snapshot | null;
  preferences: Preferences;
  update: (p: Partial<Preferences>) => void;
}) {
  const queryClient = useQueryClient();
  const [section, setSection] = useState<Category>(initialSection);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  useRoutedTab('Settings', section === tacticalSection ? 'tactical-hud' : '', (tab) => {
    if (tab !== 'tactical-hud') return;
    setSection(tacticalSection);
    setOpenGroup(null);
  });
  const [directoryDraft, setDirectory] = useState<string | null>(null),
    [key, setKey] = useState(''),
    [diagnostics, setDiagnostics] = useState<Diagnostics | null>(null),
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
  const savedDirectory = snapshot?.connection.directory;
  const directory = directoryDraft ?? savedDirectory ?? '';
  const journalOpen = section === 'Journal Connection' && openGroup === 'Journal folder';
  useEffect(() => {
    if (!journalOpen || directoryDraft !== null || savedDirectory) return;
    let cancelled = false;
    void detectJournalDirectory()
      .then((path) => {
        if (!cancelled && path) setDirectory((current) => current ?? path);
      })
      .catch((error) => {
        if (!cancelled) setError(errorText(error));
      });
    return () => {
      cancelled = true;
    };
  }, [journalOpen, directoryDraft, savedDirectory, setError]);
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
    await savePreference(key, value);
    update(state);
  }
  /** Consents go through the shared consent store, so every screen sees the change at once. */
  async function consent(key: ConsentKey, value: boolean, state: Partial<Preferences>) {
    await setConsent(queryClient, key, value);
    update(state);
  }
  const groups: Record<Category, SettingsGroup[]> = {
    'Journal Connection': [
      {
        title: 'Journal folder',
        icon: FolderOpen,
        summary: snapshot?.connection.status ?? 'Starting',
        content: (
          <>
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
                  void action(async () => {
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
                  void action(
                    () => connectJournal(directory.trim()),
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
                  void action(() => disconnectJournal(), 'Journal watcher disconnected.')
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
          </>
        ),
      },
    ],
    'Display & Replay': [
      {
        title: 'Interface',
        icon: Monitor,
        content: (
          <>
            <label className="settings-control-row">
              Text size
              <select
                aria-label="Interface text size"
                value={textSize}
                onChange={(e) => {
                  if (isOneOf(textSizes, e.target.value)) setTextSize(e.target.value);
                }}
              >
                {textSizes.map((size) => (
                  <option key={size} value={size}>
                    {textSizeLabels[size]}
                  </option>
                ))}
              </select>
            </label>
            <label className="settings-control-row">
              Navigation layout
              <select
                aria-label="Navigation layout"
                value={navigation}
                onChange={(e) => {
                  if (isOneOf(navigationLayouts, e.target.value)) setNavigation(e.target.value);
                }}
              >
                {navigationLayouts.map((layout) => (
                  <option key={layout} value={layout}>
                    {navigationLabels[layout]}
                  </option>
                ))}
              </select>
            </label>
            <label className="settings-control-row">
              Compact interface
              <input
                type="checkbox"
                checked={compact}
                onChange={(e) => setCompact(e.target.checked)}
              />
            </label>
          </>
        ),
      },
      {
        title: 'Window',
        icon: Square,
        summary: 'Always on top',
        content: (
          <>
            <label className="check">
              <input
                type="checkbox"
                checked={topmost}
                disabled={!desktop || busy}
                onChange={(e) =>
                  void action(async () => {
                    await getCurrentWindow().setAlwaysOnTop(e.target.checked);
                    setTopmost(e.target.checked);
                  })
                }
              />
              Always on top (this session)
            </label>
            <p className="subtle">The window can be resized and moved to another monitor.</p>
          </>
        ),
      },
      {
        title: 'Simulated Replay',
        icon: Play,
        summary: 'Start or advance a replay',
        content: (
          <>
            <p className="muted">
              Deterministic replay uses a separate simulated state, so your actual inventory is kept
              separate.
            </p>
            <div className="button-row">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void action(
                    () => startDemo(),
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
                  void action(
                    () => advanceDemo(),
                    'Replay advanced: system, materials, and HGE observation updated.',
                  )
                }
              >
                Advance replay
              </Button>
            </div>
          </>
        ),
      },
    ],
    'Notifications & Overlay': [
      {
        title: 'Popup Delivery',
        icon: Bell,
        summary: 'Destination, duration and sound',
        content: <NotificationSettingsPanel section="delivery" />,
      },
      {
        title: 'Discovery Alerts',
        icon: Bell,
        summary: 'Categories and sample collection',
        content: <NotificationSettingsPanel section="categories" />,
      },
      {
        title: 'Game Overlay',
        icon: Monitor,
        summary: 'Monitor, position, size and tests',
        content: <NotificationSettingsPanel section="overlay" />,
      },
    ],
    'Voice Announcements': [
      {
        title: 'Voice and audio',
        icon: Mic,
        summary: 'Voice assignments and local voice library',
        content: (
          <>
            <VoiceSettingsPanel />
          </>
        ),
      },
    ],
    'Providers & Privacy': [
      {
        title: 'EDSM',
        icon: ShieldCheck,
        content: (
          <>
            <label className="check">
              <input
                type="checkbox"
                checked={preferences.external}
                onChange={(e) =>
                  void action(() =>
                    consent('external_opt_in', e.target.checked, { external: e.target.checked }),
                  )
                }
              />
              Allow EDSM system lookups
            </label>
            <p className="subtle">
              Sends queried system names to EDSM. It does not upload your journal, inventory,
              commander identity, or history. Requests refresh on system changes; cached results
              expire after six hours. Explorer also checks plotted route destination names in
              background batches to show EDSM coverage; a missing record does not prove a system was
              never visited.
            </p>
          </>
        ),
      },
      {
        title: 'Spansh',
        icon: ShieldCheck,
        content: (
          <>
            <label className="check">
              <input
                type="checkbox"
                checked={preferences.spansh}
                onChange={(e) =>
                  void action(() =>
                    consent('spansh_opt_in', e.target.checked, { spansh: e.target.checked }),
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
          </>
        ),
      },
      {
        title: 'Powerplay Intelligence',
        icon: ShieldCheck,
        content: (
          <>
            <PowerplaySettings />
          </>
        ),
      },
      {
        title: 'Exobiology Intelligence',
        icon: ShieldCheck,
        content: (
          <>
            <div className="explorer-operations">
              <ExobiologySettings />
            </div>
          </>
        ),
      },
      {
        title: 'OpenAI Assistant',
        icon: ShieldCheck,
        content: (
          <>
            <label className="check">
              <input
                type="checkbox"
                checked={preferences.ai}
                onChange={(e) =>
                  void action(() =>
                    consent('ai_opt_in', e.target.checked, { ai: e.target.checked }),
                  )
                }
              />
              Allow on-demand AI sharing of commander context
            </label>
            <p className="subtle">
              Your submitted question and requested local records are sent to OpenAI. Requests use
              store:false. No request occurs on game events. Inara and EDDN uploads are not
              implemented.
            </p>
            <label className="field">
              API key
              <input
                type="password"
                autoComplete="off"
                aria-label="OpenAI API key"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="Stored in your system credential store"
              />
            </label>
            <div className="button-row">
              <Button
                disabled={!desktop || !key.trim() || busy}
                onClick={() =>
                  void action(async () => {
                    await setAssistantKey(key);
                    setKey('');
                    update({ keyConfigured: true });
                  }, 'API key stored in your system credential store.')
                }
              >
                Store key securely
              </Button>
              <Button
                variant="ghost"
                disabled={!desktop || !preferences.keyConfigured || busy}
                onClick={() =>
                  void action(async () => {
                    await setAssistantKey('');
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
                  void action(() => {
                    const model = aiModel(e.target.value);
                    return preference('ai_model', model, { model });
                  })
                }
              >
                {aiModels.map((model) => (
                  <option key={model}>{model}</option>
                ))}
              </select>
            </label>
            <p className="subtle">
              All journal, inventory, and planning functionality works without an AI key.
            </p>
          </>
        ),
      },
    ],
    [tacticalSection]: [],
    Integrations: [
      {
        title: 'Elite Intel',
        icon: Plug,
        summary: 'Open FrameShift pages from Elite Intel',
        embedded: true,
        content: (
          <>
            <EliteIntelSettings />
          </>
        ),
      },
    ],
    'Data & Updates': [
      {
        title: 'Database & Diagnostics',
        icon: Database,
        summary: 'Backup and diagnostic details',
        content: (
          <>
            <div className="button-row">
              <Button
                variant="outline"
                disabled={!desktop || busy}
                onClick={() =>
                  void action(async () => {
                    const path = await save({
                      title: 'Export SQLite backup',
                      defaultPath: 'frameshift-backup.sqlite',
                      filters: [{ name: 'SQLite backup', extensions: ['sqlite'] }],
                    });
                    if (path) {
                      await exportBackup(path);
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
                onClick={() => void action(async () => setDiagnostics(await readDiagnostics()))}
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
                  {diagnostics.errors.length} recent parse warnings
                </p>
                {diagnostics.errors.map((e, i) => (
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
          </>
        ),
      },
      {
        title: 'Application Updates',
        icon: Download,
        summary: 'Manual and automatic update checks',
        embedded: true,
        content: (
          <>
            <UpdateSettings />
          </>
        ),
      },
      {
        title: 'Build Information',
        icon: Settings2,
        summary: applicationVersion,
        content: (
          <>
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
            </div>
          </>
        ),
      },
    ],
  };

  return (
    <div className="settings-workspace">
      <h1 className="settings-title">Settings</h1>
      <div className="settings-layout">
        <div className="settings-sections" role="group" aria-label="Settings sections">
          {categories.map(({ name, icon: Icon }) => (
            <button
              type="button"
              key={name}
              aria-pressed={section === name}
              onClick={() => {
                if (section !== name) {
                  setSection(name);
                  setOpenGroup(null);
                  setNotice('');
                  setKey('');
                }
              }}
            >
              <Icon size={20} aria-hidden="true" /> <span>{name}</span>
            </button>
          ))}
        </div>
        <div className="settings-category">
          {section === tacticalSection ? (
            <Suspense fallback={<p role="status">Loading Tactical HUD…</p>}>
              <TacticalHudSettings />
            </Suspense>
          ) : (
            <h2>{section}</h2>
          )}
          {groups[section].map((group) => (
            <SettingsDisclosure
              key={group.title}
              group={group}
              expanded={openGroup === group.title}
              toggle={() => {
                setOpenGroup((current) => (current === group.title ? null : group.title));
                setKey('');
              }}
            />
          ))}
          {notice && (
            <div className="info-banner" role="status">
              {notice}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
