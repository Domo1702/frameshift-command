import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Search, Shield, ClipboardList, Route } from 'lucide-react';
import type { Commander, Mission } from '../lib/types';
import { MissionRoute } from './MissionRoute';
import { EngineerPlans } from './EngineerPlans';
import { EngineeringWorkbench } from './EngineeringWorkbench';
import { EngineerPortrait } from './EngineerPortrait';
import { EngineerDistance } from './EngineerDistance';
import { groupEngineers } from '../lib/engineer-distances';
import { EngineerRequirements } from './EngineerRequirements';
import { EngineerServices, EngineerPinnedBlueprint, useEngineeringCopy } from './EngineerServices';
import {
  engineerBlueprints,
  engineerServices,
  engineerServicesDate,
  engineerServicesSource,
} from '../lib/engineer-services';
import { useEngineerPins, engineerPinPreference } from '../lib/use-engineer-pins';
import type { Build } from '../lib/builder';
import { formatNumber, formatTime } from '../lib/utils';
import { journalSymbol, spelledOut } from '../lib/catalog';
import type { MissionStatus } from '../lib/generated/MissionStatus';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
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
  const { t: l10n } = useTranslation(['engineering', 'common']);
  const copy = useEngineeringCopy();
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
        eyebrow={l10n('engineersOverview.text.eyebrow')}
        title={l10n('engineersOverview.title.engineers')}
        detail={
          c?.system?.StarSystem
            ? l10n('engineersOverview.text.nearestFrom', { system: c.system.StarSystem })
            : l10n('engineersOverview.text.nearestUnknown')
        }
      />
      <Panel title={l10n('engineersOverview.title.commanderProgress')} icon={Shield}>
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder={l10n('engineersOverview.placeholder.searchEngineers')}
        />
        <p className="subtle engineer-pin-help">
          {l10n('engineersOverview.text.engineeringTypesShow')}{' '}
          <a href={engineerServicesSource} target="_blank" rel="noreferrer">
            {l10n('engineersOverview.text.inaraReference')}
          </a>{' '}
          · {engineerServicesDate}
          {l10n('engineersOverview.text.pinnedBlueprintsEntered')}
        </p>
        {records.error && (
          <p className="error-line" role="alert">
            {records.error}
            {!records.ready && (
              <Button size="sm" onClick={records.reload}>
                {l10n('engineersOverview.action.retryLoadingPins')}
              </Button>
            )}
          </p>
        )}
        {records.saving && (
          <p className="subtle" role="status">
            {l10n('engineersOverview.text.savingBlueprint')}
          </p>
        )}

        {rows.length ? (
          <div className="engineer-distance-groups">
            {groupEngineers(c, rows, (e) => e.Engineer).map((group) => (
              <section
                className="engineer-distance-group"
                key={group.label}
                aria-label={l10n('engineersOverview.accessible.progress', {
                  label: l10n(`engineerDistance.band.${group.band}`),
                })}
              >
                <h3 className="engineer-group-heading">
                  {l10n(`engineerDistance.band.${group.band}`)}
                </h3>
                <div className="engineer-grid">
                  {group.rows.map(({ item: e, distance, system }) => {
                    const blueprints = engineerBlueprints(e.Engineer);
                    return (
                      <article
                        className="engineer-card"
                        key={e.EngineerID}
                        aria-label={l10n('engineersOverview.accessible.progressFor', {
                          Engineer: String(e.Engineer),
                        })}
                      >
                        <div className="engineer-card-top">
                          <EngineerPortrait name={e.Engineer} />
                          <div>
                            <h3>{e.Engineer}</h3>
                            <EngineerDistance distance={distance} system={system} />
                            <span className={e.Progress === 'Unlocked' ? 'cyan' : 'orange'}>
                              {e.Progress && copy.progress(e.Progress)}
                            </span>
                          </div>
                        </div>
                        <EngineerServices name={e.Engineer} />
                        <EngineerPinnedBlueprint name={e.Engineer} records={records} />
                        {e.Progress === 'Invited' && <EngineerRequirements name={e.Engineer} />}
                        <div className="data-lines">
                          <div>
                            <span>{l10n('engineersOverview.text.accessGrade')}</span>
                            <strong>{e.Rank ?? l10n('common:status.unknown')}</strong>
                          </div>
                          <div>
                            <span>{l10n('engineersOverview.text.progress')}</span>
                            <strong>
                              {e.RankProgress != null
                                ? `${e.RankProgress}%`
                                : l10n('common:status.unknown')}
                            </strong>
                          </div>
                        </div>
                        <details>
                          <summary>
                            {l10n('engineersOverview.message.catalogedBlueprints', {
                              length: blueprints.length,
                            })}
                          </summary>
                          <ul className="simple-list">
                            {blueprints.map((b) => (
                              <li key={b.id}>
                                {copy.type(b.module)} — {copy.blueprint(b.blueprint, b.name)}{' '}
                                <strong>G{b.grade}</strong>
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
            text={l10n('engineersOverview.text.noMatch')}
            detail={l10n('engineersOverview.text.noMatchDetail')}
          />
        )}
      </Panel>
      <EngineerPlans c={c} records={records} />
      <Panel title={l10n('engineersOverview.title.progressionChecklist')} icon={Shield}>
        <p className="muted">{l10n('engineersOverview.text.chooseModuleBlueprint')}</p>
      </Panel>
    </>
  );
}
export function Missions({ c, demo, enabled }: { c?: Commander; demo: boolean; enabled: boolean }) {
  const { t: l10n } = useTranslation(['engineering', 'common']);
  const termLocale = useGameTermLocale();
  const [query, setQuery] = useState(''),
    [showHistory, setShowHistory] = useState(false),
    [group, setGroup] = useState('Destination');
  const missions = Object.values(c?.missions ?? {}).filter(
    (m) =>
      (showHistory || m.status === 'Active') &&
      JSON.stringify(m).toLowerCase().includes(query.toLowerCase()),
  );
  const groups = new Map<string, Mission[]>();
  for (const m of missions) {
    const key =
      group === 'Destination'
        ? (m.DestinationSystem ?? l10n('missions.groupBy.unknownDestination'))
        : missionName(m) || l10n('missions.text.mission');
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  return (
    <div className="missions-page">
      <header className="missions-hero">
        <ClipboardList size={32} aria-hidden="true" />
        <div>
          <h1>{l10n('missions.heading.missions')}</h1>
          <p>{l10n('missions.text.acceptedMissionsProgress')}</p>
        </div>
      </header>
      {demo && <p className="missions-replay">{l10n('missions.text.simulatedReplayMission')}</p>}
      <Panel
        title={l10n('missions.title.missionLog')}
        icon={ClipboardList}
        action={
          <span className="missions-count">
            {l10n('missions.message.shown', {
              length: missions.length,
              value2: ' ',
              length3: Object.values(c?.missions ?? {}).filter((m) => m.status === 'Active').length,
            })}
          </span>
        }
      >
        <div className="filter-toolbar">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder={l10n('missions.placeholder.searchMissions')}
          />
          <Tabs
            values={['Destination', 'Type']}
            labels={{
              Destination: l10n('missions.text.destination'),
              Type: l10n('missions.groupBy.type'),
            }}
            value={group}
            onChange={setGroup}
          />
          <label className="check">
            <input
              type="checkbox"
              checked={showHistory}
              onChange={(e) => setShowHistory(e.target.checked)}
            />{' '}
            {l10n('missions.text.includeHistory')}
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
                    <th>{l10n('missions.text.mission')}</th>
                    <th>{l10n('missions.text.faction')}</th>
                    <th>{l10n('missions.text.destination')}</th>
                    <th>{l10n('missions.text.reward')}</th>
                    <th>{l10n('missions.text.expiry')}</th>
                    <th>{l10n('missions.text.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m) => (
                    <tr key={m.MissionID}>
                      <td data-label={l10n('missions.text.mission')}>
                        <strong>{missionName(m) || l10n('missions.text.mission')}</strong>
                        <small>
                          {m.Commodity
                            ? `${m.Count ?? '?'} ${missionCommodity(termLocale, m.Commodity, m.Commodity_Localised)}`
                            : ''}
                        </small>
                        <details className="mission-evidence">
                          <summary>{l10n('missions.text.journalRecord')}</summary>
                          <Provenance evidence={m.evidence} demo={demo} />
                        </details>
                      </td>
                      <td data-label={l10n('missions.text.faction')}>
                        {m.Faction || l10n('common:status.unknown')}
                      </td>
                      <td data-label={l10n('missions.text.destination')}>
                        {m.DestinationSystem || l10n('common:status.unknown')}
                        <small>{m.DestinationStation}</small>
                      </td>
                      <td data-label={l10n('missions.text.reward')}>
                        {typeof m.Reward === 'number'
                          ? l10n('missions.text.cr', { value: formatNumber(m.Reward) })
                          : l10n('common:status.unknown')}
                      </td>
                      <td data-label={l10n('missions.text.expiry')}>{formatTime(m.Expiry)}</td>
                      <td data-label={l10n('missions.text.status')}>
                        <span className={`mission-status ${m.status === 'Active' ? 'active' : ''}`}>
                          {l10n(missionStatusLabels[m.status ?? 'Unknown'])}
                        </span>
                        {m.Expiry && Date.parse(m.Expiry) < Date.now() && m.status === 'Active' && (
                          <small className="orange">
                            {l10n('missions.text.pastExpiryAwaiting')}
                          </small>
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
        <Panel title={l10n('missions.title.missionTracker')} icon={ClipboardList}>
          <Empty
            text="No matching missions recorded"
            detail="Accept a mission in game and the journal watcher will add it immediately."
          />
        </Panel>
      )}
      <details className="mission-planner">
        <summary>
          <Route size={18} />
          {l10n('missions.text.destinationPlanner')}
          <span>{l10n('missions.text.orderAcceptedMission')}</span>
        </summary>
        <MissionRoute key={`${c?.id}:${demo}`} c={c} demo={demo} enabled={enabled} />
      </details>
      <p className="missions-footnote">{l10n('missions.text.missionBoardOffers')}</p>
    </div>
  );
}
const missionStatusLabels = {
  Active: 'missions.status.active',
  'Not in latest active snapshot': 'missions.status.notInSnapshot',
  Completed: 'missions.status.completed',
  Failed: 'missions.status.failed',
  Abandoned: 'missions.status.abandoned',
  Unknown: 'missions.status.unknown',
} as const satisfies Record<MissionStatus, string>;
/** A mission's name: the game's words, else its symbol (`Mission_Courier_Elections_name`) spelled out. */
function missionName(m: Mission) {
  if (m.LocalisedName?.trim()) return m.LocalisedName;
  const symbol = (m.Name ?? '')
    .trim()
    .replace(/^\$/, '')
    .replace(/;$/, '')
    .replace(/_name$/i, '')
    .replace(/^Mission_/i, '');
  return symbol ? spelledOut(symbol) : '';
}
/** A mission's goods: the game's words, else the commodity's name, else its symbol spelled out. */
function missionCommodity(
  locale: ReturnType<typeof useGameTermLocale>,
  symbol: string,
  localised?: string,
) {
  if (localised?.trim() && !/^\$|;$/.test(localised.trim())) return localised;
  const words = spelledOut(journalSymbol(symbol) || symbol);
  return gameLabel(locale, 'commodity', symbol, words.charAt(0).toUpperCase() + words.slice(1));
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
  labels = {},
  value,
  onChange,
}: {
  values: string[];
  /** The words each value is shown as, where the value itself is an id. */
  labels?: Readonly<Record<string, string>>;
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
          {labels[v] ?? v}
        </button>
      ))}
    </div>
  );
}
