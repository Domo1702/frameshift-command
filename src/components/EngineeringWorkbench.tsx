import { useTranslation } from 'react-i18next';
import { useModuleNames } from '../lib/module-names';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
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
  goalNextActionCopy,
  nextActionCopy,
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
import { EngineerServices, EngineerPinnedBlueprint, useEngineeringCopy } from './EngineerServices';
import { EngineerPlans } from './EngineerPlans';
import { EngineerDistance } from './EngineerDistance';
import { CandidateSystemName } from './Nearby';
import { Panel } from './ui/panel';
import { Button } from './ui/button';
import { useStudioNavigation } from '../lib/studio-navigation';
import { displayLocale } from '../lib/utils';

const tabs = ['Overview', 'Engineering Planner', 'Unlock Tree', 'Pinned Blueprints'] as const;
/** The tab buttons' names; the tabs themselves stay English, as Elite Intel opens them by id. */
const tabLabels = {
  Overview: 'engineeringWorkbench.tab.overview',
  'Engineering Planner': 'engineeringWorkbench.tab.engineeringPlanner',
  'Unlock Tree': 'engineeringWorkbench.tab.unlockTree',
  'Pinned Blueprints': 'engineeringWorkbench.tab.pinnedBlueprints',
} as const;
/** The focus choices' names; the focus itself stays English, as saved goals and the unlock tree read it. */
const focusLabels = {
  'Jump Range / FSD': 'engineeringWorkbench.focus.jumpRange',
  Thrusters: 'engineeringWorkbench.focus.thrusters',
  Shields: 'engineeringWorkbench.focus.shields',
  'Weapons & Combat': 'engineeringWorkbench.focus.weapons',
  'Power Plant': 'engineeringWorkbench.focus.powerPlant',
  'Power Distributor': 'engineeringWorkbench.focus.powerDistributor',
  'Armour & Hull': 'engineeringWorkbench.focus.armour',
  'Sensors & Utilities': 'engineeringWorkbench.focus.sensors',
  'Other Ship Engineering': 'engineeringWorkbench.focus.otherShip',
  'Odyssey Suits': 'engineeringWorkbench.focus.odysseySuits',
  'Odyssey Weapons': 'engineeringWorkbench.focus.odysseyWeapons',
  'All Engineers': 'engineeringWorkbench.focus.allEngineers',
} as const satisfies Record<Focus, string>;
const evidenceLabels = {
  'Journal confirmed': 'engineeringPlanner.evidence.journalConfirmed',
  'Manually recorded': 'engineeringPlanner.evidence.manuallyRecorded',
  Derived: 'engineeringPlanner.evidence.derived',
  Unknown: 'engineeringPlanner.evidence.unknown',
} as const satisfies Record<Requirement['evidence'], string>;
const goalStates = {
  active: 'goalCard.state.active',
  paused: 'goalCard.state.paused',
} as const;
function Status({ c, name }: { c?: Commander; name: string }) {
  const { t: l10n } = useTranslation('engineering');
  const copy = useEngineeringCopy();
  const status = accessStatus(c, name);
  return (
    <span className={`engineering-status ${status.toLowerCase()}`}>
      {copy.progress(status)}
      {engineerReference(name)?.kind === 'ship' && engineerObservationRank(c, name) != null
        ? l10n('status.text.accessG', { c: engineerObservationRank(c, name) })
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
  const { t: l10n } = useTranslation(['engineering', 'common']);
  const copy = useEngineeringCopy();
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
      <nav
        className="engineering-tabs"
        aria-label={l10n('engineeringWorkbench.accessible.engineersSections')}
      >
        {tabs.map((value) => (
          <button key={value} aria-pressed={tab === value} onClick={() => setTab(value)}>
            {l10n(tabLabels[value])}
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
              <h1>{l10n('engineeringWorkbench.heading.pinnedBlueprints')}</h1>
              <p>{l10n('engineeringWorkbench.text.localPlansPer')}</p>
            </div>
          </div>
          <EngineerPlans c={c} records={records} />
        </>
      ) : (
        <>
          <div className="engineering-title">
            <GitBranch />
            <div>
              <h1>{isOneOf(tabs, tab) ? l10n(tabLabels[tab]) : tab}</h1>
              <p>
                {l10n('engineeringWorkbench.text.planNextUpgrade')}{' '}
                {c?.name
                  ? l10n('engineeringWorkbench.text.cmdr', { name: c.name, mode: c.mode })
                  : l10n('engineeringWorkbench.text.selectCommander')}
                {demo ? l10n('engineeringWorkbench.text.simulated') : ''}
              </p>
            </div>
          </div>
          <div className="engineering-toolbar">
            <label>
              {l10n('engineeringWorkbench.text.engineeringFocus')}
              <select
                value={focus}
                onChange={(e) => {
                  if (isOneOf(focuses, e.target.value)) changeFocus(e.target.value);
                }}
              >
                {focuses.map((f) => (
                  <option key={f} value={f}>
                    {l10n(focusLabels[f])}
                  </option>
                ))}
              </select>
            </label>
            <div
              className="engineering-switch"
              role="group"
              aria-label={l10n('engineeringWorkbench.accessible.engineeringSystem')}
            >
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
                  {value === 'ship'
                    ? l10n('engineeringWorkbench.action.shipEngineers')
                    : l10n('engineeringWorkbench.action.odysseyEngineers')}
                </button>
              ))}
            </div>
            <Button
              size="sm"
              disabled={!planner.ready || planner.saving || !c}
              onClick={() => addUnlock([...relevant.direct], `${focus} progression`)}
            >
              <Plus size={14} />
              {l10n('engineeringWorkbench.action.saveFocusGoal')}
            </Button>
          </div>
          <div className="engineering-reference">
            <a href="https://inara.cz/elite/engineers/" target="_blank" rel="noreferrer">
              {l10n('engineeringWorkbench.text.inaraReference')}
            </a>{' '}
            {l10n('engineeringWorkbench.text.verified')}
            {plannerReferenceDate}
            {l10n('engineeringWorkbench.text.solidLinesReal')}
          </div>
          {records.error && (
            <p role="alert" className="error-line">
              {l10n('engineeringWorkbench.text.blueprintPins')}
              {records.error}{' '}
              <Button size="sm" onClick={records.reload}>
                {l10n('engineeringWorkbench.action.reloadPins')}
              </Button>
            </p>
          )}
          {!planner.ready && !planner.error && (
            <p role="status">{l10n('engineeringWorkbench.text.loadingSavedEngineering')}</p>
          )}
          {planner.error && (
            <p className="error-line" role="alert">
              {planner.error}{' '}
              <Button size="sm" onClick={planner.reload}>
                {l10n('engineeringWorkbench.action.reloadSavedPlans')}
              </Button>
            </p>
          )}
          {planner.saving && (
            <p role="status">{l10n('engineeringWorkbench.text.savingLocalPlan')}</p>
          )}
          <div className="engineering-columns">
            <Panel
              title={l10n('engineeringWorkbench.title.engineerUnlockTree')}
              icon={GitBranch}
              className="engineering-tree-panel"
            >
              <p className="engineering-legend">
                <span className="engineering-status unlocked">
                  {l10n('engineeringWorkbench.text.unlocked')}
                </span>
                <span className="engineering-status invited">
                  {l10n('engineeringWorkbench.text.invited')}
                </span>
                <span className="engineering-status unknown">{l10n('common:status.unknown')}</span>
              </p>
              <UnlockGraph
                c={c}
                rows={relevant.rows}
                direct={relevant.direct}
                selected={name}
                select={select}
              />
              <p className="subtle">
                {l10n('engineeringWorkbench.text.independentRootsAlternatives')}
              </p>
            </Panel>
            <Panel
              title={l10n('engineeringWorkbench.title.selectedEngineer')}
              icon={Shield}
              className="engineering-detail-panel"
            >
              <div className="engineering-profile">
                <EngineerPortrait name={name} />
                <div>
                  <h2>{name}</h2>
                  <Status c={c} name={name} />
                  <EngineerDistance {...engineerDistance(c, name)} />
                </div>
              </div>
              <p className="engineering-base">{reference.base}</p>
              <CandidateSystemName
                name={reference.system}
                compact
                label={l10n('common:actions.copy')}
              />
              <EngineerServices name={name} />
              <EngineerPinnedBlueprint name={name} records={records} reference />
              <details className="engineering-access-checklist" open={tab === 'Unlock Tree'}>
                <summary>{l10n('engineeringWorkbench.text.unlockRequirementsEvidence')}</summary>
                <p className="subtle">{l10n('engineeringWorkbench.text.invitedNotUnlocked')}</p>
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
                {l10n('engineeringWorkbench.action.addUnlockGoal')}
              </Button>
            </Panel>
            <details
              className="engineering-guidance panel"
              open={guidanceOpen}
              onToggle={(e) => setGuidanceOpen(e.currentTarget.open)}
            >
              <summary>
                <Compass size={17} />
                {l10n('engineeringWorkbench.text.guidanceNextSteps')}
              </summary>
              <div className="panel-body">
                <div className="engineering-next">
                  <span className="eyebrow">
                    {l10n('engineeringWorkbench.text.nextBestAction')}
                  </span>
                  <p>
                    {copy.text(
                      editing
                        ? goalNextActionCopy(
                            c,
                            editing,
                            planner.value.checks,
                            builds.find((b) => b.id === editing.buildId),
                          )
                        : nextActionCopy(c, name, planner.value.checks),
                    )}
                  </p>
                </div>
                <div className="engineering-actions">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => useApp.getState().setPage('Materials')}
                  >
                    {l10n('engineeringWorkbench.action.materialsTradePlanner')}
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
                    {l10n('engineeringWorkbench.action.findTraders')}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      openSystemSearch({ system: reference?.system, returnTo: 'Engineers' })
                    }
                  >
                    {l10n('engineeringWorkbench.action.galaxyInformation')}
                  </Button>
                </div>
                <h3>{l10n('engineeringWorkbench.heading.suggestedProgression')}</h3>
                <p className="subtle">{l10n('engineeringWorkbench.text.prerequisitesFirstThen')}</p>
                <ol className="engineering-order">
                  {order.map((r) => (
                    <li key={r.name}>
                      <button onClick={() => select(r.name)} aria-pressed={name === r.name}>
                        <strong>{r.name}</strong>
                        <Status c={c} name={r.name} />
                        <small>
                          {relevant.direct.has(r.name)
                            ? l10n('engineeringWorkbench.text.providesSelectedUpgrades')
                            : l10n('engineeringWorkbench.text.requiredReferralAncestor')}{' '}
                          ·{' '}
                          {
                            requirements(c, r.name, planner.value.checks).filter(
                              (row) => row.met !== true && row.id !== 'outgoing-referral',
                            ).length
                          }{' '}
                          {l10n('engineeringWorkbench.text.outstandingUnknownChecks')}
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
  const { t: l10n } = useTranslation('engineering');
  const copy = useEngineeringCopy();
  const service = (s: { name: string; grade: number | null }) =>
    `${copy.type(s.name)}${s.grade != null ? ` G${s.grade}` : ''}`;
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
      aria-label={l10n('unlockGraph.accessible.scrollableEngineerReferral')}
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
              aria-label={l10n('unlockGraph.accessible.selectEngineer', { name: r.name })}
              aria-pressed={selected === r.name}
              onClick={() => select(r.name)}
              title={services.map(service).join(', ')}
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
                {services.slice(0, 3).map(service).join(' · ')}
                {services.length > 3
                  ? l10n('unlockGraph.text.services', { value: services.length - 3 })
                  : ''}
              </span>
              <small className="engineering-node-prereq">
                {parents.length
                  ? l10n('unlockGraph.text.from', { value: parents.join(' + ') })
                  : l10n('unlockGraph.text.independentDiscovery')}
                {!direct.has(r.name) ? l10n('unlockGraph.text.referralAncestor') : ''}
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
  const { t: l10n } = useTranslation(['engineering', 'common']);
  const copy = useEngineeringCopy();
  const text = copy.text(row.copy.text);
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
      aria-label={l10n('requirementCard.accessible.requirement', { text })}
    >
      <div className="engineering-requirement-top">
        <strong>{text}</strong>
        <span className="engineering-evidence">{l10n(evidenceLabels[row.evidence])}</span>
      </div>
      <p>
        {row.met === true
          ? l10n('requirementCard.text.conditionEstablished')
          : row.met === false
            ? l10n('requirementCard.text.requirementPending')
            : l10n('requirementCard.text.completionUnknown')}
        {row.required != null
          ? l10n('requirementCard.text.required', {
              value: row.required.toLocaleString(displayLocale()),
            })
          : ''}
        {row.current != null
          ? l10n('requirementCard.text.recorded', {
              value: row.current.toLocaleString(displayLocale()),
            })
          : l10n('requirementCard.text.progressUnknown')}
        {row.missing != null
          ? l10n('requirementCard.text.missing', {
              value: row.missing.toLocaleString(displayLocale()),
            })
          : ''}
      </p>
      <p className="subtle">{copy.text(row.copy.detail)}</p>
      {row.conflict && (
        <p className="error-line" role="alert">
          {l10n('requirementCard.text.manualNoteConflicts')}
        </p>
      )}
      {row.met !== true && (
        <p className="engineering-requirement-action">
          <ArrowRight size={13} />
          {copy.text(row.copy.action)}
        </p>
      )}
      {parent && (
        <Button size="sm" variant="outline" onClick={() => select(parent)}>
          {l10n('requirementCard.message.select', { parent })}
        </Button>
      )}
      <details>
        <summary>
          {l10n('requirementCard.text.manualTracking')}
          {manual ? l10n('requirementCard.text.saved') : ''}
        </summary>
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
            {l10n('requirementCard.text.localCompletion')}
            <select value={completed} onChange={(e) => setCompleted(e.target.value)}>
              <option value="unknown">{l10n('common:status.unknown')}</option>
              <option value="yes">{l10n('requirementCard.option.manuallyCompleted')}</option>
              <option value="no">{l10n('requirementCard.option.manuallyIncomplete')}</option>
            </select>
          </label>
          {row.required != null && (
            <label>
              {l10n('requirementCard.text.recordedAmount')}
              <input
                type="number"
                min="0"
                max="1000000000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-label={l10n('requirementCard.accessible.manualAmountFor', { text })}
              />
            </label>
          )}
          <label>
            {l10n('requirementCard.text.evidenceNote')}
            <input maxLength={240} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <Button
            type="submit"
            size="sm"
            disabled={!planner.ready || planner.saving || !c || invalid}
          >
            {l10n('requirementCard.action.saveManualRecord')}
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
              {l10n('requirementCard.action.clearManualRecord')}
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
  const { t: l10n } = useTranslation('engineering');
  const moduleLabels = useModuleNames().label;
  const copy = useEngineeringCopy();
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
  const owned = recordedModules(c, builds, moduleLabels).filter((m) =>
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
    if (await save(goal)) setSaved(l10n('upgradePlanner.text.goalSaved'));
  }
  // The recorded grade of the selected module, when its blueprint is the one being planned.
  const recordedLevel =
    selected?.engineering?.BlueprintName === chosen?.blueprint
      ? selected?.engineering?.Level
      : undefined;
  const recordedQuality = selected?.engineering?.Quality;
  return (
    <Panel
      title={
        editing
          ? l10n('upgradePlanner.title.editEngineeringGoal')
          : l10n('upgradePlanner.title.engineeringBlueprintPlanner')
      }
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
              {l10n('upgradePlanner.text.equipmentModification')}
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
                {l10n('upgradePlanner.text.engineeringCategory')}
                <select value={group} onChange={(e) => changeGroup(e.target.value)}>
                  {groups.map((g) => (
                    <option key={g} value={g}>
                      {copy.type(g)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {l10n('upgradePlanner.text.compatibleModule')}
                <select
                  value={moduleSource}
                  onChange={(e) => {
                    setModuleSource(e.target.value);
                    setExperimental('');
                  }}
                >
                  {owned.length > 0 && (
                    <optgroup label={l10n('upgradePlanner.label.recordedModulesLocal')}>
                      {owned.map((o) => (
                        <option key={o.key} value={o.key}>
                          {copy.text(o.labelText)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label={l10n('upgradePlanner.label.catalogTargetsOwnership')}>
                    {available.map((m) => (
                      <option key={m.id} value={`catalog:${m.id}`}>
                        {l10n('upgradePlanner.message.catalogTarget', {
                          value: moduleLabels(m.symbol),
                        })}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </label>
              <label>
                {l10n('upgradePlanner.text.blueprint')}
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
                      {l10n('upgradePlanner.message.maximumG', {
                        name: copy.blueprint(b.blueprint, b.name),
                        grade: b.grade,
                      })}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {l10n('upgradePlanner.text.desiredGrade')}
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
                      {l10n('upgradePlanner.message.grade', { value: i + 1 })}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {l10n('upgradePlanner.text.experimentalEffect')}
                <select value={experimental} onChange={(e) => setExperimental(e.target.value)}>
                  <option value="">{l10n('upgradePlanner.option.none')}</option>
                  {specials.map((s) => (
                    <option key={s} value={s}>
                      {copy.experimental(s, catalog.specials[s]?.name ?? engineeringName(s))}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label>
            {l10n('upgradePlanner.text.goalName')}
            <input
              maxLength={120}
              value={goalName}
              onChange={(e) => setGoalName(e.target.value)}
              placeholder={l10n('upgradePlanner.placeholder.useUpgradeName')}
            />
          </label>
        </div>
        {personal ? (
          <p className="subtle">
            {l10n('upgradePlanner.text.fixedOneTime')}
            {recipe?.credits.toLocaleString(displayLocale())}
            {l10n('upgradePlanner.text.crTargetOwnership')}{' '}
            <a href={recipe?.source} target="_blank" rel="noreferrer">
              {l10n('upgradePlanner.text.recipeSource')}
            </a>
            .
          </p>
        ) : (
          <>
            <p className="subtle">
              {selected
                ? copy.text(selected.labelText)
                : l10n('upgradePlanner.text.catalogPlanningTarget')}
              {selected?.engineering
                ? l10n('upgradePlanner.text.lastLoadoutEngineering', {
                    value: selected.engineering.BlueprintName
                      ? copy.blueprint(
                          selected.engineering.BlueprintName,
                          engineeringName(selected.engineering.BlueprintName),
                        )
                      : l10n('engineeringPlanner.progress.unknownBlueprint'),
                    value2: selected.engineering.Level ?? '?',
                  })
                : ''}
            </p>
            <fieldset className="engineering-rolls">
              <legend>{l10n('upgradePlanner.text.estimatedRemainingRolls')}</legend>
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
              <p className="subtle">{l10n('upgradePlanner.text.defaultBudgetUses')}</p>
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
                    {l10n('upgradePlanner.action.useRecordedModule')}
                  </Button>
                )}
            </fieldset>
            {(engineerObservationRank(c, name) ?? Infinity) < grade && (
              <p className="orange">{l10n('upgradePlanner.text.recordedWorkshopAccess')}</p>
            )}
          </>
        )}
        {personal ? (
          <MaterialBudget
            title={l10n('upgradePlanner.title.fixedModificationMaterials')}
            rows={costs}
          />
        ) : (
          <>
            <MaterialBudget
              title={l10n('upgradePlanner.title.estimatedRollMaterials')}
              rows={estimated}
            />
            {fixed.length > 0 && (
              <MaterialBudget
                title={l10n('upgradePlanner.title.fixedExperimentalCost')}
                rows={fixed}
              />
            )}
          </>
        )}
        {!personal && fixed.length > 0 && (
          <details>
            <summary>{l10n('upgradePlanner.text.combinedStockShortages')}</summary>
            <MaterialBudget
              title={l10n('upgradePlanner.title.combinedMaterialBudget')}
              rows={costs}
            />
          </details>
        )}
        <div className="engineering-actions">
          <Button type="submit" disabled={disabled || !supported}>
            <Target size={15} />
            {editing
              ? l10n('upgradePlanner.action.saveGoalChanges')
              : l10n('upgradePlanner.action.saveEngineeringGoal')}
          </Button>
          {editing && (
            <Button type="button" variant="outline" onClick={cancel}>
              {l10n('upgradePlanner.action.cancelEdit')}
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
              {l10n('upgradePlanner.action.saveManualBlueprint')}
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
              {l10n('upgradePlanner.action.saveManualUpgrade')}
            </Button>
          )}
          {linkedBuild && openBuild && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => openBuild(linkedBuild)}
            >
              {l10n('upgradePlanner.action.openPlannedBuild')}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => useApp.getState().setPage('Materials')}
          >
            {l10n('upgradePlanner.action.openMaterialsTrade')}
          </Button>
        </div>
        {!supported && <p className="subtle">{l10n('upgradePlanner.text.noCompatibleVerified')}</p>}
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
  const { t: l10n } = useTranslation(['engineering', 'common']);
  const termLocale = useGameTermLocale();
  const copy = useEngineeringCopy();
  return (
    <section className="engineering-material-budget" aria-label={title}>
      <h3>{title}</h3>
      <div className="engineering-material-list">
        {rows.map((r) => (
          <article key={r.name}>
            <div>
              <strong>{gameLabel(termLocale, 'material', r.name, r.name)}</strong>
              <small>
                {r.grade
                  ? l10n('materialBudget.text.grade', { grade: r.grade })
                  : l10n('materialBudget.text.personalEquipmentMaterial')}
              </small>
              {r.tradeCopy.map((trade, i) => (
                <small className="cyan" key={r.trades[i]}>
                  {l10n('materialBudget.message.possibleTrade', { trade: copy.text(trade) })}
                </small>
              ))}
            </div>
            <dl>
              <div>
                <dt>{l10n('materialBudget.text.required')}</dt>
                <dd>{r.required}</dd>
              </div>
              <div>
                <dt>{l10n('materialBudget.text.recorded')}</dt>
                <dd>{r.owned ?? l10n('common:status.unknown')}</dd>
              </div>
              <div>
                <dt>{l10n('materialBudget.text.missing')}</dt>
                <dd className={r.missing ? 'orange' : ''}>
                  {r.missing ?? l10n('common:status.unknown')}
                </dd>
              </div>
            </dl>
          </article>
        ))}
      </div>
      {!rows.length && (
        <p className="subtle">{l10n('materialBudget.text.noMaterialRequirements')}</p>
      )}
      <p className="subtle">{l10n('materialBudget.text.unknownStockRemains')}</p>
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
  const { t: l10n } = useTranslation('engineering');
  const [buildId, setBuildId] = useState('');
  const build = builds.find((b) => b.id === buildId && b.commanderId === c?.id);
  const engineers = build ? buildEngineerPlan(c, build) : [];
  return (
    <Panel
      title={l10n('goalList.title.personalEngineeringGoals')}
      icon={Target}
      className="engineering-goals"
    >
      <p className="subtle">{l10n('goalList.text.savedPerCommander')}</p>
      <div className="engineering-toolbar">
        <label>
          {l10n('goalList.text.planSavedShip')}
          <select value={buildId} onChange={(e) => setBuildId(e.target.value)}>
            <option value="">{l10n('goalList.option.selectLocalBuild')}</option>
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
          {l10n('goalList.action.saveBuildEngineering')}
        </Button>
      </div>
      {build && !engineers.length && <p className="subtle">{l10n('goalList.text.buildHasNo')}</p>}
      {!planner.value.goals.length && <p>{l10n('goalList.text.noSavedGoals')}</p>}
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
  const { t: l10n } = useTranslation('engineering');
  const copy = useEngineeringCopy();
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
    <article
      className="engineering-goal"
      aria-label={l10n('goalCard.accessible.engineeringGoal', { name: goal.name })}
    >
      <div className="engineering-goal-heading">
        <h3>{goal.name}</h3>
        <span
          className={`engineering-status ${goal.state === 'complete' ? 'unlocked' : 'invited'}`}
        >
          {goal.state === 'complete'
            ? l10n('goalCard.text.locallyComplete')
            : l10n(goalStates[goal.state])}
        </span>
      </div>
      <p>{goal.desired}</p>
      {moduleProgress && <p className="cyan">{copy.text(moduleProgress.copy)}</p>}
      <ul>
        {order.map((r) => (
          <li key={r.name}>
            <strong>{r.name}</strong> <Status c={c} name={r.name} />
            <small>
              {requirements(c, r.name, planner.value.checks)
                .filter((row) => row.met !== true && row.id !== 'outgoing-referral')
                .map((row) => copy.text(row.copy.text))
                .join(' · ') || l10n('goalCard.text.accessRequirementsEstablished')}
            </small>
          </li>
        ))}
      </ul>
      <p className="engineering-next">
        {l10n('goalCard.message.next', {
          c: copy.text(goalNextActionCopy(c, goal, planner.value.checks, build)),
        })}
      </p>
      {goal.assignment || goal.personalRecipe != null || goal.buildId ? (
        <details>
          <summary>
            {l10n('goalCard.message.remainingMaterialBudget', { length: rows.length })}
          </summary>
          {goal.buildId && !build && (
            <p className="orange">{l10n('goalCard.text.linkedBuildUnavailable')}</p>
          )}
          <MaterialBudget title={l10n('goalCard.title.goalMaterials')} rows={rows} />
        </details>
      ) : null}
      <details>
        <summary>{l10n('goalCard.text.editGoalName')}</summary>
        <form
          className="engineering-manual"
          onSubmit={(e) => {
            e.preventDefault();
            update({ name: title.trim() || goal.name, notes });
          }}
        >
          <label>
            {l10n('goalCard.text.goalName')}
            <input maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label>
            {l10n('goalCard.text.planningNotes')}
            <textarea maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <Button type="submit" size="sm" disabled={planner.saving}>
            {l10n('goalCard.action.saveNameNotes')}
          </Button>
        </form>
      </details>
      <div className="engineering-actions">
        <Button size="sm" variant="outline" onClick={() => edit(goal)}>
          {goal.assignment || goal.personalRecipe != null
            ? l10n('goalCard.action.editUpgradePlan')
            : l10n('goalCard.action.selectGoalEngineers')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={planner.saving}
          onClick={() => update({ state: goal.state === 'paused' ? 'active' : 'paused' })}
        >
          {goal.state === 'paused' ? l10n('goalCard.action.resume') : l10n('goalCard.action.pause')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={planner.saving}
          onClick={() => update({ state: goal.state === 'complete' ? 'active' : 'complete' })}
        >
          {goal.state === 'complete'
            ? l10n('goalCard.action.reopen')
            : l10n('goalCard.action.markLocallyComplete')}
        </Button>
        {build && openBuild && (
          <Button size="sm" variant="outline" onClick={() => openBuild(build)}>
            {l10n('goalCard.action.openPlannedBuild')}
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
          {l10n('goalCard.action.removeGoal')}
        </Button>
      </div>
    </article>
  );
}
