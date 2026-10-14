import { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Boxes,
  ClipboardList,
  EyeOff,
  Globe2,
  MapPin,
  Pickaxe,
  LayoutDashboard,
  Maximize2,
  Orbit,
  Radar,
  Settings2,
  Shield,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useApp, type WidgetId } from '../lib/store';
import type { Commander, JournalRecord, Page } from '../lib/types';
import { formatNumber } from '../lib/utils';
import { Button } from './ui/button';
import { Panel } from './ui/panel';
import { EngineerPortrait } from './EngineerPortrait';
import { EngineerDistance } from './EngineerDistance';
import { groupEngineers } from '../lib/engineer-distances';
import { EngineerRequirements } from './EngineerRequirements';
import { CommandSystem, CommandTraders } from './CommandOverview';
import { shipName } from '../lib/catalog';
import { engineerSpecialties } from '../lib/engineers';
import { Empty, MaterialsSummary, SignalRows } from './records';
import type { HgeCandidateScan } from '../lib/hge-candidates';
import type { MiningSpotScan } from '../lib/mining-spots';
import { NearbyMiningSpots } from './NearbyMiningSpots';
import { DashboardMissions } from './DashboardMissions';
import { CurrentShipBanner } from './CurrentShipBanner';
import { PredictedHgeCandidates } from './PredictedHgeCandidates';
import { CandidateSystemName } from './Nearby';
const titles: Record<WidgetId, string> = {
  banner: 'Commander Banner',
  candidates: 'Predicted HGE Candidates',
  opportunities: 'Mining Opportunities',
  system: 'Current System',
  commander: 'Commander Summary',
  hge: 'HGE Signals',
  mining: 'Mining Hotspots',
  materials: 'Materials Watchlist',
  engineers: 'Engineers',
  traders: 'Traders',
  missions: 'Active Missions',
  ai: 'AI Search',
  outlook: 'Galaxy Outlook',
};
const icons = {
  banner: Users,
  candidates: Radar,
  opportunities: Pickaxe,
  system: MapPin,
  commander: Users,
  hge: Radar,
  mining: Globe2,
  materials: Boxes,
  engineers: Shield,
  traders: Globe2,
  missions: ClipboardList,
  ai: Sparkles,
  outlook: Globe2,
};
const pages: Record<WidgetId, Page> = {
  banner: 'Ships & Builds',
  candidates: 'HGE Finder',
  opportunities: 'Mining',
  system: 'Live Galaxy',
  commander: 'Materials',
  hge: 'HGE Finder',
  mining: 'Mining',
  materials: 'Materials',
  engineers: 'Engineers',
  traders: 'Traders',
  missions: 'Missions',
  ai: 'AI Search',
  outlook: 'Live Galaxy',
};
export function Dashboard({
  c,
  demo,
  ask,
  spanshEnabled = false,
  hgeCandidates,
  miningSpots,
}: {
  c?: Commander;
  demo: boolean;
  ask: (q: string) => void;
  spanshEnabled?: boolean;
  hgeCandidates?: HgeCandidateScan;
  miningSpots?: MiningSpotScan;
}) {
  const [customize, setCustomize] = useState(false);
  const [query, setQuery] = useState('');
  const layout = useApp((s) => s.layout),
    navigate = useApp((s) => s.setPage),
    move = useApp((s) => s.move),
    resize = useApp((s) => s.resize),
    hide = useApp((s) => s.hide),
    save = useApp((s) => s.saveLayout),
    restore = useApp((s) => s.restoreLayout),
    reset = useApp((s) => s.resetLayout);
  function content(id: WidgetId) {
    switch (id) {
      case 'banner':
        return <CurrentShipBanner c={c} />;
      case 'candidates':
        return (
          <PredictedHgeCandidates scan={hgeCandidates} c={c} demo={demo} enabled={spanshEnabled} />
        );
      case 'opportunities':
        return <NearbyMiningSpots scan={miningSpots} c={c} demo={demo} enabled={spanshEnabled} />;
      case 'system':
        return <CommandSystem c={c} demo={demo} />;
      case 'commander':
        return c ? (
          <>
            <div className="commander-name">{c.name}</div>
            <div className="eyebrow">{c.mode}</div>
            <div className="data-lines">
              <div>
                <span>Known ships</span>
                <strong>{Object.keys(c.ships).length}</strong>
              </div>
              <div>
                <span>Recorded material types</span>
                <strong>{Object.keys(c.materials).length}</strong>
              </div>
              <div>
                <span>Unlocked engineers</span>
                <strong>
                  {Object.values(c.engineers).filter((e) => e.Progress === 'Unlocked').length}
                </strong>
              </div>
              <div>
                <span>Credits estimate</span>
                <strong>{formatNumber(c.credits)} Cr</strong>
              </div>
            </div>
            <p className="subtle">
              Credits reconcile at LoadGame; transactions outside the supported event set may be
              missing.
            </p>
          </>
        ) : (
          <Empty text="No commander imported" page="Settings" />
        );
      case 'materials':
        return <MaterialsSummary c={c} />;
      case 'hge':
        return <SignalRows c={c} demo={demo} />;
      case 'engineers':
        return <EngineersSummary c={c} compact />;
      case 'mining':
        return <NearbyMiningSpots scan={miningSpots} c={c} demo={demo} enabled={spanshEnabled} />;
      case 'traders':
        return (
          <CommandTraders
            key={`${c?.id}:${c?.system?.StarSystem}:${demo}:${spanshEnabled}`}
            c={c}
            demo={demo}
            enabled={spanshEnabled}
          />
        );
      case 'missions':
        return <DashboardMissions c={c} />;
      case 'ai':
        return (
          <>
            <form
              className="search-form"
              onSubmit={(e) => {
                e.preventDefault();
                ask(query);
              }}
            >
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ask anything about the galaxy, ships, materials…"
                aria-label="AI quick search"
              />
              <Button size="icon" variant="ghost" aria-label="Open AI search" type="submit">
                <ArrowRight size={18} />
              </Button>
            </form>
            <div className="quick-prompts">
              {[
                'Need Selenium',
                'Best FSD engineering',
                'Nearest HGE',
                `Build for ${shipName(c?.current_ship ? c.ships[c.current_ship]?.Ship : 'python')} mining`,
              ].map((q) => (
                <button key={q} onClick={() => ask(q)}>
                  {q}
                </button>
              ))}
            </div>
          </>
        );
      case 'outlook':
        return (
          <div className="command-outlook">
            <img src="/art/command-orbit.png" alt="" />
            <div>
              <span>REAL DATA.</span>
              <span>REAL PREPARATION.</span>
              <strong>A BRIGHTER GALAXY AHEAD.</strong>
              <i />
            </div>
          </div>
        );
    }
  }
  return (
    <div className="command-console dashboard-redesign">
      <div className="page-heading dashboard-heading">
        <div>
          <div className="eyebrow">COMMAND OVERVIEW</div>
          <h1>
            Dashboard<span className="heading-slash"> / </span>
            <span className="muted heading-subtitle">Your galaxy. Organised.</span>
          </h1>
          <p className="dashboard-intro">Your commander, local intelligence and next priorities.</p>
        </div>
        <Button variant="outline" onClick={() => setCustomize(!customize)}>
          <Settings2 size={15} />
          {customize ? 'Done' : 'Customize'}
        </Button>
      </div>
      {customize && (
        <div className="layout-toolbar">
          <span>
            <LayoutDashboard size={16} /> Arrange, resize, or hide panels
          </span>
          <Button size="sm" variant="outline" onClick={save}>
            Save layout
          </Button>
          <Button size="sm" variant="ghost" onClick={restore}>
            Load saved
          </Button>
          <Button size="sm" variant="ghost" onClick={reset}>
            Reset default
          </Button>
          {layout.hidden.map((id) => (
            <Button key={id} size="sm" variant="outline" onClick={() => hide(id)}>
              Show {titles[id]}
            </Button>
          ))}
        </div>
      )}
      <div className="dashboard-grid command-grid">
        {layout.order
          .filter((id) => !layout.hidden.includes(id))
          .map((id) => (
            <div key={id} className={`widget widget-${id} size-${layout.sizes[id] ?? 'normal'}`}>
              {customize && (
                <div className="widget-controls">
                  <button aria-label={`Move ${titles[id]} earlier`} onClick={() => move(id, -1)}>
                    <ArrowUp size={13} />
                  </button>
                  <button aria-label={`Move ${titles[id]} later`} onClick={() => move(id, 1)}>
                    <ArrowDown size={13} />
                  </button>
                  <button aria-label={`Resize ${titles[id]}`} onClick={() => resize(id)}>
                    <Maximize2 size={13} />
                  </button>
                  <button aria-label={`Hide ${titles[id]}`} onClick={() => hide(id)}>
                    <EyeOff size={13} />
                  </button>
                </div>
              )}
              {id === 'banner' ? (
                content(id)
              ) : (
                <Panel
                  title={titles[id]}
                  icon={icons[id]}
                  action={
                    <div className="dashboard-panel-actions">
                      {id === 'system' && c?.system?.StarSystem && (
                        <CandidateSystemName name={c.system.StarSystem} compact heading />
                      )}
                      <button
                        className="panel-link"
                        title={
                          id === 'engineers'
                            ? 'Open engineers and unlock progress'
                            : `Open ${pages[id]}`
                        }
                        onClick={() => navigate(pages[id])}
                        aria-label={`Open ${pages[id]}`}
                      >
                        {id === 'missions' && (
                          <span>
                            {
                              Object.values(c?.missions ?? {}).filter((m) => m.status === 'Active')
                                .length
                            }{' '}
                            active
                          </span>
                        )}
                        {id === 'engineers' && (
                          <span>
                            {
                              Object.values(c?.engineers ?? {}).filter(
                                (e) => e.Progress === 'Unlocked',
                              ).length
                            }{' '}
                            / {Object.keys(c?.engineers ?? {}).length}
                          </span>
                        )}
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  }
                >
                  {id === 'candidates' && (
                    <p className="dashboard-panel-description">
                      Matching faction conditions and recent community reports.
                    </p>
                  )}
                  {id === 'opportunities' && (
                    <p className="dashboard-panel-description">
                      Mapped observations and reported hotspots near your location.
                    </p>
                  )}
                  {content(id)}
                  {['materials', 'engineers', 'candidates', 'opportunities'].includes(id) && (
                    <button className="command-widget-link" onClick={() => navigate(pages[id])}>
                      View All{' '}
                      {id === 'materials'
                        ? 'Materials'
                        : id === 'engineers'
                          ? 'Engineers'
                          : id === 'candidates'
                            ? 'HGE Systems'
                            : 'Mining Opportunities'}{' '}
                      <ArrowRight size={12} />
                    </button>
                  )}
                </Panel>
              )}
            </div>
          ))}
      </div>
    </div>
  );
}
export function EngineersSummary({ c, compact = false }: { c?: Commander; compact?: boolean }) {
  const engineers = Object.values(c?.engineers ?? {});
  if (!engineers.length) return <Empty text="No engineer progress recorded" />;
  const groups = groupEngineers(c, engineers, (e) => e.Engineer);
  if (compact)
    return (
      <div
        className="engineer-summary engineer-summary-compact"
        role="region"
        aria-label="Nearby engineers"
        tabIndex={0}
      >
        {groups.flatMap((group) =>
          group.rows.map(({ item, distance, system }) => (
            <EngineerSummaryEntry
              key={item.EngineerID ?? item.Engineer}
              e={item}
              distance={distance}
              system={system}
              band={group.label}
            />
          )),
        )}
      </div>
    );
  return (
    <div className="engineer-summary">
      {groups.map((group) => (
        <section className="engineer-distance-group" key={group.label} aria-label={group.label}>
          <h3 className="engineer-group-heading">{group.label}</h3>
          {group.rows.map(({ item, distance, system }) => (
            <EngineerSummaryEntry
              key={item.EngineerID ?? item.Engineer}
              e={item}
              distance={distance}
              system={system}
            />
          ))}
        </section>
      ))}
    </div>
  );
}

function EngineerSummaryEntry({
  e,
  distance,
  system,
  band,
}: {
  e: JournalRecord;
  distance: number | null;
  system: string | undefined;
  band?: string;
}) {
  return (
    <article className="engineer-summary-entry" aria-label={`Dashboard engineer ${e.Engineer}`}>
      <div className="engineer-summary-heading">
        <EngineerPortrait name={e.Engineer} />
        <div className="engineer-summary-name">
          <strong>{e.Engineer}</strong>
          <small title={`Access grade ${e.Rank ?? 'unknown'}`}>
            {engineerSpecialties(e.Engineer) || `Access grade ${e.Rank ?? 'unknown'}`}
          </small>
          <EngineerDistance distance={distance} system={system} />
          {band && <small className="engineer-summary-band">{band}</small>}
          <span className={`evidence ${e.Progress === 'Unlocked' ? 'confirmed' : ''}`}>
            {e.Progress}
          </span>
        </div>
      </div>
      {e.Progress === 'Invited' && (
        <details className="dashboard-engineer-unlock">
          <summary>Unlock requirements</summary>
          <EngineerRequirements name={e.Engineer} compact />
        </details>
      )}
    </article>
  );
}
