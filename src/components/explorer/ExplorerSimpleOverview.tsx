import { useTranslation } from 'react-i18next';
import { gameLabel, useGameTermLocale } from '../../localization/terminology/presentation';
import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Leaf,
  Orbit,
  Route,
  RefreshCw,
  Settings2,
} from 'lucide-react';
import {
  biologicalSignals,
  bodyEstimate,
  bodyOrganics,
  bodyValueNote,
  beltCluster,
  genusValueRange,
  known,
  symbol,
  systemId,
  text,
} from '../../lib/explorer';
import {
  biologyBodies,
  biologyFindings,
  speciesInferred,
  biologyRangeLabel,
  type BiologyBody,
  type BiologySpecies,
} from '../../lib/exobiology-intelligence';
import { intelligencePreferences } from '../../lib/exobiology-prefs';
import { routeSummary, waypointBody, waypointDiscovery } from '../../lib/explorer-summary';
import { PriorDiscovery } from './PriorDiscovery';
import { RouteKnowledgeStatus } from './RouteKnowledgeStatus';
import { useExobiologyCommunity } from '../../lib/use-exobiology-community';
import type { ExplorerOverviewProps } from './ExplorerOverview';
import { useGameText } from '../../localization/use-game-text';
import { useExplorerText } from '../../lib/use-explorer-text';
import './explorer-simple.css';

function SystemCopy({ value }: { value: string }) {
  const { t: l10n } = useTranslation('exploration');
  const [copied, setCopied] = useState(''),
    [error, setError] = useState(false);
  return (
    <span className="ex-summary-copy">
      <button
        aria-label={l10n('systemCopy.accessible.copySystem', { value })}
        title={
          copied === value ? l10n('systemCopy.title.copied') : l10n('systemCopy.title.copySystem')
        }
        onClick={() => {
          setError(false);
          void navigator.clipboard
            .writeText(value)
            .then(() => setCopied(value))
            .catch(() => setError(true));
        }}
      >
        {copied === value ? <Check size={15} /> : <Copy size={15} />}
      </button>
      {error && (
        <span role="alert" className="ex-copy-error">
          {l10n('systemCopy.text.copyFailed')}
        </span>
      )}
      <span role="status" className="sr-only">
        {copied === value ? l10n('systemCopy.text.copied', { value }) : ''}
      </span>
    </span>
  );
}
const shortBody = (name: string, system: string) =>
  name.startsWith(`${system} `) ? name.slice(system.length + 1) : name;
type EvidenceStatus =
  | 'identified'
  | 'tentative'
  | 'speciesInferred'
  | 'predicted'
  | 'community'
  | 'signalsOnly'
  | 'unknown';
const evidence = (s?: BiologySpecies, alternatives: BiologySpecies[] = []): EvidenceStatus =>
  s?.status === 'Species Confirmed'
    ? 'identified'
    : s?.status === 'Predicted'
      ? s.tentative
        ? 'tentative'
        : speciesInferred(s, alternatives)
          ? 'speciesInferred'
          : 'predicted'
      : s?.status === 'Known from Community'
        ? 'community'
        : s?.status === 'Signals Confirmed'
          ? 'signalsOnly'
          : 'unknown';
const evidenceLabels = {
  identified: 'explorerSimpleOverview.status.identified',
  tentative: 'explorerSimpleOverview.status.tentative',
  speciesInferred: 'explorerSimpleOverview.status.speciesInferred',
  predicted: 'explorerSimpleOverview.status.predicted',
  community: 'explorerSimpleOverview.status.community',
  signalsOnly: 'explorerSimpleOverview.status.signalsOnly',
  unknown: 'explorerSimpleOverview.status.unknown',
} as const satisfies Record<EvidenceStatus, string>;
const evidenceClasses: Record<EvidenceStatus, string> = {
  identified: 'green',
  predicted: 'amber',
  tentative: 'tentative',
  community: 'community',
  speciesInferred: '',
  signalsOnly: '',
  unknown: '',
};
const stageLabels = {
  FSS: 'explorerSimpleOverview.stage.fss',
  DSS: 'explorerSimpleOverview.stage.dss',
  Identified: 'explorerSimpleOverview.stage.identified',
  Community: 'explorerSimpleOverview.stage.community',
  Unsurveyed: 'explorerSimpleOverview.stage.unsurveyed',
} as const satisfies Record<BiologyBody['surveyStage'], string>;
const creditLabel = (value?: number) =>
  value != null && value >= 1000000
    ? known(value / 1000000, ' M Cr')
    : known(value, value == null ? '' : ' Cr');

export function ExplorerSimpleOverview({
  c,
  demo,
  index,
  bodies,
  route,
  knowledge,
  system,
  session,
  update,
  onRoute,
  onBody,
  onAllBodies,
  onBiologyBody,
  onSettings,
}: ExplorerOverviewProps) {
  const { t: l10n } = useTranslation(['exploration', 'common']);
  const termLocale = useGameTermLocale();
  const { starClass } = useGameText();
  const { speciesEvidence } = useExplorerText();
  /** Why a species is listed, for its hover title. */
  const evidenceTitle = (species?: BiologySpecies) =>
    species?.evidence.map(speciesEvidence).join(' · ');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const bodyType = (body: BiologyBody['body']) =>
    body.PlanetClass
      ? gameLabel(termLocale, 'planetClass', body.PlanetClass, body.PlanetClass)
      : body.StarType
        ? l10n('explorerSimpleOverview.text.starType', { starClass: starClass(body.StarType) })
        : beltCluster(body)
          ? l10n('explorerSimpleOverview.text.beltCluster')
          : l10n('explorerSimpleOverview.text.awaitingScan');
  const prefs = intelligencePreferences(session.intelligence);
  const community = useExobiologyCommunity(c, demo, prefs);
  const systemName = text(c?.system?.StarSystem),
    name = systemName || l10n('explorerSimpleOverview.text.unknownSystem'),
    id = systemId(c);
  const biology = useMemo(
    () => biologyBodies(bodies, index, community.data, id, prefs.predictions),
    [bodies, index, community.data, id, prefs.predictions],
  );
  const targets = bodies.filter(
    (b) => (biologicalSignals(b) ?? 0) > 0 || bodyOrganics(index, b).length > 0,
  );
  const listedBodies = [...(targets.length ? targets : bodies)].sort(
    (a, b) => (a.DistanceFromArrivalLS ?? Infinity) - (b.DistanceFromArrivalLS ?? Infinity),
  );
  const upcoming = useMemo(() => routeSummary(route, c, index), [route, c, index]);
  const findings = useMemo(() => biologyFindings(biology), [biology]);
  const primary = bodies.find(
    (b) => b.StarType && (!b.Parents?.length || b.DistanceFromArrivalLS === 0),
  );
  const sampling = (row: BiologyBody, species?: BiologySpecies) => {
    const record =
      species && bodyOrganics(index, row.body).find((r) => symbol(r.Species) === species.id);
    onBiologyBody(row.body, record?.id);
  };
  return (
    <div
      className="ex-simple-overview"
      aria-label={l10n('explorerSimpleOverview.accessible.simpleExplorerOverview')}
    >
      <section
        className="ex-summary-panel ex-summary-system"
        aria-label={l10n('explorerSimpleOverview.accessible.currentSystemSummary')}
      >
        <header>
          <Orbit size={19} />
          <h2>{l10n('explorerSimpleOverview.heading.currentSystem')}</h2>
          <div className="ex-summary-meta">
            <span>
              {l10n('explorerSimpleOverview.text.biologicalBodies', { count: targets.length })}
            </span>
            <span className={`ex-summary-badge ${system?.fss_complete ? 'green' : ''}`}>
              {system?.fss_complete
                ? l10n('explorerSimpleOverview.text.fssComplete')
                : l10n('explorerSimpleOverview.text.surveyIncomplete')}
            </span>
          </div>
        </header>
        <div className="ex-summary-system-name">
          <span className="ex-summary-star">{starClass(primary?.StarType) || '?'}</span>
          <h3 title={name}>{name}</h3>
          {systemName && <SystemCopy value={systemName} />}
        </div>
        <div
          className="ex-summary-scroll"
          role="region"
          aria-label={l10n('explorerSimpleOverview.accessible.currentSystemBody')}
          tabIndex={0}
        >
          <table className="ex-summary-table ex-summary-bodies">
            <thead>
              <tr>
                {[
                  l10n('explorerSimpleOverview.column.body'),
                  l10n('explorerSimpleOverview.column.type'),
                  l10n('explorerSimpleOverview.column.bioSignals'),
                  l10n('explorerSimpleOverview.column.survey'),
                  l10n('explorerSimpleOverview.column.arrivalLs'),
                  l10n('explorerSimpleOverview.column.cartoBaseCr'),
                  '',
                ].map((v, i) => (
                  <th key={i}>{v}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {listedBodies.map((body, i) => (
                <tr
                  key={body.key}
                  className={
                    (session.intelligenceBody ?? listedBodies[0]?.key) === body.key
                      ? 'selected'
                      : ''
                  }
                  onClick={() => onBody(body)}
                >
                  <td>
                    <span className="ex-summary-body-name">
                      <Orbit size={16} />
                      <span className="ex-summary-body-label" title={text(body.body)}>
                        {shortBody(
                          text(body.body) ||
                            l10n('explorerSimpleOverview.text.bodyNumber', {
                              id: body.BodyID ?? i + 1,
                            }),
                          systemName,
                        )}
                      </span>
                      <PriorDiscovery body={body} />
                    </span>
                  </td>
                  <td
                    title={l10n('explorerSimpleOverview.title.arrivalCarto', {
                      value: bodyType(body),
                      value2: known(body.DistanceFromArrivalLS, ' Ls'),
                      value3: known(bodyEstimate(body), ' Cr'),
                      body: l10n(bodyValueNote(body)),
                    })}
                  >
                    {bodyType(body)}
                  </td>
                  <td>
                    <span className="ex-summary-signals">
                      <Leaf size={14} />
                      {known(biologicalSignals(body))}
                    </span>
                  </td>
                  <td className="ex-summary-survey">
                    {body.mapped_at ? (
                      <>
                        <Check size={13} />
                        {l10n('explorerSimpleOverview.text.dssMapped')}
                      </>
                    ) : body.scanned_at ? (
                      /navbeacon/i.test(text(body.scan_type)) ? (
                        l10n('explorerSimpleOverview.text.navBeacon')
                      ) : (
                        l10n('explorerSimpleOverview.text.scanned')
                      )
                    ) : (
                      l10n('explorerSimpleOverview.text.notScanned')
                    )}
                  </td>
                  <td className="num">{known(body.DistanceFromArrivalLS)}</td>
                  <td className="num" title={l10n(bodyValueNote(body))}>
                    {bodyEstimate(body) != null
                      ? known(bodyEstimate(body))
                      : !body.scanned_at
                        ? l10n('explorerSimpleOverview.text.scanNeeded')
                        : /navbeacon/i.test(text(body.scan_type))
                          ? l10n('explorerSimpleOverview.text.noScanCredit')
                          : l10n('explorerSimpleOverview.text.unvalued')}
                  </td>
                  <td>
                    <button
                      className="ex-summary-open"
                      aria-label={l10n('explorerSimpleOverview.accessible.openBodyDetails', {
                        body: body.body,
                      })}
                      onClick={(e) => {
                        e.stopPropagation();
                        onBody(body);
                      }}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!listedBodies.length && (
            <p className="ex-summary-empty">
              {l10n('explorerSimpleOverview.text.noBodyObservations')}
            </p>
          )}
        </div>
        <footer>
          <span>
            {targets.length
              ? l10n('explorerSimpleOverview.text.showingBiologicalTargets', {
                  length: targets.length,
                  length2: bodies.length,
                })
              : l10n('explorerSimpleOverview.text.showingAllRecorded')}
          </span>
          <button onClick={onAllBodies}>
            <ArrowRight size={14} />
            {l10n('explorerSimpleOverview.action.viewAllBodies')}
          </button>
        </footer>
      </section>
      <section
        className="ex-summary-panel ex-summary-route"
        aria-label={l10n('explorerSimpleOverview.accessible.routeSummary')}
      >
        <header>
          <Route size={19} />
          <h2>{l10n('explorerSimpleOverview.heading.route')}</h2>
          <div className="ex-summary-meta">
            <span>
              {l10n('explorerSimpleOverview.text.routeSystems', { count: route.length })} ·{' '}
              {l10n('explorerSimpleOverview.text.upcomingSystems', { count: upcoming.length })}
            </span>
            <button onClick={onRoute}>
              {l10n('explorerSimpleOverview.action.openRoutePlanner')}
              <ChevronRight size={14} />
            </button>
            <button
              aria-label={l10n('explorerSimpleOverview.accessible.retryEdsmRoute')}
              title={l10n('explorerSimpleOverview.title.retryEdsmRoute')}
              disabled={!knowledge.enabled || knowledge.busy}
              onClick={knowledge.refresh}
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </header>
        <div
          className="ex-summary-scroll"
          role="region"
          aria-label={l10n('explorerSimpleOverview.accessible.upcomingRouteSystems')}
          tabIndex={0}
        >
          <table className="ex-summary-table ex-summary-route-table">
            <thead>
              <tr>
                {[
                  '#',
                  l10n('explorerSimpleOverview.column.destination'),
                  l10n('explorerSimpleOverview.column.nextLeg'),
                  l10n('explorerSimpleOverview.column.survey'),
                  l10n('explorerSimpleOverview.column.discovery'),
                  l10n('explorerSimpleOverview.column.cartoBase'),
                  '',
                ].map((v, i) => (
                  <th
                    key={i}
                    title={
                      i === 4
                        ? l10n('explorerSimpleOverview.title.knownPreviouslyDiscovered')
                        : undefined
                    }
                  >
                    {v}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {upcoming.map(({ waypoint: w, position, next, leg, value, partial, scanned }) => (
                <tr key={`${w.system}:${position}`} className={next ? 'next' : ''}>
                  <td>
                    <span
                      className="ex-summary-step"
                      title={
                        w.starClass
                          ? l10n('explorerSimpleOverview.title.starClass', {
                              value: starClass(w.starClass),
                            })
                          : l10n('explorerSimpleOverview.title.starClassUnknown')
                      }
                    >
                      {position + 1}
                    </span>
                  </td>
                  <td>
                    <div
                      className={`ex-summary-destination ex-route-destination ex-route-${knowledge.get(w).state}`}
                      data-edsm={knowledge.get(w).state}
                    >
                      <button
                        className="ex-summary-system-link"
                        title={l10n(
                          partial
                            ? 'explorerSimpleOverview.title.baseCartographicsPartial'
                            : 'explorerSimpleOverview.title.baseCartographics',
                          { system: w.system, value: creditLabel(value) },
                        )}
                        onClick={() => {
                          update({ waypoint: position });
                          onRoute();
                        }}
                      >
                        <span>{w.body ? shortBody(w.body, w.system) : w.system}</span>
                        {next && <small>{l10n('explorerSimpleOverview.text.next')}</small>}
                      </button>
                      {w.body && (
                        <span className="ex-route-body" title={w.system}>
                          {w.system}
                        </span>
                      )}
                      <small className="ex-summary-own-scan">
                        <RouteKnowledgeStatus status={knowledge.get(w)} />
                        <span>
                          {scanned
                            ? l10n('explorerSimpleOverview.text.scansRecorded')
                            : l10n('explorerSimpleOverview.text.awaitingScan')}
                        </span>
                      </small>
                    </div>
                  </td>
                  <td className="num">{known(leg, ' LY')}</td>
                  <td className="ex-summary-survey">
                    {scanned
                      ? l10n('explorerSimpleOverview.text.scanned')
                      : l10n('explorerSimpleOverview.text.awaitingScan')}
                  </td>
                  <td className="ex-summary-discovery">
                    <PriorDiscovery
                      body={w.body ? waypointBody(w, index) : waypointDiscovery(w, index)}
                      context={w.body ? undefined : l10n('explorerSimpleOverview.text.arrivalStar')}
                      label="compact"
                    />
                    <small>
                      {w.body
                        ? l10n('explorerSimpleOverview.text.planet')
                        : l10n('explorerSimpleOverview.text.arrivalStar')}
                    </small>
                  </td>
                  <td
                    className="num"
                    title={
                      partial && value != null
                        ? l10n('explorerSimpleOverview.title.knownSubtotalSome')
                        : l10n('explorerSimpleOverview.title.recordedBaseEstimate')
                    }
                  >
                    {creditLabel(value)}
                    {partial && value != null && (
                      <small>{l10n('explorerSimpleOverview.text.partial')}</small>
                    )}
                  </td>
                  <td>
                    <SystemCopy value={w.system} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!upcoming.length && (
            <p className="ex-summary-empty">
              {route.length
                ? l10n('explorerSimpleOverview.text.noUpcomingWaypoints')
                : l10n('explorerSimpleOverview.text.noActiveRoute')}
            </p>
          )}
        </div>
        <footer>
          <span title={l10n('explorerSimpleOverview.title.greyNamesKnown')}>
            {l10n('explorerSimpleOverview.text.greyEdsmKnown')}
          </span>
          <span>
            {session.mode === 'Imported CSV'
              ? l10n('explorerSimpleOverview.text.importedCsvRoute')
              : session.mode === 'Saved Destinations'
                ? l10n('explorerSimpleOverview.text.savedDestinations')
                : l10n('explorerSimpleOverview.text.gamePlottedRoute')}
          </span>
        </footer>
      </section>
      <section
        className="ex-summary-panel ex-summary-biology"
        aria-label={l10n('explorerSimpleOverview.accessible.exobiologyFindingsSummary')}
      >
        <header>
          <Leaf size={20} />
          <h2>{l10n('explorerSimpleOverview.heading.exobiologyFindings')}</h2>
          <div className="ex-summary-meta">
            <span>{l10n('explorerSimpleOverview.text.currentSystem')}</span>
            <button
              onClick={() => onBiologyBody(findings[0]?.row.body ?? listedBodies[0])}
              disabled={!findings.length && !listedBodies.length}
            >
              {l10n('explorerSimpleOverview.action.sampling')}
              <ChevronRight size={14} />
            </button>
            <button
              aria-label={l10n('explorerSimpleOverview.accessible.exobiologyDataSettings')}
              title={l10n('explorerSimpleOverview.title.exobiologyDataSettings')}
              onClick={onSettings}
            >
              <Settings2 size={14} />
            </button>
          </div>
        </header>
        <div
          className="ex-summary-scroll"
          role="region"
          aria-label={l10n('explorerSimpleOverview.accessible.exobiologyFindingList')}
          tabIndex={0}
        >
          <table className="ex-summary-table ex-summary-exo">
            <thead>
              <tr>
                {[
                  l10n('explorerSimpleOverview.column.species'),
                  l10n('explorerSimpleOverview.column.evidence'),
                  l10n('explorerSimpleOverview.column.samples'),
                  l10n('explorerSimpleOverview.column.baseValue'),
                  '',
                ].map((v, i) => (
                  <th key={i}>{v}</th>
                ))}
              </tr>
            </thead>
            {prefs.enabled &&
              findings.map(({ row, species: candidates, possibilities }) => (
                <tbody
                  key={row.key}
                  aria-label={l10n('explorerSimpleOverview.accessible.findings', {
                    body: row.body.body,
                  })}
                >
                  <tr className="ex-summary-group-row">
                    <th colSpan={5} scope="rowgroup">
                      <button
                        className="ex-summary-group-toggle"
                        aria-label={l10n(
                          collapsed[row.key]
                            ? 'explorerSimpleOverview.accessible.expandFindings'
                            : 'explorerSimpleOverview.accessible.collapseFindings',
                          { body: row.body.body },
                        )}
                        aria-expanded={!collapsed[row.key]}
                        onClick={() =>
                          setCollapsed((previous) => ({
                            ...previous,
                            [row.key]: !previous[row.key],
                          }))
                        }
                      >
                        {collapsed[row.key] ? (
                          <ChevronRight size={16} />
                        ) : (
                          <ChevronDown size={16} />
                        )}
                        <strong className="ex-summary-group-name">
                          {shortBody(
                            text(row.body.body) ||
                              l10n('explorerSimpleOverview.text.bodyNumber', {
                                id: row.body.BodyID,
                              }),
                            systemName,
                          )}
                        </strong>
                        <PriorDiscovery body={row.body} />
                        <span className="ex-summary-group-type">{bodyType(row.body)}</span>
                        <span className="ex-summary-group-signals">
                          {row.signals != null
                            ? l10n('explorerSimpleOverview.text.signalCount', {
                                count: row.signals,
                              })
                            : row.reportedSignals != null
                              ? l10n('explorerSimpleOverview.text.reportedSignalCount', {
                                  count: row.reportedSignals,
                                })
                              : l10n('explorerSimpleOverview.text.countUnknown')}
                          {possibilities > 0 && (
                            <span className="ex-summary-possibilities">
                              {' '}
                              ·{' '}
                              {row.species.filter((s) => speciesInferred(s, row.species)).length ===
                              possibilities
                                ? l10n('explorerSimpleOverview.text.speciesInferredCount', {
                                    count: possibilities,
                                  })
                                : l10n('explorerSimpleOverview.text.possibilityCount', {
                                    count: possibilities,
                                  })}
                            </span>
                          )}
                        </span>
                        <span className="ex-summary-stage">
                          {l10n(stageLabels[row.surveyStage])}
                        </span>
                        <span
                          className="ex-summary-body-range"
                          aria-label={l10n('explorerSimpleOverview.accessible.possibleBodyBase', {
                            body: row.body.body,
                          })}
                          title={l10n('explorerSimpleOverview.title.supportedBodyBase')}
                        >
                          <span>{l10n('explorerSimpleOverview.text.bodyBase')}</span>
                          {biologyRangeLabel(row.valueRange)}
                          {row.valueRange.incomplete && row.valueRange.max != null ? '*' : ''}
                        </span>
                      </button>
                    </th>
                  </tr>
                  {!collapsed[row.key] &&
                    (candidates.length ? candidates : [undefined]).map((species, i) => {
                      const record =
                        species &&
                        bodyOrganics(index, row.body).find((r) => symbol(r.Species) === species.id);
                      const status: EvidenceStatus = species
                        ? evidence(species, row.species)
                        : (row.signals ?? 0) > 0
                          ? 'signalsOnly'
                          : (row.reportedSignals ?? 0) > 0
                            ? 'community'
                            : 'unknown';
                      const range =
                        species?.status === 'Signals Confirmed'
                          ? genusValueRange(species.genus)
                          : undefined;
                      return (
                        <tr
                          className="ex-summary-species-row"
                          key={`${row.key}:${species?.id ?? i}`}
                          onClick={() => sampling(row, species)}
                        >
                          <td>
                            <strong title={evidenceTitle(species)}>
                              {species?.name || l10n('explorerSimpleOverview.text.speciesNotYet')}
                            </strong>
                            <span className="sr-only">
                              {species?.status === 'Species Confirmed'
                                ? l10n('explorerSimpleOverview.text.journalSpeciesIdentification')
                                : species?.status === 'Predicted'
                                  ? species.tentative
                                    ? l10n('explorerSimpleOverview.text.tentativeContextUnverified')
                                    : l10n('explorerSimpleOverview.text.speciesUnconfirmed', {
                                        value:
                                          row.surveyStage === 'DSS'
                                            ? l10n('explorerSimpleOverview.text.dssGenus')
                                            : l10n('explorerSimpleOverview.text.fssConditions'),
                                      })
                                  : species?.status === 'Known from Community'
                                    ? l10n('explorerSimpleOverview.text.canonnReportNot')
                                    : l10n(
                                        'explorerSimpleOverview.text.biologicalSignalsRecorded',
                                        { value: known(row.signals ?? row.reportedSignals) },
                                      )}
                            </span>
                          </td>
                          <td>
                            <span
                              title={evidenceTitle(species)}
                              className={`ex-summary-badge ${evidenceClasses[status]}`}
                            >
                              {l10n(evidenceLabels[status])}
                            </span>
                          </td>
                          <td className="ex-summary-samples">
                            {species?.complete
                              ? '3 / 3'
                              : record?.progress != null
                                ? `${record.progress} / 3`
                                : '—'}
                          </td>
                          <td
                            className={`num ${species?.value != null ? 'green-text' : ''}`}
                            title={
                              range
                                ? l10n('explorerSimpleOverview.title.referenceRewardRange')
                                : l10n('explorerSimpleOverview.title.perSpeciesBase', {
                                    value: known(species?.value, ' Cr'),
                                  })
                            }
                          >
                            {range ? (
                              <>
                                {range.min === range.max
                                  ? creditLabel(range.min)
                                  : l10n('explorerSimpleOverview.text.mCr', {
                                      value: known(range.min / 1000000),
                                      value2: known(range.max / 1000000),
                                    })}
                                <small>{l10n('explorerSimpleOverview.text.genusRange')}</small>
                              </>
                            ) : species?.value != null ? (
                              creditLabel(species.value)
                            ) : !row.body.scanned_at && !row.community ? (
                              l10n('explorerSimpleOverview.text.scanNeeded')
                            ) : (
                              l10n('explorerSimpleOverview.text.noEstimate')
                            )}
                          </td>
                          <td>
                            <button
                              className="ex-summary-open"
                              aria-label={l10n('explorerSimpleOverview.accessible.openSampling', {
                                body: row.body.body,
                                value: species ? ` · ${species.name}` : '',
                              })}
                              onClick={(e) => {
                                e.stopPropagation();
                                sampling(row, species);
                              }}
                            >
                              <ChevronRight size={16} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              ))}
          </table>
          {(!prefs.enabled || !findings.length) && (
            <p className="ex-summary-empty">
              {!prefs.enabled
                ? l10n('explorerSimpleOverview.text.exobiologyIntelligenceDisabled')
                : l10n('explorerSimpleOverview.text.noBiologicalFindings')}
            </p>
          )}
        </div>
        <footer>
          <span>{l10n('explorerSimpleOverview.text.incompleteEstimatePossibilities')}</span>
          <span>
            {community.loading
              ? l10n('explorerSimpleOverview.text.loadingCommunityReports')
              : community.error
                ? l10n('explorerSimpleOverview.text.communityUnavailableSee')
                : l10n('explorerSimpleOverview.text.baseValues')}
          </span>
        </footer>
      </section>
    </div>
  );
}
