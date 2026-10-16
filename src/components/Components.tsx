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
}: {
  c?: Commander;
  demo: boolean;
  enabled: boolean;
}) {
  const [query, setQuery] = useState('');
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
  const [type, setType] = useState('All types');
  const [size, setSize] = useState('all');
  const [largePad, setLargePad] = useState(false);
  const q = useDeferredValue(query.trim().toLowerCase());
  const matches = modules.filter(
    (m) =>
      (type === 'All types' || m.type === type) &&
      (size === 'all' || m.size === size) &&
      `${componentName(m.module)} ${m.module.name} ${m.module.symbol}`.toLowerCase().includes(q),
  );
  const origin = typeof c?.system?.StarSystem === 'string' ? c.system.StarSystem : '';
  const context = JSON.stringify([c?.id, origin, c?.system?.StarPos, demo, enabled, largePad]);
  return (
    <>
      <ViewHeading
        eyebrow="VERSIONED GAME CATALOG"
        title="Components"
        detail={`${catalog.modules.length} cataloged modules. Filter by category and size, then find reported sellers near your journal position.`}
      />
      <Panel title="Component Database" icon={Wrench}>
        <div className="filter-toolbar">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search components or symbols…"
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
          <Button
            size="sm"
            variant="ghost"
            disabled={!query && type === 'All types' && size === 'all'}
            onClick={() => {
              setQuery('');
              setType('All types');
              setSize('all');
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
              Search from {demo ? 'simulated position' : origin || 'unknown position'}
            </strong>
            <span className="subtle">
              Latest journal location · {formatTime(c?.system?.evidence?.observed_at)} · Within 100
              LY
            </span>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={largePad}
              onChange={(e) => setLargePad(e.target.checked)}
            />
            Large landing pad only
          </label>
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
            modules={matches.slice(0, 150).map((m) => m.module)}
            origin={origin}
            enabled={enabled && !demo && !!origin}
            largePad={largePad}
          />
        ) : (
          <Empty
            text="No components match these filters"
            detail="Clear filters to see the complete catalog."
          />
        )}
        <p className="subtle">
          Showing up to 150 matching rows. Prices are base catalog prices. Seller searches use
          Spansh community reports; stock and access can change. Source: {catalog.source} · Revision{' '}
          {catalog.version.slice(0, 8)} · Retrieved {catalog.retrieved}.
        </p>
      </Panel>
    </>
  );
}

type Lookup = { result?: ProviderResult; error?: string; nextPage?: number; copied?: boolean };
function ComponentTable({
  modules,
  origin,
  enabled,
  largePad,
}: {
  modules: Module[];
  origin: string;
  enabled: boolean;
  largePad: boolean;
}) {
  const [lookups, setLookups] = useState<Record<string, Lookup>>({});
  const [busy, setBusy] = useState<string | null>(null);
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
          radius: 100,
          module_id: module.id,
          large_pad: largePad,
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
    <div className="table-scroll component-table">
      <table>
        <thead>
          <tr>
            <th>Module</th>
            <th>Class / rating</th>
            <th>Mass</th>
            <th>Power draw</th>
            <th>Base cost</th>
            <th>Nearest reported seller / system</th>
          </tr>
        </thead>
        <tbody>
          {modules.map((module) => {
            const lookup = lookups[module.id];
            const result = lookup?.result;
            const seller = result?.data.results?.[0] as JournalRecord | undefined;
            const stale = !!result && Date.parse(result.expires_at) <= Date.now();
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
                          <span className="subtle">
                            {seller.type || 'Station'} · {formatNumber(seller.distance_to_arrival)}{' '}
                            Ls
                          </span>
                          <span className="subtle">
                            Stock reported {formatTime(seller.outfitting_updated_at)}
                          </span>
                        </>
                      )}
                      {result && !seller && (
                        <span className="muted">
                          {lookup?.nextPage !== undefined
                            ? `No exact variant in the first ${(result.data.page + 1) * 50} station reports.`
                            : result.data.count > 1000
                              ? 'Search limit reached; no exact variant in 1,000 reports.'
                              : 'No exact stock report found within 100 LY.'}
                        </span>
                      )}
                      {result && (
                        <span className="subtle">
                          Spansh ·{' '}
                          {stale
                            ? 'Stale cache'
                            : result.classification === 'CACHED'
                              ? 'Cached report'
                              : 'Community report'}{' '}
                          · Retrieved {formatTime(result.retrieved_at)}
                        </span>
                      )}
                      {result?.warning && (
                        <span className="subtle" title={result.warning}>
                          {stale
                            ? result.warning
                            : 'Availability and station access require checking in game.'}
                        </span>
                      )}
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
  );
}
