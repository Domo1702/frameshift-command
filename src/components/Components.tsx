import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { Copy, Wrench } from 'lucide-react';
import {
  catalog,
  componentName,
  componentSize,
  componentSizeLabel,
  componentType,
  moduleById,
  hasOutfittingIdentity,
  type Module,
} from '../lib/catalog';
import { command } from '../lib/bridge';
import type { Commander, JournalRecord, ProviderResult } from '../lib/types';
import { errorText, formatNumber, formatTime } from '../lib/utils';
import { SearchInput, ViewHeading } from './Inventory';
import { Panel } from './ui/panel';
import { Button } from './ui/button';
import { Empty } from './records';
import { useStudioNavigation } from '../lib/studio-navigation';
import { stationIntel, type StationIntel } from '../lib/system-intelligence';
import { systemScope, useSystemWorkspace } from '../lib/system-workspace';
import { StudioModal } from './studio/StudioModal';

const modules = catalog.modules.map((module) => ({
  module,
  type: componentType(module),
  size: String(componentSize(module) ?? 'unknown'),
}));
const types = [...new Set(modules.map((m) => m.type))].sort((a, b) => a.localeCompare(b));
const categoryLabels: Record<string, string> = {
  'Frame shift drives (FSD)': 'Frame Shift Drives',
  'Cargo racks': 'Cargo Racks',
  'Armour / bulkheads': 'Armour / Bulkheads',
  'Unknown type': 'Unknown Category',
};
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
  c?: Commander;
  demo: boolean;
  enabled: boolean;
  integrated?: boolean;
  reference?: string;
  radius?: number;
  pad?: 'Any' | 'S' | 'M' | 'L';
  initialModuleId?: string;
  onStation?: (station: StationIntel) => void;
}) {
  const scope = systemScope(c, demo);
  const saved = integrated ? useSystemWorkspace.getState().entries[scope]?.outfitting : undefined;
  const [query, setQuery] = useState(saved?.query ?? '');
  const [exactId, setExactId] = useState<string | undefined>(initialModuleId ?? saved?.exactId);
  const [modulePage, setModulePage] = useState(0);
  const studioRequest = useStudioNavigation((s) => s.request);
  useEffect(() => {
    if (
      studioRequest?.page !== 'Components' ||
      studioRequest.owner !== (c?.id ?? '') ||
      studioRequest.demo !== demo
    )
      return;
    const module = moduleById.get(studioRequest.moduleId ?? '');
    if (module) setQuery(module.symbol);
    useStudioNavigation.setState({ request: undefined });
  }, [studioRequest, c?.id, demo]);
  const [type, setType] = useState(saved?.type ?? 'All types');
  const [size, setSize] = useState(saved?.size ?? 'all');
  const [rating, setRating] = useState(saved?.rating ?? 'all');
  useEffect(() => {
    const module = moduleById.get(initialModuleId ?? '');
    if (module) {
      setExactId(module.id);
      setQuery(module.symbol);
      setType('All types');
      setSize('all');
      setRating('all');
    }
  }, [initialModuleId]);
  useEffect(() => {
    if (integrated)
      useSystemWorkspace
        .getState()
        .update(scope, { outfitting: { query, type, size, rating, exactId } });
  }, [integrated, scope, query, type, size, rating, exactId]);
  useEffect(() => setModulePage(0), [query, type, size, rating, exactId]);
  const [largePad, setLargePad] = useState(false);
  const q = useDeferredValue(query.trim().toLowerCase());
  const matches = modules.filter(
    (m) =>
      (!exactId || m.module.id === exactId) &&
      (type === 'All types' || m.type === type) &&
      (size === 'all' || m.size === size) &&
      (rating === 'all' || m.module.rating === rating) &&
      `${componentName(m.module)} ${m.module.name} ${m.module.symbol}`.toLowerCase().includes(q),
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
      aria-label="Outfitting catalogue"
    >
      {!integrated && (
        <ViewHeading
          eyebrow="VERSIONED GAME CATALOG"
          title="Components"
          detail={`${catalog.modules.length} cataloged modules. Filter by category and size, then find reported sellers near your journal position.`}
        />
      )}
      <Panel
        title={integrated ? 'Outfitting Catalogue' : 'Component Database'}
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
            placeholder={integrated ? 'Search modules…' : 'Search components or symbols…'}
          />
          <label>
            Category
            <select
              aria-label="Component category"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="All types">All Categories</option>
              {types.map((t) => (
                <option key={t} value={t}>
                  {categoryLabels[t] ?? t}
                </option>
              ))}
            </select>
          </label>
          <label>
            Size
            <select
              aria-label="Component module size"
              value={size}
              onChange={(e) => setSize(e.target.value)}
            >
              <option value="all">All sizes</option>
              {sizes.map((s) => (
                <option key={s} value={s}>
                  {componentSizeLabel(s === 'hull' ? 'hull' : s === 'unknown' ? null : Number(s))}
                </option>
              ))}
            </select>
          </label>
          <label>
            Rating
            <select
              aria-label="Component rating"
              value={rating}
              onChange={(e) => setRating(e.target.value)}
            >
              <option value="all">All ratings</option>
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
            Clear filters
          </Button>
          <span className="muted" role="status">
            {matches.length} matches
          </span>
        </div>
        <div className="component-origin">
          <div>
            <strong>
              {demo ? 'Simulated reference' : 'Reference'} · {origin || 'Unknown position'}
            </strong>
            <span className="subtle">
              Within {radius} LY ·{' '}
              {integrated ? 'Selected search reference' : 'Current journal location'}
            </span>
          </div>
          {!integrated && (
            <label className="check">
              <input
                type="checkbox"
                checked={largePad}
                onChange={(e) => setLargePad(e.target.checked)}
              />
              Large landing pad only
            </label>
          )}
        </div>
        {(!enabled || demo || !origin) && (
          <div className="info-banner">
            {demo
              ? 'Seller searches are disabled during simulated replay.'
              : !enabled
                ? 'Enable “Allow Spansh nearby searches” in Settings to find sellers.'
                : 'Record a journal location before searching for nearby sellers.'}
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
            text="No components match these filters"
            detail="Clear filters to see the complete catalog."
          />
        )}
        <div className="button-row">
          <Button
            variant="outline"
            disabled={modulePage === 0}
            onClick={() => setModulePage((n) => n - 1)}
          >
            Previous modules
          </Button>
          <small>
            Showing {matches.length ? modulePage * 30 + 1 : 0}–
            {Math.min((modulePage + 1) * 30, matches.length)} of {matches.length}
          </small>
          <Button
            variant="outline"
            disabled={(modulePage + 1) * 30 >= matches.length}
            onClick={() => setModulePage((n) => n + 1)}
          >
            Next modules
          </Button>
        </div>
        <details className="outfitting-sources">
          <summary>Catalogue and report details</summary>
          <p className="subtle">
            Base catalogue prices · Spansh reports may change; check stock and access in game.
          </p>
          <p className="subtle">
            {catalog.source} · Revision {catalog.version.slice(0, 8)} · Retrieved{' '}
            {catalog.retrieved}.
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
  const [lookups, setLookups] = useState<Record<string, Lookup>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [details, setDetails] = useState<{ module: Module; result: ProviderResult }>();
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
      const result = await command<ProviderResult>('query_spansh', {
        search: {
          kind: 'outfitting',
          system: origin,
          radius,
          module_id: module.id,
          large_pad: largePad || pad === 'L',
          ...(pad !== 'Any' ? { pad } : {}),
          page,
        },
        refresh: page === 0 && !!lookups[module.id]?.result,
      });
      if (generation.current !== ticket) return;
      const rows: JournalRecord[] = result.data.results ?? [];
      const more = !rows.length && (page + 1) * 50 < result.data.count && page < 19;
      update(module.id, { result, nextPage: more ? page + 1 : undefined });
    } catch (e) {
      if (generation.current === ticket) update(module.id, { error: errorText(e) });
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
          error: 'Clipboard unavailable. Select the system name and copy it manually.',
        });
    }
  }
  return (
    <>
      <div className="table-scroll component-table">
        <table>
          <thead>
            <tr>
              <th>Module</th>
              <th>Class / rating</th>
              <th>Mass</th>
              <th>Power draw</th>
              <th>Base cost</th>
              <th>Nearest reported seller</th>
            </tr>
          </thead>
          <tbody>
            {modules.map((module) => {
              const lookup = lookups[module.id];
              const result = lookup?.result;
              const seller = result?.data.results?.[0] as JournalRecord | undefined;
              const stale = !!result && Date.parse(result.expires_at) <= Date.now();
              const findAction = (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!enabled || !!busy}
                  onClick={() => void find(module, lookup?.nextPage ?? 0)}
                >
                  {busy === module.id
                    ? 'Searching…'
                    : lookup?.nextPage !== undefined
                      ? 'Search next 50 reports'
                      : result
                        ? 'Refresh nearest'
                        : 'Find nearest'}
                </Button>
              );
              return (
                <tr key={module.id} data-module-id={module.id}>
                  <td>
                    <strong title={module.symbol}>{componentName(module)}</strong>
                    <span className="component-compact-details subtle">
                      {formatNumber(module.mass)} t · {formatNumber(module.power)} MW
                      <br />
                      {formatNumber(module.cost)} Cr base
                    </span>
                    {module.preEngineered && <span className="subtle">Pre-engineered reward</span>}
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
                          ? 'Reward availability is not station stock'
                          : 'No verified outfitting identity'}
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
                                aria-label={`Copy system for ${componentName(module)}`}
                                onClick={() => void copy(module, seller.system_name)}
                              >
                                <Copy size={14} />
                                {lookup?.copied ? 'Copied' : 'Copy'}
                              </Button>
                            </div>
                            <span>
                              {seller.name} · {formatNumber(seller.distance)} LY
                            </span>
                            <span className="subtle component-seller-meta">
                              Pad{' '}
                              {seller.large_pads > 0
                                ? 'L'
                                : seller.medium_pads > 0
                                  ? 'M'
                                  : seller.small_pads > 0
                                    ? 'S'
                                    : 'Unknown'}{' '}
                              · {formatNumber(seller.distance_to_arrival)} Ls ·{' '}
                              {seller.type || 'Station'}
                            </span>
                            <small className="component-stock-date">
                              Stock reported {formatTime(seller.outfitting_updated_at)}
                            </small>
                            <div className="component-seller-actions">
                              {onStation && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    const station = stationIntel(
                                      seller,
                                      seller.system_name,
                                      result,
                                    );
                                    if (station) onStation(station);
                                  }}
                                >
                                  Station Details
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setDetails({ module, result: result! })}
                              >
                                View Seller Reports
                              </Button>
                              {findAction}
                            </div>
                          </>
                        )}
                        {result && !seller && (
                          <span className="muted">
                            {lookup?.nextPage !== undefined
                              ? `No exact variant in the first ${(result.data.page + 1) * 50} station reports.`
                              : result.data.count > 1000
                                ? 'Search limit reached; no exact variant in 1,000 reports.'
                                : `No exact stock report found within ${radius} LY.`}
                          </span>
                        )}
                        {result && (
                          <details className="component-report-details">
                            <summary>
                              {stale
                                ? 'Stale report'
                                : result.classification === 'CACHED'
                                  ? 'Cached report'
                                  : 'Community report'}{' '}
                              · source details
                            </summary>
                            <span className="subtle">
                              Spansh ·{' '}
                              {stale
                                ? 'Stale cache'
                                : result.classification === 'CACHED'
                                  ? 'Cached report'
                                  : 'Community report'}{' '}
                              · Retrieved {formatTime(result.retrieved_at)}
                            </span>
                            {result?.warning && (
                              <span className="subtle" title={result.warning}>
                                {stale
                                  ? result.warning
                                  : 'Availability and station access require checking in game.'}
                              </span>
                            )}
                          </details>
                        )}
                        {!seller && findAction}
                      </>
                    )}
                    {lookup?.copied && (
                      <span className="subtle" role="status">
                        System copied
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
          title="Outfitting Seller Reports"
          onClose={() => setDetails(undefined)}
          actions={<Button onClick={() => setDetails(undefined)}>Close</Button>}
        >
          <h3>{componentName(details.module)}</h3>
          <p>
            Reported exact variant · Reference {origin} · Within {radius} LY. Availability is not
            guaranteed.
          </p>
          {(details.result.data.results ?? []).map((seller: JournalRecord) => (
            <article
              key={seller.id ?? `${seller.system_name}:${seller.name}`}
              className="sys-seller-report"
            >
              <strong>{seller.name}</strong>
              <span>
                {seller.system_name} · {formatNumber(seller.distance)} LY ·{' '}
                {formatNumber(seller.distance_to_arrival)} Ls
              </span>
              <small>
                Observation {formatTime(seller.outfitting_updated_at)} · {details.result.provider}{' '}
                retrieved {formatTime(details.result.retrieved_at)}
              </small>
              <Button onClick={() => void copy(details.module, seller.system_name)}>
                Copy System
              </Button>
              {onStation && (
                <Button
                  onClick={() => {
                    const station = stationIntel(seller, seller.system_name, details.result);
                    setDetails(undefined);
                    if (station) onStation(station);
                  }}
                >
                  Station Details
                </Button>
              )}
            </article>
          ))}
          {(details.result.data.page + 1) * 50 < details.result.data.count &&
            details.result.data.page < 19 && (
              <Button
                onClick={() => {
                  const module = details.module,
                    page = details.result.data.page + 1;
                  setDetails(undefined);
                  void find(module, page);
                }}
              >
                Search Next 50 Reports
              </Button>
            )}
        </StudioModal>
      )}
    </>
  );
}
