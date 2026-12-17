import { useTranslation } from 'react-i18next';
import { gameLabel, useGameTermLocale } from '../../localization/terminology/presentation';
import { useState, type ReactNode } from 'react';
import { Footprints, Search } from 'lucide-react';
import type { ExplorerIndex } from '../../lib/explorer';
import {
  biologicalSignals,
  bodyEstimate,
  bodyOrganics,
  known,
  predictOrganics,
  text,
  type IndexedBody,
} from '../../lib/explorer';
import { StudioModal } from '../studio/StudioModal';
import { ExplorerPanel, Fact, Note, Status, CopyText, BodyArt } from './ExplorerShared';
import { PriorDiscovery } from './PriorDiscovery';
import { useGameText } from '../../localization/use-game-text';
import { useExplorerText } from '../../lib/use-explorer-text';
import { keysOf } from '../../lib/closed-sets';
import { formatTime } from '../../lib/utils';
import { english } from '../../localization/catalogues';

type BodyFact = keyof typeof english.exploration.explorationTerms.bodyFact;
const bodyTabs = ['overview', 'composition', 'signals', 'exploration'] as const;
const bodyFilters = [
  'allBodies',
  'stars',
  'planets',
  'moons',
  'landable',
  'atmospheres',
  'rings',
  'biologicalSignals',
  'geologicalSignals',
  'highValue',
] as const;
export function BodyDetails({
  body,
  index,
  onClose,
  onBiology,
}: {
  body: IndexedBody;
  index: ExplorerIndex;
  onClose: () => void;
  onBiology: (b: IndexedBody) => void;
}) {
  const { t: l10n } = useTranslation(['exploration', 'common']);
  const termLocale = useGameTermLocale();
  const { starClass } = useGameText();
  const text = useExplorerText();
  const [tab, setTab] = useState<(typeof bodyTabs)[number]>('overview');
  const notRecorded = l10n('explorationTerms.value.notRecorded');
  const overview = {
    system: body.system,
    distanceFromArrival: known(body.DistanceFromArrivalLS, ' Ls'),
    radius: known(body.Radius == null ? undefined : body.Radius / 1000, ' km'),
    earthMasses: known(body.MassEM),
    gravity: known(body.SurfaceGravity == null ? undefined : body.SurfaceGravity / 9.80665, ' G'),
    surfaceTemperature: known(body.SurfaceTemperature, ' K'),
    atmosphere:
      gameLabel(termLocale, 'atmosphere', body.AtmosphereType, body.Atmosphere) || undefined,
    pressure: known(
      body.SurfacePressure == null ? undefined : body.SurfacePressure / 101325,
      ' atm',
    ),
    volcanism: gameLabel(termLocale, 'volcanism', body.Volcanism) || undefined,
    terraforming:
      gameLabel(
        termLocale,
        'terraformState',
        body.TerraformState === '' ? 'NotTerraformable' : body.TerraformState,
      ) || undefined,
    firstFootfall: l10n('common:status.unknown'),
  } satisfies Record<BodyFact, ReactNode>;
  return (
    <StudioModal
      title={l10n('bodyDetails.title.bodyDetails', {
        value: body.body || l10n('bodyDetails.heading.body', { BodyID: body.BodyID }),
      })}
      onClose={onClose}
      wide
      actions={
        <>
          <button onClick={() => onBiology(body)}>
            <Footprints size={16} />
            {l10n('bodyDetails.action.openExobiology')}
          </button>
          <CopyText value={body.body || ''} label={l10n('bodyDetails.label.copyBody')} />
          <button onClick={onClose}>{l10n('common:actions.close')}</button>
        </>
      }
    >
      <div className="explorer-operations ex-body-modal">
        <div className="ex-body-hero">
          <BodyArt body={body} />
          <div>
            <h2>{body.body || l10n('bodyDetails.heading.body', { BodyID: body.BodyID })}</h2>
            <p>
              {gameLabel(termLocale, 'planetClass', body.PlanetClass) ||
                starClass(body.StarType) ||
                l10n('bodyDetails.text.unknownBodyClass')}
            </p>
            <Status kind={body.Landable ? 'good' : 'info'}>
              {body.Landable
                ? l10n('bodyDetails.text.landable')
                : l10n('bodyDetails.text.landabilityUnknownUnavailable')}
            </Status>
          </div>
        </div>
        <nav className="ex-tabs" aria-label={l10n('bodyDetails.accessible.bodyDetailViews')}>
          {bodyTabs.map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {l10n(`explorationTerms.bodyTab.${t}`)}
            </button>
          ))}
        </nav>
        {tab === 'overview' && (
          <div className="ex-facts-grid">
            {keysOf(overview).map((key) => (
              <Fact
                key={key}
                label={l10n(`explorationTerms.bodyFact.${key}`)}
                value={overview[key]}
              />
            ))}
          </div>
        )}
        {tab === 'composition' && (
          <>
            <h3>{l10n('bodyDetails.heading.solidComposition')}</h3>
            {Object.entries(body.Composition ?? {}).map(([label, value]) => (
              <Fact
                key={label}
                label={text.composition(label)}
                value={known(typeof value === 'number' ? value * 100 : undefined, '%')}
              />
            ))}
            <h3>{l10n('bodyDetails.heading.atmosphericComposition')}</h3>
            {(body.AtmosphereComposition ?? []).map((r) => (
              <Fact key={r.Name} label={text.gas(r.Name)} value={known(r.Percent, '%')} />
            ))}
            {!body.Composition && !body.AtmosphereComposition && (
              <Note>{l10n('bodyDetails.text.noCompositionRecorded')}</Note>
            )}
          </>
        )}
        {tab === 'signals' && (
          <>
            <Fact
              label={l10n('bodyDetails.label.biologicalSignals')}
              value={known(biologicalSignals(body))}
            />
            <Fact
              label={l10n('bodyDetails.label.geologicalSignals')}
              value={known(biologicalSignals(body, 'geological'))}
            />
            {predictOrganics(body, bodyOrganics(index, body), index).map((r) => (
              <article className="ex-organic" key={r.id}>
                <strong>
                  {text.named(r.species) ||
                    gameLabel(termLocale, 'genus', r.genus, text.named(r.genus) || undefined)}
                </strong>
                <Status kind={r.classification === 'CONFIRMED' ? 'good' : 'info'}>
                  {text.classification(r.classification)}
                </Status>
                <p>{text.evidence(r)}</p>
              </article>
            ))}
          </>
        )}
        {tab === 'exploration' && (
          <>
            <Fact
              label={l10n('bodyDetails.label.priorDiscovery')}
              value={<PriorDiscovery body={body} label />}
            />
            <Fact
              label={l10n('bodyDetails.label.personallyScanned')}
              value={body.scanned_at ? formatTime(body.scanned_at) : notRecorded}
            />
            <Fact
              label={l10n('bodyDetails.label.personallyMapped')}
              value={body.mapped_at ? formatTime(body.mapped_at) : notRecorded}
            />
            <Fact
              label={l10n('bodyDetails.label.standardBaseEstimate')}
              value={known(bodyEstimate(body), ' Cr')}
            />
            <Note>{l10n('bodyDetails.text.estimatesExcludeDiscovery')}</Note>
          </>
        )}
        <Note>
          {l10n('bodyDetails.text.journalConfirmedObserved')}{' '}
          {formatTime(
            body.body_evidence?.observed_at ||
              body.mapping_evidence?.observed_at ||
              body.signal_evidence?.observed_at,
          )}{' '}
          {l10n('bodyDetails.text.retrieved')}
          {formatTime(body.body_evidence?.retrieved_at)}
          {l10n('bodyDetails.text.thematicArtworkActual')}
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
  bodies: IndexedBody[];
  onSelect: (b: IndexedBody) => void;
  onBiology: (b: IndexedBody) => void;
}) {
  const { t: l10n } = useTranslation(['exploration', 'common']);
  const termLocale = useGameTermLocale();
  const { starClass } = useGameText();
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState<(typeof bodyFilters)[number]>('allBodies'),
    [page, setPage] = useState(0);
  const filtered = bodies.filter(
    (b) =>
      (!query || text(b.body).toLowerCase().includes(query.toLowerCase())) &&
      (filter === 'allBodies' ||
        (filter === 'stars' && b.StarType) ||
        (filter === 'planets' && b.PlanetClass) ||
        (filter === 'moons' && b.Parents?.some((p) => p.Planet != null)) ||
        (filter === 'landable' && b.Landable) ||
        (filter === 'atmospheres' && b.AtmosphereType && b.AtmosphereType !== 'None') ||
        (filter === 'rings' && b.Rings?.length) ||
        (filter === 'biologicalSignals' && (biologicalSignals(b) ?? 0) > 0) ||
        (filter === 'geologicalSignals' && (biologicalSignals(b, 'geological') ?? 0) > 0) ||
        (filter === 'highValue' && (bodyEstimate(b) ?? 0) >= 100000)),
  );
  const p = Math.min(page, Math.max(0, Math.ceil(filtered.length / 20) - 1));
  return (
    <ExplorerPanel
      title={l10n('explorerBodies.title.systemBodies', { length: bodies.length })}
      actions={
        <span className="ex-muted">{l10n('explorerBodies.text.personalJournalObservations')}</span>
      }
    >
      <div className="ex-toolbar">
        <label>
          <Search size={14} />
          {l10n('explorerBodies.text.searchBodies')}
          <input
            aria-label={l10n('explorerBodies.accessible.searchBodies')}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <label>
          {l10n('explorerBodies.text.bodyCategory')}
          <select
            value={filter}
            onChange={(e) => {
              const next = bodyFilters.find((f) => f === e.target.value);
              if (next) setFilter(next);
              setPage(0);
            }}
          >
            {bodyFilters.map((f) => (
              <option key={f} value={f}>
                {l10n(`explorationTerms.bodyFilter.${f}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="ex-table-wrap">
        <table className="ex-body-table">
          <thead>
            <tr>
              {(
                [
                  'body',
                  'type',
                  'arrival',
                  'scanState',
                  'bio',
                  'atmosphereGravity',
                  'baseEstimate',
                  'actions',
                ] as const
              ).map((column) => (
                <th key={column}>{l10n(`explorerBodies.column.${column}`)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.slice(p * 20, p * 20 + 20).map((b) => (
              <tr key={b.key}>
                <td>
                  <button className="ex-body-link" onClick={() => onSelect(b)}>
                    <BodyArt body={b} />
                    <span>{b.body || l10n('explorerBodies.text.body', { BodyID: b.BodyID })}</span>
                    <PriorDiscovery body={b} />
                  </button>
                </td>
                <td>
                  {gameLabel(termLocale, 'planetClass', b.PlanetClass) ||
                    starClass(b.StarType) ||
                    l10n('common:status.unknown')}
                </td>
                <td>{known(b.DistanceFromArrivalLS, ' Ls')}</td>
                <td>
                  <Status kind={b.mapped_at ? 'good' : 'info'}>
                    {b.mapped_at
                      ? l10n('explorerBodies.text.mapped')
                      : b.scanned_at
                        ? l10n('explorerBodies.text.scanned')
                        : l10n('explorerBodies.text.signalOnly')}
                  </Status>
                </td>
                <td>{known(biologicalSignals(b))}</td>
                <td>
                  {gameLabel(termLocale, 'atmosphere', b.AtmosphereType, b.Atmosphere) ||
                    l10n('common:status.unknown')}
                  <small>
                    {known(b.SurfaceGravity == null ? undefined : b.SurfaceGravity / 9.80665, ' G')}
                  </small>
                </td>
                <td>{known(bodyEstimate(b), ' Cr')}</td>
                <td>
                  <button onClick={() => onSelect(b)}>
                    {l10n('explorerBodies.action.details')}
                  </button>
                  <button
                    title={l10n('explorerBodies.title.openExobiology')}
                    aria-label={l10n('explorerBodies.accessible.openExobiologyFor', {
                      body: b.body,
                    })}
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
      {!filtered.length && <Note>{l10n('explorerBodies.text.noMatchingBody')}</Note>}
      <div className="ex-pagination">
        <span>{l10n('explorerBodies.message.recordedBodies', { length: filtered.length })}</span>
        <button disabled={p === 0} onClick={() => setPage(p - 1)}>
          {l10n('explorerBodies.action.previous')}
        </button>
        <span>
          {p + 1} / {Math.max(1, Math.ceil(filtered.length / 20))}
        </span>
        <button disabled={(p + 1) * 20 >= filtered.length} onClick={() => setPage(p + 1)}>
          {l10n('common:actions.next')}
        </button>
      </div>
    </ExplorerPanel>
  );
}
