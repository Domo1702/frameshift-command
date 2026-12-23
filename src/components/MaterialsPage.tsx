import { useTranslation } from 'react-i18next';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
import {
  compareGameLabels,
  findGameTerm,
  searchGameTerms,
} from '../localization/terminology/resolve';
import { isOneOf, keysOf } from '../lib/closed-sets';
import { useEffect, useMemo, useRef, useState } from 'react';
import { readPreference, savePreference } from '../lib/preferences';
import { Boxes, Database, Gem, Search, Star, Wrench, RotateCcw, Compass } from 'lucide-react';
import { catalog, journalSymbol } from '../lib/catalog';
import { spelledOut } from '../localization/game-text';
import { localizedErrorText, localizedText } from '../lib/localized-text';
import { formatNumber } from '../lib/utils';
import type { Cargo } from '../lib/generated/Cargo';
import type { Inventory } from '../lib/generated/Inventory';
import {
  materialInventory,
  materialRows,
  materialFamilies,
  materialCategories,
  materialCategoryText,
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
import { useEngineeringPlanner } from '../lib/use-engineering-planner';
import { plannerPreference } from '../lib/engineer-planner';
import { SurfaceTracker } from './SurfaceTracker';
import { useSurfaceState, surfaceWindow } from '../lib/surface-client';
import { MaterialArtwork } from './MaterialArtwork';
import { useStudioNavigation } from '../lib/studio-navigation';

const sortLabels = {
  trader: 'materialTerms.sort.trader',
  alphabetical: 'materialTerms.sort.alphabetical',
} as const satisfies Record<MaterialFilters['sort'], string>;

const categoryIcons = { Raw: Gem, Manufactured: Wrench, Encoded: Database };
function MaterialTile({
  m,
  label,
  onSelect,
}: {
  m: InventoryMaterial;
  label: string;
  onSelect: () => void;
}) {
  const { t: l10n } = useTranslation('engineering');
  const favorites = useApp((s) => s.favorites),
    toggle = useApp((s) => s.favorite);
  return (
    <article
      className={`trader-material material-card ${m.required > 0 ? ((m.missing ?? 0) > 0 ? 'stock-short' : 'stock-planned') : ''}`}
      aria-label={label}
      data-grade={m.grade}
    >
      <button
        className="material-open"
        onClick={onSelect}
        aria-label={l10n('materialTile.accessible.detailsFor', { name: label })}
      >
        <span className="material-tile-visual">
          <span
            className="material-tile-grade"
            aria-label={
              m.grade == null
                ? l10n('materialTile.accessible.gradeUnknown')
                : l10n('materialTile.accessible.grade', { grade: m.grade })
            }
          >
            G{m.grade ?? '?'}
          </span>
          <MaterialArtwork symbol={m.symbol} category={m.category} />
        </span>
        <span className="material-tile-content">
          <strong title={label}>{label}</strong>
          <span className="material-tile-count">
            {m.owned == null
              ? l10n('materialTile.text.quantityUnknown')
              : m.capacity == null
                ? l10n('materialTile.text.owned', { owned: m.owned })
                : `${m.owned} / ${m.capacity}`}
            {m.capacity == null && (
              <small className="material-tile-limit">
                {l10n('materialTile.text.limitUnverified')}
              </small>
            )}
          </span>
          {m.required > 0 && (
            <small className="material-tile-need">
              {m.missing == null
                ? l10n('materialTile.text.needStockUnknown', { required: m.required })
                : m.missing > 0
                  ? l10n('materialTile.text.short', { missing: m.missing })
                  : l10n('materialTile.text.readyPlanned', { required: m.required })}
            </small>
          )}
        </span>
      </button>
      <button
        className="material-watch"
        aria-label={l10n('materialTile.accessible.favorite', { symbol: label })}
        aria-pressed={favorites.includes(m.symbol)}
        onClick={() => toggle(m.symbol)}
      >
        <Star size={13} fill={favorites.includes(m.symbol) ? 'currentColor' : 'none'} />
      </button>
    </article>
  );
}
export function Materials({
  c,
  demo,
  builds,
}: {
  c?: Commander | undefined;
  demo: boolean;
  builds: Build[];
}) {
  const { t: l10n, i18n } = useTranslation('engineering');
  const termLocale = useGameTermLocale();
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
        if (ticket === tickets.current) setError(localizedErrorText(i18n, e));
      });
    return () => {
      tickets.current++;
    };
  }, [scope, i18n]);
  useEffect(() => {
    if (!ready) return;
    void savePreference(scope, { category, filter }).catch((e) =>
      setError(localizedErrorText(i18n, e)),
    );
  }, [category, filter, scope, ready, i18n]);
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
  const rows = useMemo(() => {
    const matches = new Set(
      searchGameTerms('material', filter.query, termLocale).map(({ id }) => id),
    );
    const items = materialRows(inventory, category, filter, favorites, (material) =>
      matches.has(findGameTerm('material', material.symbol)?.id ?? ''),
    );
    if (filter.sort === 'alphabetical') {
      items.sort((a, b) =>
        compareGameLabels(
          gameLabel(termLocale, 'material', a.symbol, a.name),
          gameLabel(termLocale, 'material', b.symbol, b.name),
          a.symbol,
          b.symbol,
          termLocale,
        ),
      );
    }
    return items;
  }, [inventory, category, filter, favorites, termLocale]);
  const families = [...new Set(rows.map(materialDisplayFamily))];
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
          <small>{l10n('materials.text.commanderInventory')}</small>
          <h1>{l10n('materials.heading.materials')}</h1>
          <p>{l10n('materials.text.inventoryEngineeringRequirements')}</p>
        </div>
        <div className="materials-actions">
          <button
            className={view === 'Inventory' ? 'active' : ''}
            onClick={() => setView('Inventory')}
          >
            {l10n('materials.action.inventory')}
          </button>
          <button
            className={view === 'Trade planner' ? 'active' : ''}
            onClick={() => setView('Trade planner')}
          >
            {l10n('materials.action.tradePlanner')}
          </button>
          {surface.target && (
            <button
              onClick={() =>
                void surfaceWindow('open').catch((e) => setError(localizedErrorText(i18n, e)))
              }
            >
              <Compass size={15} />
              {l10n('materials.action.tracker')}
            </button>
          )}
        </div>
      </div>
      {demo && (
        <p className="material-simulation">{l10n('materials.text.simulatedReplayQuantities')}</p>
      )}
      {error && <p role="alert">{error}</p>}
      {plans.error && (
        <p role="alert">
          {l10n('materials.message.engineeringGoalsCould', { error: plans.error })}
        </p>
      )}
      {view === 'Trade planner' ? (
        <TradePlanner c={c} />
      ) : (
        <>
          <div
            className="material-primary-tabs"
            role="tablist"
            aria-label={l10n('materials.accessible.materialType')}
          >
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
                  {localizedText(i18n, materialCategoryText(type)).toUpperCase()}
                </button>
              );
            })}
          </div>
          <section
            className="material-toolbar"
            aria-label={l10n('materials.accessible.materialFilters')}
          >
            <label className="material-search">
              <Search size={18} />
              <input
                aria-label={l10n('materials.accessible.searchMaterials')}
                placeholder={l10n('materials.placeholder.searchMaterials')}
                value={filter.query}
                onChange={(e) => change({ query: e.target.value })}
              />
            </label>
            <div
              className="material-grade-filter"
              role="group"
              aria-label={l10n('materials.accessible.materialGrade')}
            >
              <span>{l10n('materials.text.grade')}</span>
              <button aria-pressed={filter.grade == null} onClick={() => change({ grade: null })}>
                {l10n('materials.action.all')}
              </button>
              {[1, 2, 3, 4, 5]
                .filter((g) => category !== 'Raw' || g < 5)
                .map((g) => (
                  <button
                    key={g}
                    aria-label={l10n('materials.accessible.grade', { g })}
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
              {l10n('materials.text.ownedOnly')}
            </label>
            <label>
              <input
                type="checkbox"
                checked={filter.missing}
                onChange={(e) => change({ missing: e.target.checked })}
              />{' '}
              {l10n('materials.text.missingForBuilds')}
            </label>
            <label>
              <input
                type="checkbox"
                checked={filter.favorites}
                onChange={(e) => change({ favorites: e.target.checked })}
              />{' '}
              {l10n('materials.text.watchlistOnly')}
            </label>
            <label className="material-select">
              {l10n('materials.text.family')}
              <select
                aria-label={l10n('materials.accessible.materialFamily')}
                value={filter.family}
                onChange={(e) => change({ family: e.target.value })}
              >
                <option value="All">{l10n('materials.option.allFamilies')}</option>
                {filter.family === 'None' && (
                  <option value="None">{l10n('materials.option.allSpecialMaterials')}</option>
                )}
                {materialFamilies(category, inventory).map((f) => (
                  <option key={f} value={f}>
                    {familyName(category, f)}
                  </option>
                ))}
              </select>
            </label>
            <label className="material-select">
              {l10n('materials.text.sort')}
              <select
                aria-label={l10n('materials.accessible.materialSort')}
                value={filter.sort}
                onChange={(e) => {
                  if (isOneOf(keysOf(sortLabels), e.target.value)) change({ sort: e.target.value });
                }}
              >
                {keysOf(sortLabels).map((key) => (
                  <option key={key} value={key}>
                    {l10n(sortLabels[key])}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={() => setFilter(defaultMaterialFilters())}>
              <RotateCcw size={15} />
              {l10n('materials.action.resetFilters')}
            </button>
          </section>
          <div className="materials-grid-heading">
            <h2>
              <Icon size={18} />{' '}
              {l10n('materials.message.categoryTitle', {
                category: localizedText(i18n, materialCategoryText(category)),
              })}
            </h2>
            <span>
              {l10n('materials.message.materialsCapacitiesApply', { length: rows.length })}
            </span>
          </div>
          {!rows.length ? (
            <p className="material-empty" role="status">
              {l10n('materials.text.noMatchingMaterials')}
            </p>
          ) : (
            <div className="material-trader-grid">
              {groups
                .filter((group) => group.materials.length)
                .map(({ family: f, materials }) => (
                  <section
                    key={f}
                    className="material-family-row"
                    aria-label={l10n('materials.accessible.family', {
                      category: familyName(category, f),
                    })}
                  >
                    <h3>
                      <Icon size={23} />
                      <span>
                        {familyName(category, f)}
                        <small>
                          {['Guardian', 'Thargoid', 'Special'].includes(f)
                            ? l10n('materials.text.nonTradableMaterials')
                            : f === 'Inventory'
                              ? l10n('materials.text.alphabeticalOrder')
                              : l10n('materials.text.engineeringMaterials')}
                        </small>
                      </span>
                    </h3>
                    {materials.map((m) => (
                      <MaterialTile
                        key={m.symbol}
                        m={m}
                        label={gameLabel(termLocale, 'material', m.symbol, m.name)}
                        onSelect={() => setSelected(m.symbol)}
                      />
                    ))}
                  </section>
                ))}
            </div>
          )}
          <p className="material-catalog-note">
            {l10n('materials.message.edcdFdevidsCatalogue', { value: catalog.version.slice(0, 8) })}
          </p>
          <Panel title={l10n('materials.title.cargoOdysseyInventory')} icon={Boxes}>
            <div className="two-column">
              <CargoSnapshot title={l10n('materials.title.cargoSnapshot')} cargo={c?.cargo} />
              <InventorySnapshot
                title={l10n('materials.title.backpackSnapshot')}
                inventory={c?.backpack}
              />
              <InventorySnapshot
                title={l10n('materials.title.shipLockerSnapshot')}
                inventory={c?.companion.ShipLocker}
              />
            </div>
          </Panel>
        </>
      )}
      {!desktopAvailable() && (
        <details className="material-tracker-preview">
          <summary onClick={() => setPreview(!preview)}>
            {l10n('materials.text.surfaceTrackerBrowser')}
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
/** A stack's name: the journal's own words, else the commodity term, else the symbol spelled out. */
function itemName(
  locale: ReturnType<typeof useGameTermLocale>,
  item: { Name: string; Name_Localised?: string },
  commodity: boolean,
) {
  const own = item.Name_Localised?.trim();
  if (own && !/^\$|;$/.test(own)) return own;
  const fallback = spelledOut(journalSymbol(item.Name));
  return commodity ? gameLabel(locale, 'commodity', item.Name, fallback) : fallback;
}
function SnapshotList({ rows }: { rows: { key: string; name: string; detail: string[] }[] }) {
  const { t: l10n } = useTranslation('engineering');
  return rows.length ? (
    <ul className="simple-list">
      {rows.map((row) => (
        <li key={row.key}>
          {row.name} {row.detail.length > 0 && <small>{row.detail.join(' · ')}</small>}
        </li>
      ))}
    </ul>
  ) : (
    <p className="muted">{l10n('materialTerms.snapshot.empty')}</p>
  );
}
/** The ship's hold as the journal last reported it, in words: each good and how many. */
function CargoSnapshot({ title, cargo }: { title: string; cargo?: Cargo | null }) {
  const { t: l10n } = useTranslation(['engineering', 'common']);
  const locale = useGameTermLocale();
  return (
    <details className="record-disclosure">
      <summary>{title}</summary>
      {cargo ? (
        <SnapshotList
          rows={cargo.Inventory.map((item, index) => ({
            key: `${item.Name}:${item.MissionID ?? ''}:${index}`,
            name: itemName(locale, item, true),
            detail: [
              formatNumber(item.Count),
              ...(item.Stolen
                ? [l10n('materialTerms.snapshot.stolen', { count: item.Stolen })]
                : []),
              ...(item.MissionID != null ? [l10n('materialTerms.snapshot.missionCargo')] : []),
            ],
          }))}
        />
      ) : (
        <p className="muted">{l10n('common:recordDisclosure.text.noSnapshotRecorded')}</p>
      )}
    </details>
  );
}
const inventoryGroups = {
  Items: 'materialTerms.snapshot.items',
  Components: 'materialTerms.snapshot.components',
  Consumables: 'materialTerms.snapshot.consumables',
  Data: 'materialTerms.snapshot.data',
} as const;
/** An on-foot inventory (backpack or ship locker) in words, by the kinds of goods the game sorts it into. */
function InventorySnapshot({ title, inventory }: { title: string; inventory?: Inventory | null }) {
  const { t: l10n } = useTranslation(['engineering', 'common']);
  const locale = useGameTermLocale();
  return (
    <details className="record-disclosure">
      <summary>{title}</summary>
      {inventory ? (
        <>
          {inventory.incomplete && (
            <p className="subtle">{l10n('materialTerms.snapshot.incomplete')}</p>
          )}
          {keysOf(inventoryGroups).map((group) => (
            <section key={group}>
              <h4>{l10n(inventoryGroups[group])}</h4>
              <SnapshotList
                rows={(inventory[group] ?? []).map((item, index) => ({
                  key: `${item.Name}:${item.OwnerID ?? ''}:${item.MissionID ?? ''}:${index}`,
                  name: itemName(locale, item, false),
                  detail: [formatNumber(item.Count)],
                }))}
              />
            </section>
          ))}
        </>
      ) : (
        <p className="muted">{l10n('common:recordDisclosure.text.noSnapshotRecorded')}</p>
      )}
    </details>
  );
}
function desktopAvailable() {
  return '__TAURI_INTERNALS__' in window;
}
