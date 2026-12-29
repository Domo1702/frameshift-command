import { MarketSettings } from './MarketSettings';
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
import { useTranslation } from 'react-i18next';
import type { english } from '../localization/catalogues';
import { LanguageSettings } from './LanguageSettings';
import { isLocale } from '../localization/locale-registry';
import { messageText, readLocalizedMessage } from '../localization/messages';
import { useRoutedTab } from '../lib/routed-tab';
import { connectionStatusKeys } from '../lib/journal-connection';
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
import { localizedErrorText } from '../lib/localized-text';
import { navigationLayouts, textSizes, useApp } from '../lib/store';
import type { Diagnostics } from '../lib/generated/Diagnostics';
import { Button } from './ui/button';
import { RecorderSettings } from './RecorderSettings';
import { UpdateSettings } from './AppUpdates';
import { JournalPerformanceSettings } from './JournalPerformanceSettings';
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

export type Preferences = {
  external: boolean;
  spansh: boolean;
  ai: boolean;
  model: import('../lib/generated/AiModel').AiModel;
  keyConfigured: boolean;
};
const TacticalHudSettings = lazy(() => import('./tactical-hud/TacticalHudSettings'));
const tacticalSection = 'Tactical HUD — Experimental';
const languageSection = 'Language & Voice';
const categories = [
  { name: 'Journal Connection', icon: FolderOpen },
  { name: 'Display & Replay', icon: Monitor },
  { name: 'Notifications & Overlay', icon: Bell },
  { name: tacticalSection, icon: Crosshair },
  { name: languageSection, icon: Settings2 },
  { name: 'Voice Announcements', icon: Mic },
  { name: 'Providers & Privacy', icon: ShieldCheck },
  { name: 'Integrations', icon: Plug },
  { name: 'Data & Updates', icon: Database },
] as const;
const categoryKeys = {
  'Journal Connection': 'journal',
  'Display & Replay': 'display',
  'Notifications & Overlay': 'notifications',
  'Tactical HUD — Experimental': 'tacticalHud',
  'Voice Announcements': 'announcements',
  'Providers & Privacy': 'providers',
  Integrations: 'integrations',
  'Data & Updates': 'data',
} as const;
type Category = (typeof categories)[number]['name'];

type SettingsGroup = {
  id: keyof typeof english.settings.groups;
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
  const { t } = useTranslation('settings');
  const title = t(`groups.${group.id}`);
  const { icon: Icon } = group;
  return (
    <section className="settings-disclosure">
      <h3>
        <button
          type="button"
          id={`${id}-trigger`}
          aria-controls={id}
          aria-label={title}
          aria-describedby={group.summary && !expanded ? `${id}-summary` : undefined}
          aria-expanded={expanded}
          onClick={toggle}
        >
          <Icon size={19} aria-hidden="true" />
          <span>
            <strong>{title}</strong>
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
  const { t: l10n, i18n } = useTranslation(['settings', 'navigation']);
  const connectionError = readLocalizedMessage(snapshot?.connection.presentation);
  const categoryName = (category: Category) =>
    category === languageSection
      ? l10n('language.title')
      : l10n(`categories.${categoryKeys[category]}`);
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
  const journalOpen = section === 'Journal Connection' && openGroup === 'journalFolder';
  useEffect(() => {
    if (!journalOpen || directoryDraft !== null || savedDirectory) return;
    let cancelled = false;
    void detectJournalDirectory()
      .then((path) => {
        if (!cancelled && path) setDirectory((current) => current ?? path);
      })
      .catch((error) => {
        if (!cancelled) setError(localizedErrorText(i18n, error));
      });
    return () => {
      cancelled = true;
    };
  }, [journalOpen, directoryDraft, savedDirectory, setError, i18n]);
  async function action(fn: () => Promise<unknown>, success?: string) {
    setBusy(true);
    try {
      await fn();
      if (success) setNotice(success);
    } catch (e) {
      setError(localizedErrorText(i18n, e));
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
  // The watcher's state (`Watching`, `Importing`) in words, as the header names it.
  const connectionStatus = snapshot?.connection.status;
  const connectionLabel = connectionStatus
    ? l10n(`navigation:${connectionStatusKeys[connectionStatus]}`)
    : l10n('settings.text.starting');
  const groups: Record<Category, SettingsGroup[]> = {
    'Journal Connection': [
      {
        id: 'journalFolder',
        icon: FolderOpen,
        summary: connectionLabel,
        content: (
          <>
            <label className="field">
              {l10n('settings.text.eliteDangerousJournal')}
              <input
                aria-label={l10n('settings.accessible.journalDirectory')}
                value={directory}
                onChange={(e) => setDirectory(e.target.value)}
                placeholder={l10n('settings.placeholder.savedGamesFrontier')}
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
                      title: l10n('dialog.selectJournal'),
                    });
                    if (typeof selected === 'string') setDirectory(selected);
                  })
                }
              >
                <FolderOpen size={15} />
                {l10n('settings.action.browse')}
              </Button>
              <Button
                disabled={!desktop || !directory.trim() || busy}
                onClick={() =>
                  void action(() => connectJournal(directory.trim()), l10n('notice.importStarted'))
                }
              >
                {l10n('settings.action.importWatch')}
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  void action(() => disconnectJournal(), l10n('notice.watcherDisconnected'))
                }
              >
                {l10n('settings.action.disconnect')}
              </Button>
            </div>
            <p className="subtle">
              {l10n('settings.text.status')}
              {connectionLabel}
              {l10n('settings.text.importingHistoricalRecords')}
            </p>
            {snapshot?.connection.message && (
              <p className="error-line">
                {connectionError && isLocale(i18n.language)
                  ? messageText(i18n, i18n.language, connectionError)
                  : snapshot.connection.message}
              </p>
            )}
          </>
        ),
      },
      {
        id: 'journalPerformance',
        icon: Settings2,
        content: <JournalPerformanceSettings connection={snapshot?.connection} />,
      },
    ],
    'Display & Replay': [
      {
        id: 'interface',
        icon: Monitor,
        content: (
          <>
            <label className="settings-control-row">
              {l10n('settings.text.textSize')}
              <select
                aria-label={l10n('settings.accessible.interfaceTextSize')}
                value={textSize}
                onChange={(e) => {
                  if (isOneOf(textSizes, e.target.value)) setTextSize(e.target.value);
                }}
              >
                {textSizes.map((size) => (
                  <option key={size} value={size}>
                    {l10n(`preferences.textSize.${size === 'extra-large' ? 'extraLarge' : size}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="settings-control-row">
              {l10n('settings.text.navigationLayout')}
              <select
                aria-label={l10n('settings.accessible.navigationLayout')}
                value={navigation}
                onChange={(e) => {
                  if (isOneOf(navigationLayouts, e.target.value)) setNavigation(e.target.value);
                }}
              >
                {navigationLayouts.map((layout) => (
                  <option key={layout} value={layout}>
                    {l10n(`preferences.navigation.${layout}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="settings-control-row">
              {l10n('settings.text.compactInterface')}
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
        id: 'window',
        icon: Square,
        summary: l10n('groupDescriptions.detailAlwaysOnTop'),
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
              {l10n('settings.text.alwaysTopSession')}
            </label>
            <p className="subtle">{l10n('settings.text.windowCanResized')}</p>
          </>
        ),
      },
      {
        id: 'simulatedReplay',
        icon: Play,
        summary: l10n('groupDescriptions.detailStartOrAdvance'),
        content: (
          <>
            <p className="muted">{l10n('settings.text.deterministicReplayUses')}</p>
            <div className="button-row">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void action(() => startDemo(), l10n('notice.replayLoaded'))}
              >
                <Play size={15} />
                {l10n('settings.action.startSimulatedReplay')}
              </Button>
              <Button
                variant="outline"
                disabled={!snapshot?.demo || !snapshot.state.active || busy}
                onClick={() => void action(() => advanceDemo(), l10n('notice.replayAdvanced'))}
              >
                {l10n('settings.action.advanceReplay')}
              </Button>
            </div>
          </>
        ),
      },
    ],
    'Notifications & Overlay': [
      {
        id: 'popupDelivery',
        icon: Bell,
        summary: l10n('groupDescriptions.detailDestinationDurationAnd'),
        content: <NotificationSettingsPanel section="delivery" />,
      },
      {
        id: 'discoveryAlerts',
        icon: Bell,
        summary: l10n('groupDescriptions.detailCategoriesAndSample'),
        content: <NotificationSettingsPanel section="categories" />,
      },
      {
        id: 'gameOverlay',
        icon: Monitor,
        summary: l10n('groupDescriptions.detailMonitorPositionSize'),
        content: <NotificationSettingsPanel section="overlay" />,
      },
    ],
    [languageSection]: [],
    'Voice Announcements': [
      {
        id: 'voiceAndAudio',
        icon: Mic,
        summary: l10n('groupDescriptions.detailVoiceAssignmentsAnd'),
        content: (
          <>
            <VoiceSettingsPanel />
          </>
        ),
      },
    ],
    'Providers & Privacy': [
      { id: 'intelligence', icon: ShieldCheck, content: <MarketSettings /> },
      {
        id: 'edsm',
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
              {l10n('settings.text.allowEdsmSystem')}
            </label>
            <p className="subtle">{l10n('settings.text.sendsQueriedSystem')}</p>
          </>
        ),
      },
      {
        id: 'spansh',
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
              {l10n('settings.text.allowSpanshNearby')}
            </label>
            <p className="subtle">{l10n('settings.text.searchesShareReference')}</p>
          </>
        ),
      },
      {
        id: 'powerplayIntelligence',
        icon: ShieldCheck,
        content: (
          <>
            <PowerplaySettings />
          </>
        ),
      },
      {
        id: 'exobiologyIntelligence',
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
        id: 'openaiAssistant',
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
              {l10n('settings.text.allowDemandAi')}
            </label>
            <p className="subtle">{l10n('settings.text.submittedQuestionRequested')}</p>
            <label className="field">
              {l10n('settings.text.apiKey')}
              <input
                type="password"
                autoComplete="off"
                aria-label={l10n('settings.accessible.openaiApiKey')}
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder={l10n('settings.placeholder.storedSystemCredential')}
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
                  }, l10n('notice.apiKeyStored'))
                }
              >
                {l10n('settings.action.storeKeySecurely')}
              </Button>
              <Button
                variant="ghost"
                disabled={!desktop || !preferences.keyConfigured || busy}
                onClick={() =>
                  void action(async () => {
                    await setAssistantKey('');
                    update({ keyConfigured: false });
                  }, l10n('notice.apiKeyRemoved'))
                }
              >
                {l10n('settings.action.removeKey')}
              </Button>
            </div>
            <span className="evidence">
              {preferences.keyConfigured
                ? l10n('settings.text.keyConfigured')
                : l10n('settings.text.noApiKey')}
            </span>
            <label className="field">
              {l10n('settings.text.model')}
              <select
                aria-label={l10n('settings.accessible.aiModel')}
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
            <p className="subtle">{l10n('settings.text.allJournalInventory')}</p>
          </>
        ),
      },
    ],
    [tacticalSection]: [],
    Integrations: [
      {
        id: 'eliteIntel',
        icon: Plug,
        summary: l10n('groupDescriptions.detailOpenFrameShiftPages'),
        embedded: true,
        content: (
          <>
            <EliteIntelSettings />
          </>
        ),
      },
    ],
    'Data & Updates': [
      ...(desktop
        ? [
            {
              id: 'support' as const,
              icon: ShieldCheck,
              summary: l10n('bundle.title'),
              content: <RecorderSettings />,
            },
          ]
        : []),
      {
        id: 'databaseAndDiagnostics',
        icon: Database,
        summary: l10n('groupDescriptions.detailBackupAndDiagnostic'),
        content: (
          <>
            <div className="button-row">
              <Button
                variant="outline"
                disabled={!desktop || busy}
                onClick={() =>
                  void action(async () => {
                    const path = await save({
                      title: l10n('dialog.exportBackup'),
                      defaultPath: 'frameshift-backup.sqlite',
                      filters: [{ name: l10n('dialog.backupFilter'), extensions: ['sqlite'] }],
                    });
                    if (path) {
                      await exportBackup(path);
                      setNotice(l10n('notice.backupExported'));
                    }
                  })
                }
              >
                {l10n('settings.action.exportSqliteBackup')}
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void action(async () => setDiagnostics(await readDiagnostics()))}
              >
                <RefreshCw size={14} />
                {l10n('settings.action.readDiagnostics')}
              </Button>
            </div>

            {diagnostics && (
              <div className="diagnostics">
                <p>
                  {l10n('settings.message.database', { database_path: diagnostics.database_path })}
                </p>
                <p>
                  {l10n('settings.message.journalEventsProcessed', {
                    events_processed: diagnostics.events_processed,
                    value2: ' ',
                    length: diagnostics.errors.length,
                  })}
                </p>
                {diagnostics.errors.map((e, i) => (
                  <p className="error-line" key={i}>
                    {e.message} · {e.source} @ {e.position}
                  </p>
                ))}
                <details>
                  <summary>{l10n('settings.text.fullDiagnostics')}</summary>
                  <pre>{JSON.stringify(diagnostics, null, 2)}</pre>
                </details>
              </div>
            )}
            <p className="subtle">{l10n('settings.text.sqliteUsesAtomic')}</p>
          </>
        ),
      },
      {
        id: 'applicationUpdates',
        icon: Download,
        summary: l10n('groupDescriptions.detailManualAndAutomatic'),
        embedded: true,
        content: (
          <>
            <UpdateSettings />
          </>
        ),
      },
      {
        id: 'buildInformation',
        icon: Settings2,
        summary: applicationVersion,
        content: (
          <>
            <div className="data-lines">
              <div>
                <span>{l10n('settings.text.application')}</span>
                <strong>FrameShift Command {applicationVersion}</strong>
              </div>
              <div>
                <span>{l10n('settings.text.runtime')}</span>
                <strong>
                  {desktop
                    ? l10n('settings.text.tauriWindowsNative')
                    : l10n('settings.text.browserPreviewSimulated')}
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
      <h1 className="settings-title">{l10n('navigation:settings')}</h1>
      <div className="settings-layout">
        <div className="settings-sections" role="group" aria-label={l10n('sections')}>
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
              <Icon size={20} aria-hidden="true" /> <span>{categoryName(name)}</span>
            </button>
          ))}
        </div>
        <div className="settings-category">
          {section === tacticalSection ? (
            <Suspense fallback={<p role="status">{l10n('settings.text.loadingTacticalHud')}</p>}>
              <TacticalHudSettings />
            </Suspense>
          ) : (
            <h2>{categoryName(section)}</h2>
          )}
          {section === languageSection && <LanguageSettings />}
          {groups[section].map((group) => (
            <SettingsDisclosure
              key={group.id}
              group={group}
              expanded={openGroup === group.id}
              toggle={() => {
                setOpenGroup((current) => (current === group.id ? null : group.id));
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
