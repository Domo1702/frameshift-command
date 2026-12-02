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
import { command, desktop, subscribe } from './lib/bridge';
import { applicationVersion, previewBuild } from './lib/build-info';
import { useApp } from './lib/store';
import type { Page, Snapshot } from './lib/types';
import type { Build } from './lib/builder';
import { shipName } from './lib/catalog';
import { errorText, formatNumber, formatTime } from './lib/utils';
import { Button } from './components/ui/button';
import { Dashboard } from './components/Dashboard';
import { Materials, Engineers, Missions } from './components/Inventory';
import { SystemSearch } from './components/SystemSearch';
import { ShipBuilder } from './components/ShipBuilder';
import { Hge, Mining } from './components/Galaxy';
import { Assistant } from './components/Assistant';
import { Settings, type Preferences } from './components/Settings';
import { EliteIntelRuntime } from './components/EliteIntelIntegration';
import { useHgeCandidates } from './lib/hge-candidates';
import { NotificationsHost } from './components/Notifications';
import { ArrivalAlerts } from './components/ArrivalAlerts';
import { UpdateBanner } from './components/AppUpdates';
import { appUpdates } from './lib/updates';
import { PowerplayOperations } from './components/PowerplayOperations';
import { SurfaceTrackerLauncher } from './components/SurfaceTracker';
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
import type { CommandName } from './lib/generated/commands';
const navigation: { name: Page; label?: string; icon: typeof Home; section?: string }[] = [
  { name: 'Dashboard', icon: Home },
  { name: 'Live Galaxy', label: 'System Search', icon: Search, section: 'GALAXY INTELLIGENCE' },
  { name: 'HGE Finder', icon: Radar },
  { name: 'Missions', icon: ClipboardList },
  { name: 'Materials', icon: Boxes },
  { name: 'Commodities', icon: Box },
  { name: 'Engineers', label: 'Engineering', icon: Shield, section: 'OPERATIONS' },
  { name: 'Ships & Builds', icon: Ship },
  { name: 'Mining', icon: Orbit },
  { name: 'Combat Operations', icon: Swords },
  { name: 'Navigation', icon: Compass },
  { name: 'Explorer', icon: Compass },
  { name: 'Powerplay', icon: Flag },
  { name: 'Fleet Carrier', icon: Ship },
  { name: 'AI Search', icon: Sparkles, section: 'UTILITIES' },
  { name: 'Market Alerts', icon: Bell },
  { name: 'Galaxy Map', icon: Globe2 },
  { name: 'Settings', icon: Settings2 },
];
export function App() {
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
    if (desktop && c?.id)
      void command('select_commander', { id: c.id }).catch((e) => setError(errorText(e)));
  }, [c?.id, demo, setError]);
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
        const initial = await command<Snapshot>('get_snapshot');
        if (!disposed) setSnapshot(initial);
      } catch (e) {
        if (!disposed) setError(errorText(e));
      }
    })();
    void Promise.all([
      command<boolean | null>('get_preference', { key: 'external_opt_in' }),
      command<boolean | null>('get_preference', { key: 'ai_opt_in' }),
      command<string | null>('get_preference', { key: 'ai_model' }),
      command<boolean>('api_key_configured'),
      command<string | null>('detect_directory'),
      command<boolean | null>('get_preference', { key: 'spansh_opt_in' }),
    ])
      .then(([external, ai, model, keyConfigured, directory, spansh]) => {
        if (!disposed) {
          setPreferences({
            external: !!external,
            spansh: !!spansh,
            ai: !!ai,
            model: aiModel(model),
            keyConfigured,
          });
          setDetected(directory);
        }
      })
      .catch((e) => {
        if (!disposed) setError(errorText(e));
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [setSnapshot, setError]);
  async function refreshBuilds() {
    const context = buildContext;
    const next = await command<Build[]>('list_builds', { commanderId: activeId ?? null });
    if (currentBuildContext.current === context) setBuilds(next);
  }
  useEffect(() => {
    let disposed = false;
    void command<Build[]>('list_builds', { commanderId: activeId ?? null })
      .then((b) => {
        if (!disposed) setBuilds(b);
      })
      .catch((e) => setError(errorText(e)));
    return () => {
      disposed = true;
    };
  }, [activeId, demo, setError]);
  async function act(name: CommandName, args = {}) {
    try {
      await command(name, args);
    } catch (e) {
      setError(errorText(e));
    }
  }
  function ask(q: string) {
    setInitialQuestion(q);
    setPage('AI Search');
  }
  const currentShip = c?.current_ship ? c.ships[c.current_ship] : null;
  function content() {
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
          aria-label={rail ? 'Expand navigation' : 'Collapse navigation'}
          aria-expanded={!rail}
          title={rail ? 'Expand navigation' : 'Collapse navigation'}
          onClick={() => setNavigation(rail ? 'expanded' : 'rail')}
        >
          {rail ? <PanelLeftOpen size={22} /> : <PanelLeftClose size={22} />}
        </button>
        <div className="brand">
          <BrandMark />
          <span>
            FrameShift <b>Command</b>
          </span>
          <small>{applicationVersion}</small>
          {previewBuild && (
            <span className="preview-build-tag">
              v{applicationVersion.split('-')[0]} PREVIEW <small>{applicationVersion}</small>
            </span>
          )}
        </div>
        <div className="top-telemetry">
          <label className="commander-select">
            <Users size={14} />
            <select
              aria-label="Commander profile"
              value={activeId ?? ''}
              onChange={(e) => select(e.target.value || null)}
            >
              <option value="">{c ? 'Following active commander' : 'No commander'}</option>
              {Object.values(snapshot?.state.commanders ?? {}).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.mode}
                </option>
              ))}
            </select>
          </label>
          <span className="credits" title="Estimate reconciles on LoadGame">
            {formatNumber(c?.credits)} <small>Cr</small>
          </span>
          <span className="header-location">
            <Ship size={13} />
            {currentShip?.ShipName || shipName(currentShip?.Ship)}
          </span>
          <span className="header-location">
            <Orbit size={13} />
            {c?.system?.StarSystem || 'Location unknown'}
          </span>
          {['Commodities', 'Market Alerts'].includes(page) && (
            <span
              className="market-header-journal"
              title={`Last sync: ${formatTime(snapshot?.connection.last_sync)}`}
            >
              <Activity size={12} />
              Journal · {demo ? 'Simulated' : (snapshot?.connection.status ?? 'Starting')}
            </span>
          )}
        </div>
      </header>
      <aside className="sidebar">
        <nav aria-label="Main navigation">
          {navigation.map(({ name, label, icon: Icon, section }) => (
            <div key={name}>
              {section && <div className="nav-section">{section}</div>}
              <button
                className={`nav-item ${page === name || (['Components', 'Traders'].includes(page) && name === 'Live Galaxy') || (page === 'Data' && name === 'Settings') ? 'active' : ''}`}
                aria-current={
                  page === name || (page === 'Data' && name === 'Settings') ? 'page' : undefined
                }
                aria-label={name === 'AI Search' ? 'AI Search AI' : name}
                title={label ?? name}
                onClick={() => setPage(name)}
              >
                <Icon size={18} />
                <span>{label ?? name}</span>
                {name === 'AI Search' && <span className="optional-tag">AI</span>}
              </button>
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="command-sidebar-motto">
            <span>EXPLORE</span>
            <span>BUILD</span>
            <span>TRADE</span>
            <span>FIGHT</span>
            <span>DISCOVER</span>
          </div>
          <span>
            Your galaxy.
            <br />
            <b>One command.</b>
          </span>
          <div className="sidebar-accent" />
          <small>Local first. Journal driven.</small>
        </div>
      </aside>
      <div className="workspace">
        <div className="connection-bar">
          <div className="source-pills">
            <span className="source-caption">Data sources:</span>
            <span
              className={`source-pill ${snapshot?.connection.status === 'Watching' ? 'live' : ''}`}
            >
              <Activity size={12} />
              Journal
            </span>
            <span
              className="source-pill inara-reference"
              title="Bundled engineer portraits and requirements; no Inara account/API connection."
            >
              <Globe2 size={10} />
              Inara · reference
            </span>
            <span className={`source-pill ${preferences.external ? 'enabled' : ''}`}>
              <Wifi size={12} />
              EDSM {preferences.external ? 'enabled' : 'off'}
            </span>
            <span
              className={`source-pill ${preferences.spansh ? 'enabled' : ''}`}
              title="On-demand community searches, subject to your Spansh setting."
            >
              <Globe2 size={10} />
              Spansh {preferences.spansh ? 'enabled' : 'off'}
            </span>
            <span className="source-note">No journal uploads</span>
          </div>
          <div className="sync-status">
            <span>Last sync: {formatTime(snapshot?.connection.last_sync)}</span>
            <span
              className={`connection-state ${snapshot?.connection.status === 'Watching' ? 'live' : ''}`}
            >
              <i />
              {snapshot?.connection.status ?? 'Starting'}
            </span>
          </div>
        </div>
        {demo && (
          <div className="demo-banner">
            <span>
              <Play size={13} /> {desktop ? 'SIMULATED REPLAY' : 'BROWSER PREVIEW'} · All commander
              records shown here are simulated.
            </span>
            {snapshot?.state.active ? (
              <button onClick={() => void act('advance_demo')}>
                Advance replay <ArrowRight size={13} />
              </button>
            ) : (
              <button onClick={() => void act('start_demo')}>
                Load replay <ArrowRight size={13} />
              </button>
            )}
          </div>
        )}
        <main>
          <UpdateBanner />
          {!c && page === 'Dashboard' && (
            <div className="onboarding">
              <div className="onboarding-icon">
                <Radar size={32} />
              </div>
              <div>
                <div className="eyebrow">WELCOME, COMMANDER</div>
                <h2>Connect your galaxy.</h2>
                <p>
                  Import Elite Dangerous journals to reconstruct your commander, then follow every
                  new event as it arrives.
                </p>
                {detected && <small>Journal folder detected on this computer.</small>}
              </div>
              <div className="onboarding-actions">
                <Button
                  onClick={() => {
                    if (detected) void act('connect_journal', { directory: detected });
                    else setPage('Settings');
                  }}
                >
                  {detected ? 'Import detected journals' : 'Connect journals'}
                </Button>
                <Button variant="outline" onClick={() => void act('start_demo')}>
                  <Play size={14} />
                  Try simulated replay
                </Button>
              </div>
            </div>
          )}
          <SurfaceTrackerLauncher />
          {content()}
        </main>
        <footer className="status-footer">
          <span>
            <Shield size={11} /> {demo ? 'SIMULATED DATA' : 'LOCAL JOURNAL DATA'}
          </span>
          <span>{formatNumber(snapshot?.state.events_processed ?? 0)} events processed</span>
          <span>
            DATA <b>›</b> INSIGHT <b>›</b> PREPARATION <b>›</b> FURTHER
          </span>
        </footer>
      </div>
      <NotificationsHost c={c} demo={demo} watching={snapshot?.connection.status === 'Watching'} />
      <OperationsRuntime
        c={c}
        demo={demo}
        watching={snapshot?.connection.status === 'Watching'}
        active={c?.id === snapshot?.state.active}
      />
      <NavigationRuntime
        c={c}
        demo={demo}
        watching={snapshot?.connection.status === 'Watching'}
        active={c?.id === snapshot?.state.active}
      />
      <ArrivalAlerts
        c={c}
        demo={demo}
        watching={snapshot?.connection.status === 'Watching'}
        enabled={arrivalAlerts}
        spanshEnabled={preferences.spansh}
        miningSpots={miningSpots}
      />
      <EliteIntelRuntime page={page} />
      <MarketAlertMonitor c={c} demo={demo} />
      <ExplorerNotifications
        c={c}
        demo={demo}
        watching={snapshot?.connection.status === 'Watching'}
      />
      <PowerplayIntelligenceRuntime
        c={c}
        demo={demo}
        watching={snapshot?.connection.status === 'Watching'}
      />
      {error && (
        <div className="error-toast" role="alert">
          <span>{error}</span>
          <button aria-label="Dismiss error" onClick={() => setError(null)}>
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
