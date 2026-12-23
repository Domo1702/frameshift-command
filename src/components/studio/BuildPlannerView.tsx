import { useTranslation } from 'react-i18next';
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
import { catalog, moduleById } from '../../lib/catalog';
import { evaluate, optimizeJumpFit, slotsFor, preset, type Build } from '../../lib/builder';
import { localizedErrorText } from '../../lib/localized-text';
import { useStudioText } from '../../lib/use-studio-text';
import { defense } from '../../lib/defense';
import { formatNumber } from '../../lib/utils';
import { useApp } from '../../lib/store';
import { openCommodities } from '../../lib/market-workspace';
import type { Commander } from '../../lib/types';
import { ShipArtwork } from './ShipArtwork';
import { MaterialRequirements } from './MaterialRequirements';
import { Button } from '../ui/button';

/** The starter fits, by the role `preset` takes (kept in English), with their names in the catalogue. */
const presets = [
  ['Combat', 'buildPlannerView.preset.combat'],
  ['Exploration', 'buildPlannerView.preset.exploration'],
  ['Trading', 'buildPlannerView.preset.trading'],
  ['Laser mining', 'buildPlannerView.preset.laserMining'],
  ['Core mining', 'buildPlannerView.preset.coreMining'],
  ['Material farming', 'buildPlannerView.preset.materialFarming'],
  ['AX combat', 'buildPlannerView.preset.axCombat'],
  ['General-purpose', 'buildPlannerView.preset.generalPurpose'],
] as const;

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
  c?: Commander | undefined;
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
  const { t: l10n, i18n } = useTranslation(['commander', 'common']);
  const studio = useStudioText();
  const stats = useMemo(() => evaluate(build), [build]),
    defenses = defense(build),
    slots = useMemo(() => slotsFor(build.ship), [build.ship]);
  const [budget, setBudget] = useState(100000000),
    [minimumCargo, setMinimumCargo] = useState(0),
    [proposal, setProposal] = useState<{ base: string; build: Build } | null>(null);
  const candidate = proposal?.base === JSON.stringify(build) ? proposal.build : undefined;
  const slotName = (id: string) => {
    const slot = slots.find((s) => s.id === id);
    return slot ? studio.slot(slot) : undefined;
  };
  const moduleName = (id: string) => {
    const module = moduleById.get(id);
    return module ? studio.moduleName(module) : '';
  };
  const groups = [
    ['slotGroup.core', slots.filter((s) => s.category === 'standard')],
    ['slotGroup.optional', slots.filter((s) => s.category === 'internal')],
    ['slotGroup.hardpoints', slots.filter((s) => s.category === 'hardpoints' && s.size > 0)],
    ['slotGroup.utility', slots.filter((s) => s.category === 'hardpoints' && s.size === 0)],
  ] as const;
  return (
    <>
      <div className="studio-build-toolbar studio-frame">
        <ShipArtwork symbol={build.ship} />
        <span className="studio-build-title">
          <strong>{catalog.ships[build.ship].properties.name}</strong>
          <small>
            {dirty
              ? l10n('buildPlannerView.text.unsavedLocalDraft')
              : l10n('buildPlannerView.text.localDraft')}
            {l10n('buildPlannerView.text.notFittedShip')}
          </small>
        </span>
        <label>
          {l10n('buildPlannerView.text.hull')}
          <select
            aria-label={l10n('buildPlannerView.accessible.buildHull')}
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
                name: l10n('buildPlannerView.text.draftName', {
                  name: catalog.ships[e.target.value].properties.name,
                }),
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
          {l10n('buildPlannerView.text.buildName')}
          <input
            aria-label={l10n('buildPlannerView.accessible.buildName')}
            value={build.name}
            onChange={(e) => edit({ ...build, name: e.target.value })}
          />
        </label>
        <label>
          {l10n('buildPlannerView.text.starterFit')}
          <select
            aria-label={l10n('buildPlannerView.accessible.buildPreset')}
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
            <option value="">{l10n('buildPlannerView.option.custom')}</option>
            {presets.map(([role, label]) => (
              <option key={role} value={role}>
                {l10n(label)}
              </option>
            ))}
          </select>
        </label>
        <div className="studio-toolbar-actions">
          <Button onClick={save}>
            <Save size={14} />
            {l10n('common:actions.save')}
          </Button>
          <Button variant="outline" onClick={duplicate}>
            <Copy size={14} />
            {l10n('buildPlannerView.action.duplicate')}
          </Button>
          <Button variant="outline" onClick={() => exportBuild(false)}>
            <Download size={14} />
            {l10n('common:actions.export')}
          </Button>
          <Button variant="outline" onClick={importFile}>
            <Upload size={14} />
            {l10n('common:actions.import')}
          </Button>
        </div>
      </div>
      <div className="studio-stat-strip">
        {(
          [
            [
              Shield,
              l10n('buildStats.shieldEstimate'),
              defenses.shield == null
                ? l10n('moduleConfiguration.text.notModelled')
                : `${formatNumber(defenses.shield)} MJ`,
            ],
            [
              Shield,
              l10n('buildStats.hullIntegrityModel'),
              defenses.hull == null
                ? l10n('moduleConfiguration.text.notModelled')
                : formatNumber(defenses.hull),
            ],
            [Weight, l10n('buildStats.dryMass'), `${formatNumber(stats.mass)} t`],
            [
              Zap,
              l10n('buildStats.powerUsage'),
              `${formatNumber(stats.power)} / ${formatNumber(stats.availablePower)} MW`,
            ],
            [
              Gauge,
              l10n('buildStats.singleJumpEstimate'),
              stats.range == null
                ? l10n('buildStats.incompleteUnsupported')
                : `${formatNumber(stats.range)} LY`,
            ],
            [Banknote, l10n('buildStats.basePurchaseCost'), `${formatNumber(stats.cost)} Cr`],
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
            {l10n('buildPlannerView.heading.buildLayout')}
          </h2>
          {groups.map(([name, rows]) => (
            <details key={name} open>
              <summary>
                {l10n(name)} ({rows.filter((s) => build.modules[s.id]).length}/{rows.length})
              </summary>
              {name === 'slotGroup.core' && (
                <label className="studio-bulkhead">
                  {l10n('buildPlannerView.text.bulkheads')}
                  <select
                    aria-label={l10n('buildPlannerView.accessible.buildBulkheads')}
                    value={build.bulkhead ?? 0}
                    onChange={(e) => edit({ ...build, bulkhead: Number(e.target.value) })}
                  >
                    {catalog.ships[build.ship].bulkheads.map((_, i) => (
                      <option key={i} value={i}>
                        {studio.bulkhead(build.ship, i)}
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
                    aria-label={l10n('buildPlannerView.accessible.configure', {
                      name: studio.slot(s),
                    })}
                    onClick={() => openSlot(s.id)}
                  >
                    <span className="studio-slot-class">
                      {m ? `${m.class}${m.rating}` : s.size || 'U'}
                    </span>
                    <span>
                      <strong>
                        {(m && studio.moduleName(m)) || l10n('buildPlannerView.text.emptySlot')}
                      </strong>
                      <small>
                        {a
                          ? l10n('buildPlannerView.message.sizeFitted', {
                              name: studio.slot(s),
                              size: s.size,
                              state: a.enabled
                                ? l10n('common:status.enabled')
                                : l10n('common:status.disabled'),
                              priority: a.priority,
                            })
                          : l10n('buildPlannerView.message.size', {
                              name: studio.slot(s),
                              size: s.size,
                            })}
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
          <p className="studio-caption">{l10n('buildPlannerView.text.selectSlotConfigure')}</p>
        </section>
        <div className="studio-planner-details">
          <div className="studio-draft-hero studio-frame">
            <ShipArtwork symbol={build.ship} />
            <div>
              <h2>{build.name}</h2>
              <p>
                {l10n('buildPlannerView.message.localPlanningWorkspace', {
                  name: catalog.ships[build.ship].properties.name,
                })}
              </p>
              <span>
                {l10n('buildPlannerView.message.plannedModules', {
                  length: Object.keys(build.modules).length,
                })}
              </span>
            </div>
          </div>
          <section className="studio-frame studio-validation">
            <details open>
              <summary>{l10n('buildPlannerView.text.buildValidationMaterial')}</summary>
              <div className="studio-form-grid">
                <label>
                  {l10n('buildPlannerView.text.cargoLoadT')}
                  <input
                    aria-label={l10n('buildPlannerView.accessible.cargoLoad')}
                    type="number"
                    min={0}
                    value={build.cargo}
                    onChange={(e) => edit({ ...build, cargo: Number(e.target.value) })}
                  />
                </label>
                <label>
                  {l10n('buildPlannerView.text.fuelLoadT')}
                  <input
                    aria-label={l10n('buildPlannerView.accessible.fuelLoad')}
                    type="number"
                    min={0}
                    value={build.fuel}
                    onChange={(e) => edit({ ...build, fuel: Number(e.target.value) })}
                  />
                </label>
              </div>
              <p className="studio-caption">
                {l10n('buildPlannerView.message.capacity', {
                  cargoCapacity: stats.cargoCapacity,
                  fuelCapacity: stats.fuelCapacity,
                  value3: ' ',
                  value4: formatNumber(stats.ladenMass),
                })}
              </p>
              {/* Findings are derived on each render and never reordered; two can read alike, so their place keys them. */}
              {stats.messages.errors.map((e, i) => (
                <p className="error-line" key={i}>
                  {studio.message(e)}
                </p>
              ))}
              {stats.messages.warnings.map((w, i) => (
                <p className="studio-caption" key={i}>
                  {studio.message(w)}
                </p>
              ))}
              {stats.power > stats.availablePower && (
                <p className="error-line">{l10n('buildPlannerView.text.powerDemandExceeds')}</p>
              )}
              <details>
                <summary>{l10n('buildPlannerView.text.powerPrioritiesFull')}</summary>
                <dl className="studio-detail-lines">
                  {stats.poweredPriorities.map((p) => (
                    <div key={p.priority}>
                      <dt>{l10n('buildPlannerView.message.priority', { priority: p.priority })}</dt>
                      <dd className={p.powered ? 'cyan' : 'orange'}>
                        {formatNumber(p.cumulative)}
                        {l10n('buildPlannerView.text.mw')}
                        {p.powered
                          ? l10n('buildPlannerView.text.powered')
                          : l10n('buildPlannerView.text.shed')}
                      </dd>
                    </div>
                  ))}
                </dl>
              </details>
              <MaterialRequirements requirements={stats.requirements} c={c} demo={demo} />
              <details>
                <summary>{l10n('buildPlannerView.text.modelScopeFitted')}</summary>
                <p>{l10n('buildPlannerView.text.unengineeredShieldBoosters')}</p>
                {Object.entries(build.modules)
                  .filter(([, a]) => a.blueprint)
                  .map(([id, a]) => (
                    <p key={id}>
                      {slotName(id)} · {studio.blueprint(a.blueprint)} G{a.grade}
                    </p>
                  ))}
              </details>
            </details>
          </section>
          <section className="studio-frame studio-optimizer">
            <details>
              <summary>{l10n('buildPlannerView.text.constrainedJumpFit')}</summary>
              <p className="studio-caption">{l10n('buildPlannerView.text.boundedFsdPower')}</p>
              <div className="studio-form-grid">
                <label>
                  {l10n('buildPlannerView.text.maximumFullFit')}
                  <input
                    aria-label={l10n('buildPlannerView.accessible.maximumFullFit')}
                    type="number"
                    min={1}
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                  />
                </label>
                <label>
                  {l10n('buildPlannerView.text.minimumCargoCapacity')}
                  <input
                    aria-label={l10n('buildPlannerView.accessible.minimumCargoCapacity')}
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
                    if (!next) onError(l10n('buildPlannerView.error.noFeasibleFit'));
                  } catch (e) {
                    onError(localizedErrorText(i18n, e));
                  }
                }}
              >
                {l10n('buildPlannerView.action.findJumpFit')}
              </Button>
              {candidate && (
                <div className="studio-candidate">
                  <p>
                    {l10n('buildPlannerView.text.current')}
                    {stats.range == null
                      ? l10n('common:status.unknown')
                      : l10n('buildPlannerView.text.ly', { value: formatNumber(stats.range) })}{' '}
                    · {formatNumber(stats.cost)} Cr
                  </p>
                  <p>
                    {l10n('buildPlannerView.message.candidate', {
                      value: formatNumber(evaluate(candidate).range),
                      value2: ' ',
                      value3: formatNumber(evaluate(candidate).cost),
                    })}
                  </p>
                  {['core:0', 'core:2'].map((key) => (
                    <p key={key}>{moduleName(candidate.modules[key].moduleId)}</p>
                  ))}
                  <Button
                    onClick={() => {
                      edit(candidate);
                      setProposal(null);
                    }}
                  >
                    {l10n('buildPlannerView.action.applyCandidateDraft')}
                  </Button>
                  <Button variant="ghost" onClick={() => setProposal(null)}>
                    {l10n('buildPlannerView.action.discardCandidate')}
                  </Button>
                </div>
              )}
            </details>
          </section>
          <div className="studio-frame studio-shortcuts">
            <Button variant="outline" onClick={() => exportBuild(true)}>
              {l10n('buildPlannerView.action.exportSlef')}
            </Button>
            <Button
              variant="outline"
              onClick={() => openCommodities('My Cargo', undefined, c?.system?.StarSystem)}
            >
              {l10n('buildPlannerView.action.openCommoditiesMy')}
            </Button>
            <Button variant="outline" onClick={() => useApp.getState().setPage('Mining')}>
              <Boxes size={14} />
              {l10n('buildPlannerView.action.openMining')}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
