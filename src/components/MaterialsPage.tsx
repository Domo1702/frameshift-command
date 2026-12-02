import { isOneOf, keysOf } from '../lib/closed-sets';
import { useEffect, useMemo, useRef, useState } from 'react';
import { readPreference, savePreference } from '../lib/preferences';
import { Boxes, Database, Gem, Search, Star, Wrench, RotateCcw, Compass } from 'lucide-react';
import { catalog } from '../lib/catalog';
import {
  materialInventory,
  materialRows,
  materialFamilies,
  materialCategories,
  familyName,
  materialDisplayFamily,
  defaultMaterialFilters,
  parseMaterialView,
  type InventoryMaterial,
  type MaterialCategory,
  type MaterialFilters,
} from '../lib/materials-inventory';
import type { Build } from '../lib/builder';
import type { Commander } from '../lib/types';
import { useApp } from '../lib/store';
import { tabId, useRoutedTab } from '../lib/routed-tab';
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

const sortLabels: Record<MaterialFilters['sort'], string> = {
  trader: 'Trader order',
  alphabetical: 'Alphabetical',
};

const categoryIcons = { Raw: Gem, Manufactured: Wrench, Encoded: Database };
function MaterialTile({ m, onSelect }: { m: InventoryMaterial; onSelect: () => void }) {
  const favorites = useApp((s) => s.favorites),
    toggle = useApp((s) => s.favorite);
  return (
    <article
      className={`trader-material material-card ${m.required > 0 ? ((m.missing ?? 0) > 0 ? 'stock-short' : 'stock-planned') : ''}`}
      aria-label={m.name}
      data-grade={m.grade}
    >
      <button className="material-open" onClick={onSelect} aria-label={`Details for ${m.name}`}>
        <span className="material-tile-visual">
          <span
            className="material-tile-grade"
            aria-label={m.grade == null ? 'Grade unknown' : `Grade ${m.grade}`}
          >
            G{m.grade ?? '?'}
          </span>
          <MaterialArtwork symbol={m.symbol} category={m.category} />
        </span>
        <span className="material-tile-content">
          <strong title={m.name}>{m.name}</strong>
          <span className="material-tile-count">
            {m.owned == null
              ? 'Quantity unknown'
              : m.capacity == null
                ? `${m.owned} owned`
                : `${m.owned} / ${m.capacity}`}
            {m.capacity == null && <small className="material-tile-limit">Limit unverified</small>}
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
    [preview, setPreview] = useState(false);
  const favorites = useApp((s) => s.favorites),
    surface = useSurfaceState();
  const scope = `materials_view:${demo ? 'simulated' : 'local'}:${c?.id ?? 'none'}`,
    generation = useRef(0);
  // The scope whose saved view has been applied; the page is ready for it once this matches.
  const [loadedScope, setLoadedScope] = useState('');
  const ready = loadedScope === scope;
  // Another commander or mode starts from the defaults while its saved view loads.
  const [shownScope, setShownScope] = useState(scope);
  if (shownScope !== scope) {
    setShownScope(scope);
    setSelected(null);
    setFilter(defaultMaterialFilters());
    setCategory('Raw');
  }
  useEffect(() => {
    const tickets = generation;
    const ticket = ++tickets.current;
    void readPreference(scope)
      .then((value) => {
        if (ticket !== tickets.current) return;
        const parsed = parseMaterialView(value);
        setCategory(parsed.category);
        setFilter(parsed.filter);
        setLoadedScope(scope);
      })
      .catch((e) => {
        if (ticket === tickets.current) setError(String(e));
      });
    return () => {
      tickets.current++;
    };
  }, [scope]);
  useEffect(() => {
    if (!ready) return;
    void savePreference(scope, { category, filter }).catch((e) => setError(String(e)));
  }, [category, filter, scope, ready]);
  const inventory = useMemo(
    () => materialInventory(c, builds, plans.value.goals),
    [c, builds, plans.value.goals],
  );
  const studioRequest = useStudioNavigation((s) => s.request);
  // A request from another screen opens that material once the saved view has loaded; the effect below clears it.
  const forThisScreen =
    ready &&
    studioRequest?.page === 'Materials' &&
    studioRequest.owner === (c?.id ?? '') &&
    studioRequest.demo === demo;
  const [shownRequest, setShownRequest] = useState<typeof studioRequest>();
  if (forThisScreen && studioRequest !== shownRequest) {
    setShownRequest(studioRequest);
    const material = inventory.find((m) => m.symbol === studioRequest.material);
    if (material && isOneOf(materialCategories, material.category)) {
      setCategory(material.category);
      setSelected(material.symbol);
      setView('Inventory');
    }
  }
  useEffect(() => {
    if (forThisScreen) useStudioNavigation.setState({ request: undefined });
  }, [forThisScreen]);
  const rows = materialRows(inventory, category, filter, favorites),
    families = [...new Set(rows.map(materialDisplayFamily))];
  const specialFamilies = ['Guardian', 'Thargoid', 'Special'];
  const groups =
    filter.sort === 'alphabetical'
      ? [
          {
            family: 'Inventory',
            materials: rows.filter((m) => !specialFamilies.includes(materialDisplayFamily(m))),
          },
          ...specialFamilies.map((family) => ({
            family,
            materials: rows.filter((m) => materialDisplayFamily(m) === family),
          })),
        ]
      : families.map((family) => ({
          family,
          materials: rows.filter((m) => materialDisplayFamily(m) === family),
        }));
  const change = (values: Partial<MaterialFilters>) =>
    setFilter((prev) => ({ ...prev, ...values }));
  const selectCategory = (type: MaterialCategory) => {
    setCategory(type);
    change({
      family: 'All',
      grade: type === 'Raw' && filter.grade === 5 ? null : filter.grade,
    });
  };
  useRoutedTab(
    'Materials',
    view === 'Trade planner' ? tabId(view) : tabId(category),
    (tab) => {
      if (tab === tabId('Trade planner')) {
        setView('Trade planner');
        return;
      }
      const type = materialCategories.find((t) => tabId(t) === tab);
      if (!type) return;
      setView('Inventory');
      selectCategory(type);
    },
    ready,
  );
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
                  onClick={() => selectCategory(type)}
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
                {filter.family === 'None' && <option value="None">All special materials</option>}
                {materialFamilies(category, inventory).map((f) => (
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
                onChange={(e) => {
                  if (isOneOf(keysOf(sortLabels), e.target.value)) change({ sort: e.target.value });
                }}
              >
                {keysOf(sortLabels).map((key) => (
                  <option key={key} value={key}>
                    {sortLabels[key]}
                  </option>
                ))}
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
          ) : (
            <div className="material-trader-grid">
              {groups
                .filter((group) => group.materials.length)
                .map(({ family: f, materials }) => (
                  <section
                    key={f}
                    className="material-family-row"
                    aria-label={`${familyName(category, f)} family`}
                  >
                    <h3>
                      <Icon size={23} />
                      <span>
                        {familyName(category, f)}
                        <small>
                          {['Guardian', 'Thargoid', 'Special'].includes(f)
                            ? 'Non-tradable materials'
                            : f === 'Inventory'
                              ? 'Alphabetical order'
                              : 'Engineering materials'}
                        </small>
                      </span>
                    </h3>
                    {materials.map((m) => (
                      <MaterialTile key={m.symbol} m={m} onSelect={() => setSelected(m.symbol)} />
                    ))}
                  </section>
                ))}
            </div>
          )}
          <p className="material-catalog-note">
            EDCD / FDevIDs · catalogue {catalog.version.slice(0, 8)} · G1–G5 capacities are per
            material. Owned counts include recorded materials outside the catalogue. Plans include
            saved builds and additional active goals; linked builds count once. Special material
            limits stay unknown until verified.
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
