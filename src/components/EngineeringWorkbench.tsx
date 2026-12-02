import { isOneOf } from '../lib/closed-sets';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { GitBranch, Wrench, Compass, Target, Shield, ArrowRight, Plus, Pin } from 'lucide-react';
import { engineerReferences, engineerReference, engineerKey } from '../lib/engineers';
import { engineerBlueprints, engineerServices, moduleNames } from '../lib/engineer-services';
import { catalog, componentName, moduleById, engineeringName } from '../lib/catalog';
import { progressionBudget, type Assignment, type Build } from '../lib/builder';
import { useApp } from '../lib/store';
import { tabId, useRoutedTab } from '../lib/routed-tab';
import { openSystemSearch } from '../lib/system-workspace';
import type { Commander } from '../lib/types';
import type { EngineerPins } from '../lib/use-engineer-pins';
import {
  useEngineeringPlanner,
  type EngineeringPlannerRecords,
} from '../lib/use-engineering-planner';
import {
  accessStatus,
  buildEngineerPlan,
  checkKey,
  depth,
  focuses,
  materialPlan,
  goalModuleProgress,
  goalNextAction,
  nextAction,
  personalRecipes,
  plannerPreference,
  plannerReferenceDate,
  prerequisites,
  recordedModules,
  relevantEngineers,
  requirements,
  suggestedOrder,
  type EngineeringGoal,
  type EngineerReference,
  type Focus,
  type Requirement,
} from '../lib/engineer-planner';
import { engineerDistance } from '../lib/engineer-distances';
import { EngineerPortrait } from './EngineerPortrait';
import { EngineerServices, EngineerPinnedBlueprint } from './EngineerServices';
import { EngineerPlans } from './EngineerPlans';
import { EngineerDistance } from './EngineerDistance';
import { CandidateSystemName } from './Nearby';
import { Panel } from './ui/panel';
import { Button } from './ui/button';
import { useStudioNavigation } from '../lib/studio-navigation';

const tabs = ['Overview', 'Engineering Planner', 'Unlock Tree', 'Pinned Blueprints'];
function Status({ c, name }: { c?: Commander; name: string }) {
  const status = accessStatus(c, name);
  return (
    <span className={`engineering-status ${status.toLowerCase()}`}>
      {status}
      {engineerReference(name)?.kind === 'ship' && engineerObservationRank(c, name) != null
        ? ` · Access G${engineerObservationRank(c, name)}`
        : ''}
    </span>
  );
}
function engineerObservationRank(c: Commander | undefined, name: string) {
  return Object.values(c?.engineers ?? {}).find(
    (r) => engineerKey(r.Engineer) === engineerKey(name),
  )?.Rank;
}

export function EngineeringWorkbench({
  c,
  demo,
  records,
  builds,
  openBuild,
  overview,
}: {
  c?: Commander;
  demo: boolean;
  records: EngineerPins;
  builds: Build[];
  openBuild?: (build: Build) => void;
  overview: ReactNode;
}) {
  const planner = useEngineeringPlanner(plannerPreference(c?.id, demo));
  const [tab, setTab] = useState('Overview'),
    [focus, setFocus] = useState<Focus>('Jump Range / FSD'),
    [kind, setKind] = useState<'ship' | 'personal'>('ship'),
    [selected, setSelected] = useState('Felicity Farseer'),
    [editing, setEditing] = useState<EngineeringGoal | null>(null);
  const [guidanceOpen, setGuidanceOpen] = useState(() => window.innerWidth > 1120);
  const studioRequest = useStudioNavigation((s) => s.request);
  // A request from the build planner opens the planner on that engineer (and module), once; the effect below
  // clears it.
  const forThisScreen =
    studioRequest?.page === 'Engineers' &&
    studioRequest.owner === (c?.id ?? '') &&
    studioRequest.demo === demo &&
    !!engineerReference(studioRequest.engineer ?? '');
  const [shownRequest, setShownRequest] = useState<typeof studioRequest>();
  if (forThisScreen && studioRequest.engineer && studioRequest !== shownRequest) {
    setShownRequest(studioRequest);
    setTab('Engineering Planner');
    setKind('ship');
    setFocus('All Engineers');
    setSelected(studioRequest.engineer);
    if (studioRequest.assignment)
      setEditing({
        id: studioRequest.id,
        name: 'Ship build upgrade',
        desired: 'Upgrade the selected draft module',
        state: 'active',
        engineers: [studioRequest.engineer],
        created: studioRequest.at,
        notes: '',
        assignment: structuredClone(studioRequest.assignment),
        moduleSource: 'Ships & Builds draft',
      });
  }
  useEffect(() => {
    if (forThisScreen) useStudioNavigation.setState({ request: undefined });
  }, [forThisScreen]);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(max-width:1120px)');
    const change = () => setGuidanceOpen(!media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  const relevant = useMemo(() => relevantEngineers(focus, kind), [focus, kind]);
  const name = relevant.rows.some((r) => r.name === selected)
    ? selected
    : (relevant.rows[0]?.name ?? selected);
  // `name` is one of the listed engineers; the first engineer stands in should that ever change.
  const reference = engineerReference(name) ?? engineerReferences[0];
  const order = suggestedOrder(c, relevant.rows, planner.value.checks);
  function select(next: string) {
    setSelected(next);
    setEditing(null);
  }
  function changeFocus(value: Focus) {
    setFocus(value);
    if (value.startsWith('Odyssey')) setKind('personal');
    else if (value !== 'All Engineers') setKind('ship');
    setEditing(null);
  }
  async function saveGoal(goal: EngineeringGoal) {
    const saved = await planner.update((value) => ({
      ...value,
      goals:
        editing && value.goals.some((g) => g.id === editing.id)
          ? value.goals.map((g) =>
              g.id === editing.id
                ? { ...goal, id: g.id, created: g.created, state: g.state, notes: g.notes }
                : g,
            )
          : [...value.goals, goal],
    }));
    if (saved) setEditing(null);
    return saved;
  }
  function addUnlock(names: string[], label: string) {
    void planner.update((value) => ({
      ...value,
      goals: [
        ...value.goals,
        {
          id: crypto.randomUUID(),
          name: label,
          desired: 'Unlock the selected engineers and their real prerequisites',
          state: 'active',
          engineers: names,
          created: new Date().toISOString(),
          notes: '',
        },
      ],
    }));
  }
  useRoutedTab('Engineers', tabId(tab), (id) => {
    const next = tabs.find((t) => tabId(t) === id);
    if (next) setTab(next);
  });
  return (
    <div className="engineering-workbench">
      <nav className="engineering-tabs" aria-label="Engineers sections">
        {tabs.map((value) => (
          <button key={value} aria-pressed={tab === value} onClick={() => setTab(value)}>
            {value}
          </button>
        ))}
      </nav>
      {tab === 'Overview' ? (
        overview
      ) : tab === 'Pinned Blueprints' ? (
        <>
          <div className="engineering-title">
            <Pin />
            <div>
              <h1>Pinned Blueprints</h1>
              <p>Local plans per Commander. Match these to your in-game pins.</p>
            </div>
          </div>
          <EngineerPlans c={c} records={records} />
        </>
      ) : (
        <>
          <div className="engineering-title">
            <GitBranch />
            <div>
              <h1>{tab}</h1>
              <p>
                Plan your next upgrade ·{' '}
                {c?.name ? `CMDR ${c.name} · ${c.mode}` : 'Select a Commander'}
                {demo ? ' · SIMULATED' : ''}
              </p>
            </div>
          </div>
          <div className="engineering-toolbar">
            <label>
              Engineering focus
              <select
                value={focus}
                onChange={(e) => {
                  if (isOneOf(focuses, e.target.value)) changeFocus(e.target.value);
                }}
              >
                {focuses.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <div className="engineering-switch" role="group" aria-label="Engineering system">
              {(['ship', 'personal'] as const).map((value) => (
                <button
                  key={value}
                  aria-pressed={kind === value}
                  onClick={() => {
                    setKind(value);
                    setFocus(value === 'ship' ? 'Jump Range / FSD' : 'Odyssey Suits');
                    setEditing(null);
                  }}
                >
                  {value === 'ship' ? 'Ship engineers' : 'Odyssey engineers'}
                </button>
              ))}
            </div>
            <Button
              size="sm"
              disabled={!planner.ready || planner.saving || !c}
              onClick={() => addUnlock([...relevant.direct], `${focus} progression`)}
            >
              <Plus size={14} />
              Save focus goal
            </Button>
          </div>
          <div className="engineering-reference">
            <a href="https://inara.cz/elite/engineers/" target="_blank" rel="noreferrer">
              Inara reference
            </a>{' '}
            · verified {plannerReferenceDate}. Solid lines = real referrals. Suggested order is
            advisory. Missing journal history = unknown.
          </div>
          {records.error && (
            <p role="alert" className="error-line">
              Blueprint pins: {records.error}{' '}
              <Button size="sm" onClick={records.reload}>
                Reload pins
              </Button>
            </p>
          )}
          {!planner.ready && !planner.error && (
            <p role="status">Loading saved engineering plans…</p>
          )}
          {planner.error && (
            <p className="error-line" role="alert">
              {planner.error}{' '}
              <Button size="sm" onClick={planner.reload}>
                Reload saved plans
              </Button>
            </p>
          )}
          {planner.saving && <p role="status">Saving local plan…</p>}
          <div className="engineering-columns">
            <Panel title="Engineer Unlock Tree" icon={GitBranch} className="engineering-tree-panel">
              <p className="engineering-legend">
                <span className="engineering-status unlocked">Unlocked</span>
                <span className="engineering-status invited">Invited</span>
                <span className="engineering-status unknown">Unknown</span>
              </p>
              <UnlockGraph
                c={c}
                rows={relevant.rows}
                direct={relevant.direct}
                selected={name}
                select={select}
              />
              <p className="subtle">
                Independent roots are alternatives, not referrals. Select a node for its
                requirements and maximum services.
              </p>
            </Panel>
            <Panel title="Selected Engineer" icon={Shield} className="engineering-detail-panel">
              <div className="engineering-profile">
                <EngineerPortrait name={name} />
                <div>
                  <h2>{name}</h2>
                  <Status c={c} name={name} />
                  <EngineerDistance {...engineerDistance(c, name)} />
                </div>
              </div>
              <p className="engineering-base">{reference.base}</p>
              <CandidateSystemName name={reference.system} compact />
              <EngineerServices name={name} />
              <EngineerPinnedBlueprint name={name} records={records} reference />
              <details className="engineering-access-checklist" open={tab === 'Unlock Tree'}>
                <summary>Unlock Requirements · evidence checklist</summary>
                <p className="subtle">
                  Invited is not Unlocked. Local checks never change game access. Journal counters
                  may be historical snapshots.
                </p>
                <div className="engineering-requirements">
                  {requirements(c, name, planner.value.checks).map((row) => (
                    <RequirementCard
                      key={`${name}:${row.id}`}
                      c={c}
                      name={name}
                      row={row}
                      planner={planner}
                      select={select}
                    />
                  ))}
                </div>
              </details>
              <Button
                size="sm"
                disabled={!planner.ready || planner.saving || !c}
                onClick={() => addUnlock([name], `Unlock ${name}`)}
              >
                <Target size={14} />
                Add unlock goal
              </Button>
            </Panel>
            <details
              className="engineering-guidance panel"
              open={guidanceOpen}
              onToggle={(e) => setGuidanceOpen(e.currentTarget.open)}
            >
              <summary>
                <Compass size={17} />
                Guidance & Next Steps
              </summary>
              <div className="panel-body">
                <div className="engineering-next">
                  <span className="eyebrow">NEXT BEST ACTION</span>
                  <p>
                    {editing
                      ? goalNextAction(
                          c,
                          editing,
                          planner.value.checks,
                          builds.find((b) => b.id === editing.buildId),
                        )
                      : nextAction(c, name, planner.value.checks)}
                  </p>
                </div>
                <div className="engineering-actions">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => useApp.getState().setPage('Materials')}
                  >
                    Materials & trade planner
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      openSystemSearch({
                        mode: 'Stations & Services',
                        services: ['materialtrader'],
                        returnTo: 'Engineers',
                      })
                    }
                  >
                    Find traders
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      openSystemSearch({ system: reference?.system, returnTo: 'Engineers' })
                    }
                  >
                    Galaxy information
                  </Button>
                </div>
                <h3>Suggested progression</h3>
                <p className="subtle">
                  Prerequisites first, then recorded access, outstanding checks and straight-line
                  distance. No route or drop guarantee.
                </p>
                <ol className="engineering-order">
                  {order.map((r) => (
                    <li key={r.name}>
                      <button onClick={() => select(r.name)} aria-pressed={name === r.name}>
                        <strong>{r.name}</strong>
                        <Status c={c} name={r.name} />
                        <small>
                          {relevant.direct.has(r.name)
                            ? 'Provides selected upgrades'
                            : 'Required referral ancestor'}{' '}
                          ·{' '}
                          {
                            requirements(c, r.name, planner.value.checks).filter(
                              (row) => row.met !== true && row.id !== 'outgoing-referral',
                            ).length
                          }{' '}
                          outstanding / unknown checks
                        </small>
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            </details>
          </div>
          {tab === 'Engineering Planner' && (
            <UpgradePlanner
              key={`${name}:${editing?.id ?? 'new'}`}
              c={c}
              name={name}
              builds={builds}
              records={records}
              disabled={!planner.ready || planner.saving || !c}
              save={saveGoal}
              editing={editing}
              cancel={() => setEditing(null)}
              openBuild={openBuild}
            />
          )}
          <GoalList
            c={c}
            planner={planner}
            builds={builds}
            openBuild={openBuild}
            edit={(goal) => {
              const r = engineerReference(goal.engineers[0]);
              if (r) {
                setKind(r.kind);
                setFocus('All Engineers');
                setSelected(r.name);
                setTab('Engineering Planner');
                setEditing(goal.assignment || goal.personalRecipe != null ? goal : null);
              }
            }}
          />
        </>
      )}
    </div>
  );
}

function UnlockGraph({
  c,
  rows,
  direct,
  selected,
  select,
}: {
  c?: Commander;
  rows: EngineerReference[];
  direct: Set<string>;
  selected: string;
  select: (name: string) => void;
}) {
  const positions = new Map<string, { x: number; y: number }>(),
    counts = new Map<number, number>();
  for (const row of rows) {
    const level = depth(row.name),
      index = counts.get(level) ?? 0;
    counts.set(level, index + 1);
    positions.set(row.name, { x: level * 250 + 12, y: index * 188 + 12 });
  }
  const width = Math.max(250, ...[...positions.values()].map((p) => p.x + 236)),
    height = Math.max(180, ...[...positions.values()].map((p) => p.y + 174));
  return (
    <div
      className="engineering-graph-scroll"
      tabIndex={0}
      role="region"
      aria-label="Scrollable engineer referral graph"
    >
      <div className="engineering-graph" style={{ width, height }}>
        <svg width={width} height={height} aria-hidden="true" className="engineering-connectors">
          {rows.flatMap((r) =>
            prerequisites(r.name).map((parent) => {
              const start = positions.get(parent),
                end = positions.get(r.name);
              if (!start || !end) return null;
              return (
                <path
                  key={`${parent}:${r.name}`}
                  d={`M ${start.x + 222} ${start.y + 80} C ${start.x + 245} ${start.y + 80}, ${end.x - 24} ${end.y + 80}, ${end.x} ${end.y + 80}`}
                />
              );
            }),
          )}
        </svg>
        {rows.map((r) => {
          const p = positions.get(r.name);
          if (!p) return null; // Every listed engineer has a position.
          const services = engineerServices(r.name),
            parents = prerequisites(r.name);
          return (
            <button
              className={`engineering-node ${selected === r.name ? 'selected' : ''} ${direct.has(r.name) ? 'objective' : 'ancestor'}`}
              style={{ left: p.x, top: p.y }}
              key={r.name}
              aria-label={`Select engineer ${r.name}`}
              aria-pressed={selected === r.name}
              onClick={() => select(r.name)}
              title={services
                .map((s) => `${s.name}${s.grade != null ? ` G${s.grade}` : ''}`)
                .join(', ')}
            >
              <div className="engineering-node-top">
                <EngineerPortrait name={r.name} />
                <div>
                  <strong>{r.name}</strong>
                  <small>{r.system}</small>
                </div>
              </div>
              <Status c={c} name={r.name} />
              <span className="engineering-node-services">
                {services
                  .slice(0, 3)
                  .map((s) => `${s.name}${s.grade != null ? ` G${s.grade}` : ''}`)
                  .join(' · ')}
                {services.length > 3 ? ` · +${services.length - 3} services` : ''}
              </span>
              <small className="engineering-node-prereq">
                {parents.length ? `From ${parents.join(' + ')}` : 'Independent discovery'}
                {!direct.has(r.name) ? ' · Referral ancestor' : ''}
              </small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function RequirementCard({
  name,
  row,
  planner,
  select,
  c,
}: {
  name: string;
  row: Requirement;
  planner: EngineeringPlannerRecords;
  select: (name: string) => void;
  c?: Commander;
}) {
  const key = checkKey(name, row.id),
    manual = planner.value.checks[key];
  const [amount, setAmount] = useState(manual?.amount?.toString() ?? ''),
    [note, setNote] = useState(manual?.note ?? ''),
    [completed, setCompleted] = useState(
      manual?.completed == null ? 'unknown' : manual.completed ? 'yes' : 'no',
    );
  // A saved check that changes elsewhere replaces what is being edited here.
  const savedKey = JSON.stringify([manual?.amount, manual?.note, manual?.completed]);
  const [shownSaved, setShownSaved] = useState(savedKey);
  if (shownSaved !== savedKey) {
    setShownSaved(savedKey);
    setAmount(manual?.amount?.toString() ?? '');
    setNote(manual?.note ?? '');
    setCompleted(manual?.completed == null ? 'unknown' : manual.completed ? 'yes' : 'no');
  }
  const invalid =
    amount !== '' &&
    (!Number.isFinite(Number(amount)) || Number(amount) < 0 || Number(amount) > 1e9);
  const parent = row.parent;
  return (
    <article
      className={`engineering-requirement ${row.met === true ? 'met' : ''}`}
      aria-label={`Requirement ${row.text}`}
    >
      <div className="engineering-requirement-top">
        <strong>{row.text}</strong>
        <span className="engineering-evidence">{row.evidence}</span>
      </div>
      <p>
        {row.met === true
          ? '✓ Condition established'
          : row.met === false
            ? 'Requirement pending'
            : 'Completion unknown'}
        {row.required != null ? ` · Required ${row.required.toLocaleString()}` : ''}
        {row.current != null
          ? ` · Recorded ${row.current.toLocaleString()}`
          : ' · Progress unknown'}
        {row.missing != null ? ` · Missing ${row.missing.toLocaleString()}` : ''}
      </p>
      <p className="subtle">{row.detail}</p>
      {row.conflict && (
        <p className="error-line" role="alert">
          Manual note conflicts with journal or derived evidence. Both are preserved; review the
          manual entry.
        </p>
      )}
      {row.met !== true && (
        <p className="engineering-requirement-action">
          <ArrowRight size={13} />
          {row.action}
        </p>
      )}
      {parent && (
        <Button size="sm" variant="outline" onClick={() => select(parent)}>
          Select {parent}
        </Button>
      )}
      <details>
        <summary>Manual tracking {manual ? '· saved' : ''}</summary>
        <form
          className="engineering-manual"
          onSubmit={(e) => {
            e.preventDefault();
            void planner.update((value) => ({
              ...value,
              checks: {
                ...value.checks,
                [key]: {
                  completed: completed === 'unknown' ? undefined : completed === 'yes',
                  amount: amount === '' ? undefined : Number(amount),
                  note,
                },
              },
            }));
          }}
        >
          <label>
            Local completion
            <select value={completed} onChange={(e) => setCompleted(e.target.value)}>
              <option value="unknown">Unknown</option>
              <option value="yes">Manually completed</option>
              <option value="no">Manually incomplete</option>
            </select>
          </label>
          {row.required != null && (
            <label>
              Recorded amount
              <input
                type="number"
                min="0"
                max="1000000000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-label={`Manual amount for ${row.text}`}
              />
            </label>
          )}
          <label>
            Evidence note
            <input maxLength={240} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <Button
            type="submit"
            size="sm"
            disabled={!planner.ready || planner.saving || !c || invalid}
          >
            Save manual record
          </Button>
          {manual && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={planner.saving}
              onClick={() =>
                void planner.update((value) => {
                  delete value.checks[key];
                  return value;
                })
              }
            >
              Clear manual record
            </Button>
          )}
        </form>
      </details>
    </article>
  );
}

function UpgradePlanner({
  c,
  name,
  builds,
  records,
  disabled,
  save,
  editing,
  cancel,
  openBuild,
}: {
  c?: Commander;
  name: string;
  builds: Build[];
  records: EngineerPins;
  disabled: boolean;
  save: (goal: EngineeringGoal) => Promise<boolean>;
  editing: EngineeringGoal | null;
  cancel: () => void;
  openBuild?: (build: Build) => void;
}) {
  const personal = engineerReference(name)?.kind === 'personal';
  const options = engineerBlueprints(name),
    groups = [...new Set(options.map((b) => b.module))];
  const assigned = editing?.assignment ? moduleById.get(editing.assignment.moduleId) : undefined;
  const [group, setGroup] = useState(
    assigned
      ? moduleNames[assigned.group]
      : groups.includes('Frame Shift Drive')
        ? 'Frame Shift Drive'
        : (groups[0] ?? ''),
  );
  const blueprints = options.filter((b) => b.module === group);
  const [blueprint, setBlueprint] = useState(
    editing?.assignment?.blueprint ??
      blueprints.find((b) => b.blueprint === 'FSD_LongRange')?.blueprint ??
      blueprints[0]?.blueprint ??
      '',
  );
  const chosen = blueprints.find((b) => b.blueprint === blueprint) ?? blueprints[0];
  const available = catalog.modules.filter(
    (m) =>
      !m.preEngineered &&
      moduleNames[m.group] === group &&
      catalog.engineeringModules[m.group]?.blueprints?.[chosen?.blueprint ?? ''],
  );
  const owned = recordedModules(c, builds).filter((m) =>
    available.some((a) => a.id === m.moduleId),
  );
  const [moduleSource, setModuleSource] = useState(
    editing?.moduleSource ?? owned[0]?.key ?? (available[0] ? `catalog:${available[0].id}` : ''),
  );
  const selected = owned.find((o) => o.key === moduleSource);
  const module = moduleById.get(selected?.moduleId ?? moduleSource.replace(/^catalog:/, ''));
  const compatibleGrades = Object.entries(
    catalog.engineeringModules[module?.group ?? '']?.blueprints?.[chosen?.blueprint ?? '']
      ?.grades ?? {},
  )
    .filter(([, value]) => value.engineers.some((n) => engineerKey(n) === engineerKey(name)))
    .map(([g]) => Number(g));
  const maxGrade = Math.min(chosen?.grade ?? 1, Math.max(1, ...compatibleGrades));
  const [grade, setGrade] = useState(editing?.assignment?.grade ?? maxGrade),
    [rolls, setRolls] = useState<Record<string, number>>(
      editing?.assignment?.rollsByGrade ?? progressionBudget(maxGrade),
    );
  const [experimental, setExperimental] = useState(editing?.assignment?.experimental ?? '');
  // A grade above what the chosen blueprint offers drops to its highest.
  if (grade > maxGrade) {
    setGrade(maxGrade);
    setRolls(progressionBudget(maxGrade));
  }
  const specials = catalog.engineeringModules[module?.group ?? '']?.specials ?? [];
  const personalOptions = personalRecipes
    .map((r, index) => ({ r, index }))
    .filter(
      ({ r }) => r.grade == null && r.engineers.some((n) => engineerKey(n) === engineerKey(name)),
    );
  const [personalRecipe, setPersonalRecipe] = useState(
    editing?.personalRecipe ?? personalOptions[0]?.index ?? -1,
  );
  const recipe = personalRecipes[personalRecipe];
  const [goalName, setGoalName] = useState(editing?.name ?? ''),
    [saved, setSaved] = useState('');
  const assignment: Assignment | undefined =
    !personal && module && chosen
      ? {
          moduleId: module.id,
          enabled: true,
          priority: 1,
          blueprint: chosen.blueprint,
          grade,
          rollsByGrade: rolls,
          experimental: experimental || undefined,
        }
      : undefined;
  const costs = materialPlan(c, assignment, personal ? personalRecipe : undefined);
  const fixed = assignment?.experimental
    ? materialPlan(c, {
        moduleId: assignment.moduleId,
        enabled: true,
        priority: 1,
        experimental: assignment.experimental,
      })
    : [];
  const estimated = assignment ? materialPlan(c, { ...assignment, experimental: undefined }) : [];
  const linkedBuild = builds.find((b) => b.id === selected?.buildId);
  const supported = personal
    ? personalOptions.some((o) => o.index === personalRecipe)
    : !!assignment &&
      grade <= maxGrade &&
      grade >= 1 &&
      available.some((m) => m.id === assignment.moduleId) &&
      compatibleGrades.includes(grade) &&
      (!experimental || specials.includes(experimental)) &&
      Object.entries(rolls).every(
        ([g, count]) => Number(g) <= grade && Number.isInteger(count) && count >= 0 && count <= 100,
      );
  function changeGroup(value: string) {
    setGroup(value);
    const bp =
      options.find((b) => b.module === value && b.blueprint === 'FSD_LongRange') ??
      options.find((b) => b.module === value);
    setBlueprint(bp?.blueprint ?? '');
    setGrade(bp?.grade ?? 1);
    setRolls(progressionBudget(bp?.grade ?? 1));
    const modules = catalog.modules.filter(
      (m) =>
        !m.preEngineered &&
        moduleNames[m.group] === value &&
        catalog.engineeringModules[m.group]?.blueprints?.[bp?.blueprint ?? ''],
    );
    const recorded = recordedModules(c, builds).find((m) =>
      modules.some((a) => a.id === m.moduleId),
    );
    setModuleSource(recorded?.key ?? (modules[0] ? `catalog:${modules[0].id}` : ''));
    setExperimental('');
  }
  async function submit() {
    if (!supported) return;
    const desired = personal
      ? `${recipe.name} · ${recipe.equipment}`
      : `${chosen.name} G${grade}${experimental ? ` + ${engineeringName(experimental)}` : ''} · ${module ? componentName(module.symbol) : ''}`;
    const goal: EngineeringGoal = {
      id: editing?.id ?? crypto.randomUUID(),
      created: editing?.created ?? new Date().toISOString(),
      state: 'active',
      engineers: [name],
      name: goalName.trim() || desired,
      desired,
      notes: editing?.notes ?? '',
      assignment,
      moduleSource: personal ? undefined : moduleSource,
      buildId: linkedBuild?.id,
      personalRecipe: personal ? personalRecipe : undefined,
    };
    if (await save(goal))
      setSaved('Engineering goal saved locally. Inventory and loadout are unchanged.');
  }
  // The recorded grade of the selected module, when its blueprint is the one being planned.
  const recordedLevel =
    selected?.engineering?.BlueprintName === chosen?.blueprint
      ? selected?.engineering?.Level
      : undefined;
  const recordedQuality = selected?.engineering?.Quality;
  return (
    <Panel
      title={editing ? 'Edit Engineering Goal' : 'Engineering Blueprint Planner'}
      icon={Wrench}
      className="engineering-upgrade"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="engineering-form-grid">
          {personal ? (
            <label>
              Equipment & modification
              <select
                value={personalRecipe}
                onChange={(e) => setPersonalRecipe(Number(e.target.value))}
              >
                {personalOptions.map(({ r, index }) => (
                  <option key={index} value={index}>
                    {r.equipment} · {r.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label>
                Engineering category
                <select value={group} onChange={(e) => changeGroup(e.target.value)}>
                  {groups.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </label>
              <label>
                Compatible module
                <select
                  value={moduleSource}
                  onChange={(e) => {
                    setModuleSource(e.target.value);
                    setExperimental('');
                  }}
                >
                  {owned.length > 0 && (
                    <optgroup label="Recorded modules and local builds">
                      {owned.map((o) => (
                        <option key={o.key} value={o.key}>
                          {o.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Catalog targets — ownership unverified">
                    {available.map((m) => (
                      <option key={m.id} value={`catalog:${m.id}`}>
                        {componentName(m.symbol)} · catalog target
                      </option>
                    ))}
                  </optgroup>
                </select>
              </label>
              <label>
                Blueprint
                <select
                  value={chosen?.blueprint ?? ''}
                  onChange={(e) => {
                    const max = blueprints.find((b) => b.blueprint === e.target.value)?.grade;
                    if (max === undefined) return; // The options are these blueprints.
                    setBlueprint(e.target.value);
                    setGrade(max);
                    setRolls(progressionBudget(max));
                  }}
                >
                  {blueprints.map((b) => (
                    <option key={b.id} value={b.blueprint}>
                      {b.name} · maximum G{b.grade}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Desired grade
                <select
                  value={grade}
                  onChange={(e) => {
                    const target = Number(e.target.value);
                    setGrade(target);
                    setRolls(progressionBudget(target));
                  }}
                >
                  {Array.from({ length: maxGrade }, (_, i) => (
                    <option key={i} value={i + 1}>
                      Grade {i + 1}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Experimental effect
                <select value={experimental} onChange={(e) => setExperimental(e.target.value)}>
                  <option value="">None</option>
                  {specials.map((s) => (
                    <option key={s} value={s}>
                      {engineeringName(s)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label>
            Goal name
            <input
              maxLength={120}
              value={goalName}
              onChange={(e) => setGoalName(e.target.value)}
              placeholder="Use upgrade name"
            />
          </label>
        </div>
        {personal ? (
          <p className="subtle">
            Fixed one-time engineer modification · {recipe?.credits.toLocaleString()} Cr. Target
            ownership and available modification slots must be verified in game. Only
            reference-verified compatible equipment is offered; no experimental grades apply.{' '}
            <a href={recipe?.source} target="_blank" rel="noreferrer">
              Recipe source
            </a>
            .
          </p>
        ) : (
          <>
            <p className="subtle">
              {selected?.label ?? 'Catalog planning target; ownership is not recorded.'}
              {selected?.engineering
                ? ` · Last loadout engineering: ${selected.engineering.BlueprintName ?? 'unknown blueprint'} G${selected.engineering.Level ?? '?'}. This snapshot may be stale; remaining rolls are entered below.`
                : ''}
            </p>
            <fieldset className="engineering-rolls">
              <legend>Estimated remaining rolls — editable, not guaranteed</legend>
              {Object.keys(rolls).map((g) => (
                <label key={g}>
                  G{g}
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={rolls[g]}
                    onChange={(e) => setRolls({ ...rolls, [g]: Number(e.target.value) })}
                  />
                </label>
              ))}
              <p className="subtle">
                Default budget uses 1 / 2 / 3 / 4 / 5 rolls. Set completed grades to 0 and adjust
                partial progress in game. No assumption of full completion from an engineering
                level.
              </p>
              {recordedLevel != null &&
                Number.isInteger(recordedLevel) &&
                recordedLevel >= 1 &&
                recordedLevel <= 5 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setRolls(
                        progressionBudget(
                          grade,
                          Math.min(grade, recordedLevel - (recordedQuality === 1 ? 0 : 1)),
                        ),
                      )
                    }
                  >
                    Use recorded module progress for budget
                  </Button>
                )}
            </fieldset>
            {(engineerObservationRank(c, name) ?? Infinity) < grade && (
              <p className="orange">
                Recorded workshop access is below the planned grade. Improve access before applying
                this goal.
              </p>
            )}
          </>
        )}
        {personal ? (
          <MaterialBudget title="Fixed modification materials" rows={costs} />
        ) : (
          <>
            <MaterialBudget title="Estimated roll materials" rows={estimated} />
            {fixed.length > 0 && (
              <MaterialBudget title="Fixed experimental cost — one application" rows={fixed} />
            )}
          </>
        )}
        {!personal && fixed.length > 0 && (
          <details>
            <summary>Combined stock and shortages</summary>
            <MaterialBudget title="Combined material budget" rows={costs} />
          </details>
        )}
        <div className="engineering-actions">
          <Button type="submit" disabled={disabled || !supported}>
            <Target size={15} />
            {editing ? 'Save goal changes' : 'Save engineering goal'}
          </Button>
          {editing && (
            <Button type="button" variant="outline" onClick={cancel}>
              Cancel edit
            </Button>
          )}
          {chosen && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!records.ready || records.saving}
              onClick={() => void records.pin(name, chosen.id)}
            >
              Save manual blueprint pin
            </Button>
          )}
          {personal && recipe && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!records.ready || records.saving}
              onClick={() =>
                void records.pin(
                  name,
                  `personal:${engineerServices(name).find((s) => s.name.toLowerCase() === recipe.name.toLowerCase())?.name ?? recipe.name}`,
                )
              }
            >
              Save manual upgrade note
            </Button>
          )}
          {linkedBuild && openBuild && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => openBuild(linkedBuild)}
            >
              Open planned build
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => useApp.getState().setPage('Materials')}
          >
            Open Materials / Trade Planner
          </Button>
        </div>
        {!supported && (
          <p className="subtle">
            No compatible verified recipe or module is available for this selection.
          </p>
        )}
        {saved && (
          <p role="status" className="cyan">
            {saved}
          </p>
        )}
      </form>
    </Panel>
  );
}

function MaterialBudget({ title, rows }: { title: string; rows: ReturnType<typeof materialPlan> }) {
  return (
    <section className="engineering-material-budget" aria-label={title}>
      <h3>{title}</h3>
      <div className="engineering-material-list">
        {rows.map((r) => (
          <article key={r.name}>
            <div>
              <strong>{r.name}</strong>
              <small>
                {r.grade ? `Grade ${r.grade}` : 'Personal equipment material · no ship grade'}
              </small>
              {r.trades.map((trade) => (
                <small className="cyan" key={trade}>
                  Possible trade: {trade}
                </small>
              ))}
            </div>
            <dl>
              <div>
                <dt>Required</dt>
                <dd>{r.required}</dd>
              </div>
              <div>
                <dt>Recorded</dt>
                <dd>{r.owned ?? 'Unknown'}</dd>
              </div>
              <div>
                <dt>Missing</dt>
                <dd className={r.missing ? 'orange' : ''}>{r.missing ?? 'Unknown'}</dd>
              </div>
            </dl>
          </article>
        ))}
      </div>
      {!rows.length && (
        <p className="subtle">No material requirements for the selected remaining budget.</p>
      )}
      <p className="subtle">
        Unknown stock remains unknown. Snapshots can be stale; check inventory before travel. Trader
        conversions use recorded stock and the existing trade calculator.
      </p>
    </section>
  );
}

function GoalList({
  c,
  planner,
  builds,
  openBuild,
  edit,
}: {
  c?: Commander;
  planner: EngineeringPlannerRecords;
  builds: Build[];
  openBuild?: (build: Build) => void;
  edit: (goal: EngineeringGoal) => void;
}) {
  const [buildId, setBuildId] = useState('');
  const build = builds.find((b) => b.id === buildId && b.commanderId === c?.id);
  const engineers = build ? buildEngineerPlan(c, build) : [];
  return (
    <Panel title="Personal Engineering Goals" icon={Target} className="engineering-goals">
      <p className="subtle">
        Saved per Commander and Live/Legacy profile. Replay goals are separate. Completion here is
        local planning progress; actual access remains journal-derived.
      </p>
      <div className="engineering-toolbar">
        <label>
          Plan a saved ship build
          <select value={buildId} onChange={(e) => setBuildId(e.target.value)}>
            <option value="">Select a local build</option>
            {builds
              .filter((b) => b.commanderId === c?.id)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
          </select>
        </label>
        <Button
          size="sm"
          disabled={!planner.ready || planner.saving || !c || !build || !engineers.length}
          onClick={() => {
            if (!build) return;
            void planner.update((value) => ({
              ...value,
              goals: [
                ...value.goals,
                {
                  id: crypto.randomUUID(),
                  name: `Engineer ${build.name}`,
                  desired: `Apply the engineering already planned in ${build.name}; ownership unverified`,
                  state: 'active',
                  engineers,
                  created: new Date().toISOString(),
                  notes:
                    'Suggested workshops chosen from compatible engineers, favouring recorded access and proximity. Alternatives remain available in the tree.',
                  buildId: build.id,
                },
              ],
            }));
          }}
        >
          Save build engineering goal
        </Button>
      </div>
      {build && !engineers.length && (
        <p className="subtle">
          This build has no supported graded engineering assignments to plan.
        </p>
      )}
      {!planner.value.goals.length && (
        <p>No saved goals. Save an upgrade, an engineer or the current focus to start a plan.</p>
      )}
      <div className="engineering-goal-grid">
        {planner.value.goals.map((goal) => (
          <GoalCard
            key={goal.id}
            c={c}
            goal={goal}
            planner={planner}
            build={builds.find((b) => b.id === goal.buildId)}
            openBuild={openBuild}
            edit={edit}
          />
        ))}
      </div>
    </Panel>
  );
}
function GoalCard({
  c,
  goal,
  planner,
  build,
  openBuild,
  edit,
}: {
  c?: Commander;
  goal: EngineeringGoal;
  planner: EngineeringPlannerRecords;
  build?: Build;
  openBuild?: (build: Build) => void;
  edit: (goal: EngineeringGoal) => void;
}) {
  const [title, setTitle] = useState(goal.name),
    [notes, setNotes] = useState(goal.notes);
  const names = new Set(goal.engineers);
  const visit = (name: string) => {
    for (const p of prerequisites(name))
      if (!names.has(p)) {
        names.add(p);
        visit(p);
      }
  };
  goal.engineers.forEach(visit);
  const order = suggestedOrder(
    c,
    engineerReferences.filter((r) => names.has(r.name)),
    planner.value.checks,
  );
  const rows = materialPlan(c, goal.assignment, goal.personalRecipe, build);
  const moduleProgress = goalModuleProgress(c, goal);
  const update = (changes: Partial<EngineeringGoal>) =>
    void planner.update((value) => ({
      ...value,
      goals: value.goals.map((g) => (g.id === goal.id ? { ...g, ...changes } : g)),
    }));
  return (
    <article className="engineering-goal" aria-label={`Engineering goal ${goal.name}`}>
      <div className="engineering-goal-heading">
        <h3>{goal.name}</h3>
        <span
          className={`engineering-status ${goal.state === 'complete' ? 'unlocked' : 'invited'}`}
        >
          {goal.state === 'complete' ? 'Locally complete' : goal.state}
        </span>
      </div>
      <p>{goal.desired}</p>
      {moduleProgress && <p className="cyan">{moduleProgress.text}</p>}
      <ul>
        {order.map((r) => (
          <li key={r.name}>
            <strong>{r.name}</strong> <Status c={c} name={r.name} />
            <small>
              {requirements(c, r.name, planner.value.checks)
                .filter((row) => row.met !== true && row.id !== 'outgoing-referral')
                .map((row) => row.text)
                .join(' · ') || 'Access requirements established'}
            </small>
          </li>
        ))}
      </ul>
      <p className="engineering-next">
        Next: {goalNextAction(c, goal, planner.value.checks, build)}
      </p>
      {goal.assignment || goal.personalRecipe != null || goal.buildId ? (
        <details>
          <summary>Remaining material budget ({rows.length} types)</summary>
          {goal.buildId && !build && (
            <p className="orange">
              Linked build is unavailable; its material budget is unknown. The goal has been
              preserved.
            </p>
          )}
          <MaterialBudget title="Goal materials" rows={rows} />
        </details>
      ) : null}
      <details>
        <summary>Edit goal name and notes</summary>
        <form
          className="engineering-manual"
          onSubmit={(e) => {
            e.preventDefault();
            update({ name: title.trim() || goal.name, notes });
          }}
        >
          <label>
            Goal name
            <input maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label>
            Planning notes
            <textarea maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <Button type="submit" size="sm" disabled={planner.saving}>
            Save name & notes
          </Button>
        </form>
      </details>
      <div className="engineering-actions">
        <Button size="sm" variant="outline" onClick={() => edit(goal)}>
          {goal.assignment || goal.personalRecipe != null
            ? 'Edit upgrade plan'
            : 'Select goal engineers'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={planner.saving}
          onClick={() => update({ state: goal.state === 'paused' ? 'active' : 'paused' })}
        >
          {goal.state === 'paused' ? 'Resume' : 'Pause'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={planner.saving}
          onClick={() => update({ state: goal.state === 'complete' ? 'active' : 'complete' })}
        >
          {goal.state === 'complete' ? 'Reopen' : 'Mark locally complete'}
        </Button>
        {build && openBuild && (
          <Button size="sm" variant="outline" onClick={() => openBuild(build)}>
            Open planned build
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          disabled={planner.saving}
          onClick={() =>
            void planner.update((value) => ({
              ...value,
              goals: value.goals.filter((g) => g.id !== goal.id),
            }))
          }
        >
          Remove goal
        </Button>
      </div>
    </article>
  );
}
