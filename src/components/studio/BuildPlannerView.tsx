import { useMemo, useState } from 'react';
import {
  Save,
  Copy,
  Download,
  Upload,
  Wrench,
  Shield,
  Weight,
  Zap,
  Gauge,
  Banknote,
  Boxes,
  type LucideIcon,
} from 'lucide-react';
import { catalog, moduleById, engineeringName } from '../../lib/catalog';
import { evaluate, optimizeJumpFit, slotsFor, preset, type Build } from '../../lib/builder';
import { defense } from '../../lib/defense';
import { formatNumber } from '../../lib/utils';
import { useApp } from '../../lib/store';
import { openCommodities } from '../../lib/market-workspace';
import type { Commander } from '../../lib/types';
import { ShipArtwork } from './ShipArtwork';
import { MaterialRequirements } from './MaterialRequirements';
import { Button } from '../ui/button';

export function BuildPlannerView({
  build,
  c,
  demo,
  edit,
  replace,
  openSlot,
  save,
  duplicate,
  exportBuild,
  importFile,
  dirty,
  onError,
  selectedSlot,
}: {
  build: Build;
  c?: Commander;
  demo: boolean;
  edit: (b: Build) => void;
  replace: (b: Build) => void;
  openSlot: (id: string) => void;
  save: () => void;
  duplicate: () => void;
  exportBuild: (slef: boolean) => void;
  importFile: () => void;
  dirty: boolean;
  onError: (s: string) => void;
  selectedSlot?: string;
}) {
  const stats = useMemo(() => evaluate(build), [build]),
    defenses = defense(build),
    slots = useMemo(() => slotsFor(build.ship), [build.ship]);
  const [budget, setBudget] = useState(100000000),
    [minimumCargo, setMinimumCargo] = useState(0),
    [proposal, setProposal] = useState<{ base: string; build: Build } | null>(null);
  const candidate = proposal?.base === JSON.stringify(build) ? proposal.build : undefined;
  const groups = [
    ['Core Internals', slots.filter((s) => s.category === 'standard')],
    ['Optional Internals', slots.filter((s) => s.category === 'internal')],
    ['Hardpoints', slots.filter((s) => s.category === 'hardpoints' && s.size > 0)],
    ['Utility Mounts', slots.filter((s) => s.category === 'hardpoints' && s.size === 0)],
  ] as const;
  return (
    <>
      <div className="studio-build-toolbar studio-frame">
        <ShipArtwork symbol={build.ship} />
        <span className="studio-build-title">
          <strong>{catalog.ships[build.ship].properties.name}</strong>
          <small>{dirty ? 'Unsaved local draft' : 'Local draft'} · not a fitted ship</small>
        </span>
        <label>
          Hull
          <select
            aria-label="Build hull"
            value={build.ship}
            onChange={(e) => {
              const b = {
                ...build,
                ship: e.target.value,
                modules: {},
                cargo: 0,
                fuel: 0,
                bulkhead: 0,
                importWarnings: [],
                recordedSource: undefined,
                id: crypto.randomUUID(),
                name: `${catalog.ships[e.target.value].properties.name} draft`,
              };
              replace(b);
            }}
          >
            {Object.entries(catalog.ships)
              .sort(([, a], [, b]) => a.properties.name.localeCompare(b.properties.name))
              .map(([key, hull]) => (
                <option key={key} value={key}>
                  {hull.properties.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Build Name
          <input
            aria-label="Build name"
            value={build.name}
            onChange={(e) => edit({ ...build, name: e.target.value })}
          />
        </label>
        <label>
          Starter Fit
          <select
            aria-label="Build preset"
            value=""
            onChange={(e) => {
              if (e.target.value)
                replace(
                  preset(
                    { ...build, importWarnings: [], recordedSource: undefined },
                    e.target.value,
                  ),
                );
            }}
          >
            <option value="">Custom</option>
            {[
              'Combat',
              'Exploration',
              'Trading',
              'Laser mining',
              'Core mining',
              'Material farming',
              'AX combat',
              'General-purpose',
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <div className="studio-toolbar-actions">
          <Button onClick={save}>
            <Save size={14} />
            Save
          </Button>
          <Button variant="outline" onClick={duplicate}>
            <Copy size={14} />
            Duplicate
          </Button>
          <Button variant="outline" onClick={() => exportBuild(false)}>
            <Download size={14} />
            Export
          </Button>
          <Button variant="outline" onClick={importFile}>
            <Upload size={14} />
            Import
          </Button>
        </div>
      </div>
      <div className="studio-stat-strip">
        {(
          [
            [
              Shield,
              'Shield Estimate',
              defenses.shield == null ? 'NOT MODELLED' : `${formatNumber(defenses.shield)} MJ`,
            ],
            [
              Shield,
              'Hull Integrity Model',
              defenses.hull == null ? 'NOT MODELLED' : formatNumber(defenses.hull),
            ],
            [Weight, 'Dry Mass', `${formatNumber(stats.mass)} t`],
            [
              Zap,
              'Power Usage',
              `${formatNumber(stats.power)} / ${formatNumber(stats.availablePower)} MW`,
            ],
            [
              Gauge,
              'Single Jump Estimate',
              stats.range == null ? 'Incomplete / unsupported' : `${formatNumber(stats.range)} LY`,
            ],
            [Banknote, 'Base Purchase Cost', `${formatNumber(stats.cost)} Cr`],
          ] satisfies [LucideIcon, string, string][]
        ).map(([I, label, value]) => {
          return (
            <div key={String(label)}>
              <I size={24} />
              <span>
                <small>{String(label)}</small>
                <strong>{String(value)}</strong>
              </span>
            </div>
          );
        })}
      </div>
      <div className="studio-planner-grid">
        <section className="studio-frame studio-slot-panel">
          <h2>
            <Wrench size={19} />
            Build Layout
          </h2>
          {groups.map(([name, rows]) => (
            <details key={name} open>
              <summary>
                {name} ({rows.filter((s) => build.modules[s.id]).length}/{rows.length})
              </summary>
              {name === 'Core Internals' && (
                <label className="studio-bulkhead">
                  Bulkheads
                  <select
                    aria-label="Build bulkheads"
                    value={build.bulkhead ?? 0}
                    onChange={(e) => edit({ ...build, bulkhead: Number(e.target.value) })}
                  >
                    {catalog.ships[build.ship].bulkheads.map((b, i) => (
                      <option key={i} value={i}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {rows.map((s) => {
                const a = build.modules[s.id],
                  m = a && moduleById.get(a.moduleId);
                return (
                  <button
                    key={s.id}
                    className={`studio-slot-row ${selectedSlot === s.id ? 'selected' : ''}`}
                    aria-label={`Configure ${s.name}`}
                    onClick={() => openSlot(s.id)}
                  >
                    <span className="studio-slot-class">
                      {m ? `${m.class}${m.rating}` : s.size || 'U'}
                    </span>
                    <span>
                      <strong>{m?.name || 'Empty slot'}</strong>
                      <small>
                        {s.name} · size {s.size}
                        {a ? ` · ${a.enabled ? 'Enabled' : 'Disabled'} · P${a.priority}` : ''}
                      </small>
                    </span>
                    <span className={a?.blueprint ? 'orange' : 'cyan'}>
                      {a?.blueprint ? <Wrench size={15} /> : '⋯'}
                    </span>
                  </button>
                );
              })}
            </details>
          ))}
          <p className="studio-caption">
            Select a slot to configure its module, engineering and priorities.
          </p>
        </section>
        <div className="studio-planner-details">
          <div className="studio-draft-hero studio-frame">
            <ShipArtwork symbol={build.ship} />
            <div>
              <h2>{build.name}</h2>
              <p>{catalog.ships[build.ship].properties.name} · local planning workspace</p>
              <span>{Object.keys(build.modules).length} planned modules</span>
            </div>
          </div>
          <section className="studio-frame studio-validation">
            <details open>
              <summary>Build Validation & Material Plan</summary>
              <div className="studio-form-grid">
                <label>
                  Cargo load (t)
                  <input
                    aria-label="Cargo load"
                    type="number"
                    min={0}
                    value={build.cargo}
                    onChange={(e) => edit({ ...build, cargo: Number(e.target.value) })}
                  />
                </label>
                <label>
                  Fuel load (t)
                  <input
                    aria-label="Fuel load"
                    type="number"
                    min={0}
                    value={build.fuel}
                    onChange={(e) => edit({ ...build, fuel: Number(e.target.value) })}
                  />
                </label>
              </div>
              <p className="studio-caption">
                Capacity {stats.cargoCapacity} t cargo / {stats.fuelCapacity} t fuel · Laden mass{' '}
                {formatNumber(stats.ladenMass)} t
              </p>
              {stats.errors.map((e) => (
                <p className="error-line" key={e}>
                  {e}
                </p>
              ))}
              {stats.warnings.map((w) => (
                <p className="studio-caption" key={w}>
                  {w}
                </p>
              ))}
              {stats.power > stats.availablePower && (
                <p className="error-line">Power demand exceeds available plant power.</p>
              )}
              <details>
                <summary>Power Priorities · Full Plant Output</summary>
                <dl className="studio-detail-lines">
                  {stats.poweredPriorities.map((p) => (
                    <div key={p.priority}>
                      <dt>Priority {p.priority}</dt>
                      <dd className={p.powered ? 'cyan' : 'orange'}>
                        {formatNumber(p.cumulative)} MW · {p.powered ? 'Powered' : 'Shed'}
                      </dd>
                    </div>
                  ))}
                </dl>
              </details>
              <MaterialRequirements requirements={stats.requirements} c={c} demo={demo} />
              <details>
                <summary>Model Scope & Fitted Engineering</summary>
                <p>
                  Unengineered shield, boosters and Guardian additions; bulkheads and unengineered
                  hull reinforcements. Engineering mass, power and FSD use full target-grade values.
                  Experimental statistic effects, combat DPS, resistance, pips and thermals are NOT
                  MODELLED.
                </p>
                {Object.entries(build.modules)
                  .filter(([, a]) => a.blueprint)
                  .map(([id, a]) => (
                    <p key={id}>
                      {slots.find((s) => s.id === id)?.name} · {engineeringName(a.blueprint)} G
                      {a.grade}
                    </p>
                  ))}
              </details>
            </details>
          </section>
          <section className="studio-frame studio-optimizer">
            <details>
              <summary>Constrained Jump Fit Search</summary>
              <p className="studio-caption">
                Bounded FSD / power-plant search using compatible base modules, full-fit cost,
                minimum cargo and available power. Other slots stay fixed.
              </p>
              <div className="studio-form-grid">
                <label>
                  Maximum full-fit cost (Cr)
                  <input
                    aria-label="Maximum full-fit cost"
                    type="number"
                    min={1}
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                  />
                </label>
                <label>
                  Minimum cargo capacity (t)
                  <input
                    aria-label="Minimum cargo capacity"
                    type="number"
                    min={0}
                    value={minimumCargo}
                    onChange={(e) => setMinimumCargo(Number(e.target.value))}
                  />
                </label>
              </div>
              <Button
                onClick={() => {
                  try {
                    const next = optimizeJumpFit(build, budget, minimumCargo);
                    setProposal(next ? { base: JSON.stringify(build), build: next } : null);
                    if (!next)
                      onError(
                        'No feasible fit meets these constraints. Complete the other slots or revise the budget.',
                      );
                  } catch (e) {
                    onError(String(e));
                  }
                }}
              >
                Find jump fit
              </Button>
              {candidate && (
                <div className="studio-candidate">
                  <p>
                    Current: {stats.range == null ? 'Unknown' : `${formatNumber(stats.range)} LY`} ·{' '}
                    {formatNumber(stats.cost)} Cr
                  </p>
                  <p>
                    Candidate: {formatNumber(evaluate(candidate).range)} LY ·{' '}
                    {formatNumber(evaluate(candidate).cost)} Cr
                  </p>
                  {['core:0', 'core:2'].map((key) => (
                    <p key={key}>{moduleById.get(candidate.modules[key].moduleId)?.name}</p>
                  ))}
                  <Button
                    onClick={() => {
                      edit(candidate);
                      setProposal(null);
                    }}
                  >
                    Apply candidate to draft
                  </Button>
                  <Button variant="ghost" onClick={() => setProposal(null)}>
                    Discard candidate
                  </Button>
                </div>
              )}
            </details>
          </section>
          <div className="studio-frame studio-shortcuts">
            <Button variant="outline" onClick={() => exportBuild(true)}>
              Export SLEF
            </Button>
            <Button
              variant="outline"
              onClick={() => openCommodities('My Cargo', undefined, c?.system?.StarSystem)}
            >
              Open Commodities / My Cargo
            </Button>
            <Button variant="outline" onClick={() => useApp.getState().setPage('Mining')}>
              <Boxes size={14} />
              Open Mining
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
