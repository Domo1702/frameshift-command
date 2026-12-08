import { useTranslation } from 'react-i18next';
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
  const { t: l10n } = useTranslation(['commander', 'common']);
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
      <Panel
        title={l10n('savedBuildsView.title.savedBuildLibrary')}
        icon={Library}
        className="studio-library"
      >
        <p className="studio-caption">{l10n('savedBuildsView.text.savedPlansGrouped')}</p>
        <label>
          {l10n('common:actions.search')}
          <input
            aria-label={l10n('savedBuildsView.accessible.searchSavedBuilds')}
            placeholder={l10n('savedBuildsView.placeholder.searchSavedBuilds')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="studio-form-grid">
          <label>
            {l10n('savedBuildsView.text.hull')}
            <select
              aria-label={l10n('savedBuildsView.accessible.savedBuildHull')}
              value={hull}
              onChange={(e) => setHull(e.target.value)}
            >
              <option value="">{l10n('savedBuildsView.option.allShips')}</option>
              {[...new Set(builds.map((b) => b.ship))].map((key) => (
                <option key={key} value={key}>
                  {catalog.ships[key]?.properties.name ?? key}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l10n('savedBuildsView.text.sort')}
            <select
              aria-label={l10n('savedBuildsView.accessible.sortSavedBuilds')}
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="updated">{l10n('savedBuildsView.option.lastUpdated')}</option>
              <option value="name">{l10n('savedBuildsView.option.nameZ')}</option>
            </select>
          </label>
        </div>
        <p className="studio-caption">
          {l10n('savedBuildsView.message.savedBuilds', { length: visible.length })}
        </p>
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
                      aria-label={l10n('savedBuildsView.accessible.selectSavedBuild', {
                        name: b.name,
                      })}
                      onClick={() => setPrimary(b.id)}
                    >
                      <ShipArtwork symbol={b.ship} />
                      <span>
                        <strong>{b.name}</strong>
                        <small className="cyan">
                          {b.role || l10n('savedBuildsView.text.roleNotAssigned')}
                        </small>
                        <small>
                          {b.updatedAt
                            ? formatTime(b.updatedAt)
                            : l10n('savedBuildsView.text.updateTimeNot')}
                        </small>
                      </span>
                    </button>
                    <Button
                      size="icon"
                      variant="outline"
                      aria-label={l10n('savedBuildsView.accessible.duplicateSavedBuild', {
                        name: b.name,
                      })}
                      onClick={() => duplicate(b)}
                    >
                      <Copy size={14} />
                    </Button>
                  </div>
                ))}
            </details>
          ))}
        </div>
        {!visible.length && <p>{l10n('savedBuildsView.text.noSavedBuilds')}</p>}
        <Button variant="outline" onClick={importFile}>
          <Upload size={15} />
          {l10n('savedBuildsView.action.importFrameshiftJson')}
        </Button>
      </Panel>
      <div className="studio-comparison">
        <Panel
          title={l10n('savedBuildsView.title.buildComparison')}
          icon={GitCompareArrows}
          action={
            primary && (
              <div className="studio-toolbar-actions">
                <Button onClick={() => load(primary)}>
                  {l10n('savedBuildsView.action.loadBuild')}
                </Button>
                <Button variant="outline" onClick={() => duplicate(primary)}>
                  <Copy size={14} />
                  {l10n('savedBuildsView.action.duplicate')}
                </Button>
              </div>
            )
          }
        >
          <div className="studio-comparison-controls">
            <label>
              {l10n('savedBuildsView.text.compareAgainst')}
              <select
                aria-label={l10n('savedBuildsView.accessible.compareBuild')}
                value={compare?.id ?? ''}
                onChange={(e) => setCompare(e.target.value)}
              >
                <option value="">{l10n('savedBuildsView.option.chooseAnotherSaved')}</option>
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
                  {l10n('savedBuildsView.action.exportFrameshiftJson')}
                </Button>
                <Button variant="outline" onClick={() => exportBuild(primary, true)}>
                  {l10n('savedBuildsView.action.exportSlef')}
                </Button>
                <Button variant="outline" onClick={() => remove(primary)}>
                  <Trash2 size={14} />
                  {l10n('common:actions.delete')}
                </Button>
              </>
            )}
          </div>
          <div className="studio-build-comparison-cards">
            {[primary, compare].map((b, i) => (
              <article className="studio-frame studio-saved-card" key={i}>
                <h3>
                  {i
                    ? l10n('savedBuildsView.heading.compare')
                    : l10n('savedBuildsView.heading.primaryBuild')}
                </h3>
                {b ? (
                  <>
                    <ShipArtwork symbol={b.ship} />
                    <h3>{b.name}</h3>
                    <p className="cyan">
                      {catalog.ships[b.ship]?.properties.name} ·{' '}
                      {b.role || l10n('savedBuildsView.text.roleNotAssigned')}
                    </p>
                    <dl className="studio-detail-lines">
                      <div>
                        <dt>{l10n('savedBuildsView.text.updated')}</dt>
                        <dd>{formatTime(b.updatedAt)}</dd>
                      </div>
                      <div>
                        <dt>{l10n('savedBuildsView.text.catalog')}</dt>
                        <dd title={b.catalogVersion}>
                          {b.catalogVersion.length > 15
                            ? `${b.catalogVersion.slice(0, 12)}…`
                            : b.catalogVersion}
                        </dd>
                      </div>
                      <div>
                        <dt>{l10n('savedBuildsView.text.owner')}</dt>
                        <dd>
                          {b.commanderId === c?.id
                            ? c?.name || l10n('savedBuildsView.text.currentCommander')
                            : l10n('savedBuildsView.text.unassignedLocal')}
                        </dd>
                      </div>
                      {b.notes && (
                        <div>
                          <dt>{l10n('savedBuildsView.text.notes')}</dt>
                          <dd>{b.notes}</dd>
                        </div>
                      )}
                    </dl>
                    <Button variant="outline" onClick={() => load(b)}>
                      {l10n('savedBuildsView.action.loadComparison')}
                    </Button>
                  </>
                ) : (
                  <p>
                    {i
                      ? l10n('savedBuildsView.text.chooseSecondBuild')
                      : l10n('savedBuildsView.text.saveDraftImport')}
                  </p>
                )}
              </article>
            ))}
          </div>
        </Panel>
        {primary && left && (
          <Panel
            title={l10n('savedBuildsView.title.keyStatisticsComparison')}
            icon={GitCompareArrows}
          >
            <p className="studio-caption">{l10n('savedBuildsView.text.differencesShowRight')}</p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{l10n('savedBuildsView.text.metric')}</th>
                    <th>{primary.name}</th>
                    <th>{compare?.name || l10n('savedBuildsView.text.emptyComparison')}</th>
                    <th>{l10n('savedBuildsView.text.difference')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      ['range', 'buildStats.singleJumpEstimate', 'LY'],
                      ['cargo', 'commanderBanner.text.cargoCapacity', 't'],
                      ['power', 'buildStats.powerDraw', 'MW'],
                      ['mass', 'buildStats.dryMass', 't'],
                      ['shield', 'buildStats.shieldEstimate', 'MJ'],
                      ['hull', 'buildStats.hullIntegrityModel', ''],
                      ['cost', 'buildStats.baseBuildCost', 'Cr'],
                    ] as const
                  ).map(([key, label, unit]) => (
                    <tr key={key}>
                      <td>{l10n(label)}</td>
                      <td>
                        {left[key] == null
                          ? l10n('savedBuildsView.text.notModelledIncomplete')
                          : `${formatNumber(left[key])} ${unit}`}
                      </td>
                      <td>
                        {right?.[key] == null
                          ? l10n('savedBuildsView.text.unknownNotModelled')
                          : `${formatNumber(right[key])} ${unit}`}
                      </td>
                      <td>
                        {left[key] != null && right?.[key] != null
                          ? `${right[key] - left[key] > 0 ? '+' : ''}${formatNumber(right[key] - left[key])} ${unit}`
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
          <Panel title={l10n('savedBuildsView.title.engineeringMaterialsMissing')} icon={Wrench}>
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
