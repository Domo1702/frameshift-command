import { useMemo } from 'react';
import { ArrowRight, Leaf, RefreshCw, Settings2, Target } from 'lucide-react';
import type { Commander, JournalRecord } from '../../lib/types';
import type { ExplorerIndex } from '../../lib/explorer';
import { known, systemId } from '../../lib/explorer';
import {
  biologyBodies,
  recommendedBiology,
  type BiologyBody,
  type BiologyStatus,
} from '../../lib/exobiology-intelligence';
import { intelligencePreferences } from '../../lib/exobiology-prefs';
import type { useExobiologyCommunity } from '../../lib/use-exobiology-community';
import type { ExplorerSession } from '../../lib/explorer-workspace';
import { ExplorerPanel, Fact, Note, Status, BodyArt, CopyText } from './ExplorerShared';

const tone = (status: BiologyStatus) =>
  status === 'Predicted'
    ? 'predicted'
    : status === 'Known from Community'
      ? 'community'
      : status.includes('Confirmed')
        ? 'good'
        : 'info';
const shortBody = (row: BiologyBody, system: string) =>
  String(row.body.body || `Body ${row.body.BodyID}`)
    .replace(system, '')
    .trim();
const valueLabel = (row: BiologyBody) =>
  row.estimate == null
    ? 'Unknown value'
    : `${row.hasAlternatives ? 'Up to ' : ''}${known(row.estimate)} Cr`;

export function ExobiologyIntelligence({
  c,
  bodies,
  index,
  session,
  update,
  onDetails,
  onBiology,
  onSettings,
  community,
}: {
  c?: Commander;
  bodies: JournalRecord[];
  index: ExplorerIndex;
  session: ExplorerSession;
  update: (patch: Partial<ExplorerSession>) => void;
  onDetails: (b: JournalRecord) => void;
  onBiology: (b: JournalRecord) => void;
  onSettings: () => void;
  community: ReturnType<typeof useExobiologyCommunity>;
}) {
  const prefs = intelligencePreferences(session.intelligence),
    system = String(c?.system?.StarSystem ?? '');
  const id = systemId(c);
  const rows = useMemo(
    () => biologyBodies(bodies, index, community.data, id, prefs.predictions),
    [bodies, index, community.data, id, prefs.predictions],
  );
  const filter = session.intelligenceFilter ?? 'All',
    sort = session.intelligenceSort ?? 'value';
  const matches = (row: BiologyBody, kind: typeof filter) =>
    kind === 'All' ||
    (kind === 'Known' && row.species.some((s) => s.status === 'Known from Community')) ||
    (kind === 'Predicted' && row.species.some((s) => s.status === 'Predicted')) ||
    (kind === 'Confirmed' &&
      ((row.signals ?? 0) > 0 ||
        row.species.some((s) => ['Species Confirmed', 'Signals Confirmed'].includes(s.status))));
  const visible = rows
    .filter((r) => matches(r, filter))
    .sort((a, b) =>
      sort === 'body'
        ? String(a.body.body).localeCompare(String(b.body.body), undefined, { numeric: true })
        : sort === 'signals'
          ? (b.signals ?? b.reportedSignals ?? -1) - (a.signals ?? a.reportedSignals ?? -1)
          : sort === 'confidence'
            ? b.confidence - a.confidence || (b.estimate ?? -1) - (a.estimate ?? -1)
            : (b.estimate ?? -1) - (a.estimate ?? -1) || b.confidence - a.confidence,
    );
  const recommended = recommendedBiology(rows);
  const selected =
    rows.find((r) => r.key === session.intelligenceBody) ?? recommended ?? visible[0] ?? rows[0];
  const target = session.intelligenceTarget;
  if (!prefs.enabled)
    return (
      <ExplorerPanel title="Exobiology Intelligence">
        <Note>
          Intelligence is disabled for this Commander. Route management, body scans and sampling
          remain available.
        </Note>
        <button onClick={onSettings}>
          <Settings2 size={15} />
          Exobiology settings
        </button>
      </ExplorerPanel>
    );
  return (
    <>
      <div className="ex-intelligence-layout">
        <ExplorerPanel
          title="Exobiology Intelligence"
          className="ex-intelligence-table-panel"
          actions={<Leaf size={19} />}
        >
          <p className="ex-muted">
            Known sightings, journal confirmations and environmental candidates in this system.
          </p>
          <div className="ex-intelligence-controls">
            <div role="group" aria-label="Exobiology evidence filters">
              {(['All', 'Known', 'Predicted', 'Confirmed'] as const).map((kind) => (
                <button
                  key={kind}
                  aria-pressed={filter === kind}
                  onClick={() => update({ intelligenceFilter: kind })}
                >
                  {kind} <span>{rows.filter((r) => matches(r, kind)).length}</span>
                </button>
              ))}
            </div>
            <label>
              Sort by
              <select
                aria-label="Sort exobiology intelligence"
                value={sort}
                onChange={(e) => update({ intelligenceSort: e.target.value as typeof sort })}
              >
                <option value="value">Estimated base value</option>
                <option value="body">Body name</option>
                <option value="signals">Biological signals</option>
                <option value="confidence">Evidence strength</option>
              </select>
            </label>
          </div>
          <details className="ex-data-sources">
            <summary>Data Sources · Journal / Canonn / Environmental rules</summary>
            <p>
              Journal signals confirm biology, not a species. Canonn sightings are community
              reports, not your discoveries. Environmental candidates use documented DSN conditions;
              confidence labels describe evidence, not a probability.
            </p>
            <p>
              {community.message ||
                (community.loading
                  ? 'Loading Canonn community reports…'
                  : community.data
                    ? `Canonn · ${community.data.classification} · retrieved ${community.data.retrieved_at}`
                    : 'No community reports loaded.')}
            </p>
            {community.data?.warning && <p>{community.data.warning}</p>}
            {community.error && (
              <p role="status">{community.error} Local journal data remains available.</p>
            )}
            <div className="ex-actions">
              <button
                disabled={!community.allowed || community.loading}
                onClick={() => void community.refresh()}
              >
                <RefreshCw size={14} />
                Refresh community data
              </button>
              <button onClick={onSettings}>
                <Settings2 size={14} />
                Exobiology settings
              </button>
            </div>
          </details>
          <div className="ex-intelligence-source-status" role="status">
            {community.loading
              ? 'Loading community data…'
              : community.error
                ? 'Community data unavailable · local evidence retained'
                : community.data
                  ? `Canonn ${community.data.classification === 'CACHED' ? 'cached reports' : 'reports loaded'}`
                  : 'Journal + environmental rules · Community data not loaded'}
          </div>
          <div
            className="ex-intelligence-scroll"
            tabIndex={0}
            aria-label="Exobiology intelligence results"
          >
            <table className="ex-intelligence-table">
              <thead>
                <tr>
                  {[
                    'Body',
                    'Atmosphere',
                    'Gravity',
                    'Temperature',
                    'Bio Signals',
                    'Likely Species',
                    'Status',
                    'Est. Base Value',
                  ].map((name) => (
                    <th key={name}>{name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr
                    key={row.key}
                    aria-selected={selected?.key === row.key}
                    className={selected?.key === row.key ? 'selected' : ''}
                    onClick={() => update({ intelligenceBody: row.key })}
                  >
                    <td data-label="Body">
                      <button
                        className="ex-body-select"
                        aria-label={`Analyse ${row.body.body}`}
                        onClick={() => update({ intelligenceBody: row.key })}
                      >
                        <BodyArt body={row.body} />
                        <strong>{shortBody(row, system)}</strong>
                      </button>
                    </td>
                    <td data-label="Atmosphere">
                      {row.body.Atmosphere || row.body.AtmosphereType || 'Unknown'}
                    </td>
                    <td data-label="Gravity">
                      {known(
                        typeof row.body.SurfaceGravity === 'number'
                          ? row.body.SurfaceGravity / 9.80665
                          : undefined,
                        ' G',
                      )}
                    </td>
                    <td data-label="Temperature">{known(row.body.SurfaceTemperature, ' K')}</td>
                    <td data-label="Bio Signals">
                      <strong className={(row.signals ?? 0) > 0 ? 'ex-signal-count' : ''}>
                        {known(row.signals ?? row.reportedSignals)}
                      </strong>
                      <small>
                        {row.signals != null
                          ? 'Journal'
                          : row.reportedSignals != null
                            ? 'Reported'
                            : 'Not surveyed'}
                      </small>
                    </td>
                    <td data-label="Likely Species">
                      {row.species.slice(0, 2).map((s) => (
                        <div key={s.id}>{s.name}</div>
                      ))}
                      {row.species.length > 2 && (
                        <small>+{row.species.length - 2} more · select to inspect</small>
                      )}
                      {!row.species.length && <span>Species unknown</span>}
                    </td>
                    <td data-label="Status">
                      <Status kind={tone(row.status)}>{row.status}</Status>
                      {row.species.some((s) => s.status !== row.status) && (
                        <small>Mixed evidence</small>
                      )}
                    </td>
                    <td data-label="Est. Base Value">
                      {valueLabel(row)}
                      <small>
                        {row.completed
                          ? 'Includes analysed samples'
                          : row.estimate == null
                            ? 'Species not valued'
                            : 'Candidate estimate'}
                      </small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!visible.length && (
              <Note>
                {rows.length
                  ? 'No bodies match this evidence filter.'
                  : 'No landable body observations yet. FSS scans, DSS signals and organic samples populate this view automatically.'}
              </Note>
            )}
          </div>
        </ExplorerPanel>
        <ExplorerPanel title="Body Analysis" className="ex-intelligence-analysis">
          {selected ? (
            <>
              <div className="ex-analysis-identity">
                <h3>{selected.body.body}</h3>
                <p>{selected.body.PlanetClass || 'Unknown body type'}</p>
                <div className="ex-analysis-art">
                  <BodyArt body={selected.body} />
                  <small>Thematic artwork</small>
                </div>
                <Status>First footfall · Unverified</Status>
              </div>
              <div className="ex-analysis-facts">
                <Fact
                  label="Atmosphere"
                  value={selected.body.Atmosphere || selected.body.AtmosphereType}
                />
                <Fact
                  label="Gravity"
                  value={known(
                    typeof selected.body.SurfaceGravity === 'number'
                      ? selected.body.SurfaceGravity / 9.80665
                      : undefined,
                    ' G',
                  )}
                />
                <Fact label="Temperature" value={known(selected.body.SurfaceTemperature, ' K')} />
                <Fact
                  label="Pressure"
                  value={known(
                    typeof selected.body.SurfacePressure === 'number'
                      ? selected.body.SurfacePressure / 101325
                      : undefined,
                    ' atm',
                  )}
                />
                <Fact
                  label="Volcanism"
                  value={selected.body.Volcanism === '' ? 'None recorded' : selected.body.Volcanism}
                />
                <Fact label="Biological signals · Journal" value={known(selected.signals)} />
                <Fact
                  label="Arrival distance"
                  value={known(selected.body.DistanceFromArrivalLS, ' Ls')}
                />
                <Fact
                  label="Survey"
                  value={
                    selected.body.mapped_at
                      ? 'DSS mapped'
                      : selected.body.scanned_at
                        ? 'Scanned'
                        : 'Community / partial'
                  }
                />
                {!!selected.body.community_fields?.length && (
                  <small>
                    Community physical fields: {selected.body.community_fields.join(', ')}. Journal
                    fields take priority.
                  </small>
                )}
              </div>
              <div className="ex-analysis-species">
                <h3>Species & supporting evidence</h3>
                {selected.species.map((s) => (
                  <details key={s.id} className="ex-species-evidence">
                    <summary>
                      <strong>{s.name}</strong>
                      <Status kind={tone(s.status)}>{s.status}</Status>
                    </summary>
                    <p>
                      {s.confidence} · {s.complete ? 'Analysis complete' : 'Not fully analysed'}
                    </p>
                    <ul>
                      {s.evidence.map((e) => (
                        <li key={e}>{e}</li>
                      ))}
                    </ul>
                    <p>
                      {s.source.startsWith('https:') ? (
                        <a href={s.source} target="_blank" rel="noreferrer">
                          Published occurrence conditions
                        </a>
                      ) : (
                        s.source
                      )}
                    </p>
                    <p>
                      {known(s.value, ' Cr base')} · {s.model || 'Species reference'}
                    </p>
                  </details>
                ))}
                {!selected.species.length && (
                  <Note>
                    Confirmed signals do not identify an organism. Map and sample this body to
                    resolve its species.
                  </Note>
                )}
              </div>
              <div className="ex-analysis-values">
                <Fact label="Candidate base estimate" value={valueLabel(selected)} />
                <Fact label="Analysed base estimate" value={known(selected.completed, ' Cr')} />
                <Fact label="Remaining candidate base" value={known(selected.remaining, ' Cr')} />
                <Fact
                  label="Potential first-logged bonus"
                  value={
                    selected.bonus == null
                      ? 'Unknown'
                      : `+${known(selected.bonus)} Cr · conditional`
                  }
                />
                <Note>
                  {selected.reason}{' '}
                  {selected.unknownValues ? 'Some organisms or values remain unknown. ' : ''}
                  Alternatives in one genus are not added together. Bonus is a +4× base scenario if
                  Vista Genomics awards first-logged status; first footfall and eligibility are
                  unverified. Confirmed earnings come only from journal sales.
                </Note>
                <div className="ex-actions">
                  <button onClick={() => onDetails(selected.body)}>Open Body Details</button>
                  <button
                    disabled={!selected.species.some((s) => s.status === 'Species Confirmed')}
                    onClick={() => onBiology(selected.body)}
                  >
                    Sampling & Tracker <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <Note>
              Select a body to see its recorded conditions, species evidence and value estimates.
            </Note>
          )}
        </ExplorerPanel>
      </div>
      <ExplorerPanel
        title="Recommended Next Stop"
        className="ex-intelligence-recommendation"
        actions={<Target size={20} />}
      >
        {recommended ? (
          <div className="ex-next-stop">
            <BodyArt body={recommended.body} />
            <div>
              <h3>{recommended.body.body}</h3>
              <Status kind={tone(recommended.status)}>{recommended.status}</Status>
              <p>{recommended.reason}</p>
              <small>
                {recommended.remaining == null
                  ? 'Value unknown'
                  : `${known(recommended.remaining)} Cr remaining candidate base`}
              </small>
            </div>
            <div>
              <Fact label="Location" value="In current system" />
              <Fact
                label="Arrival distance"
                value={known(recommended.body.DistanceFromArrivalLS, ' Ls')}
              />
              <Fact label="First footfall" value="Unverified" />
              {target?.address === id && <small>In-app target: {target.body}</small>}
            </div>
            <div className="ex-next-actions">
              <button
                className="ex-primary"
                onClick={() =>
                  update({
                    intelligenceTarget: {
                      system,
                      body: String(recommended.body.body),
                      bodyKey: recommended.key,
                      address: id,
                      setAt: new Date().toISOString(),
                    },
                    intelligenceBody: recommended.key,
                  })
                }
              >
                <Target size={16} />
                {target?.bodyKey === recommended.key
                  ? 'Selected In-App Target'
                  : 'Set as Next Target'}
              </button>
              <CopyText value={system} label="Copy system" />
              <CopyText value={String(recommended.body.body)} label="Copy body" />
              <button onClick={() => onDetails(recommended.body)}>View body information</button>
            </div>
          </div>
        ) : (
          <Note>
            No outstanding biological target is supported by the current observations. Continue
            surveying the system.
          </Note>
        )}
      </ExplorerPanel>
    </>
  );
}
