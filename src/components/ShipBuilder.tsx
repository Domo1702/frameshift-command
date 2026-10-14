import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, Save, Ship, Upload, Wrench, Zap } from 'lucide-react';
import {
  catalog,
  moduleById,
  materialByName,
  normalize,
  shipName,
  shipCatalogKey,
  componentName,
  componentType,
  componentSize,
  componentSizeLabel,
  journalSymbol,
  journalSlotName,
  engineeringName,
} from '../lib/catalog';
import {
  compatible,
  progressionBudget,
  optimizeJumpFit,
  evaluate,
  importBuild,
  newBuild,
  preset,
  slotsFor,
  type Build,
} from '../lib/builder';
import type { Commander } from '../lib/types';
import { command } from '../lib/bridge';
import { download, errorText, formatNumber, formatTransferTime } from '../lib/utils';
import { useApp } from '../lib/store';
import { Panel } from './ui/panel';
import { Button } from './ui/button';
import { Empty, Provenance } from './records';
import { Tabs, ViewHeading } from './Inventory';
import { ShipVisual } from './ShipVisual';
import { exportSlef, importSlef } from '../lib/slef';
import { defense } from '../lib/defense';
export function ShipBuilder({
  c,
  demo,
  builds,
  refreshBuilds,
  initialDraft,
  consumeDraft,
}: {
  c?: Commander;
  demo: boolean;
  builds: Build[];
  refreshBuilds: () => Promise<void>;
  initialDraft?: Build | null;
  consumeDraft?: () => void;
}) {
  const tab = useApp((s) => s.builderTab),
    setTab = useApp((s) => s.setBuilderTab);
  const [build, setBuild] = useState<Build>(() => newBuild(useApp.getState().builderHull)),
    [selectedSlot, setSelectedSlot] = useState('core:2'),
    [compare, setCompare] = useState(''),
    [notice, setNotice] = useState('');
  const [previewShip, setPreviewShip] = useState<string | null>(null);
  const [storedType, setStoredType] = useState('All types');
  const [storedSize, setStoredSize] = useState('all');
  const storedModules = (c?.stored_modules ?? []).map((m, index) => ({
    record: m,
    index,
    type: componentType(m),
    size: componentSize(m),
  }));
  const storedTypes = [
    ...new Set([
      ...storedModules.map((m) => m.type),
      ...(storedType === 'All types' ? [] : [storedType]),
    ]),
  ].sort((a, b) => a.localeCompare(b));
  const storedSizes = [
    ...new Set([
      ...storedModules.map((m) => String(m.size ?? 'unknown')),
      ...(storedSize === 'all' ? [] : [storedSize]),
    ]),
  ].sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
  const sizeLabel = (value: string) =>
    componentSizeLabel(value === 'unknown' ? null : value === 'hull' ? 'hull' : Number(value));
  const filteredStored = storedModules.filter(
    (m) =>
      (storedType === 'All types' || m.type === storedType) &&
      (storedSize === 'all' || String(m.size ?? 'unknown') === storedSize),
  );
  useEffect(() => {
    if (initialDraft) {
      setBuild(structuredClone(initialDraft));
      setTab('Build planner');
      consumeDraft?.();
    }
  }, [initialDraft, consumeDraft]);
  const [importedBuilds, setImportedBuilds] = useState<Build[]>([]);
  const [proposal, setProposal] = useState<Build | null>(null),
    [budget, setBudget] = useState(100000000),
    [minimumCargo, setMinimumCargo] = useState(0);
  useEffect(() => {
    setProposal(null);
  }, [build]);
  const defenses = defense(build);
  const importRef = useRef<HTMLInputElement>(null);
  const setError = useApp((s) => s.setError);
  const slots = useMemo(() => slotsFor(build.ship), [build.ship]),
    stats = useMemo(() => evaluate(build), [build]);
  const slot = slots.find((s) => s.id === selectedSlot) ?? slots[0];
  const assignment = build.modules[slot?.id];
  const module = assignment ? moduleById.get(assignment.moduleId) : null;
  const candidates = useMemo(
    () =>
      slot
        ? catalog.modules
            .filter((m) => compatible(slot, m))
            .sort(
              (a, b) =>
                a.name.localeCompare(b.name) ||
                b.class - a.class ||
                a.rating.localeCompare(b.rating),
            )
        : [],
    [slot],
  );
  function updateAssignment(changes: object) {
    if (assignment)
      setBuild((b) => ({
        ...b,
        modules: { ...b.modules, [slot.id]: { ...assignment, ...changes } },
      }));
  }
  async function save() {
    if (stats.errors.length) {
      setError(stats.errors.join('; '));
      return;
    }
    try {
      await command('save_build', { build: { ...build, commanderId: c?.id ?? 'local' } });
      await refreshBuilds();
      setNotice('Build saved locally.');
    } catch (e) {
      setError(errorText(e));
    }
  }
  const comparison = builds.find((b) => b.id === compare);
  const other = comparison ? evaluate(comparison) : null;
  return (
    <>
      <ViewHeading
        eyebrow="FLEET & OUTFITTING"
        title="Ships & Builds"
        detail="Your recorded fleet and a deterministic catalog-based planning workspace."
      />
      <Tabs
        values={['Owned ships', 'Stored modules', 'Build planner']}
        value={tab}
        onChange={setTab}
      />
      {tab === 'Owned ships' ? (
        <div className="owned-ship-grid">
          {Object.entries(c?.ships ?? {}).map(([id, s]) => (
            <Panel key={id} title={s.ShipName || s.Name || shipName(s.Ship)} icon={Ship}>
              <Button
                size="sm"
                variant="outline"
                aria-expanded={previewShip === id}
                onClick={() => setPreviewShip(previewShip === id ? null : id)}
              >
                <Ship size={16} />
                {previewShip === id ? 'Hide ship viewer' : 'View ship model'}
              </Button>
              {previewShip === id && <ShipVisual key={s.Ship} symbol={s.Ship} />}
              <div className="data-lines">
                <div>
                  <span>Type / ID</span>
                  <strong>
                    {shipName(s.Ship)} · {id}
                  </strong>
                </div>
                <div>
                  <span>Last location</span>
                  <strong>{s.StarSystem || 'Unknown'}</strong>
                </div>
                <div>
                  <span>Loadout</span>
                  <strong>
                    {s.Modules?.length != null
                      ? `${s.Modules.length} recorded modules`
                      : 'Not recorded'}
                  </strong>
                </div>
              </div>
              <p className="subtle">{s.loadout_status}</p>
              <Provenance evidence={s.evidence} demo={demo} />
              {s.Modules?.length ? (
                <details>
                  <summary>Recorded loadout</summary>
                  <table>
                    <tbody>
                      {s.Modules.map((m: any) => (
                        <tr key={m.Slot}>
                          <td>{journalSlotName(m.Slot)}</td>
                          <td>
                            {componentName(m)}
                            {m.Engineering && (
                              <small className="cyan">
                                {engineeringName(m.Engineering.BlueprintName)} · G
                                {m.Engineering.Level}
                              </small>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              ) : null}
              <Button
                variant="outline"
                onClick={() => {
                  const hull = shipCatalogKey(s.Ship);
                  if (hull) {
                    setBuild(newBuild(hull));
                    setTab('Build planner');
                    setNotice(
                      'New empty draft. Cached or missing loadout modules have not been inferred.',
                    );
                  } else setError('This ship is not supported by the bundled catalog yet.');
                }}
              >
                Create draft for this hull
              </Button>
            </Panel>
          ))}
          {!Object.keys(c?.ships ?? {}).length && (
            <Panel title="Owned Ships" icon={Ship}>
              <Empty
                text="No ships imported"
                detail="LoadGame, Loadout and StoredShips events populate the fleet."
              />
            </Panel>
          )}
        </div>
      ) : tab === 'Stored modules' ? (
        <Panel title="Known Stored Modules" icon={Wrench}>
          <div className="filter-toolbar">
            <label>
              Module type
              <select
                aria-label="Stored module type"
                value={storedType}
                onChange={(e) => setStoredType(e.target.value)}
              >
                <option>All types</option>
                {storedTypes.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
            </label>
            <label>
              Size
              <select
                aria-label="Stored module size"
                value={storedSize}
                onChange={(e) => setStoredSize(e.target.value)}
              >
                <option value="all">All sizes</option>
                {storedSizes.map((size) => (
                  <option key={size} value={size}>
                    {sizeLabel(size)}
                  </option>
                ))}
              </select>
            </label>
            <Button
              variant="ghost"
              size="sm"
              disabled={storedType === 'All types' && storedSize === 'all'}
              onClick={() => {
                setStoredType('All types');
                setStoredSize('all');
              }}
            >
              Clear filters
            </Button>
            <span className="muted" role="status">
              {filteredStored.length} of {storedModules.length} stored modules
            </span>
          </div>
          {c?.stored_modules.length ? (
            filteredStored.length ? (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Module</th>
                      <th>Location</th>
                      <th>Transfer cost</th>
                      <th>Transfer time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStored.map(({ record: m, index }) => (
                      <tr key={`${m.StorageSlot}:${index}`}>
                        <td>{componentName(m)}</td>
                        <td>{m.StarSystem || 'Unknown'}</td>
                        <td>{formatNumber(m.TransferCost)} Cr</td>
                        <td>{formatTransferTime(m.TransferTime)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty
                text="No stored modules match these filters"
                detail="Clear filters to see the complete recorded snapshot."
              />
            )
          ) : (
            <Empty text="No stored module snapshot recorded" />
          )}
          <p className="subtle">
            Transfer times are rounded up to the next minute. Missing estimates remain unknown.
          </p>
        </Panel>
      ) : (
        <>
          <div className="builder-toolbar">
            <label>
              Hull
              <select
                aria-label="Build hull"
                value={build.ship}
                onChange={(e) => {
                  const next = newBuild(e.target.value);
                  setBuild(next);
                  setSelectedSlot('core:2');
                }}
              >
                {Object.entries(catalog.ships)
                  .sort(([, a], [, b]) => a.properties.name.localeCompare(b.properties.name))
                  .map(([symbol, s]) => (
                    <option key={symbol} value={symbol}>
                      {s.properties.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Build name
              <input
                aria-label="Build name"
                value={build.name}
                onChange={(e) => setBuild((b) => ({ ...b, name: e.target.value }))}
              />
            </label>
            <label>
              Starter fit
              <select
                aria-label="Build preset"
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    setBuild((b) => preset(b, e.target.value));
                    setNotice(
                      'Starter fit applied. Review power, equipment coverage, budget and unlocks before purchase.',
                    );
                  }
                  e.target.value = '';
                }}
              >
                <option value="">Choose preset…</option>
                {[
                  'Combat',
                  'Exploration',
                  'Trading',
                  'Laser mining',
                  'Core mining',
                  'Material farming',
                  'AX combat',
                  'General-purpose',
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <Button onClick={save}>
              <Save size={15} /> Save
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setBuild((b) => ({ ...b, id: crypto.randomUUID(), name: `${b.name} copy` }));
                setNotice('Duplicate created; save to keep it.');
              }}
            >
              <Copy size={15} />
              Duplicate
            </Button>
            <Button
              variant="outline"
              onClick={() => download(`${build.name || 'build'}.frameshift.json`, build)}
            >
              <Download size={15} />
              Export
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                try {
                  download((build.name || 'build') + '.slef.json', exportSlef(build));
                } catch (e) {
                  setError(errorText(e));
                }
              }}
            >
              Export SLEF
            </Button>
            <Button variant="outline" onClick={() => importRef.current?.click()}>
              <Upload size={15} />
              Import
            </Button>
            <input
              hidden
              ref={importRef}
              type="file"
              accept=".json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  if (file.size > 500_000) throw new Error('Build file too large');
                  const raw = JSON.parse(await file.text());
                  const imported = Array.isArray(raw) ? importSlef(raw) : [importBuild(raw)];
                  setImportedBuilds(imported);
                  setBuild(imported[0]);
                  setNotice('Build imported. Review and save to keep it.');
                } catch (err) {
                  setError(errorText(err));
                }
                e.target.value = '';
              }}
            />
          </div>
          {importedBuilds.length > 1 && (
            <label className="field">
              Imported SLEF loadouts
              <select
                aria-label="Imported loadout"
                value={build.id}
                onChange={(e) => {
                  const b = importedBuilds.find((b) => b.id === e.target.value);
                  if (b) setBuild(b);
                }}
              >
                {importedBuilds.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {notice && (
            <div className="info-banner" role="status">
              {notice}
            </div>
          )}
          <div className="metrics-row">
            {[
              [
                'Unengineered shield model',
                defenses.shield == null
                  ? 'Unsupported modifiers'
                  : `${formatNumber(defenses.shield)} MJ`,
              ],
              [
                'Hull integrity model',
                defenses.hull == null ? 'Unsupported modifiers' : formatNumber(defenses.hull),
              ],
              ['Dry mass', `${formatNumber(stats.mass)} t`],
              ['Power', `${formatNumber(stats.power)} / ${formatNumber(stats.availablePower)} MW`],
              [
                'Single jump estimate',
                stats.range == null ? 'Incomplete fit' : `${formatNumber(stats.range)} LY`,
              ],
              ['Base purchase cost', `${formatNumber(stats.cost)} Cr`],
            ].map(([name, value]) => (
              <div className="metric" key={name}>
                <span>{name}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <div className="builder-grid">
            <Panel title="Equipment Slots" icon={Ship}>
              <label className="field">
                Bulkheads
                <select
                  aria-label="Build bulkheads"
                  value={build.bulkhead ?? 0}
                  onChange={(e) => setBuild((b) => ({ ...b, bulkhead: Number(e.target.value) }))}
                >
                  {catalog.ships[build.ship].bulkheads.map((b, i) => (
                    <option key={b.id} value={i}>
                      {b.name} · {formatNumber(b.mass)} t
                    </option>
                  ))}
                </select>
              </label>
              <div className="slot-list">
                {slots.map((s) => (
                  <button
                    key={s.id}
                    className={slot.id === s.id ? 'active' : ''}
                    onClick={() => setSelectedSlot(s.id)}
                  >
                    <span className="slot-size">{s.size === 0 ? 'U' : s.size}</span>
                    <span>
                      <strong>{s.name}</strong>
                      <small>
                        {moduleById.get(build.modules[s.id]?.moduleId)?.name ?? 'Empty'}
                      </small>
                    </span>
                    <span className="cyan">{build.modules[s.id] ? '●' : '○'}</span>
                  </button>
                ))}
              </div>
            </Panel>
            <Panel title={slot?.name || 'Module Selection'} icon={Wrench}>
              <label className="field">
                Compatible module
                <select
                  aria-label="Compatible module"
                  value={assignment?.moduleId ?? ''}
                  onChange={(e) =>
                    setBuild((b) => {
                      const modules = { ...b.modules };
                      if (e.target.value)
                        modules[slot.id] = { moduleId: e.target.value, enabled: true, priority: 1 };
                      else delete modules[slot.id];
                      return { ...b, modules };
                    })
                  }
                >
                  <option value="">Empty</option>
                  {candidates.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.class}
                      {m.rating} {m.name}
                      {m.mount ? ` (${m.mount})` : ''} · {formatNumber(m.cost)} Cr
                    </option>
                  ))}
                </select>
              </label>
              {module && assignment ? (
                <>
                  <div className="two-column">
                    <label className="field">
                      Priority
                      <select
                        aria-label="Power priority"
                        value={assignment.priority}
                        onChange={(e) => updateAssignment({ priority: Number(e.target.value) })}
                      >
                        {[1, 2, 3, 4, 5].map((p) => (
                          <option key={p}>{p}</option>
                        ))}
                      </select>
                    </label>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={assignment.enabled}
                        onChange={(e) => updateAssignment({ enabled: e.target.checked })}
                      />{' '}
                      Module enabled
                    </label>
                  </div>
                  {c?.stored_modules.some((m) =>
                    candidates.some((v) => v.symbol.toLowerCase() === journalSymbol(m.Name)),
                  ) && (
                    <label className="field">
                      Reuse recorded stored module
                      <select
                        value=""
                        aria-label="Reuse stored module"
                        onChange={(e) => {
                          const stored = c?.stored_modules[Number(e.target.value)];
                          const found = candidates.find(
                            (v) => v.symbol.toLowerCase() === journalSymbol(stored?.Name),
                          );
                          if (found) {
                            updateAssignment({
                              moduleId: found.id,
                              blueprint: undefined,
                              experimental: undefined,
                              grade: undefined,
                              rollsByGrade: undefined,
                              quality: undefined,
                            });
                            setNotice(
                              'Stored module base fit copied to draft. Review any recorded engineering separately; inventory and transfer state remain unchanged.',
                            );
                          }
                        }}
                      >
                        <option value="">Choose a compatible stored module…</option>
                        {c.stored_modules.map((m, i) =>
                          candidates.some(
                            (v) => v.symbol.toLowerCase() === journalSymbol(m.Name),
                          ) ? (
                            <option key={i} value={i}>
                              {componentName(m)} · {m.StarSystem || 'Location unknown'}
                            </option>
                          ) : null,
                        )}
                      </select>
                    </label>
                  )}
                  <label className="field">
                    Engineering blueprint
                    <select
                      aria-label="Engineering blueprint"
                      value={assignment.blueprint ?? ''}
                      onChange={(e) =>
                        updateAssignment({
                          blueprint: e.target.value || undefined,
                          grade: 1,
                          rollsByGrade: undefined,
                          quality: undefined,
                        })
                      }
                    >
                      <option value="">Unengineered</option>
                      {Object.keys(catalog.engineeringModules[module.group]?.blueprints ?? {}).map(
                        (b) => (
                          <option key={b} value={b}>
                            {b.replaceAll('_', ' ')}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  {assignment.blueprint && (
                    <div className="two-column">
                      <label className="field">
                        Target grade
                        <select
                          aria-label="Engineering grade"
                          value={assignment.grade ?? 1}
                          onChange={(e) =>
                            updateAssignment({
                              grade: Number(e.target.value),
                              rollsByGrade: undefined,
                              quality: undefined,
                            })
                          }
                        >
                          {Object.keys(
                            catalog.engineeringModules[module.group]?.blueprints?.[
                              assignment.blueprint
                            ]?.grades ?? {},
                          ).map((g) => (
                            <option key={g}>{g}</option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        Rolls at this grade
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={assignment.rolls ?? 1}
                          onChange={(e) => updateAssignment({ rolls: Number(e.target.value) })}
                        />
                      </label>
                    </div>
                  )}
                  {assignment.blueprint && (
                    <div className="progression-budget">
                      <Button
                        variant="outline"
                        onClick={() =>
                          updateAssignment({
                            rollsByGrade: progressionBudget(assignment.grade ?? 1),
                          })
                        }
                      >
                        Plan all grades · G5 engineer reputation
                      </Button>
                      {assignment.rollsByGrade && (
                        <>
                          <p className="subtle">
                            Planned rolls across grades, starting from an unengineered module.
                            Adjust remaining rolls for existing progress or lower engineer
                            reputation. Zero skips a completed grade. This budget does not establish
                            engineer access.
                          </p>
                          <div className="nearby-controls">
                            {Object.entries(assignment.rollsByGrade).map(([g, n]) => (
                              <label className="field" key={g}>
                                G{g} remaining rolls
                                <input
                                  aria-label={'G' + g + ' remaining rolls'}
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={n}
                                  onChange={(e) =>
                                    updateAssignment({
                                      rollsByGrade: {
                                        ...assignment.rollsByGrade,
                                        [g]: Number(e.target.value),
                                      },
                                    })
                                  }
                                />
                              </label>
                            ))}
                          </div>
                          <Button
                            variant="ghost"
                            onClick={() => updateAssignment({ rollsByGrade: undefined })}
                          >
                            Use target-grade budget only
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                  <label className="field">
                    Experimental effect (materials only)
                    <select
                      aria-label="Experimental effect"
                      value={assignment.experimental ?? ''}
                      onChange={(e) =>
                        updateAssignment({ experimental: e.target.value || undefined })
                      }
                    >
                      <option value="">None</option>
                      {(catalog.engineeringModules[module.group]?.specials ?? []).map(
                        (key: string) => (
                          <option key={key} value={key}>
                            {catalog.specials[key]?.name ?? key}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  {assignment.blueprint && (
                    <div>
                      <div className="eyebrow">CAPABLE ENGINEERS FOR THIS GRADE</div>
                      {(
                        catalog.engineeringModules[module.group]?.blueprints?.[assignment.blueprint]
                          ?.grades?.[String(assignment.grade)]?.engineers ?? []
                      ).map((name: string) => {
                        const observed = Object.values(c?.engineers ?? {}).find(
                          (e) => e.Engineer === name,
                        );
                        return (
                          <div className="simple-row" key={name}>
                            <span>{name}</span>
                            <span
                              className={
                                observed?.Progress === 'Unlocked' &&
                                observed.Rank >= (assignment.grade ?? 1)
                                  ? 'cyan'
                                  : 'orange'
                              }
                            >
                              {observed
                                ? `${observed.Progress} · G${observed.Rank ?? '?'}`
                                : 'Access unknown'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <p className="subtle">
                    Base stats from Coriolis. Engineering mass/power/FSD quantities use full
                    target-grade values. Experimental statistic changes and combat/heat calculations
                    are not modeled.
                  </p>
                </>
              ) : (
                <Empty text="Select a compatible module" />
              )}
            </Panel>
            <Panel title="Validation & Material Plan" icon={Zap}>
              <p className="subtle">
                Shield model covers unengineered generators, boosters and Guardian additions. Hull
                model covers bulkheads and unengineered reinforcements. Resistance, SYS pips, combat
                DPS and ship temperature are not included.
              </p>
              <div className="two-column">
                <label className="field">
                  Cargo load (t)
                  <input
                    aria-label="Cargo load"
                    type="number"
                    min="0"
                    value={build.cargo}
                    onChange={(e) => setBuild((b) => ({ ...b, cargo: Number(e.target.value) }))}
                  />
                </label>
                <label className="field">
                  Fuel load (t)
                  <input
                    aria-label="Fuel load"
                    type="number"
                    min="0"
                    value={build.fuel}
                    onChange={(e) => setBuild((b) => ({ ...b, fuel: Number(e.target.value) }))}
                  />
                </label>
              </div>
              <p className="muted">
                Capacity {stats.cargoCapacity} t cargo / {stats.fuelCapacity} t fuel
              </p>
              {stats.errors.map((e) => (
                <p className="error-line" key={e}>
                  {e}
                </p>
              ))}
              {stats.warnings.map((w) => (
                <p className="subtle" key={w}>
                  {w}
                </p>
              ))}
              {stats.power > stats.availablePower && (
                <p className="error-line">Power demand exceeds available power.</p>
              )}
              <div className="eyebrow">POWER PRIORITIES · FULL PLANT OUTPUT</div>
              <div className="data-lines">
                {stats.poweredPriorities.map((p) => (
                  <div key={p.priority}>
                    <span>Priority {p.priority}</span>
                    <strong className={p.powered ? 'cyan' : 'orange'}>
                      {formatNumber(p.cumulative)} MW · {p.powered ? 'Powered' : 'Shed'}
                    </strong>
                  </div>
                ))}
              </div>
              <div className="eyebrow">REQUESTED MATERIALS</div>
              {Object.keys(stats.requirements).length ? (
                <table>
                  <thead>
                    <tr>
                      <th>Material</th>
                      <th>Need</th>
                      <th>Owned</th>
                      <th>Missing</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(stats.requirements).map(([name, qty]) => {
                      const m = materialByName.get(normalize(name));
                      const owned = m ? c?.materials[m.symbol]?.count : undefined;
                      return (
                        <tr key={name}>
                          <td>{name}</td>
                          <td>{qty}</td>
                          <td>{owned ?? 'Unknown'}</td>
                          <td className="orange">
                            {owned == null ? 'Unknown' : Math.max(0, qty - owned)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <p className="muted">Choose engineering to create a plan.</p>
              )}
            </Panel>
          </div>
          <Panel title="Constrained Jump Fit Search" icon={Zap}>
            <p className="muted">
              Find a compatible FSD and power plant that maximize the modeled jump range. Other
              slots stay fixed; replacement modules use base stats. The search enforces full fitted
              cost, cargo capacity and sufficient plant power.
            </p>
            <div className="nearby-controls">
              <label className="field">
                Maximum full-fit cost (Cr)
                <input
                  type="number"
                  min={1}
                  value={budget}
                  onChange={(e) => setBudget(Number(e.target.value))}
                />
              </label>
              <label className="field">
                Minimum cargo capacity (t)
                <input
                  type="number"
                  min={0}
                  value={minimumCargo}
                  onChange={(e) => setMinimumCargo(Number(e.target.value))}
                />
              </label>
              <Button
                onClick={() => {
                  try {
                    const next = optimizeJumpFit(build, budget, minimumCargo);
                    setProposal(next);
                    setNotice(
                      next
                        ? 'Candidate ready for review; apply it to change this draft.'
                        : 'No feasible fit meets these constraints. Complete the other slots or revise the budget.',
                    );
                  } catch (e) {
                    setError(errorText(e));
                  }
                }}
              >
                Find jump fit
              </Button>
            </div>
            {proposal && (
              <>
                <div className="data-lines">
                  {['core:0', 'core:2'].map((key) => (
                    <div key={key}>
                      <span>{key === 'core:0' ? 'Power plant' : 'Frame shift drive'}</span>
                      <strong>{moduleById.get(proposal.modules[key].moduleId)?.symbol}</strong>
                    </div>
                  ))}
                  <div>
                    <span>Candidate range / cost</span>
                    <strong>
                      {formatNumber(evaluate(proposal).range)} LY ·{' '}
                      {formatNumber(evaluate(proposal).cost)} Cr
                    </strong>
                  </div>
                </div>
                <Button
                  onClick={() => {
                    setBuild(proposal);
                    setProposal(null);
                    setNotice('Reviewed candidate applied to the draft. Save to keep it.');
                  }}
                >
                  Apply candidate to draft
                </Button>
                <Button variant="ghost" onClick={() => setProposal(null)}>
                  Discard candidate
                </Button>
              </>
            )}
          </Panel>
          <Panel title="Saved Builds & Comparison" icon={Ship}>
            <div className="filter-toolbar">
              <label>
                Load build
                <select
                  aria-label="Load saved build"
                  value=""
                  onChange={(e) => {
                    const saved = builds.find((b) => b.id === e.target.value);
                    if (saved) setBuild(structuredClone(saved));
                  }}
                >
                  <option value="">Select a saved build…</option>
                  {builds.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Compare against
                <select
                  aria-label="Compare build"
                  value={compare}
                  onChange={(e) => setCompare(e.target.value)}
                >
                  <option value="">Choose build…</option>
                  {builds.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {other && (
              <table>
                <thead>
                  <tr>
                    <th>Statistic</th>
                    <th>{build.name}</th>
                    <th>{comparison!.name}</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    ['mass', 'power', 'availablePower', 'cost', 'cargoCapacity', 'range'] as const
                  ).map((key) => (
                    <tr key={key}>
                      <td>{key}</td>
                      <td>{formatNumber(stats[key])}</td>
                      <td>{formatNumber(other[key])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="subtle">
              FrameShift JSON v1 and SLEF exchange are supported. Unknown assignments are listed as
              import warnings and prevent a complete-fit jump estimate. Review imported drafts
              before saving.
            </p>
          </Panel>
        </>
      )}
    </>
  );
}
