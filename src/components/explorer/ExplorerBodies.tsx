import { useState } from 'react';
import { Footprints, Search } from 'lucide-react';
import type { ExplorerIndex } from '../../lib/explorer';
import {
  biologicalSignals,
  bodyEstimate,
  bodyOrganics,
  known,
  predictOrganics,
  text,
} from '../../lib/explorer';
import type { JournalRecord } from '../../lib/types';
import { StudioModal } from '../studio/StudioModal';
import { ExplorerPanel, Fact, Note, Status, CopyText, BodyArt } from './ExplorerShared';
import { PriorDiscovery } from './PriorDiscovery';
export function BodyDetails({
  body,
  index,
  onClose,
  onBiology,
}: {
  body: JournalRecord;
  index: ExplorerIndex;
  onClose: () => void;
  onBiology: (b: JournalRecord) => void;
}) {
  const [tab, setTab] = useState('Overview');
  return (
    <StudioModal
      title={`Body Details · ${body.body || `Body ${body.BodyID}`}`}
      onClose={onClose}
      wide
      actions={
        <>
          <button onClick={() => onBiology(body)}>
            <Footprints size={16} />
            Open Exobiology
          </button>
          <CopyText value={body.body || ''} label="Copy body" />
          <button onClick={onClose}>Close</button>
        </>
      }
    >
      <div className="explorer-operations ex-body-modal">
        <div className="ex-body-hero">
          <BodyArt body={body} />
          <div>
            <h2>{body.body || `Body ${body.BodyID}`}</h2>
            <p>{body.PlanetClass || body.StarType || 'Unknown body class'}</p>
            <Status kind={body.Landable ? 'good' : 'info'}>
              {body.Landable ? 'Landable' : 'Landability unknown / unavailable'}
            </Status>
          </div>
        </div>
        <nav className="ex-tabs" aria-label="Body detail views">
          {['Overview', 'Composition', 'Signals', 'Exploration'].map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </nav>
        {tab === 'Overview' && (
          <div className="ex-facts-grid">
            {Object.entries({
              System: body.system,
              'Body ID': known(body.BodyID),
              'Distance from arrival': known(body.DistanceFromArrivalLS, ' Ls'),
              Radius: known(body.Radius == null ? undefined : body.Radius / 1000, ' km'),
              'Earth masses': known(body.MassEM),
              Gravity: known(
                body.SurfaceGravity == null ? undefined : body.SurfaceGravity / 9.80665,
                ' G',
              ),
              'Surface temperature': known(body.SurfaceTemperature, ' K'),
              Atmosphere: body.Atmosphere || body.AtmosphereType,
              Pressure: known(
                body.SurfacePressure == null ? undefined : body.SurfacePressure / 101325,
                ' atm',
              ),
              Volcanism: body.Volcanism,
              Terraforming: body.TerraformState === '' ? 'Not terraformable' : body.TerraformState,
              'First footfall': 'Unknown',
            }).map(([label, value]) => (
              <Fact key={label} label={label} value={value} />
            ))}
          </div>
        )}
        {tab === 'Composition' && (
          <>
            <h3>Solid composition</h3>
            {Object.entries(body.Composition ?? {}).map(([label, value]) => (
              <Fact
                key={label}
                label={label}
                value={known(typeof value === 'number' ? value * 100 : undefined, '%')}
              />
            ))}
            <h3>Atmospheric composition</h3>
            {(body.AtmosphereComposition ?? []).map((r: JournalRecord) => (
              <Fact key={r.Name} label={r.Name} value={known(r.Percent, '%')} />
            ))}
            {!body.Composition && !body.AtmosphereComposition && (
              <Note>No composition recorded. A detailed in-game scan may add it.</Note>
            )}
          </>
        )}
        {tab === 'Signals' && (
          <>
            <Fact label="Biological signals" value={known(biologicalSignals(body))} />
            <Fact label="Geological signals" value={known(biologicalSignals(body, 'geological'))} />
            {predictOrganics(body, bodyOrganics(index, body), index).map((r) => (
              <article className="ex-organic" key={r.id}>
                <strong>{r.species || r.genus}</strong>
                <Status kind={r.classification === 'CONFIRMED' ? 'good' : 'info'}>
                  {r.classification}
                </Status>
                <p>{r.evidence}</p>
              </article>
            ))}
          </>
        )}
        {tab === 'Exploration' && (
          <>
            <Fact label="Prior discovery" value={<PriorDiscovery body={body} label />} />
            <Fact label="Personally scanned" value={body.scanned_at || 'Not recorded'} />
            <Fact label="Personally mapped" value={body.mapped_at || 'Not recorded'} />
            <Fact label="Standard base estimate" value={known(bodyEstimate(body), ' Cr')} />
            <Note>
              Estimates exclude discovery bonuses and settlement-specific adjustments. Terraformable
              bodies assume full terraforming contribution. Unknown physical fields prevent an
              estimate.
            </Note>
          </>
        )}
        <Note>
          Journal confirmed · observed{' '}
          {body.body_evidence?.observed_at ||
            body.mapping_evidence?.observed_at ||
            body.signal_evidence?.observed_at ||
            'Unknown'}{' '}
          · retrieved {body.body_evidence?.retrieved_at || 'Unknown'}. Thematic artwork; actual
          terrain is unavailable.
        </Note>
      </div>
    </StudioModal>
  );
}
export function ExplorerBodies({
  bodies,
  onSelect,
  onBiology,
}: {
  bodies: JournalRecord[];
  onSelect: (b: JournalRecord) => void;
  onBiology: (b: JournalRecord) => void;
}) {
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState('All bodies'),
    [page, setPage] = useState(0);
  const filtered = bodies.filter(
    (b) =>
      (!query || text(b.body).toLowerCase().includes(query.toLowerCase())) &&
      (filter === 'All bodies' ||
        (filter === 'Stars' && b.StarType) ||
        (filter === 'Planets' && b.PlanetClass) ||
        (filter === 'Moons' && b.Parents?.some((p: JournalRecord) => p.Planet != null)) ||
        (filter === 'Landable' && b.Landable) ||
        (filter === 'Atmospheres' && b.AtmosphereType && b.AtmosphereType !== 'None') ||
        (filter === 'Rings' && b.Rings?.length) ||
        (filter === 'Biological signals' && (biologicalSignals(b) ?? 0) > 0) ||
        (filter === 'Geological signals' && (biologicalSignals(b, 'geological') ?? 0) > 0) ||
        (filter === 'High value' && (bodyEstimate(b) ?? 0) >= 100000)),
  );
  const p = Math.min(page, Math.max(0, Math.ceil(filtered.length / 20) - 1));
  return (
    <ExplorerPanel
      title={`System Bodies (${bodies.length})`}
      actions={<span className="ex-muted">Personal journal observations</span>}
    >
      <div className="ex-toolbar">
        <label>
          <Search size={14} />
          Search bodies
          <input
            aria-label="Search bodies"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <label>
          Body category
          <select
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setPage(0);
            }}
          >
            {[
              'All bodies',
              'Stars',
              'Planets',
              'Moons',
              'Landable',
              'Atmospheres',
              'Rings',
              'Biological signals',
              'Geological signals',
              'High value',
            ].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="ex-table-wrap">
        <table className="ex-body-table">
          <thead>
            <tr>
              {[
                'Body',
                'Type',
                'Arrival',
                'Scan state',
                'Bio',
                'Atmosphere / gravity',
                'Base est.',
                'Actions',
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.slice(p * 20, p * 20 + 20).map((b) => (
              <tr key={b.key}>
                <td>
                  <button className="ex-body-link" onClick={() => onSelect(b)}>
                    <BodyArt body={b} />
                    <span>{b.body || `Body ${b.BodyID}`}</span>
                    <PriorDiscovery body={b} />
                  </button>
                </td>
                <td>{b.PlanetClass || b.StarType || 'Unknown'}</td>
                <td>{known(b.DistanceFromArrivalLS, ' Ls')}</td>
                <td>
                  <Status kind={b.mapped_at ? 'good' : 'info'}>
                    {b.mapped_at ? 'Mapped' : b.scanned_at ? 'Scanned' : 'Signal only'}
                  </Status>
                </td>
                <td>{known(biologicalSignals(b))}</td>
                <td>
                  {b.Atmosphere || b.AtmosphereType || 'Unknown'}
                  <small>
                    {known(b.SurfaceGravity == null ? undefined : b.SurfaceGravity / 9.80665, ' G')}
                  </small>
                </td>
                <td>{known(bodyEstimate(b), ' Cr')}</td>
                <td>
                  <button onClick={() => onSelect(b)}>Details</button>
                  <button
                    title="Open Exobiology"
                    aria-label={`Open Exobiology for ${b.body}`}
                    onClick={() => onBiology(b)}
                  >
                    <Footprints size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!filtered.length && (
        <Note>
          No matching body observations. Scan in-game to add evidence; an unrecorded system is
          Unknown.
        </Note>
      )}
      <div className="ex-pagination">
        <span>{filtered.length} recorded bodies</span>
        <button disabled={p === 0} onClick={() => setPage(p - 1)}>
          Previous
        </button>
        <span>
          {p + 1} / {Math.max(1, Math.ceil(filtered.length / 20))}
        </span>
        <button disabled={(p + 1) * 20 >= filtered.length} onClick={() => setPage(p + 1)}>
          Next
        </button>
      </div>
    </ExplorerPanel>
  );
}
