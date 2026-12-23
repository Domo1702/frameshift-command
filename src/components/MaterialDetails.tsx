import { useTranslation } from 'react-i18next';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { readPreference, savePreference } from '../lib/preferences';
import { spanshRows, querySpansh } from '../lib/spansh';
import { Copy, MapPin, Navigation, Star, X, Plus } from 'lucide-react';
import { catalog, normalize } from '../lib/catalog';
import { evaluate, type Build } from '../lib/builder';
import type { Commander, ProviderResult } from '../lib/types';
import {
  familyName,
  materialCategoryText,
  materialDemand,
  type InventoryMaterial,
} from '../lib/materials-inventory';
import { useModuleNames } from '../lib/use-module-names';
import type { EngineeringGoal } from '../lib/engineer-planner';
import {
  materialSources,
  sourceDistance,
  sourceFreshness,
  sourceGroup,
  sourceTarget,
  tradeOptions,
  validatePersonalSource,
  materialSourceVersion,
  type MaterialSource,
} from '../lib/material-sources';
import { desktop } from '../lib/bridge';
import { trackSurface, surfaceWindow } from '../lib/surface-client';
import { useApp } from '../lib/store';
import { openSystemSearch, systemScope } from '../lib/system-workspace';
import { formatNumber, formatTime } from '../lib/utils';
import { MaterialArtwork } from './MaterialArtwork';
import { useEngineeringCopy } from '../lib/use-engineering-copy';
import { useConsent } from '../lib/consent';
import { LocalizedError, localizedErrorText, localizedText } from '../lib/localized-text';

const tabs = ['Best locations', 'Details', 'Used in', 'Traders', 'Notes'] as const;
const tabLabels = {
  'Best locations': 'materialDetails.tab.bestLocations',
  Details: 'materialDetails.tab.details',
  'Used in': 'materialDetails.tab.usedIn',
  Traders: 'materialDetails.tab.traders',
  Notes: 'materialDetails.tab.notes',
} as const satisfies Record<(typeof tabs)[number], string>;
const filters = ['All', 'Surface', 'HGE', 'Mission', 'Other'] as const;
const filterLabels = {
  All: 'materialDetails.filter.all',
  Surface: 'materialDetails.filter.surface',
  HGE: 'materialDetails.filter.hge',
  Mission: 'materialDetails.filter.mission',
  Other: 'materialDetails.filter.other',
} as const satisfies Record<(typeof filters)[number], string>;
export function MaterialDetails({
  material: m,
  c,
  demo,
  builds,
  goals,
  close,
}: {
  material: InventoryMaterial;
  c?: Commander | undefined;
  demo: boolean;
  builds: Build[];
  goals: EngineeringGoal[];
  close: () => void;
}) {
  const { t: l10n, i18n } = useTranslation(['engineering', 'common']);
  const termLocale = useGameTermLocale();
  const materialName = gameLabel(termLocale, 'material', m.symbol, m.name);
  const category = localizedText(i18n, materialCategoryText(m.category));
  const blueprintName = useModuleNames().blueprint;
  const engineeringCopy = useEngineeringCopy();
  const opener = useRef(document.activeElement);
  const dialog = useRef<HTMLDialogElement>(null),
    [tab, setTab] = useState<(typeof tabs)[number]>(tabs[0]),
    [filter, setFilter] = useState<(typeof filters)[number]>('All');
  const [personal, setPersonal] = useState<MaterialSource[]>([]),
    [ready, setReady] = useState(false),
    [selected, setSelected] = useState(''),
    [notice, setNotice] = useState(''),
    [error, setError] = useState(''),
    [adding, setAdding] = useState(false),
    [saving, setSaving] = useState(false);
  const favorites = useApp((s) => s.favorites),
    toggle = useApp((s) => s.favorite),
    setPage = useApp((s) => s.setPage);
  const scope = `material_locations:${demo ? 'simulated' : 'local'}:${c?.id ?? 'none'}`;
  useEffect(() => {
    const element = dialog.current,
      back = opener.current;
    element?.showModal();
    return () => {
      element?.close();
      if (back instanceof HTMLElement) back.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    let disposed = false;
    void readPreference(scope)
      .then((value) => {
        if (value != null && !Array.isArray(value))
          throw new LocalizedError('engineering:materialDetails.message.storedLocationsInvalid');
        const stored: unknown[] = Array.isArray(value) ? value : [];
        const rows = stored.map(validatePersonalSource);
        if (!disposed) {
          setPersonal(rows);
          setReady(true);
        }
      })
      .catch((e) => {
        if (!disposed) setError(localizedErrorText(i18n, e));
      });
    return () => {
      disposed = true;
    };
  }, [scope, i18n]);
  const sources = materialSources(m, personal);
  const displayed = sources
    .filter((s) => filter === 'All' || sourceGroup(s) === filter)
    .sort((a, b) => (sourceDistance(c, a) ?? Infinity) - (sourceDistance(c, b) ?? Infinity));
  const chosen = displayed.find((s) => s.id === selected) ?? displayed[0];
  const target = chosen ? sourceTarget(chosen, m.symbol) : null;
  const compatible = !(
    c?.mode === 'Legacy' &&
    (chosen?.compatibility.includes('4.0') || chosen?.compatibility === 'Live')
  );
  const used = useMemo(
    () =>
      Object.entries(catalog.blueprints).flatMap(([key, b]) =>
        Object.entries(b.grades ?? {})
          .filter(([, g]) =>
            Object.keys(g.components).some((name) => normalize(name) === normalize(m.name)),
          )
          .map(([grade]) => `${blueprintName(key, b.name)} · G${grade}`),
      ),
    [m.name, blueprintName],
  );
  const copy = async (value: string, kind: 'System' | 'Coordinates') => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(
        kind === 'System'
          ? l10n('materialDetails.message.systemCopied')
          : l10n('materialDetails.message.coordinatesCopied'),
      );
      setError('');
    } catch {
      setError(l10n('materialDetails.message.clipboardUnavailable'));
    }
  };
  async function track() {
    if (!target || !c || !compatible) return;
    setError('');
    try {
      await trackSurface(c.id, demo, target);
      if (desktop) await surfaceWindow('open');
      setNotice(
        desktop
          ? l10n('materialDetails.message.trackerOpened')
          : l10n('materialDetails.message.trackerPreviewSaved'),
      );
    } catch (e) {
      setError(localizedErrorText(i18n, e));
    }
  }
  async function addPersonal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || saving) return;
    const data = new FormData(event.currentTarget);
    // Text inputs give text; a missing field reads as empty.
    const field = (name: string) => {
      const value = data.get(name);
      return typeof value === 'string' ? value : '';
    };
    setSaving(true);
    setError('');
    try {
      if (data.get('verified') !== 'on')
        throw new LocalizedError('engineering:materialDetails.message.confirmVerified');
      const row = validatePersonalSource({
        id: 'personal:' + crypto.randomUUID(),
        materials: [m.symbol],
        systemName: field('system').trim(),
        bodyName: field('body').trim(),
        siteName: field('site').trim(),
        latitude: Number(data.get('latitude')),
        longitude: Number(data.get('longitude')),
        notes: field('notes'),
        observedAt: field('date'),
        compatibility: data.get('mode'),
        personal: true,
      });
      const next = [...personal, row];
      await savePreference(scope, next);
      setPersonal(next);
      setSelected(row.id);
      setAdding(false);
      setNotice(l10n('materialDetails.message.personalSaved'));
    } catch (e) {
      setError(localizedErrorText(i18n, e));
    } finally {
      setSaving(false);
    }
  }
  async function removePersonal(id: string) {
    if (!ready) return;
    try {
      const next = personal.filter((s) => s.id !== id);
      await savePreference(scope, next);
      setPersonal(next);
      setSelected('');
    } catch (e) {
      setError(localizedErrorText(i18n, e));
    }
  }
  return (
    <dialog
      className="material-dialog"
      ref={dialog}
      aria-labelledby="material-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            close();
        }
      }}
    >
      <header className="material-detail-header">
        <div className="material-detail-art">
          <MaterialArtwork symbol={m.symbol} category={m.category} eager />
          <small>G{m.grade ?? '?'}</small>
        </div>
        <div>
          <h2 id="material-dialog-title">{materialName}</h2>
          <p>
            {category}
            {l10n('materialDetails.text.material')}
            <b>
              {l10n('materialDetails.text.grade')}
              {m.grade ?? l10n('materialDetails.text.unknown')}
            </b>
          </p>
          <div className="material-detail-totals">
            <strong>
              {m.owned ?? l10n('common:status.unknown')}
              {m.capacity != null && ` / ${m.capacity}`}
              <small>
                {m.capacity == null
                  ? l10n('materialDetails.text.ownedLimitUnverified')
                  : l10n('materialDetails.text.ownedCapacity')}
              </small>
            </strong>
            <strong className={(m.missing ?? 0) > 0 ? 'material-shortage-value' : ''}>
              {m.required}
              <small>{l10n('materialDetails.text.neededForBuilds')}</small>
            </strong>
          </div>
        </div>
        <button
          className="material-dialog-x"
          aria-label={l10n('materialDetails.accessible.closeMaterialDetails')}
          autoFocus
          onClick={close}
        >
          <X size={23} />
        </button>
      </header>
      <nav
        className="material-detail-tabs"
        aria-label={l10n('materialDetails.accessible.materialDetailSections')}
      >
        {tabs.map((name) => (
          <button
            key={name}
            aria-current={tab === name ? 'page' : undefined}
            onClick={() => setTab(name)}
          >
            {l10n(tabLabels[name])}
          </button>
        ))}
      </nav>
      <div className="material-detail-scroll">
        {tab === 'Best locations' && (
          <>
            <div
              className="location-filter"
              aria-label={l10n('materialDetails.accessible.locationType')}
            >
              {filters.map((f) => (
                <button
                  key={f}
                  aria-pressed={filter === f}
                  onClick={() => {
                    setFilter(f);
                    setSelected('');
                  }}
                >
                  {l10n(filterLabels[f])}
                </button>
              ))}
              <button disabled={!ready} onClick={() => setAdding(!adding)}>
                <Plus size={14} />
                {l10n('materialDetails.action.personalLocation')}
              </button>
            </div>
            <p className="subtle">{l10n('materialDetails.text.selectSourceClick')}</p>
            {!displayed.length && (
              <p className="material-empty">
                {filter === 'All'
                  ? l10n('materialDetails.message.noReliableSite')
                  : l10n('materialDetails.message.noReliableSiteOfType')}
              </p>
            )}
            <div className="material-location-list">
              {displayed.map((s) => {
                const dist = sourceDistance(c, s);
                return (
                  <article
                    className={`material-location ${chosen?.id === s.id ? 'selected' : ''}`}
                    key={s.id}
                  >
                    <div className="location-identity">
                      <label>
                        <input
                          type="radio"
                          name="material-source"
                          checked={chosen?.id === s.id}
                          onChange={() => setSelected(s.id)}
                        />
                        <span>{s.siteName}</span>
                      </label>
                      {s.systemName ? (
                        <button
                          className="location-copy"
                          aria-label={l10n('materialDetails.accessible.copySystem', {
                            systemName: s.systemName,
                          })}
                          onClick={() => void copy(s.systemName ?? '', 'System')}
                        >
                          {s.systemName}
                          <Copy size={14} />
                        </button>
                      ) : (
                        <strong>{l10n('materialDetails.text.useCurrentHge')}</strong>
                      )}
                      {s.bodyName && <span className="location-body">{s.bodyName}</span>}
                    </div>
                    <div className="location-coordinates">
                      <small>{l10n('materialDetails.text.surfaceCoordinates')}</small>
                      {s.latitude != null && s.longitude != null ? (
                        <button
                          className="location-copy"
                          aria-label={l10n('materialDetails.accessible.copyCoordinates', {
                            value: s.latitude.toFixed(4),
                            value2: s.longitude.toFixed(4),
                          })}
                          onClick={() =>
                            void copy(
                              `${(s.latitude ?? 0).toFixed(4)}, ${(s.longitude ?? 0).toFixed(4)}`,
                              'Coordinates',
                            )
                          }
                        >
                          {s.latitude.toFixed(4)}, {s.longitude.toFixed(4)}
                          <Copy size={14} />
                        </button>
                      ) : (
                        <span>{l10n('materialDetails.text.noFixedCoordinates')}</span>
                      )}
                    </div>
                    <div className="location-method">
                      <strong>{s.sourceType}</strong>
                      <span>
                        {dist == null
                          ? l10n('materialDetails.text.distanceUnavailable')
                          : l10n('materialDetails.text.ly', { dist: formatNumber(dist) })}
                      </span>
                    </div>
                    <div className="location-notes">
                      <p>{s.notes}</p>
                      <span className="location-confidence">{sourceFreshness(s, c?.mode)}</span>
                      <small>
                        {s.compatibility} ·{' '}
                        {s.observedAt
                          ? l10n('materialDetails.text.reported', { observedAt: s.observedAt })
                          : l10n('materialDetails.text.reportDateUnknown')}
                        {l10n('materialDetails.text.referenceReviewed')}
                      </small>
                      {s.referenceUrl && (
                        <a href={s.referenceUrl} target="_blank" rel="noreferrer">
                          {l10n('materialDetails.text.sourceReference')}
                        </a>
                      )}
                      {s.personal && (
                        <button onClick={() => void removePersonal(s.id)}>
                          {l10n('materialDetails.action.removePersonalSite')}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            {adding && (
              <form className="material-personal-form" onSubmit={(e) => void addPersonal(e)}>
                <h3>{l10n('materialDetails.heading.personallyVerifiedSurface')}</h3>
                <label>
                  {l10n('materialDetails.text.system')}
                  <input name="system" required maxLength={200} />
                </label>
                <label>
                  {l10n('materialDetails.text.planetBody')}
                  <input name="body" required maxLength={200} />
                </label>
                <label>
                  {l10n('materialDetails.text.siteName')}
                  <input name="site" required maxLength={200} />
                </label>
                <label>
                  {l10n('materialDetails.text.latitude')}
                  <input name="latitude" type="number" min="-90" max="90" step="any" required />
                </label>
                <label>
                  {l10n('materialDetails.text.longitude')}
                  <input name="longitude" type="number" min="-180" max="180" step="any" required />
                </label>
                <label>
                  {l10n('materialDetails.text.observedDate')}
                  <input
                    name="date"
                    type="date"
                    required
                    defaultValue={new Date().toISOString().slice(0, 10)}
                  />
                </label>
                <label>
                  {l10n('materialDetails.text.gameVersion')}
                  <select name="mode" defaultValue={c?.mode === 'Legacy' ? 'Legacy' : 'Live'}>
                    <option value={'Live'}>{l10n('materialDetails.option.live')}</option>
                    <option value={'Legacy'}>{l10n('materialDetails.option.legacy')}</option>
                  </select>
                </label>
                <label className="wide">
                  {l10n('materialDetails.text.notes')}
                  <textarea name="notes" maxLength={2000} />
                </label>
                <label className="wide">
                  <input name="verified" type="checkbox" required />
                  {l10n('materialDetails.text.iPersonallyVerified')}
                </label>
                <button disabled={saving} type="submit">
                  {saving
                    ? l10n('materialDetails.action.saving')
                    : l10n('materialDetails.action.savePersonalLocation')}
                </button>
              </form>
            )}
          </>
        )}
        {tab === 'Details' && (
          <div className="material-information">
            <h3>{l10n('materialDetails.heading.acquisition')}</h3>
            <p>
              {m.category === 'Raw'
                ? l10n('materialDetails.text.collectRawMaterials')
                : m.category === 'Encoded'
                  ? l10n('materialDetails.text.obtainEncodedData')
                  : l10n('materialDetails.text.collectManufacturedMaterials')}
            </p>
            <p>
              {l10n('materialDetails.message.familyGrade', {
                family: familyName(m.category, m.family),
                grade: m.grade ?? l10n('materialDetails.text.unknown'),
              })}
              {l10n('materialDetails.text.perMaterialCapacity')}{' '}
              {m.capacity ?? l10n('common:status.unknown')}
            </p>
            <p>
              {m.owned == null
                ? l10n('materialDetails.text.noQuantityRecorded')
                : l10n('materialDetails.text.ownedSelectedCommander', { owned: m.owned })}
            </p>
            <p>
              {l10n('materialDetails.text.required')}
              {m.required};{' '}
              {m.missing == null
                ? l10n('materialDetails.text.stockUnknown')
                : l10n('materialDetails.text.missingForSaved', { missing: m.missing })}
              {l10n('materialDetails.text.quantitiesNotReserved')}
            </p>
          </div>
        )}
        {tab === 'Used in' && (
          <div className="material-information">
            {materialDemand(
              [],
              goals.filter((g) => !builds.some((b) => b.id === g.buildId)),
            )
              .filter((r) => r.materialId === m.symbol)
              .map((row, i) => (
                <p key={`goal:${i}`}>
                  {'goal' in row.source
                    ? l10n('materialDetails.message.goalRequired', {
                        name: engineeringCopy.text(row.source.goal),
                        required: row.required,
                      })
                    : l10n('materialDetails.message.sourceRequired', {
                        source: row.source.build,
                        required: row.required,
                      })}
                </p>
              ))}
            <h3>{l10n('materialDetails.heading.savedBuilds')}</h3>
            {builds
              .filter((b) =>
                Object.keys(evaluate(b).requirements).some(
                  (n) => normalize(n) === normalize(m.name),
                ),
              )
              .map((b) => (
                <p key={b.id}>
                  {l10n('materialDetails.message.buildRequires', {
                    build: b.name,
                    amount: formatNumber(
                      Object.entries(evaluate(b).requirements).find(
                        ([n]) => normalize(n) === normalize(m.name),
                      )?.[1] ?? 0,
                    ),
                  })}
                </p>
              ))}
            <h3>{l10n('materialDetails.message.blueprintsUsing', { name: materialName })}</h3>
            {used.length ? (
              <ul>
                {used.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            ) : (
              <p>{l10n('materialDetails.text.noSupportedShip')}</p>
            )}
          </div>
        )}
        {tab === 'Traders' && (
          <div className="material-information">
            <h3>{l10n('materialDetails.message.materialTrading', { category })}</h3>
            <p>{l10n('materialDetails.text.tradeWithinMaterial')}</p>
            {tradeOptions(m, c).map((o) => (
              <p key={o.material.symbol}>
                {l10n('materialDetails.message.receive', {
                  pay: o.ratio.pay,
                  name: gameLabel(termLocale, 'material', o.material.symbol, o.material.name),
                  receive: o.ratio.receive,
                  name4: materialName,
                  value5: ' ',
                  owned: o.owned,
                })}
              </p>
            ))}
            <MaterialTraderLocations
              material={m}
              category={category}
              c={c}
              demo={demo}
              copy={copy}
            />
            <button
              onClick={() => {
                close();
                openSystemSearch({
                  mode: 'Stations & Services',
                  services: [m.category.toLowerCase()],
                  returnTo: 'Materials',
                });
              }}
            >
              {l10n('materialDetails.action.findNearbyMaterial')}
            </button>
            <button onClick={() => setTab('Best locations')}>
              {l10n('materialDetails.action.backLocations')}
            </button>
          </div>
        )}
        {tab === 'Notes' && (
          <div className="material-information">
            <h3>{l10n('materialDetails.heading.sourceFarmingNotes')}</h3>
            <p>
              {l10n('materialDetails.text.referenceVersion')}
              {materialSourceVersion}
              {l10n('materialDetails.text.reportsPreserveTheir')}
            </p>
            <p>{l10n('materialDetails.text.sourceSitesReference')}</p>
            {sources.map((s) => (
              <p key={s.id}>
                <b>{s.siteName}</b> — {s.notes}{' '}
                {s.referenceUrl && (
                  <a href={s.referenceUrl} target="_blank" rel="noreferrer">
                    {l10n('materialDetails.text.reference')}
                  </a>
                )}
              </p>
            ))}
          </div>
        )}
      </div>
      <p className="material-dialog-notice" role="status">
        {notice}
      </p>
      {error && (
        <p className="material-dialog-error" role="alert">
          {error}
        </p>
      )}
      <footer className="material-dialog-footer">
        <button
          disabled={!chosen?.systemName}
          onClick={() => chosen?.systemName && void copy(chosen.systemName, 'System')}
        >
          <Copy size={16} />
          {l10n('materialDetails.action.copySystem')}
        </button>
        {chosen?.sourceType === 'HGE' ? (
          <button
            onClick={() => {
              useApp.setState((s) => ({
                hgeMaterial: m.name,
                discoveryRequest: {
                  scope: systemScope(c, demo),
                  serial: (s.discoveryRequest?.serial ?? 0) + 1,
                  page: 'HGE Finder',
                  system: c?.system?.StarSystem || '',
                  material: m.name,
                  confirmed: false,
                },
              }));
              close();
              setPage('HGE Finder');
            }}
          >
            <Navigation size={16} />
            {l10n('materialDetails.action.findHgeCandidates')}
          </button>
        ) : (
          <button
            className="primary"
            disabled={!target || !c || !compatible}
            onClick={() => void track()}
          >
            <MapPin size={16} />
            {l10n('materialDetails.action.trackLocation')}
          </button>
        )}
        <button
          aria-pressed={favorites.includes(m.symbol)}
          onClick={() => {
            if (!favorites.includes(m.symbol)) toggle(m.symbol);
            setNotice(l10n('materialDetails.message.addedToWatchlist'));
          }}
        >
          <Star size={16} />
          {l10n('materialDetails.action.addWatchlist')}
        </button>
        <button onClick={close}>
          <X size={16} />
          {l10n('materialDetails.action.close')}
        </button>
      </footer>
    </dialog>
  );
}
function MaterialTraderLocations({
  material,
  category,
  c,
  demo,
  copy,
}: {
  material: InventoryMaterial;
  /** The material's category in words. */
  category: string;
  c?: Commander | undefined;
  demo: boolean;
  copy: (value: string, kind: 'System' | 'Coordinates') => Promise<void>;
}) {
  const { t: l10n, i18n } = useTranslation('engineering');
  const spansh = useConsent('spansh_opt_in'),
    consent = spansh.enabled,
    [busy, setBusy] = useState(false),
    [result, setResult] = useState<ProviderResult | null>(null),
    [error, setError] = useState('');
  const supported = material.family !== 'None' && material.family !== '0';
  async function search() {
    setBusy(true);
    setError('');
    try {
      setResult(
        await querySpansh({
          kind: 'traders',
          // The button is disabled without a current system; the backend also refuses an empty one.
          system: c?.system?.StarSystem ?? '',
          radius: 100,
          category: material.category,
          page: 0,
        }),
      );
    } catch (e) {
      setError(localizedErrorText(i18n, e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h3>{l10n('materialTraderLocations.message.nearby', { value: category })}</h3>
      <button
        disabled={!supported || demo || !consent || !c?.system?.StarSystem || busy}
        onClick={() => void search()}
      >
        {busy
          ? l10n('materialTraderLocations.action.searching')
          : l10n('materialTraderLocations.action.searchTradersWithin')}
      </button>
      {!supported ? (
        <p>{l10n('materialTraderLocations.text.specialMaterialOutside')}</p>
      ) : demo ? (
        <p>{l10n('materialTraderLocations.text.simulatedReplayDoes')}</p>
      ) : !consent ? (
        <p>{l10n('materialTraderLocations.text.enableSpanshSystem')}</p>
      ) : !c?.system?.StarSystem ? (
        <p>{l10n('materialTraderLocations.text.currentSystemUnknown')}</p>
      ) : null}
      {result && (
        <>
          <p>
            {l10n('materialTraderLocations.message.source', {
              provider: result.provider,
              kind:
                result.classification === 'CACHED'
                  ? l10n('materialTraderLocations.text.cachedCommunityReports')
                  : l10n('materialTraderLocations.text.communityReports'),
              time: formatTime(result.retrieved_at),
            })}
          </p>
          {!spanshRows(result).length && (
            <p>{l10n('materialTraderLocations.text.noMatchingTrader')}</p>
          )}
          {spanshRows(result).map((r) => (
            <p key={r.id ?? `${r.system_name}:${r.name}`}>
              <strong>{r.name}</strong> ·{' '}
              {r.system_name != null && (
                <button onClick={() => void copy(r.system_name ?? '', 'System')}>
                  {r.system_name}
                  <Copy size={12} />
                </button>
              )}{' '}
              ·{' '}
              {l10n('materialTraderLocations.message.distanceUpdated', {
                distance:
                  typeof r.distance === 'number'
                    ? l10n('materialTraderLocations.text.ly', { value: formatNumber(r.distance) })
                    : l10n('materialTraderLocations.text.distanceUnavailable'),
                time: r.updated_at
                  ? formatTime(r.updated_at)
                  : l10n('materialTraderLocations.text.unknown'),
              })}
            </p>
          ))}
        </>
      )}
      {(error || spansh.error) && <p role="alert">{error || spansh.error}</p>}
    </section>
  );
}
