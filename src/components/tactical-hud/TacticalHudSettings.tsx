import { useTranslation } from 'react-i18next';
import { useCallback, useState } from 'react';
import { Crosshair } from 'lucide-react';
import { defaults, type Activity } from '../../lib/tactical-hud/model';
import type { AlertId } from '../../lib/tactical-hud/simulation';
import { useHud } from '../../lib/tactical-hud/store';
import { hudErrorText } from '../../lib/tactical-hud/copy';
import { Button } from '../ui/button';
import { Toggle } from './HudControls';
import { MiningIntelligence } from './MiningIntelligence';
import { ExobiologyIntelligence } from './ExobiologyIntelligence';
import { CombatIntelligence } from './CombatIntelligence';
import { AdaptiveHudSettings } from './AdaptiveHudSettings';
import { VrSettings } from './VrSettings';
import { CockpitPreview } from './settings/CockpitPreview';
import { DiagnosticsTab } from './settings/DiagnosticsTab';
import { LayoutEditorTab } from './settings/LayoutEditorTab';
import { NotificationControls } from './settings/NotificationControls';
import { OverviewTab } from './settings/OverviewTab';
import { VisibilityTab } from './settings/VisibilityTab';
import { useLayoutProfiles } from './settings/use-layout-profiles';
import { usePanelEditor } from './settings/use-panel-editor';
import { useSupportReport } from './settings/use-support-report';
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
type Tab = (typeof tabs)[number];
// The tab ids stay English; these are their catalogue keys.
const tabKeys = {
  Overview: 'overview',
  'Layout editor': 'layoutEditor',
  Notifications: 'notifications',
  Visibility: 'visibility',
  Diagnostics: 'diagnostics',
  'Mining Intelligence': 'miningIntelligence',
  'Exobiology Intelligence': 'exobiologyIntelligence',
  'Combat Intelligence': 'combatIntelligence',
  'Adaptive HUD': 'adaptiveHud',
  'Virtual reality': 'virtualReality',
} as const satisfies Record<Tab, string>;

// WHY: default export because it is loaded with React.lazy, which needs one.
export default function TacticalHudSettings() {
  const { t: l10n } = useTranslation('overlay');
  const ready = useHud((state) => state.ready);
  const previewMode = useHud((state) => state.previewMode);
  const update = useHud((state) => state.update);
  const [tab, setTab] = useState<Tab>('Overview');
  const retained = useRetainedTabState(previewMode, setTab);
  const { select, change } = retained.editor;
  return (
    <section className="tactical-hud">
      <SettingsHeader />
      <SettingsTabs tab={tab} choose={setTab} />
      <HudErrorMessage />
      <div
        className="tactical-hud-workbench"
        data-spatial={tab === 'Virtual reality' ? '' : undefined}
        data-exobiology={
          ['Exobiology Intelligence', 'Combat Intelligence', 'Adaptive HUD'].includes(tab)
            ? ''
            : undefined
        }
      >
        <CockpitPreview
          move={(id, x, y) => {
            select(id);
            change(id, { x, y });
          }}
        />
        <section
          className="tactical-hud-inspector"
          aria-label={l10n(`tacticalHudSettings.tab.${tabKeys[tab]}`)}
        >
          <TabContent tab={tab} retained={retained} />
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

function SettingsTabs({ tab, choose }: { tab: Tab; choose: (tab: Tab) => void }) {
  const { t: l10n } = useTranslation('overlay');
  return (
    <nav
      className="tactical-hud-tabs"
      aria-label={l10n('tacticalHudSettings.accessible.tacticalHudSettings')}
    >
      {tabs.map((item) => (
        <button type="button" key={item} aria-pressed={item === tab} onClick={() => choose(item)}>
          {l10n(`tacticalHudSettings.tab.${tabKeys[item]}`)}
        </button>
      ))}
    </nav>
  );
}

function HudErrorMessage() {
  const error = useHud((state) => state.error);
  const failure = useHud((state) =>
    state.synchronisation.phase === 'failed' ? state.synchronisation.lastError : null,
  );
  const statusError = useHud((state) => state.status.error);
  const syncMessage =
    failure &&
    hudErrorText({
      key:
        failure.subsystem === 'artwork'
          ? 'artworkUnavailable'
          : failure.subsystem === 'transport'
            ? 'stateNotDelivered'
            : 'presentationRejected',
    });
  if (!error && !syncMessage && !statusError) return null;
  return (
    <>
      {error && (
        <p className="tactical-hud-error" role="alert">
          {hudErrorText(error)}
        </p>
      )}
      {syncMessage && (
        <p className="tactical-hud-error" role="alert">
          {syncMessage}
        </p>
      )}
      {statusError && (
        <p className="tactical-hud-error" role="alert">
          {statusError}
        </p>
      )}
    </>
  );
}

/**
 * What the tabs keep while another tab is open: the panel being edited, the layout profile form, the support report,
 * the chosen demonstration notification, and the intelligence screens' links to their activity's layout.
 */
function useRetainedTabState(previewMode: Activity, setTab: (tab: Tab) => void) {
  const setPreview = useHud((state) => state.setPreview);
  const editor = usePanelEditor(previewMode);
  const profiles = useLayoutProfiles();
  const report = useSupportReport();
  const [alert, setAlert] = useState<AlertId>('material');
  // WHY: stable callbacks, so the memoised intelligence screens do not re-render with every HUD update.
  const openMiningLayout = useCallback(() => {
    setPreview('mining');
    setTab('Layout editor');
  }, [setPreview, setTab]);
  const openExobiologyLayout = useCallback(() => {
    setPreview('exobiology');
    setTab('Layout editor');
  }, [setPreview, setTab]);
  const openCombatLayout = useCallback(() => {
    setPreview('combat');
    setTab('Layout editor');
  }, [setPreview, setTab]);
  return {
    editor,
    profiles,
    report,
    alert,
    setAlert,
    openLayout: {
      mining: openMiningLayout,
      exobiology: openExobiologyLayout,
      combat: openCombatLayout,
    },
  };
}

type Retained = ReturnType<typeof useRetainedTabState>;

function TabContent({ tab, retained }: { tab: Tab; retained: Retained }) {
  const { editor, profiles, report, alert, setAlert, openLayout } = retained;
  switch (tab) {
    case 'Overview':
      return <OverviewTab />;
    case 'Layout editor':
      return <LayoutEditorTab editor={editor} profiles={profiles} />;
    case 'Notifications':
      return <NotificationControls />;
    case 'Visibility':
      return <VisibilityTab />;
    case 'Diagnostics':
      return <DiagnosticsTab report={report} alert={alert} setAlert={setAlert} />;
    case 'Mining Intelligence':
      return <MiningIntelligence openLayout={openLayout.mining} />;
    case 'Exobiology Intelligence':
      return <ExobiologyIntelligence openLayout={openLayout.exobiology} />;
    case 'Combat Intelligence':
      return <CombatIntelligence openLayout={openLayout.combat} />;
    case 'Adaptive HUD':
      return <AdaptiveHudSettings />;
    case 'Virtual reality':
      return <VrSettings />;
  }
}

function SettingsHeader() {
  const { t: l10n } = useTranslation('overlay');
  const enabled = useHud((state) => state.config.enabled);
  const update = useHud((state) => state.update);
  return (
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
        checked={enabled}
        change={(next) => update((current) => ({ ...current, enabled: next }))}
      />
    </header>
  );
}
