import { useTranslation } from 'react-i18next';
import { useDisplayFormat } from '../localization/use-display-format';
import { hasKey } from '../lib/closed-sets';
import { useGameTermLocale } from '../localization/terminology/presentation';
import { useModuleNames } from '../lib/use-module-names';
import { findGameTerm, searchGameTerms } from '../localization/terminology/resolve';
import { termSearchText } from '../localization/terminology/identity';
import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { spanshResults, spanshRows, querySpansh } from '../lib/spansh';
import { Copy, Wrench } from 'lucide-react';
import {
  catalog,
  componentName,
  componentSize,
  componentType,
  moduleById,
  hasOutfittingIdentity,
  type Module,
} from '../lib/catalog';
import { englishLocale } from '../localization/locale-registry';
import type { Commander, ProviderResult } from '../lib/types';
import { formatNumber, formatTime } from '../lib/utils';
import { localizedErrorText } from '../lib/localized-text';
import { SearchInput, ViewHeading } from './Inventory';
import { Panel } from './ui/panel';
import { Button } from './ui/button';
import { Empty } from './records';
import { useNow } from '../lib/use-now';
import { useStudioNavigation } from '../lib/studio-navigation';
import { stationIntel, type StationIntel } from '../lib/system-intelligence';
import { systemScope, useSystemWorkspace } from '../lib/system-workspace';
import { StudioModal } from './studio/StudioModal';

const modules = catalog.modules.map((module) => ({
  module,
  type: componentType(module),
  size: String(componentSize(module) ?? 'unknown'),
}));
/** Each module type (the filter's value, in English) with a module of that type, to name the type by. */
const typeModules = new Map(modules.map((m) => [m.type, m.module]));
const types = [...typeModules.keys()].sort((a, b) => a.localeCompare(b));
/** The categories this screen names itself rather than by a module. */
const categoryLabels = {
  'Frame shift drives (FSD)': 'commander:componentCategory.frameShiftDrives',
  'Cargo racks': 'commander:componentCategory.cargoRacks',
  'Armour / bulkheads': 'commander:componentCategory.armour',
  'Unknown type': 'commander:componentCategory.unknown',
} as const;
const sizes = [...new Set(modules.map((m) => m.size))].sort(
  (a, b) => Number(a) - Number(b) || a.localeCompare(b),
);

export function Components({
  c,
  demo,
  enabled,
  integrated = false,
  reference,
  radius = 100,
  pad = 'Any',
  initialModuleId,
  onStation,
}: {
  c?: Commander | undefined;
  demo: boolean;
  enabled: boolean;
  integrated?: boolean;
  reference?: string;
  radius?: number;
  pad?: 'Any' | 'S' | 'M' | 'L';
  initialModuleId?: string;
  onStation?: (station: StationIntel) => void;
}) {
  const { t: l10n } = useTranslation(['common', 'commander']);
  const format = useDisplayFormat();
  const termLocale = useGameTermLocale();
  const moduleNames = useModuleNames();
  const moduleName = moduleNames.label;
  const typeLabel = (type: string) =>
    hasKey(categoryLabels, type)
      ? l10n(categoryLabels[type])
      : moduleNames.name({ symbol: typeModules.get(type)?.symbol ?? '', name: type });
  // English keeps the catalogue's order; another language lists the categories by their names there.
  const typeOptions =
    termLocale === englishLocale
      ? types
      : [...types].sort((a, b) => typeLabel(a).localeCompare(typeLabel(b), termLocale));
  const sizeLabel = (s: string) =>
    s === 'hull'
      ? l10n('commander:componentSize.hull')
      : s === 'unknown'
        ? l10n('commander:storedModulesView.option.unknownSize')
        : s === '0'
          ? l10n('commander:componentSize.utility')
          : s;
  const scope = systemScope(c, demo);
  const saved = integrated ? useSystemWorkspace.getState().entries[scope]?.outfitting : undefined;
  // A module another screen opened this one for shows on its own, with no other filters.
  const initialModule = moduleById.get(initialModuleId ?? '');
  // The module's name fills the search, never its symbol, which the search still matches.
  const [query, setQuery] = useState(
    (initialModule && moduleName(initialModule)) ?? saved?.query ?? '',
  );
  const [exactId, setExactId] = useState<string | undefined>(initialModuleId ?? saved?.exactId);
  const [modulePage, setModulePage] = useState(0);
  const studioRequest = useStudioNavigation((s) => s.request);
  const forThisScreen =
    studioRequest?.page === 'Components' &&
    studioRequest.owner === (c?.id ?? '') &&
    studioRequest.demo === demo;
  // The requested module fills the search here; the effect below clears the request.
  const [shownRequest, setShownRequest] = useState<typeof studioRequest>();
  if (forThisScreen && studioRequest !== shownRequest) {
    setShownRequest(studioRequest);
    const module = moduleById.get(studioRequest.moduleId ?? '');
    if (module) setQuery(moduleName(module));
  }
  useEffect(() => {
    if (forThisScreen) useStudioNavigation.setState({ request: undefined });
  }, [forThisScreen]);
  const [type, setType] = useState(initialModule ? 'All types' : (saved?.type ?? 'All types'));
  const [size, setSize] = useState(initialModule ? 'all' : (saved?.size ?? 'all'));
  const [rating, setRating] = useState(initialModule ? 'all' : (saved?.rating ?? 'all'));
  const [shownInitial, setShownInitial] = useState(initialModuleId);
  if (initialModuleId !== shownInitial) {
    setShownInitial(initialModuleId);
    if (initialModule) {
      setExactId(initialModule.id);
      setQuery(moduleName(initialModule));
      setType('All types');
      setSize('all');
      setRating('all');
    }
  }
  useEffect(() => {
    if (integrated)
      useSystemWorkspace
        .getState()
        .update(scope, { outfitting: { query, type, size, rating, exactId } });
  }, [integrated, scope, query, type, size, rating, exactId]);
  // Changing the search starts from the first page.
  const searchKey = JSON.stringify([query, type, size, rating, exactId]);
  const [shownSearch, setShownSearch] = useState(searchKey);
  if (searchKey !== shownSearch) {
    setShownSearch(searchKey);
    setModulePage(0);
  }
  const [largePad, setLargePad] = useState(false);
  const q = useDeferredValue(termSearchText(query));
  const matchingModuleIds = new Set(searchGameTerms('module', q, termLocale).map(({ id }) => id));
  const matches = modules.filter(
    (m) =>
      (!exactId || m.module.id === exactId) &&
      (type === 'All types' || m.type === type) &&
      (size === 'all' || m.size === size) &&
      (rating === 'all' || m.module.rating === rating) &&
      (termSearchText(
        [componentName(m.module), moduleName(m.module), m.module.name, m.module.symbol].join(' '),
      ).includes(q) ||
        matchingModuleIds.has(findGameTerm('module', m.module.edID ?? m.module.id)?.id ?? '')),
  );
  const origin =
    reference ?? (typeof c?.system?.StarSystem === 'string' ? c.system.StarSystem : '');
  const context = JSON.stringify([
    c?.id,
    origin,
    radius,
    pad,
    c?.system?.StarPos,
    demo,
    enabled,
    largePad,
  ]);
  return (
    <section
      className={`outfitting-console ${integrated ? 'outfitting-integrated' : ''}`}
      aria-label={l10n('components.accessible.outfittingCatalogue')}
    >
      {!integrated && (
        <ViewHeading
          eyebrow={l10n('commander:outfittingCatalogue.eyebrow')}
          title={l10n('components.title.components')}
          detail={l10n('commander:outfittingCatalogue.detail', { length: catalog.modules.length })}
        />
      )}
      <Panel
        title={
          integrated
            ? l10n('components.title.outfittingCatalogue')
            : l10n('components.title.componentDatabase')
        }
        icon={Wrench}
        className="outfitting-panel"
      >
        <div className="filter-toolbar">
          <SearchInput
            value={query}
            onChange={(value) => {
              setExactId(undefined);
              setQuery(value);
            }}
            placeholder={
              integrated
                ? l10n('components.placeholder.searchModules')
                : l10n('components.placeholder.searchComponentsSymbols')
            }
          />
          <label>
            {l10n('components.text.category')}
            <select
              aria-label={l10n('components.accessible.componentCategory')}
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="All types">{l10n('components.option.allCategories')}</option>
              {typeOptions.map((t) => (
                <option key={t} value={t}>
                  {typeLabel(t)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l10n('components.text.size')}
            <select
              aria-label={l10n('components.accessible.componentModuleSize')}
              value={size}
              onChange={(e) => setSize(e.target.value)}
            >
              <option value="all">{l10n('components.option.allSizes')}</option>
              {sizes.map((s) => (
                <option key={s} value={s}>
                  {sizeLabel(s)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l10n('components.text.rating')}
            <select
              aria-label={l10n('components.accessible.componentRating')}
              value={rating}
              onChange={(e) => setRating(e.target.value)}
            >
              <option value="all">{l10n('components.option.allRatings')}</option>
              {[...new Set(modules.map((m) => m.module.rating))].sort().map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <Button
            size="sm"
            variant="ghost"
            disabled={!query && type === 'All types' && size === 'all' && rating === 'all'}
            onClick={() => {
              setQuery('');
              setExactId(undefined);
              setType('All types');
              setSize('all');
              setRating('all');
            }}
          >
            {l10n('components.action.clearFilters')}
          </Button>
          <span className="muted" role="status">
            {l10n('components.message.matches', { length: matches.length })}
          </span>
        </div>
        <div className="component-origin">
          <div>
            <strong>
              {demo
                ? l10n('components.text.simulatedReference')
                : l10n('components.text.reference')}{' '}
              · {origin || l10n('components.text.unknownPosition')}
            </strong>
            <span className="subtle">
              {l10n('components.text.within')}
              {radius}
              {l10n('components.text.ly')}{' '}
              {integrated
                ? l10n('components.text.selectedSearchReference')
                : l10n('components.text.currentJournalLocation')}
            </span>
          </div>
          {!integrated && (
            <label className="check">
              <input
                type="checkbox"
                checked={largePad}
                onChange={(e) => setLargePad(e.target.checked)}
              />
              {l10n('components.text.largeLandingPad')}
            </label>
          )}
        </div>
        {(!enabled || demo || !origin) && (
          <div className="info-banner">
            {demo
              ? l10n('components.text.sellerSearchesDisabled')
              : !enabled
                ? l10n('components.text.enableAllowSpansh')
                : l10n('components.text.recordJournalLocation')}
          </div>
        )}
        {matches.length ? (
          <ComponentTable
            key={context}
            modules={matches.slice(modulePage * 30, (modulePage + 1) * 30).map((m) => m.module)}
            origin={origin}
            enabled={enabled && !demo && !!origin}
            largePad={largePad}
            radius={radius}
            pad={pad}
            onStation={onStation}
          />
        ) : (
          <Empty
            text={l10n('commander:outfittingCatalogue.emptyTitle')}
            detail={l10n('commander:outfittingCatalogue.emptyDetail')}
          />
        )}
        <div className="button-row">
          <Button
            variant="outline"
            disabled={modulePage === 0}
            onClick={() => setModulePage((n) => n - 1)}
          >
            {l10n('components.action.previousModules')}
          </Button>
          <small>
            {l10n('components.message.showing', {
              value: matches.length ? modulePage * 30 + 1 : 0,
              value2: Math.min((modulePage + 1) * 30, matches.length),
              length: matches.length,
            })}
          </small>
          <Button
            variant="outline"
            disabled={(modulePage + 1) * 30 >= matches.length}
            onClick={() => setModulePage((n) => n + 1)}
          >
            {l10n('components.action.nextModules')}
          </Button>
        </div>
        <details className="outfitting-sources">
          <summary>{l10n('components.text.catalogueReportDetails')}</summary>
          <p className="subtle">{l10n('components.text.baseCataloguePrices')}</p>
          <p className="subtle">
            {l10n('components.message.catalogueSource', {
              retrieved: format.date(catalog.retrieved),
            })}
          </p>
        </details>
      </Panel>
    </section>
  );
}

type Lookup = { result?: ProviderResult; error?: string; nextPage?: number; copied?: boolean };
function ComponentTable({
  modules,
  origin,
  enabled,
  largePad,
  radius = 100,
  pad = 'Any',
  onStation,
}: {
  modules: Module[];
  origin: string;
  enabled: boolean;
  largePad: boolean;
  radius?: number;
  pad?: 'Any' | 'S' | 'M' | 'L';
  onStation?: (station: StationIntel) => void;
}) {
  const { t: l10n, i18n } = useTranslation(['common', 'commander']);
  const moduleName = useModuleNames().label;
  const [lookups, setLookups] = useState<Record<string, Lookup>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [details, setDetails] = useState<{ module: Module; result: ProviderResult }>();
  // Report expiry needs only minute precision.
  const now = useNow(60_000);
  const detailsData = details && spanshResults(details.result);
  // The next page of seller reports, while Spansh has more and the 20-page limit allows.
  const detailsNext =
    detailsData && (detailsData.page + 1) * 50 < detailsData.count && detailsData.page < 19
      ? detailsData.page + 1
      : undefined;
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current += 1;
    },
    [],
  );
  const update = (id: string, patch: Partial<Lookup>) =>
    setLookups((previous) => ({ ...previous, [id]: { ...previous[id], ...patch } }));
  async function find(module: Module, page = 0) {
    if (!enabled || busy) return;
    const ticket = generation.current;
    setBusy(module.id);
    update(module.id, { error: undefined, copied: false });
    try {
      const result = await querySpansh(
        {
          kind: 'outfitting',
          system: origin,
          radius,
          module_id: module.id,
          large_pad: largePad || pad === 'L',
          ...(pad !== 'Any' ? { pad } : {}),
          page,
        },
        page === 0 && !!lookups[module.id]?.result,
      );
      if (generation.current !== ticket) return;
      const data = spanshResults(result);
      const more = !data?.results.length && (page + 1) * 50 < (data?.count ?? 0) && page < 19;
      update(module.id, { result, nextPage: more ? page + 1 : undefined });
    } catch (e) {
      if (generation.current === ticket) update(module.id, { error: localizedErrorText(i18n, e) });
    } finally {
      if (generation.current === ticket) setBusy(null);
    }
  }
  async function copy(module: Module, system: string) {
    const ticket = generation.current;
    try {
      await navigator.clipboard.writeText(system);
      if (generation.current === ticket) update(module.id, { copied: true, error: undefined });
    } catch {
      if (generation.current === ticket)
        update(module.id, {
          error: l10n('commander:outfittingCatalogue.clipboardUnavailable'),
        });
    }
  }
  return (
    <>
      <div className="table-scroll component-table">
        <table>
          <thead>
            <tr>
              <th>{l10n('componentTable.text.module')}</th>
              <th>{l10n('componentTable.text.classRating')}</th>
              <th>{l10n('componentTable.text.mass')}</th>
              <th>{l10n('componentTable.text.powerDraw')}</th>
              <th>{l10n('componentTable.text.baseCost')}</th>
              <th>{l10n('componentTable.text.nearestReportedSeller')}</th>
            </tr>
          </thead>
          <tbody>
            {modules.map((module) => {
              const lookup = lookups[module.id];
              const result = lookup?.result;
              const seller = spanshRows(result).at(0);
              const stale = !!result && Date.parse(result.expires_at) <= now;
              const findAction = (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!enabled || !!busy}
                  onClick={() => void find(module, lookup?.nextPage ?? 0)}
                >
                  {busy === module.id
                    ? l10n('componentTable.action.searching')
                    : lookup?.nextPage !== undefined
                      ? l10n('componentTable.action.searchNextReports')
                      : result
                        ? l10n('componentTable.action.refreshNearest')
                        : l10n('componentTable.action.findNearest')}
                </Button>
              );
              return (
                <tr key={module.id} data-module-id={module.id}>
                  <td>
                    <strong>{moduleName(module)}</strong>
                    <span className="component-compact-details subtle">
                      {formatNumber(module.mass)} t · {formatNumber(module.power)} MW
                      <br />
                      {formatNumber(module.cost)}
                      {l10n('componentTable.text.crBase')}
                    </span>
                    {module.preEngineered && (
                      <span className="subtle">
                        {l10n('componentTable.text.preEngineeredReward')}
                      </span>
                    )}
                  </td>
                  <td>
                    {module.class}
                    {module.rating}
                  </td>
                  <td>{formatNumber(module.mass)} t</td>
                  <td>{formatNumber(module.power)} MW</td>
                  <td>{formatNumber(module.cost)} Cr</td>
                  <td className="component-seller">
                    {!hasOutfittingIdentity(module) ? (
                      <span className="muted">
                        {module.preEngineered
                          ? l10n('componentTable.text.rewardAvailabilityNot')
                          : l10n('componentTable.text.noVerifiedOutfitting')}
                      </span>
                    ) : (
                      <>
                        {seller && (
                          <>
                            <div className="component-system">
                              <strong>{seller.system_name}</strong>
                              <Button
                                size="sm"
                                variant="outline"
                                aria-label={l10n('componentTable.accessible.copySystemFor', {
                                  module: moduleName(module),
                                })}
                                onClick={() => void copy(module, seller.system_name ?? '')}
                              >
                                <Copy size={14} />
                                {lookup?.copied
                                  ? l10n('componentTable.action.copied')
                                  : l10n('actions.copy')}
                              </Button>
                            </div>
                            <span>
                              {seller.name} · {formatNumber(seller.distance)} LY
                            </span>
                            <span className="subtle component-seller-meta">
                              {l10n('componentTable.text.pad')}{' '}
                              {(seller.large_pads ?? 0) > 0
                                ? 'L'
                                : (seller.medium_pads ?? 0) > 0
                                  ? 'M'
                                  : (seller.small_pads ?? 0) > 0
                                    ? 'S'
                                    : l10n('status.unknown')}{' '}
                              · {formatNumber(seller.distance_to_arrival)}
                              {l10n('componentTable.text.ls')}{' '}
                              {seller.type || l10n('componentTable.text.station')}
                            </span>
                            <small className="component-stock-date">
                              {l10n('componentTable.message.stockReported', {
                                value: formatTime(seller.outfitting_updated_at),
                              })}
                            </small>
                            <div className="component-seller-actions">
                              {onStation && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    const station = stationIntel(
                                      seller,
                                      seller.system_name ?? '',
                                      result,
                                    );
                                    if (station) onStation(station);
                                  }}
                                >
                                  {l10n('componentTable.action.stationDetails')}
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => result && setDetails({ module, result })}
                              >
                                {l10n('componentTable.action.viewSellerReports')}
                              </Button>
                              {findAction}
                            </div>
                          </>
                        )}
                        {result && !seller && (
                          <span className="muted">
                            {lookup?.nextPage !== undefined
                              ? l10n('componentTable.text.noExactVariant', {
                                  value: (result.data.page + 1) * 50,
                                })
                              : result.data.count > 1000
                                ? l10n('componentTable.text.searchLimitReached')
                                : l10n('componentTable.text.noExactStock', { radius })}
                          </span>
                        )}
                        {result && (
                          <details className="component-report-details">
                            <summary>
                              {stale
                                ? l10n('componentTable.text.staleReport')
                                : result.classification === 'CACHED'
                                  ? l10n('componentTable.text.cachedReport')
                                  : l10n('componentTable.text.communityReport')}{' '}
                              {l10n('componentTable.text.sourceDetails')}
                            </summary>
                            <span className="subtle">
                              {l10n('componentTable.text.spansh')}{' '}
                              {stale
                                ? l10n('componentTable.text.staleCache')
                                : result.classification === 'CACHED'
                                  ? l10n('componentTable.text.cachedReport')
                                  : l10n('componentTable.text.communityReport')}{' '}
                              {l10n('componentTable.text.retrieved')}
                              {formatTime(result.retrieved_at)}
                            </span>
                            {result?.warning && (
                              <span className="subtle" title={result.warning}>
                                {stale
                                  ? result.warning
                                  : l10n('componentTable.text.availabilityStationAccess')}
                              </span>
                            )}
                          </details>
                        )}
                        {!seller && findAction}
                      </>
                    )}
                    {lookup?.copied && (
                      <span className="subtle" role="status">
                        {l10n('componentTable.text.systemCopied')}
                      </span>
                    )}
                    {lookup?.error && (
                      <span className="error-text" role="alert">
                        {lookup.error}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {details && (
        <StudioModal
          title={l10n('componentTable.title.outfittingSellerReports')}
          onClose={() => setDetails(undefined)}
          actions={<Button onClick={() => setDetails(undefined)}>{l10n('actions.close')}</Button>}
        >
          <h3>{moduleName(details.module)}</h3>
          <p>{l10n('componentTable.message.reportedExactVariant', { origin, radius })}</p>
          {spanshRows(details.result).map((seller) => (
            <article
              key={seller.id ?? `${seller.system_name}:${seller.name}`}
              className="sys-seller-report"
            >
              <strong>{seller.name}</strong>
              <span>
                {l10n('componentTable.message.ly', {
                  system_name: seller.system_name,
                  value2: formatNumber(seller.distance),
                  value3: ' ',
                  value4: formatNumber(seller.distance_to_arrival),
                })}
              </span>
              <small>
                {l10n('componentTable.message.observation', {
                  value: formatTime(seller.outfitting_updated_at),
                  provider: details.result.provider,
                  value3: ' ',
                  value4: formatTime(details.result.retrieved_at),
                })}
              </small>
              <Button onClick={() => void copy(details.module, seller.system_name ?? '')}>
                {l10n('componentTable.action.copySystem')}
              </Button>
              {onStation && (
                <Button
                  onClick={() => {
                    const station = stationIntel(seller, seller.system_name ?? '', details.result);
                    setDetails(undefined);
                    if (station) onStation(station);
                  }}
                >
                  {l10n('componentTable.action.stationDetails')}
                </Button>
              )}
            </article>
          ))}
          {detailsNext != null && (
            <Button
              onClick={() => {
                const module = details.module,
                  page = detailsNext;
                setDetails(undefined);
                void find(module, page);
              }}
            >
              {l10n('components.action.sellerReportPage', { pageSize: 50 })}
            </Button>
          )}
        </StudioModal>
      )}
    </>
  );
}
