import { useMemo, useState } from 'react';
import { ArrowRight, Check, ChevronRight, Copy, Leaf, Orbit, Route, Settings2 } from 'lucide-react';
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
  biologyRangeLabel,
  type BiologyBody,
  type BiologySpecies,
} from '../../lib/exobiology-intelligence';
import { intelligencePreferences } from '../../lib/exobiology-prefs';
import { routeSummary } from '../../lib/explorer-summary';
import { useExobiologyCommunity } from '../../lib/use-exobiology-community';
import type { ExplorerOverviewProps } from './ExplorerOverview';
import './explorer-simple.css';

function SystemCopy({ value }: { value: string }) {
  const [copied, setCopied] = useState(''),
    [error, setError] = useState(false);
  return (
    <span className="ex-summary-copy">
      <button
        aria-label={`Copy system ${value}`}
        title={copied === value ? 'Copied' : 'Copy system'}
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
          Copy failed
        </span>
      )}
      <span role="status" className="sr-only">
        {copied === value ? `Copied ${value}` : ''}
      </span>
    </span>
  );
}
const shortBody = (name: string, system: string) =>
  name.startsWith(`${system} `) ? name.slice(system.length + 1) : name;
const evidence = (s?: BiologySpecies) =>
  s?.status === 'Species Confirmed'
    ? 'Confirmed'
    : s?.status === 'Predicted'
      ? 'Predicted'
      : s?.status === 'Known from Community'
        ? 'Community'
        : s?.status === 'Signals Confirmed'
          ? 'Signals only'
          : 'Unknown';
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
  system,
  session,
  update,
  onRoute,
  onBody,
  onAllBodies,
  onBiologyBody,
  onSettings,
}: ExplorerOverviewProps) {
  const prefs = intelligencePreferences(session.intelligence);
  const community = useExobiologyCommunity(c, demo, prefs);
  const name = text(c?.system?.StarSystem) || 'Unknown system',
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
  const upcoming = useMemo(() => routeSummary(route, c, index), [route, c?.system, index]);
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
    <div className="ex-simple-overview" aria-label="Simple Explorer overview">
      <section className="ex-summary-panel ex-summary-system" aria-label="Current System summary">
        <header>
          <Orbit size={19} />
          <h2>Current System</h2>
          <div className="ex-summary-meta">
            <span>{bodies.length} recorded bodies</span>
            <span className={`ex-summary-badge ${system?.fss_complete ? 'green' : ''}`}>
              {system?.fss_complete ? 'FSS complete' : 'Survey incomplete'}
            </span>
          </div>
        </header>
        <div className="ex-summary-system-name">
          <span className="ex-summary-star">{primary?.StarType || '?'}</span>
          <h3>{name}</h3>
          {name !== 'Unknown system' && <SystemCopy value={name} />}
          <small>{targets.length} bodies with biological observations</small>
        </div>
        <div
          className="ex-summary-scroll"
          role="region"
          aria-label="Current system body list"
          tabIndex={0}
        >
          <table className="ex-summary-table ex-summary-bodies">
            <thead>
              <tr>
                {[
                  'Body',
                  'Type',
                  'Bio signals',
                  'Survey',
                  'Arrival · Ls',
                  'Carto · base Cr',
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
                      {shortBody(text(body.body) || `Body ${body.BodyID ?? i + 1}`, name)}
                    </span>
                  </td>
                  <td>
                    {body.PlanetClass ||
                      (body.StarType
                        ? `${body.StarType} star`
                        : beltCluster(body)
                          ? 'Asteroid belt cluster'
                          : 'Awaiting scan')}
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
                        <Check size={13} /> DSS mapped
                      </>
                    ) : body.scanned_at ? (
                      /navbeacon/i.test(text(body.scan_type)) ? (
                        'Nav beacon'
                      ) : (
                        'Scanned'
                      )
                    ) : (
                      'Not scanned'
                    )}
                  </td>
                  <td className="num">{known(body.DistanceFromArrivalLS)}</td>
                  <td className="num" title={bodyValueNote(body)}>
                    {bodyEstimate(body) != null
                      ? known(bodyEstimate(body))
                      : !body.scanned_at
                        ? 'Scan needed'
                        : /navbeacon/i.test(text(body.scan_type))
                          ? 'No scan credit'
                          : 'Unvalued'}
                  </td>
                  <td>
                    <button
                      className="ex-summary-open"
                      aria-label={`Open body details ${body.body}`}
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
              No body observations yet. Scan the system to populate this list.
            </p>
          )}
        </div>
        <footer>
          <span>
            {targets.length
              ? `Showing biological targets · ${targets.length} of ${bodies.length} bodies`
              : 'Showing all recorded bodies'}
          </span>
          <button onClick={onAllBodies}>
            <ArrowRight size={14} /> View all bodies
          </button>
        </footer>
      </section>
      <section className="ex-summary-panel ex-summary-route" aria-label="Route summary">
        <header>
          <Route size={19} />
          <h2>Route</h2>
          <div className="ex-summary-meta">
            <span>
              {route.length} systems · {upcoming.length} upcoming
            </span>
            <button onClick={onRoute}>
              Open route planner <ChevronRight size={14} />
            </button>
          </div>
        </header>
        <div
          className="ex-summary-scroll"
          role="region"
          aria-label="Upcoming route systems"
          tabIndex={0}
        >
          <table className="ex-summary-table ex-summary-route-table">
            <thead>
              <tr>
                {['Star', 'System', 'Next leg', 'Survey', 'Carto · base', ''].map((v, i) => (
                  <th key={i}>{v}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {upcoming.map(({ waypoint: w, position, next, leg, value, partial, scanned }) => (
                <tr key={`${w.system}:${position}`} className={next ? 'next' : ''}>
                  <td>
                    <span className="ex-summary-star">{w.starClass || '?'}</span>
                  </td>
                  <td>
                    <button
                      className="ex-summary-system-link"
                      onClick={() => {
                        update({ waypoint: position });
                        onRoute();
                      }}
                    >
                      {w.system}
                      {next && <small>NEXT</small>}
                    </button>
                  </td>
                  <td className="num">{known(leg, ' LY')}</td>
                  <td className="ex-summary-survey">
                    {scanned ? 'Recorded scan' : 'Awaiting scan'}
                  </td>
                  <td
                    className="num"
                    title={
                      partial && value != null
                        ? 'Known subtotal; some bodies have no supported estimate'
                        : 'Recorded base estimate'
                    }
                  >
                    {creditLabel(value)}
                    {partial && value != null && <small> · partial</small>}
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
                ? 'No upcoming waypoints. Open the route planner to review your route.'
                : 'No active route. Plot one in-game or import a route in the planner.'}
            </p>
          )}
        </div>
        <footer>
          <span>Unscanned systems stay unknown until journal data arrives.</span>
          <span>
            {session.mode === 'Imported CSV'
              ? 'Imported CSV route'
              : session.mode === 'Saved Destinations'
                ? 'Saved destinations'
                : 'In-game plotted route'}
          </span>
        </footer>
      </section>
      <section
        className="ex-summary-panel ex-summary-biology"
        aria-label="Exobiology Findings summary"
      >
        <header>
          <Leaf size={20} />
          <h2>Exobiology Findings</h2>
          <div className="ex-summary-meta">
            <span>Current system</span>
            <button
              onClick={() => onBiologyBody(findings[0]?.row.body ?? listedBodies[0])}
              disabled={!findings.length && !listedBodies.length}
            >
              Sampling <ChevronRight size={14} />
            </button>
            <button
              aria-label="Exobiology data settings"
              title="Exobiology data settings"
              onClick={onSettings}
            >
              <Settings2 size={14} />
            </button>
          </div>
        </header>
        <div
          className="ex-summary-scroll"
          role="region"
          aria-label="Exobiology finding list"
          tabIndex={0}
        >
          <table className="ex-summary-table ex-summary-exo">
            <thead>
              <tr>
                {[
                  'Body',
                  'Species / likely species',
                  'Evidence',
                  'Samples',
                  'Value · base',
                  '',
                ].map((v, i) => (
                  <th key={i}>{v}</th>
                ))}
              </tr>
            </thead>
            {prefs.enabled &&
              findings.map(({ row, species: candidates, possibilities }) => (
                <tbody key={row.key} aria-label={`Findings on ${row.body.body}`}>
                  {(candidates.length ? candidates : [undefined]).map((species, i) => {
                    const record =
                      species &&
                      bodyOrganics(index, row.body).find((r) => symbol(r.Species) === species.id);
                    const status = species
                      ? evidence(species)
                      : (row.signals ?? 0) > 0
                        ? 'Signals only'
                        : (row.reportedSignals ?? 0) > 0
                          ? 'Community'
                          : 'Unknown';
                    const range =
                      species?.status === 'Signals Confirmed'
                        ? genusValueRange(species.genus)
                        : undefined;
                    return (
                      <tr
                        key={`${row.key}:${species?.id ?? i}`}
                        onClick={() => sampling(row, species)}
                      >
                        {i === 0 && (
                          <td
                            className="ex-summary-body-name"
                            rowSpan={Math.max(1, candidates.length)}
                          >
                            <strong>
                              {shortBody(text(row.body.body) || `Body ${row.body.BodyID}`, name)}
                              <span
                                className="ex-summary-survey"
                                title={
                                  row.surveyStage === 'DSS'
                                    ? 'DSS genus/mapping recorded; species may still be predicted'
                                    : row.surveyStage === 'FSS'
                                      ? 'Biological signals recorded; DSS genera not yet recorded'
                                      : 'Evidence stage'
                                }
                              >
                                {row.surveyStage}
                              </span>
                            </strong>
                            <small>
                              {row.signals != null
                                ? `${row.signals} signal${row.signals === 1 ? '' : 's'}`
                                : row.reportedSignals != null
                                  ? `${row.reportedSignals} reported signal${row.reportedSignals === 1 ? '' : 's'}`
                                  : 'Count unknown'}
                            </small>
                            {possibilities > 0 && (
                              <small className="ex-summary-possibilities">
                                {possibilities}{' '}
                                {possibilities === 1 ? 'possibility' : 'possibilities'}
                              </small>
                            )}
                            <small
                              className="ex-summary-body-range"
                              aria-label={`Possible body base value ${row.body.body}`}
                              title="Supported body base range. Alternatives are not added together. An asterisk marks an incomplete subtotal or genus reference range; actual sale and discovery bonuses are not assumed."
                            >
                              Body base
                              <br />
                              {biologyRangeLabel(row.valueRange)}
                              {row.valueRange.incomplete && row.valueRange.max != null ? '*' : ''}
                            </small>
                          </td>
                        )}
                        <td>
                          <strong>{species?.name || 'Species not yet identified'}</strong>
                          <small>
                            {species?.status === 'Species Confirmed'
                              ? 'Journal species identification'
                              : species?.status === 'Predicted'
                                ? species.tentative
                                  ? 'Tentative · context unverified'
                                  : `${row.surveyStage === 'DSS' ? 'DSS genus' : 'FSS conditions'} · species unconfirmed`
                                : species?.status === 'Known from Community'
                                  ? 'Canonn report · not confirmed locally'
                                  : `${known(row.signals ?? row.reportedSignals)} biological signals recorded`}
                          </small>
                        </td>
                        <td>
                          <span
                            className={`ex-summary-badge ${status === 'Confirmed' ? 'green' : status === 'Predicted' ? 'amber' : status === 'Community' ? 'community' : ''}`}
                          >
                            {status}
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
                              ? 'Reference reward range across known species in this genus. Not a body-specific prediction or collected credits.'
                              : `${known(species?.value, ' Cr')} · Per-species base estimate; candidates are not collected credits`
                          }
                        >
                          {range ? (
                            <>
                              {range.min === range.max
                                ? creditLabel(range.min)
                                : `${known(range.min / 1000000)}–${known(range.max / 1000000)} M Cr`}
                              <small>Genus range</small>
                            </>
                          ) : species?.value != null ? (
                            creditLabel(species.value)
                          ) : !row.body.scanned_at && !row.community ? (
                            'Scan needed'
                          ) : (
                            'No estimate'
                          )}
                        </td>
                        <td>
                          <button
                            className="ex-summary-open"
                            aria-label={`Open sampling ${row.body.body}${species ? ` · ${species.name}` : ''}`}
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
                ? 'Exobiology intelligence is disabled for this Commander. Open Explorer settings to enable it.'
                : 'No biological findings yet. Biological signals, sightings and organic samples populate this list.'}
            </p>
          )}
        </div>
        <footer>
          <span>
            Alternatives are not extra signals. * Partial/reference range. Predictions are not
            collected credits.
          </span>
          <span>
            {community.loading
              ? 'Loading community reports…'
              : community.error
                ? 'Community unavailable · see data settings'
                : 'Base values'}
          </span>
        </footer>
      </section>
    </div>
  );
}
