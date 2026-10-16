import { useState } from 'react';
import { Library, Copy, Trash2, Download, Upload, GitCompareArrows, Wrench } from 'lucide-react';
import { catalog } from '../../lib/catalog';
import { evaluate, type Build } from '../../lib/builder';
import { defense } from '../../lib/defense';
import { formatNumber, formatTime } from '../../lib/utils';
import type { Commander } from '../../lib/types';
import { ShipArtwork } from './ShipArtwork';
import { MaterialRequirements } from './MaterialRequirements';
import { Panel } from '../ui/panel';
import { Button } from '../ui/button';

export function SavedBuildsView({
  builds,
  c,
  demo,
  load,
  duplicate,
  remove,
  exportBuild,
  importFile,
}: {
  builds: Build[];
  c?: Commander;
  demo: boolean;
  load: (b: Build) => void;
  duplicate: (b: Build) => void;
  remove: (b: Build) => void;
  exportBuild: (b: Build, slef: boolean) => void;
  importFile: () => void;
}) {
  const [search, setSearch] = useState(''),
    [hull, setHull] = useState(''),
    [sort, setSort] = useState('updated');
  const [primaryId, setPrimary] = useState(''),
    [compareId, setCompare] = useState('');
  const visible = builds
    .filter(
      (b) =>
        (!hull || b.ship === hull) &&
        `${b.name} ${b.role ?? ''} ${catalog.ships[b.ship]?.properties.name ?? b.ship}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .sort((a, b) =>
      sort === 'name'
        ? a.name.localeCompare(b.name)
        : (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''),
    );
  const primary = builds.find((b) => b.id === primaryId) ?? visible[0];
  const compare = builds.find((b) => b.id === compareId && b.id !== primary?.id);
  const ships = [...new Set(visible.map((b) => b.ship))];
  const metrics = (b: Build) => {
    const s = evaluate(b),
      d = defense(b);
    return {
      range: s.range,
      cargo: s.cargoCapacity,
      power: s.power,
      mass: s.mass,
      shield: d.shield,
      hull: d.hull,
      cost: s.cost,
    };
  };
  const left = primary ? metrics(primary) : undefined,
    right = compare ? metrics(compare) : undefined;
  return (
    <div className="studio-saved-grid">
      <Panel title="Saved Build Library" icon={Library} className="studio-library">
        <p className="studio-caption">Saved plans, grouped by hull · not fitted in-game ships</p>
        <label>
          Search
          <input
            aria-label="Search saved builds"
            placeholder="Search saved builds…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="studio-form-grid">
          <label>
            Hull
            <select
              aria-label="Saved build hull filter"
              value={hull}
              onChange={(e) => setHull(e.target.value)}
            >
              <option value="">All ships</option>
              {[...new Set(builds.map((b) => b.ship))].map((key) => (
                <option key={key} value={key}>
                  {catalog.ships[key]?.properties.name ?? key}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sort
            <select
              aria-label="Sort saved builds"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="updated">Last updated</option>
              <option value="name">Name (A–Z)</option>
            </select>
          </label>
        </div>
        <p className="studio-caption">{visible.length} saved builds</p>
        <div className="studio-library-scroll">
          {ships.map((key) => (
            <details key={key} open>
              <summary>
                {catalog.ships[key]?.properties.name ?? key} (
                {visible.filter((b) => b.ship === key).length})
              </summary>
              {visible
                .filter((b) => b.ship === key)
                .map((b) => (
                  <div
                    key={b.id}
                    className={`studio-library-row ${b.id === primary?.id ? 'selected' : ''}`}
                  >
                    <button
                      aria-label={`Select saved build ${b.name}`}
                      onClick={() => setPrimary(b.id)}
                    >
                      <ShipArtwork symbol={b.ship} />
                      <span>
                        <strong>{b.name}</strong>
                        <small className="cyan">{b.role || 'Role not assigned'}</small>
                        <small>
                          {b.updatedAt ? formatTime(b.updatedAt) : 'Update time not recorded'}
                        </small>
                      </span>
                    </button>
                    <Button
                      size="icon"
                      variant="outline"
                      aria-label={`Duplicate saved build ${b.name}`}
                      onClick={() => duplicate(b)}
                    >
                      <Copy size={14} />
                    </Button>
                  </div>
                ))}
            </details>
          ))}
        </div>
        {!visible.length && <p>No saved builds match this library.</p>}
        <Button variant="outline" onClick={importFile}>
          <Upload size={15} />
          Import FrameShift JSON / SLEF
        </Button>
      </Panel>
      <div className="studio-comparison">
        <Panel
          title="Build Comparison"
          icon={GitCompareArrows}
          action={
            primary && (
              <div className="studio-toolbar-actions">
                <Button onClick={() => load(primary)}>Load Build</Button>
                <Button variant="outline" onClick={() => duplicate(primary)}>
                  <Copy size={14} />
                  Duplicate
                </Button>
              </div>
            )
          }
        >
          <div className="studio-comparison-controls">
            <label>
              Compare against
              <select
                aria-label="Compare build"
                value={compare?.id ?? ''}
                onChange={(e) => setCompare(e.target.value)}
              >
                <option value="">Choose another saved build…</option>
                {builds
                  .filter((b) => b.id !== primary?.id)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
              </select>
            </label>
            {primary && (
              <>
                <Button variant="outline" onClick={() => exportBuild(primary, false)}>
                  <Download size={14} />
                  Export FrameShift JSON
                </Button>
                <Button variant="outline" onClick={() => exportBuild(primary, true)}>
                  Export SLEF
                </Button>
                <Button variant="outline" onClick={() => remove(primary)}>
                  <Trash2 size={14} />
                  Delete
                </Button>
              </>
            )}
          </div>
          <div className="studio-build-comparison-cards">
            {[primary, compare].map((b, i) => (
              <article className="studio-frame studio-saved-card" key={i}>
                <h3>{i ? 'Compare With' : 'Primary Build'}</h3>
                {b ? (
                  <>
                    <ShipArtwork symbol={b.ship} />
                    <h3>{b.name}</h3>
                    <p className="cyan">
                      {catalog.ships[b.ship]?.properties.name} · {b.role || 'Role not assigned'}
                    </p>
                    <dl className="studio-detail-lines">
                      <div>
                        <dt>Updated</dt>
                        <dd>{formatTime(b.updatedAt)}</dd>
                      </div>
                      <div>
                        <dt>Catalog</dt>
                        <dd title={b.catalogVersion}>
                          {b.catalogVersion.length > 15
                            ? `${b.catalogVersion.slice(0, 12)}…`
                            : b.catalogVersion}
                        </dd>
                      </div>
                      <div>
                        <dt>Owner</dt>
                        <dd>
                          {b.commanderId === c?.id
                            ? c?.name || 'Current Commander'
                            : 'Unassigned local'}
                        </dd>
                      </div>
                      {b.notes && (
                        <div>
                          <dt>Notes</dt>
                          <dd>{b.notes}</dd>
                        </div>
                      )}
                    </dl>
                    <Button variant="outline" onClick={() => load(b)}>
                      Load This Build
                    </Button>
                  </>
                ) : (
                  <p>
                    {i
                      ? 'Choose a second build for a side-by-side comparison.'
                      : 'Save a draft or import a supported file to start.'}
                  </p>
                )}
              </article>
            ))}
          </div>
        </Panel>
        {primary && left && (
          <Panel title="Key Statistics Comparison" icon={GitCompareArrows}>
            <p className="studio-caption">
              Differences show right minus left. Lower mass, cost and power are not automatically
              better across different roles. Estimates use the existing bounded models.
            </p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Metric</th>
                    <th>{primary.name}</th>
                    <th>{compare?.name || 'Choose second build'}</th>
                    <th>Difference</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      ['range', 'Single Jump Estimate', 'LY'],
                      ['cargo', 'Cargo Capacity', 't'],
                      ['power', 'Power Draw', 'MW'],
                      ['mass', 'Dry Mass', 't'],
                      ['shield', 'Shield Estimate', 'MJ'],
                      ['hull', 'Hull Integrity Model', ''],
                      ['cost', 'Base Build Cost', 'Cr'],
                    ] as const
                  ).map(([key, label, unit]) => (
                    <tr key={key}>
                      <td>{label}</td>
                      <td>
                        {left[key] == null
                          ? 'NOT MODELLED / incomplete'
                          : `${formatNumber(left[key])} ${unit}`}
                      </td>
                      <td>
                        {right?.[key] == null
                          ? 'Unknown / not modelled'
                          : `${formatNumber(right[key])} ${unit}`}
                      </td>
                      <td>
                        {left[key] != null && right?.[key] != null
                          ? `${right[key]! - left[key]! > 0 ? '+' : ''}${formatNumber(right[key]! - left[key]!)} ${unit}`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
        {primary && (
          <Panel title="Engineering Materials Missing" icon={Wrench}>
            <div className="studio-build-comparison-cards">
              {[primary, compare].map((b, i) =>
                b ? (
                  <section key={i}>
                    <h3>{b.name}</h3>
                    <MaterialRequirements
                      requirements={evaluate(b).requirements}
                      c={c}
                      demo={demo}
                    />
                  </section>
                ) : null,
              )}
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}
