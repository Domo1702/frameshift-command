import { useEffect, useMemo, useRef, useState } from 'react';
import { Boxes, Database, Gem, Search, Star, Wrench, RotateCcw, Compass } from 'lucide-react';
import { catalog } from '../lib/catalog';
import {
  materialInventory,
  materialRows,
  materialFamilies,
  materialCategories,
  familyName,
  defaultMaterialFilters,
  parseMaterialView,
  type InventoryMaterial,
  type MaterialCategory,
  type MaterialFilters,
} from '../lib/materials-inventory';
import type { Build } from '../lib/builder';
import type { Commander } from '../lib/types';
import { command } from '../lib/bridge';
import { useApp } from '../lib/store';
import { MaterialDetails } from './MaterialDetails';
import { TradePlanner } from './TradePlanner';
import { Panel } from './ui/panel';
import { RecordDisclosure } from './ui/RecordDisclosure';
import { useEngineeringPlanner } from '../lib/use-engineering-planner';
import { plannerPreference } from '../lib/engineer-planner';
import { SurfaceTracker } from './SurfaceTracker';
import { useSurfaceState, surfaceWindow } from '../lib/surface-client';
import { MaterialArtwork } from './MaterialArtwork';
import { useStudioNavigation } from '../lib/studio-navigation';

const categoryIcons = { Raw: Gem, Manufactured: Wrench, Encoded: Database };
function MaterialTile({ m, onSelect }: { m: InventoryMaterial; onSelect: () => void }) {
  const favorites = useApp((s) => s.favorites),
    toggle = useApp((s) => s.favorite);
  return (
    <article
      className={`trader-material material-card ${m.required > 0 ? (m.missing! > 0 ? 'stock-short' : 'stock-planned') : ''}`}
      aria-label={m.name}
      data-grade={m.grade}
    >
      <button className="material-open" onClick={onSelect} aria-label={`Details for ${m.name}`}>
        <MaterialArtwork symbol={m.symbol} category={m.category} />
        <span className="material-tile-content">
          <strong>{m.name}</strong>
          <span className="material-tile-grade">G{m.grade}</span>
          {m.capacity != null && (
            <span
              className="material-tile-meter"
              role="meter"
              aria-label={`${m.name} storage`}
              aria-valuemin={0}
              aria-valuemax={m.capacity}
              aria-valuenow={m.owned ?? undefined}
              aria-valuetext={m.owned == null ? 'Quantity unknown' : `${m.owned} of ${m.capacity}`}
            >
              <i style={{ width: `${Math.min(100, (100 * (m.owned ?? 0)) / m.capacity)}%` }} />
            </span>
          )}
          <span>
            {m.owned ?? '?'} / {m.capacity ?? '?'}
            {m.owned == null && <small> · unrecorded</small>}
          </span>
          {m.required > 0 && (
            <small className="material-tile-need">
              {m.missing == null
                ? `Need ${m.required} · stock unknown`
                : m.missing > 0
                  ? `Short ${m.missing}`
                  : `Ready · ${m.required} planned`}
            </small>
          )}
        </span>
      </button>
      <button
        className="material-watch"
        aria-label={`Favorite ${m.symbol}`}
        aria-pressed={favorites.includes(m.symbol)}
        onClick={() => toggle(m.symbol)}
      >
        <Star size={13} fill={favorites.includes(m.symbol) ? 'currentColor' : 'none'} />
      </button>
    </article>
  );
}
export function Materials({ c, demo, builds }: { c?: Commander; demo: boolean; builds: Build[] }) {
  const plans = useEngineeringPlanner(plannerPreference(c?.id, demo));
  const [category, setCategory] = useState<MaterialCategory>('Raw'),
    [filter, setFilter] = useState(defaultMaterialFilters),
    [view, setView] = useState('Inventory');
  const [selected, setSelected] = useState<string | null>(null),
    [error, setError] = useState(''),
    [ready, setReady] = useState(false),
    [preview, setPreview] = useState(false);
  const favorites = useApp((s) => s.favorites),
    surface = useSurfaceState();
  const scope = `materials_view:${demo ? 'simulated' : 'local'}:${c?.id ?? 'none'}`,
    generation = useRef(0),
    loadedScope = useRef('');
  useEffect(() => {
    const ticket = ++generation.current;
    loadedScope.current = '';
    setReady(false);
    setSelected(null);
    setFilter(defaultMaterialFilters());
    setCategory('Raw');
    void command<{ category?: MaterialCategory; filter?: Partial<MaterialFilters> } | null>(
      'get_preference',
      { key: scope },
    )
      .then((value) => {
        if (ticket !== generation.current) return;
        const parsed = parseMaterialView(value);
        setCategory(parsed.category);
        setFilter(parsed.filter);
        loadedScope.current = scope;
        setReady(true);
      })
      .catch((e) => {
        if (ticket === generation.current) setError(String(e));
      });
    return () => {
      generation.current++;
    };
  }, [scope]);
  useEffect(() => {
    if (!ready || loadedScope.current !== scope) return;
    void command('set_preference', { key: scope, value: { category, filter } }).catch((e) =>
      setError(String(e)),
    );
  }, [category, filter, scope, ready]);
  const inventory = useMemo(
    () => materialInventory(c, builds, plans.value.goals),
    [c, builds, plans.value.goals],
  );
  const studioRequest = useStudioNavigation((s) => s.request);
  useEffect(() => {
    if (
      !ready ||
      loadedScope.current !== scope ||
      studioRequest?.page !== 'Materials' ||
      studioRequest.owner !== (c?.id ?? '') ||
      studioRequest.demo !== demo
    )
      return;
    const material = inventory.find((m) => m.symbol === studioRequest.material);
    if (material && materialCategories.includes(material.category as MaterialCategory)) {
      setCategory(material.category as MaterialCategory);
      setSelected(material.symbol);
      setView('Inventory');
    }
    useStudioNavigation.setState({ request: undefined });
  }, [ready, scope, studioRequest, c?.id, demo, inventory]);
  const rows = materialRows(inventory, category, filter, favorites),
    families = [...new Set(rows.map((m) => m.family))];
  const grades = (category === 'Raw' ? [1, 2, 3, 4] : [1, 2, 3, 4, 5]).filter(
    (g) => filter.grade == null || filter.grade === g,
  );
  const change = (values: Partial<MaterialFilters>) =>
    setFilter((prev) => ({ ...prev, ...values }));
  const icon = categoryIcons[category];
  const Icon = icon;
  const selectedMaterial = inventory.find((m) => m.symbol === selected);
  return (
    <div className="materials-page">
      <div className="materials-title">
        <div>
          <small>COMMANDER INVENTORY</small>
          <h1>Materials</h1>
          <p>Your inventory, engineering requirements and resource locations</p>
        </div>
        <div className="materials-actions">
          <button
            className={view === 'Inventory' ? 'active' : ''}
            onClick={() => setView('Inventory')}
          >
            Inventory
          </button>
          <button
            className={view === 'Trade planner' ? 'active' : ''}
            onClick={() => setView('Trade planner')}
          >
            Trade planner
          </button>
          {surface.target && (
            <button onClick={() => void surfaceWindow('open').catch((e) => setError(String(e)))}>
              <Compass size={15} /> Tracker
            </button>
          )}
        </div>
      </div>
      {demo && (
        <p className="material-simulation">
          SIMULATED REPLAY · quantities and navigation are isolated from live Commander records
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {plans.error && <p role="alert">Engineering goals could not be loaded: {plans.error}</p>}
      {view === 'Trade planner' ? (
        <TradePlanner c={c} />
      ) : (
        <>
          <div className="material-primary-tabs" role="tablist" aria-label="Material type">
            {materialCategories.map((type) => {
              const TypeIcon = categoryIcons[type];
              return (
                <button
                  key={type}
                  role="tab"
                  aria-selected={category === type}
                  onClick={() => {
                    setCategory(type);
                    change({
                      family: 'All',
                      grade: type === 'Raw' && filter.grade === 5 ? null : filter.grade,
                    });
                  }}
                >
                  <TypeIcon size={18} />
                  {type.toUpperCase()}
                </button>
              );
            })}
          </div>
          <section className="material-toolbar" aria-label="Material filters">
            <label className="material-search">
              <Search size={18} />
              <input
                aria-label="Search materials"
                placeholder="Search materials…"
                value={filter.query}
                onChange={(e) => change({ query: e.target.value })}
              />
            </label>
            <div className="material-grade-filter" role="group" aria-label="Material grade">
              <span>Grade</span>
              <button aria-pressed={filter.grade == null} onClick={() => change({ grade: null })}>
                All
              </button>
              {[1, 2, 3, 4, 5]
                .filter((g) => category !== 'Raw' || g < 5)
                .map((g) => (
                  <button
                    key={g}
                    aria-label={`Grade ${g}`}
                    aria-pressed={filter.grade === g}
                    onClick={() => change({ grade: g })}
                  >
                    G{g}
                  </button>
                ))}
            </div>
            <label>
              <input
                type="checkbox"
                checked={filter.owned}
                onChange={(e) => change({ owned: e.target.checked })}
              />{' '}
              Owned only
            </label>
            <label>
              <input
                type="checkbox"
                checked={filter.missing}
                onChange={(e) => change({ missing: e.target.checked })}
              />{' '}
              Missing for builds
            </label>
            <label>
              <input
                type="checkbox"
                checked={filter.favorites}
                onChange={(e) => change({ favorites: e.target.checked })}
              />{' '}
              Watchlist only
            </label>
            <label className="material-select">
              Family
              <select
                aria-label="Material family"
                value={filter.family}
                onChange={(e) => change({ family: e.target.value })}
              >
                <option value="All">All families</option>
                {materialFamilies(category).map((f) => (
                  <option key={f} value={f}>
                    {familyName(category, f)}
                  </option>
                ))}
              </select>
            </label>
            <label className="material-select">
              Sort
              <select
                aria-label="Material sort"
                value={filter.sort}
                onChange={(e) => change({ sort: e.target.value as MaterialFilters['sort'] })}
              >
                <option value="trader">Trader order</option>
                <option value="alphabetical">Alphabetical</option>
              </select>
            </label>
            <button onClick={() => setFilter(defaultMaterialFilters())}>
              <RotateCcw size={15} /> Reset filters
            </button>
          </section>
          <div className="materials-grid-heading">
            <h2>
              <Icon size={18} /> {category} materials
            </h2>
            <span>{rows.length} materials · capacities apply per material</span>
          </div>
          {!rows.length ? (
            <p className="material-empty" role="status">
              No matching materials. Adjust or reset the filters.
            </p>
          ) : filter.sort === 'alphabetical' ? (
            <div className="material-alphabetical">
              {rows.map((m) => (
                <MaterialTile key={m.symbol} m={m} onSelect={() => setSelected(m.symbol)} />
              ))}
            </div>
          ) : (
            <div
              className="material-trader-grid"
              style={{ '--grades': grades.length } as React.CSSProperties}
            >
              <div className="material-trader-head" aria-hidden="true">
                <span>FAMILY</span>
                {grades.map((g) => (
                  <span key={g}>
                    G{g} <small>({[0, 300, 250, 200, 150, 100][g]})</small>
                  </span>
                ))}
              </div>
              {families.map((f) => (
                <section
                  key={f}
                  className="material-family-row"
                  aria-label={`${familyName(category, f)} family`}
                >
                  <h3>
                    <Icon size={23} />
                    <span>
                      {familyName(category, f)}
                      <small>{f === 'None' ? 'Non-tradable' : `Material family ${f}`}</small>
                    </span>
                  </h3>
                  {grades.map((g) => (
                    <div className="material-grade-cell" key={g} data-column-grade={g}>
                      {rows
                        .filter((m) => m.family === f && m.grade === g)
                        .map((m) => (
                          <MaterialTile
                            key={m.symbol}
                            m={m}
                            onSelect={() => setSelected(m.symbol)}
                          />
                        ))}
                      {!rows.some((m) => m.family === f && m.grade === g) && (
                        <span className="material-empty-grade">—</span>
                      )}
                    </div>
                  ))}
                </section>
              ))}
            </div>
          )}
          <p className="material-catalog-note">
            EDCD / FDevIDs · catalogue {catalog.version.slice(0, 8)} · G1–G5 capacities are per
            material. ? means unknown. Plans include saved builds and additional active goals;
            linked builds count once. Special material limits stay unknown until verified.
          </p>
          <Panel title="Cargo & Odyssey inventory" icon={Boxes}>
            <div className="two-column">
              <RecordDisclosure title="Cargo snapshot" record={c?.cargo} />
              <RecordDisclosure title="Backpack snapshot" record={c?.backpack} />
              <RecordDisclosure title="Ship locker snapshot" record={c?.companion.ShipLocker} />
            </div>
          </Panel>
        </>
      )}
      {!desktopAvailable() && (
        <details className="material-tracker-preview">
          <summary onClick={() => setPreview(!preview)}>
            Surface Tracker browser preview (simulated)
          </summary>
          {preview && <SurfaceTracker preview />}
        </details>
      )}
      {selectedMaterial && (
        <MaterialDetails
          key={`${scope}:${selectedMaterial.symbol}`}
          material={selectedMaterial}
          c={c}
          demo={demo}
          builds={builds}
          goals={plans.value.goals}
          close={() => setSelected(null)}
        />
      )}
    </div>
  );
}
function desktopAvailable() {
  return '__TAURI_INTERNALS__' in window;
}
