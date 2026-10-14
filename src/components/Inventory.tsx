import { useDeferredValue, useMemo, useState } from 'react';
import {
  Boxes,
  Filter,
  Search,
  Shield,
  Star,
  Wrench,
  ClipboardList,
  Gem,
  Database,
} from 'lucide-react';
import type { Commander, JournalRecord, Evidence } from '../lib/types';
import {
  catalog,
  materialBySymbol,
  materialByName,
  normalize,
  shipName,
  type Material,
} from '../lib/catalog';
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
import { TradePlanner } from './TradePlanner';
import { evaluate, type Build } from '../lib/builder';
import { formatNumber, formatTime, humanize } from '../lib/utils';
import { useApp } from '../lib/store';
import { Panel } from './ui/panel';
import { Button } from './ui/button';
import { Empty, Provenance } from './records';
type MaterialRecord = {
  name: string;
  display_name?: string;
  category: string;
  count: number;
  evidence?: Evidence;
  meta?: Material;
};
const materialTypes = [
  { name: 'Raw', icon: Gem, style: 'raw' },
  { name: 'Manufactured', icon: Wrench, style: 'manufactured' },
  { name: 'Encoded', icon: Database, style: 'encoded' },
  { name: 'Other', icon: Boxes, style: 'other' },
];
function MaterialCard({
  material: m,
  planned,
  favorite,
  toggle,
  demo,
}: {
  material: MaterialRecord;
  planned: number;
  favorite: boolean;
  toggle: () => void;
  demo: boolean;
}) {
  const name = m.meta?.name ?? m.display_name ?? humanize(m.name);
  const grade = m.meta && m.meta.grade >= 1 && m.meta.grade <= 5 ? m.meta.grade : null;
  const capacity = m.meta?.capacity ?? null;
  const shortage = Math.max(0, planned - m.count);
  return (
    <article
      className={`material-card ${shortage ? 'material-shortage' : ''}`}
      aria-label={name}
      data-grade={grade ?? 'unknown'}
    >
      <div className="material-card-heading">
        <div>
          <span className="material-grade" aria-label={grade ? `Grade ${grade}` : 'Grade unknown'}>
            {grade ? `G${grade}` : 'Unrated'}
            <span className="grade-pips" aria-hidden="true">
              {[1, 2, 3, 4, 5].map((g) => (
                <i key={g} className={grade && g <= grade ? 'filled' : ''} />
              ))}
            </span>
          </span>
          <h3>{name}</h3>
        </div>
        <button
          className={`favorite ${favorite ? 'selected' : ''}`}
          aria-label={`Favorite ${m.name}`}
          aria-pressed={favorite}
          onClick={toggle}
        >
          <Star size={18} />
        </button>
      </div>
      <div className="material-stock">
        <span>Owned</span>
        <strong>
          {formatNumber(m.count)} <small>/ {capacity ?? 'capacity unknown'}</small>
        </strong>
      </div>
      {capacity != null && capacity > 0 && (
        <div
          className="material-stock-bar"
          role="meter"
          aria-label={`${name} storage`}
          aria-valuemin={0}
          aria-valuemax={capacity}
          aria-valuenow={Math.min(capacity, Math.max(0, m.count))}
          aria-valuetext={`${m.count} of ${capacity}`}
        >
          <span style={{ width: `${Math.max(0, Math.min(100, (m.count / capacity) * 100))}%` }} />
        </div>
      )}
      {planned > 0 && (
        <div className="material-plan">
          <span>
            Planned <strong>{formatNumber(planned)}</strong>
          </span>
          <strong className={shortage ? 'orange' : 'cyan'}>
            {shortage
              ? `Need ${formatNumber(shortage)}`
              : `${formatNumber(m.count - planned)} spare`}
          </strong>
        </div>
      )}
      <details className="material-evidence">
        <summary>Source & freshness</summary>
        <Provenance evidence={m.evidence} demo={demo} />
      </details>
    </article>
  );
}
export function Materials({ c, demo, builds }: { c?: Commander; demo: boolean; builds: Build[] }) {
  const [view, setView] = useState('Inventory'),
    [query, setQuery] = useState(''),
    [category, setCategory] = useState('All'),
    [grade, setGrade] = useState<number | null>(null),
    [favoritesOnly, setFavoritesOnly] = useState(false);
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());
  const favorites = useApp((s) => s.favorites),
    toggle = useApp((s) => s.favorite);
  const required = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const b of builds)
      for (const [name, qty] of Object.entries(evaluate(b).requirements)) {
        const meta = materialByName.get(normalize(name));
        if (meta) totals[meta.symbol] = (totals[meta.symbol] ?? 0) + qty;
      }
    return totals;
  }, [builds]);
  const inventory = Object.values(c?.materials ?? {})
    .map((m): MaterialRecord => ({
      ...m,
      name: m.name,
      count: m.count,
      category: m.category,
      meta: materialBySymbol.get(m.name.toLowerCase()),
    }))
    .filter(
      (m) =>
        (category === 'All' || m.category === category) &&
        (grade == null || m.meta?.grade === grade) &&
        (!favoritesOnly || favorites.includes(m.name)) &&
        `${m.meta?.name ?? ''} ${m.display_name ?? ''} ${m.name}`
          .toLowerCase()
          .includes(deferredQuery),
    )
    .sort(
      (a, b) =>
        (a.meta?.grade || 6) - (b.meta?.grade || 6) ||
        (a.meta?.name ?? a.name).localeCompare(b.meta?.name ?? b.name),
    );
  const filtered = !!query || category !== 'All' || grade != null || favoritesOnly;
  return (
    <>
      <ViewHeading
        eyebrow="COMMANDER INVENTORY"
        title="Materials"
        detail="Your materials by type and grade. See your stock, planned upgrades and what is missing."
      />
      <div className="materials-views">
        <Tabs values={['Inventory', 'Trade planner']} value={view} onChange={setView} />
      </div>
      {view === 'Trade planner' ? (
        <TradePlanner c={c} />
      ) : (
        <>
          <div className="materials-filters">
            <div className="material-filter-top">
              <SearchInput value={query} onChange={setQuery} placeholder="Search materials…" />
              <label className="check">
                <input
                  type="checkbox"
                  checked={favoritesOnly}
                  onChange={(e) => setFavoritesOnly(e.target.checked)}
                />{' '}
                Favorites only
              </label>
              <Button
                variant="ghost"
                size="sm"
                disabled={!filtered}
                onClick={() => {
                  setQuery('');
                  setCategory('All');
                  setGrade(null);
                  setFavoritesOnly(false);
                }}
              >
                Clear filters
              </Button>
            </div>
            <div className="material-filter-line">
              <span>Type</span>
              <Tabs
                values={['All', 'Raw', 'Manufactured', 'Encoded']}
                value={category}
                onChange={setCategory}
              />
            </div>
            <div className="material-filter-line">
              <span>Grade</span>
              <div className="material-grade-filters" role="group" aria-label="Material grade">
                <button
                  aria-pressed={grade == null}
                  className={grade == null ? 'active' : ''}
                  onClick={() => setGrade(null)}
                >
                  All grades
                </button>
                {[1, 2, 3, 4, 5].map((g) => (
                  <button
                    key={g}
                    aria-label={`Grade ${g}`}
                    aria-pressed={grade === g}
                    className={grade === g ? 'active' : ''}
                    onClick={() => setGrade(g)}
                  >
                    G{g}
                  </button>
                ))}
              </div>
            </div>
            <p className="subtle">
              {inventory.length} matching recorded types · Saved-build plans are planning
              quantities; inventory is not reserved.
            </p>
          </div>
          {inventory.length ? (
            materialTypes.map((type) => {
              const rows = inventory.filter((m) =>
                type.name === 'Other'
                  ? !['Raw', 'Manufactured', 'Encoded'].includes(m.category)
                  : m.category === type.name,
              );
              return rows.length ? (
                <Panel
                  key={type.name}
                  title={`${type.name} materials`}
                  icon={type.icon}
                  className={`material-section material-type-${type.style}`}
                  action={<span className="material-type-count">{rows.length} types</span>}
                >
                  <div className="material-card-grid">
                    {rows.map((m) => (
                      <MaterialCard
                        key={m.name}
                        material={m}
                        planned={required[m.name.toLowerCase()] ?? 0}
                        favorite={favorites.includes(m.name)}
                        toggle={() => toggle(m.name)}
                        demo={demo}
                      />
                    ))}
                  </div>
                </Panel>
              ) : null;
            })
          ) : (
            <Panel title="Materials inventory" icon={Boxes}>
              <Empty
                text={filtered ? 'No matching material records' : 'No materials snapshot recorded'}
                detail="Only recorded quantities are shown. Unknown inventory is never assumed to be zero."
              />
            </Panel>
          )}
          <p className="subtle material-catalog-note">
            Catalog: EDCD / Coriolis · {catalog.version.slice(0, 8)}. Capacities follow the grade
            mapping. Engineering plans use the remaining roll counts in your saved builds.
          </p>
          <Panel title="Cargo & Odyssey inventory" icon={Boxes}>
            <div className="two-column">
              <RecordDisclosure title="Cargo snapshot" record={c?.cargo} />
              <RecordDisclosure title="Backpack snapshot" record={c?.backpack} />
              <RecordDisclosure title="Ship locker snapshot" record={c?.companion.ShipLocker} />
            </div>
          </Panel>
        </>
      )}
    </>
  );
}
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
    <>
      <ViewHeading
        eyebrow="ACCEPTED MISSION LOG"
        title="Missions"
        detail="Actual accepted missions and progress. Mission board offers are not available in standard journals."
      />
      <MissionRoute key={`${c?.id}:${demo}`} c={c} demo={demo} enabled={enabled} />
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
      {missions.length ? (
        [...groups].map(([destination, rows]) => (
          <Panel title={destination} icon={ClipboardList} key={destination}>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Mission</th>
                    <th>Faction</th>
                    <th>Destination</th>
                    <th>Reward</th>
                    <th>Expiry</th>
                    <th>Status</th>
                    <th>Evidence</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m) => (
                    <tr key={m.MissionID}>
                      <td>
                        <strong>{m.LocalisedName || humanize(m.Name)}</strong>
                        <small>
                          ID {m.MissionID} {m.Commodity ? `· ${m.Count ?? '?'} ${m.Commodity}` : ''}
                        </small>
                      </td>
                      <td>{m.Faction || 'Unknown'}</td>
                      <td>
                        {m.DestinationSystem || 'Unknown'}
                        <small>{m.DestinationStation}</small>
                      </td>
                      <td>{formatNumber(m.Reward)} Cr</td>
                      <td>{formatTime(m.Expiry)}</td>
                      <td>
                        {m.status}
                        {m.Expiry && Date.parse(m.Expiry) < Date.now() && m.status === 'Active' && (
                          <small className="orange">Past expiry; awaiting game status</small>
                        )}
                      </td>
                      <td>
                        <Provenance evidence={m.evidence} demo={demo} />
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
    </>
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
export function RecordDisclosure({
  title,
  record,
}: {
  title: string;
  record?: JournalRecord | null;
}) {
  return (
    <details className="record-disclosure">
      <summary>{title}</summary>
      {record ? (
        <pre>{JSON.stringify(record, null, 2)}</pre>
      ) : (
        <p className="muted">No snapshot recorded.</p>
      )}
    </details>
  );
}
