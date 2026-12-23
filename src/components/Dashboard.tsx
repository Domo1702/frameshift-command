import { useTranslation } from 'react-i18next';
import { isOneOf } from '../lib/closed-sets';
import { useState } from 'react';
import { ArrowRight, Download, MapPin, Settings2, Sparkles, Users } from 'lucide-react';
import { useApp, type WidgetId } from '../lib/store';
import type { Commander } from '../lib/types';
import type { HgeCandidateScan } from '../lib/hge-candidates';
import type { MiningSpotScan } from '../lib/mining-spots';
import { Button } from './ui/button';
import { Panel } from './ui/panel';
import { CurrentShipBanner } from './CurrentShipBanner';
import { ConsoleSystem, ConsoleSystemCounts } from './ConsoleSystem';
import { ConsoleArtworkStatus } from './ConsoleArtworkStatus';
import { DockedLocation } from './DockedLocation';
import { RecentDiscoveries } from './Notifications';
import { MaterialCollectionNotice } from './MaterialCollectionNotice';

const densities = ['compact', 'comfortable'] as const;
export { EngineersSummary } from './EngineersSummary';

export function Dashboard({
  c,
  demo,
  ask,
  externalEnabled = false,
  aiAvailable = false,
}: {
  c?: Commander | undefined;
  demo: boolean;
  ask: (q: string) => void;
  externalEnabled?: boolean;
  aiAvailable?: boolean;
  spanshEnabled?: boolean;
  hgeCandidates?: HgeCandidateScan;
  miningSpots?: MiningSpotScan;
}) {
  const { t: l10n } = useTranslation('dashboard');
  const [customize, setCustomize] = useState(false),
    [query, setQuery] = useState('');
  const navigate = useApp((s) => s.setPage),
    layout = useApp((s) => s.layout);
  const density = useApp((s) => s.consoleDensity),
    setDensity = useApp((s) => s.setConsoleDensity);
  const showUnavailable = useApp((s) => s.showUnavailableServices),
    setShowUnavailable = useApp((s) => s.setShowUnavailableServices);
  const previous = useApp((s) => s.previousDashboardLayout);
  function exportPrevious() {
    const state = useApp.getState();
    const url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              layout: state.previousDashboardLayout,
              savedLayout: state.previousSavedDashboardLayout,
            },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      ),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'frameshift-previous-dashboard-layout.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function submit(question: string) {
    if (question.trim()) ask(question.trim());
  }
  const style = (id: WidgetId) => `widget widget-${id} size-${layout.sizes[id] ?? 'normal'}`;
  return (
    <div className={`command-console dashboard-redesign ship-console density-${density}`}>
      <div className="console-toolbar">
        <div>
          <span className="eyebrow">{l10n('dashboard.text.dashboard')}</span>
          <span className="console-context">{l10n('dashboard.text.shipInformationConsole')}</span>
        </div>
        {!!c?.explorer?.route?.Route?.length && (
          <Button variant="ghost" size="sm" onClick={() => navigate('Explorer')}>
            <MapPin size={14} />
            {l10n('dashboard.action.explorerRoute')}
            {c.explorer.route.Route.length}
            {l10n('dashboard.action.waypoints')}
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={customize}
          aria-controls="console-preferences"
          onClick={() => setCustomize(!customize)}
        >
          <Settings2 size={15} />
          {customize ? l10n('dashboard.action.done') : l10n('dashboard.action.customize')}
        </Button>
      </div>
      {customize && (
        <section
          id="console-preferences"
          className="layout-toolbar console-preferences"
          aria-label={l10n('dashboard.accessible.dashboardPreferences')}
        >
          <label>
            {l10n('dashboard.text.spacing')}
            <select
              aria-label={l10n('dashboard.accessible.dashboardSpacing')}
              value={density}
              onChange={(e) => {
                if (isOneOf(densities, e.target.value)) setDensity(e.target.value);
              }}
            >
              {densities.map((d) => (
                <option key={d} value={d}>
                  {d === 'compact'
                    ? l10n('dashboard.option.compact')
                    : l10n('dashboard.option.comfortable')}
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={showUnavailable}
              onChange={(e) => setShowUnavailable(e.target.checked)}
            />
            {l10n('dashboard.text.showUnlistedStation')}
          </label>
          <Button size="sm" variant="outline" onClick={useApp.getState().saveLayout}>
            {l10n('dashboard.action.saveLayout')}
          </Button>
          <Button size="sm" variant="ghost" onClick={useApp.getState().restoreLayout}>
            {l10n('dashboard.action.loadSaved')}
          </Button>
          <Button size="sm" variant="ghost" onClick={useApp.getState().resetLayout}>
            {l10n('dashboard.action.resetDefault')}
          </Button>
          {previous != null && (
            <Button size="sm" variant="ghost" onClick={exportPrevious}>
              <Download size={14} />
              {l10n('dashboard.action.exportPreviousLayout')}
            </Button>
          )}
        </section>
      )}
      <MaterialCollectionNotice c={c} demo={demo} />
      <div className="dashboard-grid command-grid console-grid">
        <div className={style('banner')}>
          <Panel
            title={l10n('dashboard.title.commanderShip')}
            icon={Users}
            action={<ConsoleArtworkStatus kind="system" />}
          >
            <CurrentShipBanner c={c} reference />
          </Panel>
        </div>
        <div className={style('system')}>
          <Panel
            title={l10n('dashboard.title.currentSystem')}
            icon={MapPin}
            action={<ConsoleSystemCounts c={c} />}
          >
            <ConsoleSystem c={c} demo={demo} />
          </Panel>
        </div>
        <div className={style('station')}>
          <DockedLocation c={c} demo={demo} externalEnabled={externalEnabled} />
        </div>
        <div className={style('ai')}>
          <Panel
            title={l10n('dashboard.title.aiSearchAssistant')}
            icon={Sparkles}
            action={
              <span className="console-ai-status">
                {aiAvailable
                  ? l10n('dashboard.text.availableDemand')
                  : l10n('dashboard.text.optionalConfigureSettings')}
              </span>
            }
          >
            <div className="console-ai-content">
              <form
                className="search-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit(query);
                }}
              >
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={l10n('dashboard.placeholder.askAboutSystems')}
                  aria-label={l10n('dashboard.accessible.aiQuickSearch')}
                />
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={l10n('dashboard.accessible.openAiSearch')}
                  type="submit"
                  disabled={!query.trim()}
                >
                  <ArrowRight size={18} />
                </Button>
              </form>
              <div
                className="quick-prompts"
                aria-label={l10n('dashboard.accessible.assistantSuggestions')}
              >
                {['Nearest material trader', 'What services are available here?'].map((q) => (
                  <button key={q} onClick={() => submit(q)}>
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </Panel>
        </div>
      </div>
      <RecentDiscoveries c={c} demo={demo} />
    </div>
  );
}
