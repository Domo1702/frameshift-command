import { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Boxes,
  ClipboardList,
  EyeOff,
  Globe2,
  LayoutDashboard,
  Maximize2,
  Orbit,
  Radar,
  Settings2,
  Shield,
  Ship,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useApp, type WidgetId } from '../lib/store';
import type { Commander, Page } from '../lib/types';
import { formatNumber } from '../lib/utils';
import { Button } from './ui/button';
import { Panel } from './ui/panel';
import { EngineerPortrait } from './EngineerPortrait';
import { EngineerDistance } from './EngineerDistance';
import { groupEngineers } from '../lib/engineer-distances';
import { EngineerRequirements } from './EngineerRequirements';
import { CommandSystem, CommandShip, CommandTraders } from './CommandOverview';
import { shipName } from '../lib/catalog';
import { engineerSpecialties } from '../lib/engineers';
import { Empty, MaterialsSummary, Provenance, SignalRows } from './records';
import type { HgeCandidateScan } from '../lib/hge-candidates';
const titles: Record<WidgetId, string> = {
  system: 'Current System',
  ship: 'Ship Builder',
  commander: 'Commander Summary',
  hge: 'HGE Signals',
  mining: 'Mining Hotspots',
  materials: 'Materials Inventory',
  engineers: 'Engineers',
  traders: 'Traders',
  missions: 'Active Missions',
  ai: 'AI Search',
  outlook: 'Galaxy Outlook',
};
const icons = {
  system: Orbit,
  ship: Ship,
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
  system: 'Live Galaxy',
  ship: 'Ships & Builds',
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
}: {
  c?: Commander;
  demo: boolean;
  ask: (q: string) => void;
  spanshEnabled?: boolean;
  hgeCandidates?: HgeCandidateScan;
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
      case 'system':
        return (
          <CommandSystem
            c={c}
            demo={demo}
            spanshEnabled={spanshEnabled}
            hgeCandidates={hgeCandidates}
          />
        );
      case 'ship':
        return <CommandShip c={c} />;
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
        return <EngineersSummary c={c} />;
      case 'mining':
        return Object.values(c?.hotspots ?? {}).filter((h) => h.system === c?.system?.StarSystem)
          .length ? (
          <div className="data-lines">
            {Object.values(c!.hotspots)
              .filter((h) => h.system === c?.system?.StarSystem)
              .map((h) => (
                <div key={`${h.body}:${h.type}`}>
                  <span>
                    <span className="orange">◈</span> {h.type}
                    <small>{h.body}</small>
                  </span>
                  <strong>
                    {h.count} <Provenance evidence={h.evidence} demo={demo} />
                  </strong>
                </div>
              ))}
          </div>
        ) : (
          <Empty
            text="No confirmed local hotspots"
            detail="Scan a ring with the detailed surface scanner."
          />
        );
      case 'traders':
        return (
          <CommandTraders
            key={`${c?.id}:${c?.system?.StarSystem}:${demo}:${spanshEnabled}`}
            c={c}
            demo={demo}
            enabled={spanshEnabled}
          />
        );
      case 'missions': {
        const missions = Object.values(c?.missions ?? {}).filter((m) => m.status === 'Active');
        return missions.length ? (
          <div className="data-lines">
            {missions.slice(0, 4).map((m) => (
              <div key={m.MissionID}>
                <span>
                  {m.LocalisedName || humanMission(m.Name)}
                  <small>{m.DestinationSystem || 'Destination unknown'}</small>
                </span>
                <strong>{formatNumber(m.Reward)} Cr</strong>
              </div>
            ))}
          </div>
        ) : (
          <Empty
            text="No active missions recorded"
            detail="Accepted missions appear from journal events."
          />
        );
      }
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
    <div className="command-console">
      <div className="page-heading dashboard-heading">
        <div>
          <div className="eyebrow">COMMAND OVERVIEW</div>
          <h1>
            Dashboard<span className="heading-slash"> / </span>
            <span className="muted heading-subtitle">Your galaxy. Organised.</span>
          </h1>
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
              <Panel
                title={titles[id]}
                icon={icons[id]}
                action={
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
                    {id === 'ship' && (
                      <span>
                        {shipName(c?.current_ship ? c.ships[c.current_ship]?.Ship : null)}
                      </span>
                    )}
                    {id === 'engineers' && (
                      <span>
                        {
                          Object.values(c?.engineers ?? {}).filter((e) => e.Progress === 'Unlocked')
                            .length
                        }{' '}
                        / {Object.keys(c?.engineers ?? {}).length}
                      </span>
                    )}
                    <ArrowRight size={14} />
                  </button>
                }
              >
                {content(id)}
                {['materials', 'engineers'].includes(id) && (
                  <button className="command-widget-link" onClick={() => navigate(pages[id])}>
                    View All {id === 'materials' ? 'Materials' : 'Engineers'}{' '}
                    <ArrowRight size={12} />
                  </button>
                )}
              </Panel>
            </div>
          ))}
      </div>
    </div>
  );
}
function humanMission(name?: string) {
  return name?.replace('Mission_', '').replaceAll('_', ' ') || 'Mission';
}
export function EngineersSummary({ c }: { c?: Commander }) {
  const engineers = Object.values(c?.engineers ?? {});
  if (!engineers.length) return <Empty text="No engineer progress recorded" />;
  return (
    <div className="engineer-summary">
      {groupEngineers(c, engineers, (e) => e.Engineer).map((group) => (
        <section className="engineer-distance-group" key={group.label} aria-label={group.label}>
          <h3 className="engineer-group-heading">{group.label}</h3>
          {group.rows.map(({ item: e, distance, system }) => (
            <article
              className="engineer-summary-entry"
              key={e.EngineerID}
              aria-label={`Dashboard engineer ${e.Engineer}`}
            >
              <div className="engineer-summary-heading">
                <EngineerPortrait name={e.Engineer} />
                <div className="engineer-summary-name">
                  <strong>{e.Engineer}</strong>
                  <small title={`Access grade ${e.Rank ?? 'unknown'}`}>
                    {engineerSpecialties(e.Engineer) || `Access grade ${e.Rank ?? 'unknown'}`}
                  </small>
                  <EngineerDistance distance={distance} system={system} />
                  <span className={`evidence ${e.Progress === 'Unlocked' ? 'confirmed' : ''}`}>
                    {e.Progress}
                  </span>
                </div>
              </div>
              {e.Progress === 'Invited' && <EngineerRequirements name={e.Engineer} compact />}
            </article>
          ))}
        </section>
      ))}
    </div>
  );
}
