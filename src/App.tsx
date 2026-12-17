import { useTacticalHudRuntime } from './lib/tactical-hud/store';
import { useEffect, useRef, useState, useLayoutEffect } from 'react';
import {
  Activity,
  Swords,
  Flag,
  Compass,
  ArrowRight,
  Boxes,
  ClipboardList,
  Globe2,
  Home,
  Orbit,
  Play,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Search,
  Settings2,
  Shield,
  Ship,
  Sparkles,
  Users,
  Wifi,
  X,
  Bell,
  Box,
} from 'lucide-react';
import { desktop, refreshSnapshot, subscribe } from './lib/bridge';
import { useStartup } from './lib/startup';
import { readPreference } from './lib/preferences';
import { assistantKeyConfigured } from './lib/assistant';
import { listBuilds } from './lib/saved-builds';
import {
  advanceDemo,
  connectJournal,
  detectJournalDirectory,
  selectCommander,
  startDemo,
} from './lib/journal-connection';
import { applicationVersion, previewBuild } from './lib/build-info';
import { useApp } from './lib/store';
import type { Page } from './lib/types';
import type { Build } from './lib/builder';
import { shipName } from './lib/catalog';
import { localizedErrorText } from './lib/localized-text';
import { Button } from './components/ui/button';
import { Dashboard } from './components/Dashboard';
import { Materials, Engineers, Missions } from './components/Inventory';
import { SystemSearch } from './components/SystemSearch';
import { ShipBuilder } from './components/ShipBuilder';
import { Hge, Mining } from './components/Galaxy';
import { Assistant } from './components/Assistant';
import { Settings, type Preferences } from './components/Settings';
import { JournalSyncStatus } from './components/JournalSyncStatus';
import { EliteIntelRuntime } from './components/EliteIntelIntegration';
import { useHgeCandidates } from './lib/hge-candidates';
import { NotificationsHost } from './components/Notifications';
import { ArrivalAlerts } from './components/ArrivalAlerts';
import { UpdateBanner } from './components/AppUpdates';
import { appUpdates } from './lib/updates';
import { PowerplayOperations } from './components/PowerplayOperations';
import { SurfaceTrackerLauncher } from './components/SurfaceTracker';
import { useTranslation } from 'react-i18next';
import { useDisplayFormat } from './localization/use-display-format';
import { pageNameKeys } from './lib/page-names';
import { connectionStatusKeys } from './lib/journal-connection';
import { useMiningSpots } from './lib/mining-spots';
import { Commodities } from './components/Commodities';
import { MarketAlerts, MarketAlertMonitor } from './components/MarketAlerts';
import { MarketUtilities } from './components/MarketUtilities';
import { FleetCarrier } from './components/FleetCarrier';
import { OperationsCockpit } from './components/OperationsCockpit';
import { OperationsRuntime } from './components/OperationsRuntime';
import { NavigationWorkspace } from './components/NavigationWorkspace';
import { NavigationRuntime } from './components/NavigationRuntime';
import { useTauriEvent } from './lib/use-tauri-event';
import { useSettingsStorage } from './lib/settings-storage';
import { ExplorerOperations } from './components/ExplorerOperations';
import { ExplorerNotifications } from './components/explorer/ExplorerNotifications';
import { PowerplayIntelligenceRuntime } from './components/powerplay/PowerplayIntelligenceRuntime';
import { aiModel, defaultAiModel } from './lib/ai-models';
type NavigationKey = import('i18next').ParseKeys<'navigation'>;

const navigation = [
  { name: 'Dashboard', title: 'pages.dashboard', icon: Home },
  {
    name: 'Live Galaxy',
    title: 'pages.systemSearch',
    icon: Search,
    section: 'sections.galaxyIntelligence',
  },
  { name: 'HGE Finder', title: 'pages.hgeFinder', icon: Radar },
  { name: 'Missions', title: 'pages.missions', icon: ClipboardList },
  { name: 'Materials', title: 'pages.materials', icon: Boxes },
  { name: 'Commodities', title: 'pages.commodities', icon: Box },
  {
    name: 'Engineers',
    title: 'pages.engineering',
    icon: Shield,
    section: 'sections.operations',
  },
  { name: 'Ships & Builds', title: 'pages.shipsBuilds', icon: Ship },
  { name: 'Mining', title: 'pages.mining', icon: Orbit },
  { name: 'Combat Operations', title: 'pages.combatOperations', icon: Swords },
  { name: 'Navigation', title: 'pages.navigation', icon: Compass },
  { name: 'Explorer', title: 'pages.explorer', icon: Compass },
  { name: 'Powerplay', title: 'pages.powerplay', icon: Flag },
  { name: 'Fleet Carrier', title: 'pages.fleetCarrier', icon: Ship },
  {
    name: 'AI Search',
    title: 'pages.aiSearch',
    icon: Sparkles,
    // WHY: the button also shows an "AI" tag, so its accessible name includes it.
    accessible: 'aria.aiSearchAi',
    section: 'sections.utilities',
  },
  { name: 'Market Alerts', title: 'pages.marketAlerts', icon: Bell },
  { name: 'Galaxy Map', title: 'pages.galaxyMap', icon: Globe2 },
  { name: 'Settings', title: 'settings', icon: Settings2 },
] satisfies {
  name: Page;
  title: NavigationKey;
  accessible?: NavigationKey;
  icon: typeof Home;
  section?: NavigationKey;
}[];
export function App() {
  const { t: l10n, i18n } = useTranslation('navigation');
  const format = useDisplayFormat();
  useTacticalHudRuntime();
  const [navigationSettingsRequest, setNavigationSettingsRequest] = useState(0);
  useTauriEvent('navigation-settings', () => {
    useApp.getState().setPage('Navigation');
    setNavigationSettingsRequest((n) => n + 1);
  });
  const [carrierSettingsRequest, setCarrierSettingsRequest] = useState(0);
  useTauriEvent('carrier-settings', () => {
    useApp.getState().setPage('Fleet Carrier');
    setCarrierSettingsRequest((n) => n + 1);
  });
  useEffect(() => appUpdates.start(), []);
  const page = useApp((s) => s.page),
    setPage = useApp((s) => s.setPage),
    snapshot = useApp((s) => s.snapshot),
    setSnapshot = useApp((s) => s.setSnapshot),
    selected = useApp((s) => s.selected),
    select = useApp((s) => s.select),
    compact = useApp((s) => s.compact),
    textSize = useApp((s) => s.textSize),
    navigationMode = useApp((s) => s.navigation),
    setNavigation = useApp((s) => s.setNavigation),
    error = useApp((s) => s.error),
    setError = useApp((s) => s.setError);
  const eventCount = snapshot?.state.events_processed ?? 0;
  const phase = useStartup((state) => state.phase);
  const settingsReady = useSettingsStorage((state) => state.hydrated);
  const connectionStatus = snapshot?.connection.status;
  const startupError = desktop && phase === 'error';
  const starting = desktop && (!snapshot || phase !== 'ready');
  const connecting = connectionStatus === 'Importing';
  const watching = settingsReady && connectionStatus === 'Watching';
  const connectionLabel = l10n(
    startupError
      ? 'app.text.connectionError'
      : connectionStatus
        ? connectionStatusKeys[connectionStatus]
        : 'app.text.starting',
  );
  const lastSync = snapshot?.connection.last_sync;
  const syncTime = lastSync ? format.timestamp(lastSync) : l10n('app.text.notObserved');
  const [preferences, setPreferences] = useState<Preferences>({
      external: false,
      spansh: false,
      ai: false,
      model: defaultAiModel,
      keyConfigured: false,
    }),
    [builds, setBuilds] = useState<Build[]>([]),
    [initialQuestion, setInitialQuestion] = useState(''),
    [detected, setDetected] = useState<string | null>(null);
  const [aiDraft, setAiDraft] = useState<Build | null>(null);
  const [narrow, setNarrow] = useState(
    () => window.matchMedia('(max-width: 1100px), (max-aspect-ratio: 4/5)').matches,
  );
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1100px), (max-aspect-ratio: 4/5)');
    const update = () => setNarrow(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const rail = navigationMode === 'rail' || (navigationMode === 'auto' && narrow);
  const activeId =
    selected && snapshot?.state.commanders[selected] ? selected : snapshot?.state.active;
  const c = activeId ? snapshot?.state.commanders[activeId] : undefined;
  const demo = snapshot?.demo ?? !desktop;
  const buildContext = `${activeId ?? 'local'}:${demo}`;
  const currentBuildContext = useRef(buildContext);
  useLayoutEffect(() => {
    currentBuildContext.current = buildContext;
  }, [buildContext]);
  // Another commander or mode shows no builds until its own have loaded.
  const [shownBuildContext, setShownBuildContext] = useState(buildContext);
  if (shownBuildContext !== buildContext) {
    setShownBuildContext(buildContext);
    setBuilds([]);
  }
  useEffect(() => {
    if (desktop && settingsReady && c?.id)
      void selectCommander(c.id).catch((e) => setError(localizedErrorText(i18n, e)));
  }, [c?.id, demo, settingsReady, setError, i18n]);
  const settingsError = useSettingsStorage((s) => s.error);
  useEffect(() => {
    if (settingsError) setError(settingsError);
  }, [settingsError, setError]);
  const hgeCandidates = useHgeCandidates(c, demo, preferences.spansh);
  const miningSpots = useMiningSpots(c, demo, preferences.spansh);
  const arrivalAlerts = useApp((s) => s.arrivalAlerts);
  useEffect(() => {
    let disposed = false,
      unlisten: (() => void) | undefined;
    void (async () => {
      try {
        const stop = await subscribe((s) => {
          if (!disposed) setSnapshot(s);
        });
        if (disposed) {
          stop();
          return;
        }
        unlisten = stop;
        const initial = await refreshSnapshot();
        if (!disposed) setSnapshot(initial);
      } catch (e) {
        if (!disposed) setError(localizedErrorText(i18n, e));
      }
    })();
    void Promise.all([
      readPreference('external_opt_in'),
      readPreference('ai_opt_in'),
      readPreference('ai_model'),
      readPreference('spansh_opt_in'),
    ])
      .then(([external, ai, model, spansh]) => {
        if (!disposed) {
          setPreferences((current) => ({
            ...current,
            external: !!external,
            spansh: !!spansh,
            ai: !!ai,
            model: aiModel(model),
          }));
        }
      })
      .catch((e) => {
        if (!disposed) setError(localizedErrorText(i18n, e));
      });
    void assistantKeyConfigured()
      .then((keyConfigured) => {
        if (!disposed) setPreferences((current) => ({ ...current, keyConfigured }));
      })
      .catch((e) => {
        if (!disposed) setError(localizedErrorText(i18n, e));
      });
    void detectJournalDirectory()
      .then((directory) => {
        if (!disposed) setDetected(directory);
      })
      .catch((e) => {
        if (!disposed) setError(localizedErrorText(i18n, e));
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [setSnapshot, setError, i18n]);
  async function refreshBuilds() {
    const context = buildContext;
    const next = await listBuilds(activeId ?? null);
    if (currentBuildContext.current === context) setBuilds(next);
  }
  useEffect(() => {
    let disposed = false;
    void listBuilds(activeId ?? null)
      .then((b) => {
        if (!disposed) setBuilds(b);
      })
      .catch((e) => setError(localizedErrorText(i18n, e)));
    return () => {
      disposed = true;
    };
  }, [activeId, demo, setError, i18n]);
  async function act(task: () => Promise<unknown>) {
    try {
      await task();
    } catch (e) {
      setError(localizedErrorText(i18n, e));
    }
  }
  function ask(q: string) {
    setInitialQuestion(q);
    setPage('AI Search');
  }
  const currentShip = c?.current_ship ? c.ships[c.current_ship] : null;
  function content() {
    const settingsPage = page === 'Settings' || page === 'Data';
    if (!settingsReady || (!settingsPage && starting)) {
      return startupError ? null : <p role="status">{connectionLabel}</p>;
    }
    switch (page) {
      case 'Navigation':
        return (
          <NavigationWorkspace
            key={`${c?.id}:${demo}`}
            c={c}
            demo={demo}
            settingsRequest={navigationSettingsRequest}
          />
        );
      case 'Combat Operations':
        return <OperationsCockpit key={`${c?.id}:${demo}`} c={c} demo={demo} kind="combat" />;
      case 'Explorer':
        return (
          <ExplorerOperations
            key={`${c?.id}:${demo}`}
            c={c}
            demo={demo}
            external={preferences.external}
          />
        );
      case 'Commodities':
        return (
          <Commodities
            key={`${c?.id}:${demo}`}
            c={c}
            demo={demo}
            spanshEnabled={preferences.spansh}
            aiReady={preferences.ai && preferences.keyConfigured && desktop && !demo}
            model={preferences.model}
          />
        );
      case 'Market Alerts':
        return <MarketAlerts c={c} demo={demo} />;
      case 'Powerplay':
        return <PowerplayOperations key={`${c?.id}:${demo}`} c={c} demo={demo} />;
      case 'Galaxy Map':
        return <MarketUtilities page={page} c={c} />;
      case 'Fleet Carrier':
        return (
          <FleetCarrier
            key={`${c?.id}:${demo}`}
            c={c}
            demo={demo}
            settingsRequest={carrierSettingsRequest}
          />
        );
      case 'Dashboard':
        return (
          <Dashboard
            c={c}
            demo={demo}
            ask={ask}
            externalEnabled={preferences.external}
            aiAvailable={preferences.ai && preferences.keyConfigured && desktop}
            spanshEnabled={preferences.spansh}
            hgeCandidates={hgeCandidates}
            miningSpots={miningSpots}
          />
        );
      case 'Materials':
        return <Materials c={c} demo={demo} builds={builds} />;
      case 'Ships & Builds':
        return (
          <ShipBuilder
            c={c}
            demo={demo}
            builds={builds}
            refreshBuilds={refreshBuilds}
            initialDraft={aiDraft}
            consumeDraft={() => setAiDraft(null)}
          />
        );
      case 'Engineers':
        return (
          <Engineers
            c={c}
            demo={demo}
            builds={builds}
            openBuild={(build) => {
              setAiDraft(structuredClone(build));
              useApp.getState().setBuilderTab('Build planner');
              useApp.getState().setPage('Ships & Builds');
            }}
          />
        );
      case 'Missions':
        return <Missions c={c} demo={demo} enabled={preferences.external} />;
      case 'Live Galaxy':
      case 'Components':
      case 'Traders':
        return (
          <SystemSearch
            key={`${c?.id}:${demo}`}
            c={c}
            demo={demo}
            enabled={preferences.external}
            spanshEnabled={preferences.spansh}
            legacyMode={
              page === 'Components'
                ? 'Outfitting'
                : page === 'Traders'
                  ? 'Stations & Services'
                  : undefined
            }
          />
        );
      case 'HGE Finder':
        return (
          <Hge
            c={c}
            demo={demo}
            enabled={preferences.external}
            spanshEnabled={preferences.spansh}
          />
        );
      case 'Mining':
        return <Mining c={c} demo={demo} spanshEnabled={preferences.spansh} />;
      case 'AI Search':
        return (
          <Assistant
            c={c}
            demo={demo}
            initialQuestion={initialQuestion}
            enabled={preferences.ai}
            keyConfigured={preferences.keyConfigured}
            model={preferences.model}
            applyDraft={(build) => {
              setAiDraft(build);
              setPage('Ships & Builds');
            }}
          />
        );
      case 'Data':
      case 'Settings':
        return (
          <Settings
            key={page}
            initialSection={page === 'Data' ? 'Data & Updates' : 'Journal Connection'}
            snapshot={snapshot}
            preferences={preferences}
            update={(p) => setPreferences((prev) => ({ ...prev, ...p }))}
          />
        );
    }
  }
  return (
    <div
      className={`app-shell command-skin ${compact ? 'compact' : ''} text-${textSize} ${rail ? 'nav-rail' : 'nav-expanded'} ${page === 'Dashboard' ? 'dashboard-active' : ''} ${page === 'Ships & Builds' ? 'ships-active' : ''} ${['Commodities', 'Market Alerts'].includes(page) ? 'market-active' : ''}`}
    >
      <header className="topbar">
        <button
          className="navigation-toggle"
          disabled={!settingsReady}
          aria-label={
            rail
              ? l10n('app.accessible.expandNavigation')
              : l10n('app.accessible.collapseNavigation')
          }
          aria-expanded={!rail}
          title={rail ? l10n('app.title.expandNavigation') : l10n('app.title.collapseNavigation')}
          onClick={() => setNavigation(rail ? 'expanded' : 'rail')}
        >
          {rail ? <PanelLeftOpen size={22} /> : <PanelLeftClose size={22} />}
        </button>
        <div className="brand">
          <BrandMark />
          <span>
            FrameShift <b>{l10n('app.text.command')}</b>
          </span>
          <small>{applicationVersion}</small>
          {previewBuild && (
            <span className="preview-build-tag">
              v{applicationVersion.split('-')[0]}
              {l10n('app.text.preview')}
              <small>{applicationVersion}</small>
            </span>
          )}
        </div>
        <div className="top-telemetry">
          <label className="commander-select">
            <Users size={14} />
            <select
              aria-label={l10n('app.accessible.commanderProfile')}
              value={activeId ?? ''}
              onChange={(e) => select(e.target.value || null)}
            >
              <option value="">
                {c ? l10n('app.option.followingActiveCommander') : l10n('app.option.noCommander')}
              </option>
              {Object.values(snapshot?.state.commanders ?? {}).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.mode}
                </option>
              ))}
            </select>
          </label>
          <span className="credits" title={l10n('app.title.estimateReconcilesLoadgame')}>
            {c?.credits == null ? l10n('app.text.unknownCredits') : format.decimal(c.credits)}{' '}
            <small>Cr</small>
          </span>
          <span className="header-location">
            <Ship size={13} />
            {currentShip?.ShipName || shipName(currentShip?.Ship)}
          </span>
          <span className="header-location">
            <Orbit size={13} />
            {c?.system?.StarSystem || l10n('app.text.locationUnknown')}
          </span>
          {['Commodities', 'Market Alerts'].includes(page) && (
            <span
              className="market-header-journal"
              title={l10n('app.message.lastSync', { time: syncTime })}
            >
              <Activity size={12} />
              {l10n('app.text.journal')}
              {demo ? l10n('app.text.simulated') : connectionLabel}
            </span>
          )}
        </div>
      </header>
      <aside className="sidebar">
        <nav aria-label={l10n('app.accessible.mainNavigation')}>
          {navigation.map(({ name, title, accessible, icon: Icon, section }) => (
            <div key={name}>
              {section && <div className="nav-section">{l10n(section)}</div>}
              <button
                className={`nav-item ${page === name || (['Components', 'Traders'].includes(page) && name === 'Live Galaxy') || (page === 'Data' && name === 'Settings') ? 'active' : ''}`}
                aria-current={
                  page === name || (page === 'Data' && name === 'Settings') ? 'page' : undefined
                }
                aria-label={accessible ? l10n(accessible) : i18n.t(pageNameKeys[name])}
                title={l10n(title)}
                onClick={() => setPage(name)}
              >
                <Icon size={18} />
                <span>{l10n(title)}</span>
                {name === 'AI Search' && <span className="optional-tag">AI</span>}
              </button>
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="command-sidebar-motto">
            <span>{l10n('app.text.explore')}</span>
            <span>{l10n('app.text.build')}</span>
            <span>{l10n('app.text.trade')}</span>
            <span>{l10n('app.text.fight')}</span>
            <span>{l10n('app.text.discover')}</span>
          </div>
          <span>
            {l10n('app.text.galaxy')}
            <br />
            <b>{l10n('app.text.oneCommand')}</b>
          </span>
          <div className="sidebar-accent" />
          <small>{l10n('app.text.localFirstJournal')}</small>
        </div>
      </aside>
      <div className="workspace">
        <div className="connection-bar">
          <div className="source-pills">
            <span className="source-caption">{l10n('app.text.dataSources')}</span>
            <span
              className={`source-pill ${snapshot?.connection.status === 'Watching' ? 'live' : ''}`}
            >
              <Activity size={12} />
              {l10n('app.text.journalSource')}
            </span>
            <span
              className="source-pill inara-reference"
              title={l10n('app.title.bundledEngineerPortraits')}
            >
              <Globe2 size={10} />
              {l10n('app.text.inaraReference')}
            </span>
            <span className={`source-pill ${preferences.external ? 'enabled' : ''}`}>
              <Wifi size={12} />
              EDSM {preferences.external ? l10n('app.text.enabled') : l10n('app.text.off')}
            </span>
            <span
              className={`source-pill ${preferences.spansh ? 'enabled' : ''}`}
              title={l10n('app.title.demandCommunitySearches')}
            >
              <Globe2 size={10} />
              Spansh {preferences.spansh ? l10n('app.text.enabled') : l10n('app.text.off')}
            </span>
            <span className="source-note">{l10n('app.text.noJournalUploads')}</span>
          </div>
          <JournalSyncStatus
            connection={snapshot?.connection}
            starting={starting}
            failed={startupError}
            hasCommander={Boolean(c)}
            followingLive={Boolean(c && snapshot?.state.active === c.id)}
          />
        </div>
        {demo && (
          <div className="demo-banner">
            <span>
              <Play size={13} />{' '}
              {desktop ? l10n('app.text.simulatedReplay') : l10n('app.text.browserPreview')}
              {l10n('app.text.allCommanderRecords')}
            </span>
            {snapshot?.state.active ? (
              <button onClick={() => void act(advanceDemo)}>
                {l10n('app.action.advanceReplay')}
                <ArrowRight size={13} />
              </button>
            ) : (
              <button onClick={() => void act(startDemo)}>
                {l10n('app.action.loadReplay')}
                <ArrowRight size={13} />
              </button>
            )}
          </div>
        )}
        <main>
          <UpdateBanner />
          {startupError && <p role="alert">{l10n('app.text.storageStartupFailed')}</p>}
          {!startupError && connectionStatus === 'Error' && snapshot?.connection.message && (
            <p role="alert">{snapshot.connection.message}</p>
          )}
          {!c &&
            page === 'Dashboard' &&
            !starting &&
            !connecting &&
            connectionStatus !== 'Watching' && (
              <div className="onboarding">
                <div className="onboarding-icon">
                  <Radar size={32} />
                </div>
                <div>
                  <div className="eyebrow">{l10n('app.text.welcomeCommander')}</div>
                  <h2>{l10n('app.heading.connectGalaxy')}</h2>
                  <p>{l10n('app.text.importEliteDangerous')}</p>
                  {detected && <small>{l10n('app.text.journalFolderDetected')}</small>}
                </div>
                <div className="onboarding-actions">
                  <Button
                    onClick={() => {
                      if (detected) void act(() => connectJournal(detected));
                      else setPage('Settings');
                    }}
                  >
                    {detected
                      ? l10n('app.action.importDetectedJournals')
                      : l10n('app.action.connectJournals')}
                  </Button>
                  <Button variant="outline" onClick={() => void act(startDemo)}>
                    <Play size={14} />
                    {l10n('app.action.trySimulatedReplay')}
                  </Button>
                </div>
              </div>
            )}
          <SurfaceTrackerLauncher />
          {content()}
        </main>
        <footer className="status-footer">
          <span>
            <Shield size={11} />{' '}
            {demo ? l10n('app.text.simulatedData') : l10n('app.text.localJournalData')}
          </span>
          <span>
            {l10n('app.message.eventsProcessed', {
              count: eventCount,
              displayCount: format.integer(eventCount),
            })}
          </span>
          <span>
            {l10n('app.text.footerData')} <b>›</b>
            {l10n('app.text.insight')}
            <b>›</b>
            {l10n('app.text.preparation')}
            <b>›</b>
            {l10n('app.text.further')}
          </span>
        </footer>
      </div>
      <NotificationsHost c={c} demo={demo} watching={watching} />
      <OperationsRuntime
        c={c}
        demo={demo}
        watching={watching}
        active={c?.id === snapshot?.state.active}
      />
      <NavigationRuntime
        c={c}
        demo={demo}
        watching={watching}
        active={c?.id === snapshot?.state.active}
      />
      <ArrivalAlerts
        c={c}
        demo={demo}
        watching={watching}
        enabled={arrivalAlerts}
        spanshEnabled={preferences.spansh}
        miningSpots={miningSpots}
      />
      <EliteIntelRuntime page={page} />
      <MarketAlertMonitor c={c} demo={demo} />
      <ExplorerNotifications c={c} demo={demo} watching={watching} />
      <PowerplayIntelligenceRuntime c={c} demo={demo} watching={watching} />
      {error && !startupError && (
        <div className="error-toast" role="alert">
          <span>{error}</span>
          <button aria-label={l10n('app.accessible.dismissError')} onClick={() => setError(null)}>
            <X size={17} />
          </button>
        </div>
      )}
    </div>
  );
}
function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 40 44" fill="currentColor" aria-hidden="true">
      <path d="m3 4 14 12v9L7 18Zm34 0L23 16v9l10-7ZM17 27l-8-6 2 9 6 7Zm6 0 8-6-2 9-6 7ZM18 18h4v24l-2-2-2 2ZM16 10l4-5 4 5-4 5Z" />
    </svg>
  );
}
