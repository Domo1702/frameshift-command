import { useState } from 'react';
import { Search, Shield, ClipboardList, Route } from 'lucide-react';
import type { Commander, JournalRecord } from '../lib/types';
import { MissionRoute } from './MissionRoute';
import { EngineerPlans } from './EngineerPlans';
import { EngineeringWorkbench } from './EngineeringWorkbench';
import { EngineerPortrait } from './EngineerPortrait';
import { EngineerDistance } from './EngineerDistance';
import { groupEngineers } from '../lib/engineer-distances';
import { EngineerRequirements } from './EngineerRequirements';
import { EngineerServices, EngineerPinnedBlueprint } from './EngineerServices';
import {
  engineerBlueprints,
  engineerServices,
  engineerServicesDate,
  engineerServicesSource,
} from '../lib/engineer-services';
import { useEngineerPins, engineerPinPreference } from '../lib/use-engineer-pins';
import type { Build } from '../lib/builder';
import { formatNumber, formatTime, humanize } from '../lib/utils';
import { Panel } from './ui/panel';
import { Button } from './ui/button';
import { Empty, Provenance } from './records';
export { Materials } from './MaterialsPage';
export function Engineers({
  c,
  demo,
  builds = [],
  openBuild,
}: {
  c?: Commander;
  demo: boolean;
  builds?: Build[];
  openBuild?: (build: Build) => void;
}) {
  return (
    <EngineersContent
      key={engineerPinPreference(c?.id, demo)}
      c={c}
      demo={demo}
      builds={builds}
      openBuild={openBuild}
    />
  );
}
function EngineersContent({
  c,
  demo,
  builds,
  openBuild,
}: {
  c?: Commander;
  demo: boolean;
  builds: Build[];
  openBuild?: (build: Build) => void;
}) {
  const records = useEngineerPins(engineerPinPreference(c?.id, demo));
  return (
    <EngineeringWorkbench
      c={c}
      demo={demo}
      records={records}
      builds={builds}
      openBuild={openBuild}
      overview={<EngineersOverview c={c} demo={demo} records={records} />}
    />
  );
}
function EngineersOverview({
  c,
  demo,
  records,
}: {
  c?: Commander;
  demo: boolean;
  records: ReturnType<typeof useEngineerPins>;
}) {
  const [query, setQuery] = useState('');
  const rows = Object.values(c?.engineers ?? {}).filter((e) =>
    [e.Engineer, ...engineerServices(e.Engineer).map((s) => s.name)]
      .join(' ')
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <>
      <ViewHeading
        eyebrow="ENGINEERING PROGRESSION"
        title="Engineers"
        detail={`Nearest first · ${c?.system?.StarSystem ? `from ${c.system.StarSystem}` : 'current position unavailable'}. Distances are straight-line LY.`}
      />
      <Panel title="Commander Progress" icon={Shield}>
        <SearchInput value={query} onChange={setQuery} placeholder="Search engineers…" />
        <p className="subtle engineer-pin-help">
          Engineering types show each engineer's maximum supported grade; your access may be lower.{' '}
          <a href={engineerServicesSource} target="_blank" rel="noreferrer">
            Inara reference
          </a>{' '}
          · {engineerServicesDate}. Pinned blueprints are entered manually and saved per commander.
          Set them to match your in-game pins. Personal-equipment entries are saved upgrade notes.
        </p>
        {records.error && (
          <p className="error-line" role="alert">
            {records.error}
            {!records.ready && (
              <Button size="sm" onClick={records.reload}>
                Retry loading pins
              </Button>
            )}
          </p>
        )}
        {records.saving && (
          <p className="subtle" role="status">
            Saving blueprint…
          </p>
        )}

        {rows.length ? (
          <div className="engineer-distance-groups">
            {groupEngineers(c, rows, (e) => e.Engineer).map((group) => (
              <section
                className="engineer-distance-group"
                key={group.label}
                aria-label={`Progress ${group.label}`}
              >
                <h3 className="engineer-group-heading">{group.label}</h3>
                <div className="engineer-grid">
                  {group.rows.map(({ item: e, distance, system }) => {
                    const blueprints = engineerBlueprints(e.Engineer);
                    return (
                      <article
                        className="engineer-card"
                        key={e.EngineerID}
                        aria-label={`Progress for ${e.Engineer}`}
                      >
                        <div className="engineer-card-top">
                          <EngineerPortrait name={e.Engineer} />
                          <div>
                            <h3>{e.Engineer}</h3>
                            <EngineerDistance distance={distance} system={system} />
                            <span className={e.Progress === 'Unlocked' ? 'cyan' : 'orange'}>
                              {e.Progress}
                            </span>
                          </div>
                        </div>
                        <EngineerServices name={e.Engineer} />
                        <EngineerPinnedBlueprint name={e.Engineer} records={records} />
                        {e.Progress === 'Invited' && <EngineerRequirements name={e.Engineer} />}
                        <div className="data-lines">
                          <div>
                            <span>Access grade</span>
                            <strong>{e.Rank ?? 'Unknown'}</strong>
                          </div>
                          <div>
                            <span>Progress</span>
                            <strong>
                              {e.RankProgress != null ? `${e.RankProgress}%` : 'Unknown'}
                            </strong>
                          </div>
                        </div>
                        <details>
                          <summary>Cataloged blueprints ({blueprints.length})</summary>
                          <ul className="simple-list">
                            {blueprints.map((b) => (
                              <li key={b.id}>
                                {b.module} — {b.name} <strong>G{b.grade}</strong>
                              </li>
                            ))}
                          </ul>
                        </details>
                        <Provenance evidence={e.evidence} demo={demo} />
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <Empty
            text="No matching engineer progress"
            detail="EngineerProgress records establish access. Missing history is labeled unknown."
          />
        )}
      </Panel>
      <EngineerPlans c={c} records={records} />
      <Panel title="Progression Checklist" icon={Shield}>
        <p className="muted">
          Choose a module and blueprint in Ships & Builds to see material requirements and cataloged
          capable engineers. The reference above covers known locations and requirements. Completion
          of unrecorded travel, trading, mining, permit and referral conditions must be checked in
          game.
        </p>
      </Panel>
    </>
  );
}
export function Missions({ c, demo, enabled }: { c?: Commander; demo: boolean; enabled: boolean }) {
  const [query, setQuery] = useState(''),
    [showHistory, setShowHistory] = useState(false),
    [group, setGroup] = useState('Destination');
  const missions = Object.values(c?.missions ?? {}).filter(
    (m) =>
      (showHistory || m.status === 'Active') &&
      JSON.stringify(m).toLowerCase().includes(query.toLowerCase()),
  );
  const groups = new Map<string, JournalRecord[]>();
  for (const m of missions) {
    const key =
      group === 'Destination'
        ? (m.DestinationSystem ?? 'Unknown destination')
        : (m.LocalisedName ?? humanize(m.Name));
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  return (
    <div className="missions-page">
      <header className="missions-hero">
        <ClipboardList size={32} aria-hidden="true" />
        <div>
          <h1>Missions</h1>
          <p>Accepted missions, progress and destination planning.</p>
        </div>
      </header>
      {demo && (
        <p className="missions-replay">
          SIMULATED REPLAY · mission records are isolated from live play.
        </p>
      )}
      <Panel
        title="Mission Log"
        icon={ClipboardList}
        action={
          <span className="missions-count">
            {missions.length} shown ·{' '}
            {Object.values(c?.missions ?? {}).filter((m) => m.status === 'Active').length} active
          </span>
        }
      >
        <div className="filter-toolbar">
          <SearchInput value={query} onChange={setQuery} placeholder="Search missions…" />
          <Tabs values={['Destination', 'Type']} value={group} onChange={setGroup} />
          <label className="check">
            <input
              type="checkbox"
              checked={showHistory}
              onChange={(e) => setShowHistory(e.target.checked)}
            />{' '}
            Include history
          </label>
        </div>
      </Panel>
      {missions.length ? (
        [...groups].map(([destination, rows]) => (
          <Panel title={destination} icon={ClipboardList} key={destination}>
            <div className="table-scroll missions-table">
              <table>
                <thead>
                  <tr>
                    <th>Mission</th>
                    <th>Faction</th>
                    <th>Destination</th>
                    <th>Reward</th>
                    <th>Expiry</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m) => (
                    <tr key={m.MissionID}>
                      <td data-label="Mission">
                        <strong>{m.LocalisedName || humanize(m.Name)}</strong>
                        <small>{m.Commodity ? `${m.Count ?? '?'} ${m.Commodity}` : ''}</small>
                        <details className="mission-evidence">
                          <summary>Journal record</summary>
                          <small>Mission {m.MissionID}</small>
                          <Provenance evidence={m.evidence} demo={demo} />
                        </details>
                      </td>
                      <td data-label="Faction">{m.Faction || 'Unknown'}</td>
                      <td data-label="Destination">
                        {m.DestinationSystem || 'Unknown'}
                        <small>{m.DestinationStation}</small>
                      </td>
                      <td data-label="Reward">
                        {typeof m.Reward === 'number' ? `${formatNumber(m.Reward)} Cr` : 'Unknown'}
                      </td>
                      <td data-label="Deadline">{formatTime(m.Expiry)}</td>
                      <td data-label="Status">
                        <span className={`mission-status ${m.status === 'Active' ? 'active' : ''}`}>
                          {m.status}
                        </span>
                        {m.Expiry && Date.parse(m.Expiry) < Date.now() && m.status === 'Active' && (
                          <small className="orange">Past expiry; awaiting game status</small>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        ))
      ) : (
        <Panel title="Mission Tracker" icon={ClipboardList}>
          <Empty
            text="No matching missions recorded"
            detail="Accept a mission in game and the journal watcher will add it immediately."
          />
        </Panel>
      )}
      <details className="mission-planner">
        <summary>
          <Route size={18} /> Destination planner <span>Order accepted mission stops</span>
        </summary>
        <MissionRoute key={`${c?.id}:${demo}`} c={c} demo={demo} enabled={enabled} />
      </details>
      <p className="missions-footnote">
        Mission board offers are not included in standard journals. Status and progress update from
        accepted mission events.
      </p>
    </div>
  );
}
export function ViewHeading({
  eyebrow,
  title,
  detail,
  action,
}: {
  eyebrow: string;
  title: string;
  detail?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        {detail && <p className="muted">{detail}</p>}
      </div>
      {action}
    </div>
  );
}
export function SearchInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (s: string) => void;
  placeholder: string;
}) {
  return (
    <label className="search-input">
      <Search size={15} />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </label>
  );
}
export function Tabs({
  values,
  value,
  onChange,
}: {
  values: string[];
  value: string;
  onChange: (s: string) => void;
}) {
  return (
    <div className="tabs" role="group">
      {values.map((v) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          aria-pressed={v === value}
          className={v === value ? 'active' : ''}
        >
          {v}
        </button>
      ))}
    </div>
  );
}
export { RecordDisclosure } from './ui/RecordDisclosure';
