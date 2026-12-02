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
  c?: Commander;
  demo: boolean;
  ask: (q: string) => void;
  externalEnabled?: boolean;
  aiAvailable?: boolean;
  spanshEnabled?: boolean;
  hgeCandidates?: HgeCandidateScan;
  miningSpots?: MiningSpotScan;
}) {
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
          <span className="eyebrow">DASHBOARD</span>
          <span className="console-context">Ship information console</span>
        </div>
        {!!c?.explorer?.route?.Route?.length && (
          <Button variant="ghost" size="sm" onClick={() => navigate('Explorer')}>
            <MapPin size={14} />
            Explorer route · {c.explorer.route.Route.length} waypoints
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
          {customize ? 'Done' : 'Customize'}
        </Button>
      </div>
      {customize && (
        <section
          id="console-preferences"
          className="layout-toolbar console-preferences"
          aria-label="Dashboard preferences"
        >
          <label>
            Spacing
            <select
              aria-label="Dashboard spacing"
              value={density}
              onChange={(e) => {
                if (isOneOf(densities, e.target.value)) setDensity(e.target.value);
              }}
            >
              {densities.map((d) => (
                <option key={d} value={d}>
                  {d === 'compact' ? 'Compact' : 'Comfortable'}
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
            Show unlisted station services
          </label>
          <Button size="sm" variant="outline" onClick={useApp.getState().saveLayout}>
            Save layout
          </Button>
          <Button size="sm" variant="ghost" onClick={useApp.getState().restoreLayout}>
            Load saved
          </Button>
          <Button size="sm" variant="ghost" onClick={useApp.getState().resetLayout}>
            Reset default
          </Button>
          {previous != null && (
            <Button size="sm" variant="ghost" onClick={exportPrevious}>
              <Download size={14} />
              Export previous layout
            </Button>
          )}
        </section>
      )}
      <MaterialCollectionNotice c={c} demo={demo} />
      <div className="dashboard-grid command-grid console-grid">
        <div className={style('banner')}>
          <Panel
            title="COMMANDER / SHIP"
            icon={Users}
            action={<ConsoleArtworkStatus kind="system" />}
          >
            <CurrentShipBanner c={c} reference />
          </Panel>
        </div>
        <div className={style('system')}>
          <Panel title="CURRENT SYSTEM" icon={MapPin} action={<ConsoleSystemCounts c={c} />}>
            <ConsoleSystem c={c} demo={demo} />
          </Panel>
        </div>
        <div className={style('station')}>
          <DockedLocation c={c} demo={demo} externalEnabled={externalEnabled} />
        </div>
        <div className={style('ai')}>
          <Panel
            title="AI SEARCH / ASSISTANT"
            icon={Sparkles}
            action={
              <span className="console-ai-status">
                {aiAvailable ? 'Available on demand' : 'Optional · configure in Settings'}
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
                  placeholder="Ask about systems, services, engineering…"
                  aria-label="AI quick search"
                />
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Open AI search"
                  type="submit"
                  disabled={!query.trim()}
                >
                  <ArrowRight size={18} />
                </Button>
              </form>
              <div className="quick-prompts" aria-label="Assistant suggestions">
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
