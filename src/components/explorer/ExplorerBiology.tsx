import { useState } from 'react';
import { Footprints, Leaf, Maximize2 } from 'lucide-react';
import type { Commander } from '../../lib/types';
import {
  biologicalSignals,
  bodyOrganics,
  known,
  organicName,
  organicValue,
  predictOrganics,
  text,
  type ExplorerIndex,
  type IndexedBody,
} from '../../lib/explorer';
import { surfaceWindow, trackExobiology } from '../../lib/surface-client';
import { desktop } from '../../lib/bridge';
import { ExplorerPanel, Fact, Note, Status, BodyArt, MiniProgress } from './ExplorerShared';
import { SamplingCompass } from './ExobiologyTracker';
import { StudioModal } from '../studio/StudioModal';
import { biologyBodies, biologyRangeLabel } from '../../lib/exobiology-intelligence';
export function ExplorerBiology({
  body,
  bodies,
  index,
  c,
  demo,
  activeId,
  connected,
  species,
  onSpecies,
  onBody,
  onDetails,
  onError,
}: {
  body?: IndexedBody;
  bodies: IndexedBody[];
  index: ExplorerIndex;
  c?: Commander;
  demo: boolean;
  activeId?: string | null;
  connected: boolean;
  species?: string;
  onSpecies: (id: string) => void;
  onBody: (b: IndexedBody) => void;
  onDetails: (b: IndexedBody) => void;
  onError: (e: string) => void;
}) {
  const [tracker, setTracker] = useState(false),
    [details, setDetails] = useState<string>();
  const rows = body ? bodyOrganics(index, body) : [];
  const selected = rows.find((r) => r.id === species) || rows.find((r) => !r.complete) || rows[0];
  const predictions = body ? predictOrganics(body, rows, index) : [];
  const biology = body
    ? biologyBodies(
        [body],
        index,
        undefined,
        String(body.explorer_system_key ?? body.system_address),
        true,
      )[0]
    : undefined;
  async function popout() {
    if (!c || !selected) return;
    try {
      await trackExobiology(c.id, demo, selected.id);
      await surfaceWindow('open', 'exobiology');
    } catch (e) {
      onError(String(e));
    }
  }
  return (
    <>
      <div className="ex-biology-grid">
        <div>
          <ExplorerPanel title="Current Body">
            <label>
              Selected body
              <select
                aria-label="Exobiology body"
                value={body?.key ?? ''}
                onChange={(e) => {
                  const b = bodies.find((b) => b.key === e.target.value);
                  if (b) onBody(b);
                }}
              >
                <option value="">Select a recorded body</option>
                {bodies.map((b) => (
                  <option key={b.key} value={b.key}>
                    {b.body || `Body ${b.BodyID}`}
                  </option>
                ))}
              </select>
            </label>
            <div className="ex-body-preview">
              <BodyArt body={body} />
              <div>
                <h3>{body?.body || 'No body selected'}</h3>
                <p>{body?.PlanetClass || 'Unknown class'}</p>
              </div>
            </div>
            <Fact label="Atmosphere" value={body?.Atmosphere || body?.AtmosphereType} />
            <Fact
              label="Gravity"
              value={known(
                body?.SurfaceGravity == null ? undefined : body.SurfaceGravity / 9.80665,
                ' G',
              )}
            />
            <Fact label="Surface temperature" value={known(body?.SurfaceTemperature, ' K')} />
            <Fact label="Biological signals" value={known(biologicalSignals(body))} />
            <Fact label="Survey evidence" value={biology?.surveyStage ?? 'Unsurveyed'} />
            <Fact
              label="Possible body base"
              value={
                biology
                  ? `${biologyRangeLabel(biology.valueRange)}${biology.valueRange.incomplete && biology.valueRange.max != null ? '*' : ''}`
                  : 'No estimate'
              }
            />
            <Note>
              Possibilities narrow after DSS and species identification. * Incomplete subtotal or
              genus reference range. Base values exclude discovery bonuses and are not collected
              credits.
            </Note>
            <button disabled={!body} onClick={() => body && onDetails(body)}>
              Open Body Details
            </button>
          </ExplorerPanel>
          <ExplorerPanel title="Tracked Species">
            <Leaf size={24} />
            <h3>{selected ? organicName(selected) : 'No journal-recorded species'}</h3>
            <Fact
              label="Sample progress"
              value={
                selected?.complete
                  ? '3 / 3 · Analysed'
                  : selected?.progress != null
                    ? `${selected.progress} / 3`
                    : 'Partial / unknown'
              }
            />
            <MiniProgress value={selected?.progress ?? 0} max={3} />
            <Fact
              label="Base estimate"
              value={known(selected ? organicValue(selected) : undefined, ' Cr')}
            />
            <Note>
              Genus signals alone do not identify a species. Only ScanOrganic can advance sampling.
            </Note>
          </ExplorerPanel>
        </div>
        <div>
          <ExplorerPanel
            title={tracker ? 'Surface Tracker & Sampling' : 'Exobiology Assistant'}
            actions={
              <button disabled={!selected} onClick={() => setTracker(!tracker)}>
                <Footprints size={15} />
                {tracker ? 'Show predictions' : 'Surface Tracker'}
              </button>
            }
          >
            {tracker ? (
              <SamplingCompass record={selected} c={c} activeId={activeId} connected={connected} />
            ) : (
              <>
                <div className="ex-landscape">
                  <BodyArt body={body} />
                  <span>Thematic illustration · surface map unavailable</span>
                </div>
                {predictions.map((p) => (
                  <article className="ex-organic" key={p.id}>
                    <Leaf size={21} />
                    <div>
                      <h3>{p.species || p.genus}</h3>
                      <p>{p.evidence}</p>
                      <small>
                        Model {p.model} · base {known(p.value, ' Cr')}
                      </small>
                    </div>
                    <div>
                      <Status kind={p.classification === 'CONFIRMED' ? 'good' : 'info'}>
                        {p.classification}
                      </Status>
                      <button onClick={() => setDetails(p.id)}>Evidence</button>
                      {p.record && (
                        <button
                          onClick={() => {
                            if (p.record) onSpecies(p.record.id);
                            setTracker(true);
                          }}
                        >
                          {p.record.complete ? 'Inspect sampling' : 'Track species'}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
                {!body && <Note>Select a body to inspect recorded biological evidence.</Note>}
              </>
            )}
            <div className="ex-actions">
              <button disabled={!selected} onClick={() => setTracker(true)}>
                <Footprints size={16} />
                Open Surface Tracker
              </button>
              <button
                disabled={!selected || !desktop}
                title={desktop ? 'Open compact native tracker' : 'Native Windows app required'}
                onClick={() => void popout()}
              >
                <Maximize2 size={16} />
                Pop-out tracker
              </button>
            </div>
          </ExplorerPanel>
        </div>
      </div>
      <ExplorerPanel title={`Biological Survey (${rows.length})`}>
        <div className="ex-table-wrap">
          <table>
            <thead>
              <tr>
                {['Species / variant', 'Samples', 'Status', 'Base est.', 'Evidence', 'Actions'].map(
                  (t) => (
                    <th key={t}>{t}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={r.id === selected?.id ? 'ex-selected' : ''}>
                  <td>{organicName(r)}</td>
                  <td>{r.progress != null ? `${r.progress} / 3` : 'Partial / unknown'}</td>
                  <td>
                    <Status kind={r.complete ? 'good' : 'orange'}>
                      {r.complete ? 'Analysed' : 'In progress'}
                    </Status>
                  </td>
                  <td>{known(organicValue(r), ' Cr')}</td>
                  <td>Journal · {text(r.last_recorded)}</td>
                  <td>
                    <button
                      onClick={() => {
                        onSpecies(r.id);
                        setTracker(true);
                      }}
                    >
                      Track
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <Note>
            No ScanOrganic observation for this body. Discover a species with the in-game sampler.
          </Note>
        )}
      </ExplorerPanel>
      {details && (
        <StudioModal title="Biological Evidence" onClose={() => setDetails(undefined)}>
          <div className="explorer-operations">
            {predictions
              .filter((p) => p.id === details)
              .map((p) => (
                <article key={p.id}>
                  <h2>{p.species || p.genus}</h2>
                  <Status>{p.classification}</Status>
                  <p>{p.evidence}</p>
                  <Note>
                    Model {p.model}. No probability, variant or first-discovery bonus is inferred.
                    Regional Codex completeness is unavailable without a licensed boundaries
                    dataset.
                  </Note>
                </article>
              ))}
          </div>
        </StudioModal>
      )}
    </>
  );
}
