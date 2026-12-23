import { useTranslation } from 'react-i18next';
import { useMemo, useState } from 'react';
import { Check, Wrench } from 'lucide-react';
import { catalog, moduleById, journalSymbol } from '../../lib/catalog';
import {
  compatible,
  engineered,
  engineeringRequirements,
  progressionBudget,
  validateBuildMessages,
  type Assignment,
  type Build,
  type Slot,
} from '../../lib/builder';
import { localizedErrorText } from '../../lib/localized-text';
import { useStudioText } from '../../lib/use-studio-text';
import { engineerReference } from '../../lib/engineers';
import { accessStatus, engineerObservation } from '../../lib/engineer-planner';
import { useEngineeringCopy } from '../../lib/use-engineering-copy';
import { openStudioFeature } from '../../lib/studio-navigation';
import { formatNumber } from '../../lib/utils';
import type { Commander } from '../../lib/types';
import { StudioModal } from './StudioModal';
import { MaterialRequirements } from './MaterialRequirements';
import { Button } from '../ui/button';

export function ModuleConfiguration({
  build,
  slot,
  assignment,
  c,
  demo,
  change,
  apply,
  cancel,
}: {
  build: Build;
  slot: Slot;
  assignment?: Assignment;
  c?: Commander | undefined;
  demo: boolean;
  change: (a?: Assignment) => void;
  apply: () => void;
  cancel: () => void;
}) {
  const { t: l10n, i18n } = useTranslation(['commander', 'common']);
  const studio = useStudioText();
  const engineeringCopy = useEngineeringCopy();
  const moduleNames = studio.moduleNames;
  const [selectedEngineer, setSelectedEngineer] = useState('');
  const candidates = useMemo(
    () =>
      catalog.modules
        .filter((m) => compatible(slot, m))
        .sort(
          (a, b) =>
            a.name.localeCompare(b.name) || b.class - a.class || a.rating.localeCompare(b.rating),
        ),
    [slot],
  );
  const module = assignment ? moduleById.get(assignment.moduleId) : undefined;
  const update = (values: Partial<Assignment>) =>
    assignment && change({ ...assignment, ...values });
  const blueprints = module ? (catalog.engineeringModules[module.group]?.blueprints ?? {}) : {};
  const recipe = blueprints[assignment?.blueprint ?? ''];
  const grades = Object.keys(recipe?.grades ?? {});
  const capable: string[] = recipe?.grades?.[String(assignment?.grade)]?.engineers ?? [];
  const chosen = capable.includes(selectedEngineer) ? selectedEngineer : capable[0];
  let requirements = {},
    issue = '';
  try {
    if (assignment) requirements = engineeringRequirements(assignment);
  } catch (e) {
    issue = localizedErrorText(i18n, e);
  }
  const preview = { ...build, modules: { ...build.modules } };
  if (assignment) preview.modules[slot.id] = assignment;
  else delete preview.modules[slot.id];
  const errors = validateBuildMessages(preview).map(studio.message);
  const modeled = module && assignment ? engineered(module, assignment) : undefined;
  return (
    <StudioModal
      title={l10n('moduleConfiguration.title.moduleConfiguration')}
      onClose={cancel}
      actions={
        <>
          <span className="studio-caption">
            {l10n('moduleConfiguration.text.changesApplyLocal')}
          </span>
          <Button disabled={!!issue || errors.length > 0} onClick={apply}>
            <Check size={18} />
            {l10n('moduleConfiguration.action.applyDraft')}
          </Button>
          <Button variant="outline" onClick={cancel}>
            {l10n('common:actions.cancel')}
          </Button>
        </>
      }
    >
      <h3 className="cyan">
        {module
          ? l10n('moduleConfiguration.heading.slotModule', {
              slot: studio.slot(slot),
              size: slot.size,
              module: `${module.class}${module.rating} ${studio.moduleName(module)}`,
            })
          : l10n('moduleConfiguration.heading.slotEmpty', {
              slot: studio.slot(slot),
              size: slot.size,
            })}
      </h3>
      <label>
        {l10n('moduleConfiguration.text.compatibleModule')}
        <select
          aria-label={l10n('moduleConfiguration.accessible.compatibleModule')}
          value={assignment?.moduleId ?? ''}
          onChange={(e) =>
            change(
              e.target.value ? { moduleId: e.target.value, enabled: true, priority: 1 } : undefined,
            )
          }
        >
          <option value="">{l10n('moduleConfiguration.option.empty')}</option>
          {candidates.map((m) => (
            <option key={m.id} value={m.id}>
              {m.class}
              {m.rating} {studio.moduleName(m)}
              {moduleNames.mount(m.mount) ? ` (${moduleNames.mount(m.mount)})` : ''} ·{' '}
              {formatNumber(m.cost)} Cr
            </option>
          ))}
        </select>
      </label>
      <label>
        {l10n('moduleConfiguration.text.reuseRecordedStored')}
        <select
          aria-label={l10n('moduleConfiguration.accessible.reuseStoredModule')}
          value=""
          onChange={(e) => {
            const record = c?.stored_modules[Number(e.target.value)];
            const match = candidates.find(
              (m) => m.symbol.toLowerCase() === journalSymbol(record?.Name),
            );
            if (match) change({ moduleId: match.id, enabled: true, priority: 1 });
          }}
        >
          <option value="">{l10n('moduleConfiguration.option.chooseCompatibleRecorded')}</option>
          {c?.stored_modules.map((m, i) =>
            candidates.some((v) => v.symbol.toLowerCase() === journalSymbol(m.Name)) ? (
              <option key={i} value={i}>
                {moduleNames.label(m)} ·{' '}
                {m.StarSystem || l10n('moduleConfiguration.option.unknownLocation')}
                {m.EngineerModifications
                  ? l10n('moduleConfiguration.option.observedEngineeringRetained')
                  : ''}
              </option>
            ) : null,
          )}
        </select>
      </label>
      {module && assignment && (
        <>
          {assignment.appliedExperimental && (
            <p className="studio-caption">
              {l10n('moduleConfiguration.text.recordedExperimentalEffect')}
            </p>
          )}
          <div className="studio-module-base">
            {[
              [l10n('moduleConfiguration.base.mass'), `${formatNumber(module.mass)} t`],
              [l10n('moduleConfiguration.base.power'), `${formatNumber(module.power)} MW`],
              [l10n('moduleConfiguration.base.cost'), `${formatNumber(module.cost)} Cr`],
              [l10n('fleetView.text.classRating'), `${module.class}${module.rating}`],
            ].map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <div className="studio-form-grid">
            <label>
              {l10n('moduleConfiguration.text.powerPriority')}
              <select
                aria-label={l10n('moduleConfiguration.accessible.powerPriority')}
                value={assignment.priority}
                onChange={(e) => update({ priority: Number(e.target.value) })}
              >
                {[1, 2, 3, 4, 5].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <label className="studio-check">
              <input
                aria-label={l10n('moduleConfiguration.accessible.moduleEnabled')}
                type="checkbox"
                checked={assignment.enabled}
                onChange={(e) => update({ enabled: e.target.checked })}
              />
              {l10n('moduleConfiguration.text.moduleEnabled')}
            </label>
          </div>
          <label>
            {l10n('moduleConfiguration.text.engineeringBlueprint')}
            <select
              aria-label={l10n('moduleConfiguration.accessible.engineeringBlueprint')}
              value={assignment.blueprint ?? ''}
              onChange={(e) => {
                const key = e.target.value;
                update({
                  blueprint: key || undefined,
                  grade: key ? Number(Object.keys(blueprints[key]?.grades ?? {})[0]) : undefined,
                  experimental: undefined,
                  rolls: 1,
                  rollsByGrade: undefined,
                  quality: undefined,
                });
              }}
            >
              <option value="">{l10n('moduleConfiguration.option.unengineered')}</option>
              {Object.keys(blueprints).map((key) => (
                <option key={key} value={key}>
                  {studio.blueprint(key)}
                </option>
              ))}
            </select>
          </label>
          {assignment.blueprint && (
            <>
              <div className="studio-form-grid">
                <label>
                  {l10n('moduleConfiguration.text.targetGrade')}
                  <select
                    aria-label={l10n('moduleConfiguration.accessible.engineeringGrade')}
                    value={assignment.grade ?? ''}
                    onChange={(e) =>
                      update({
                        grade: Number(e.target.value),
                        rollsByGrade: undefined,
                        quality: undefined,
                      })
                    }
                  >
                    {grades.map((g) => (
                      <option key={g} value={g}>
                        G{g}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {l10n('moduleConfiguration.text.remainingRollsAt')}
                  <input
                    aria-label={l10n('moduleConfiguration.accessible.rollsAtGrade')}
                    type="number"
                    min={1}
                    max={100}
                    value={assignment.rolls ?? 1}
                    onChange={(e) => update({ rolls: Number(e.target.value) })}
                  />
                </label>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => update({ rollsByGrade: progressionBudget(assignment.grade ?? 1) })}
              >
                {l10n('moduleConfiguration.action.planAllGrades')}
              </Button>
              {assignment.rollsByGrade && (
                <div className="studio-rolls">
                  {Object.entries(assignment.rollsByGrade).map(([g, n]) => (
                    <label key={g}>
                      G{g}
                      {l10n('moduleConfiguration.text.remainingRolls')}
                      <input
                        aria-label={l10n('moduleConfiguration.accessible.gRemainingRolls', { g })}
                        type="number"
                        min={0}
                        max={100}
                        value={n}
                        onChange={(e) =>
                          update({
                            rollsByGrade: {
                              ...assignment.rollsByGrade,
                              [g]: Number(e.target.value),
                            },
                          })
                        }
                      />
                    </label>
                  ))}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => update({ rollsByGrade: undefined })}
                  >
                    {l10n('moduleConfiguration.action.useTargetGrade')}
                  </Button>
                </div>
              )}
              <p className="studio-caption">
                {l10n('moduleConfiguration.text.budgetsAssumeRemaining')}
              </p>
            </>
          )}
          <label>
            {l10n('moduleConfiguration.text.experimentalEffectMaterials')}
            <select
              aria-label={l10n('moduleConfiguration.accessible.experimentalEffect')}
              value={assignment.experimental ?? ''}
              onChange={(e) => update({ experimental: e.target.value || undefined })}
            >
              <option value="">{l10n('moduleConfiguration.option.none')}</option>
              {(catalog.engineeringModules[module.group]?.specials ?? []).map((key: string) => (
                <option key={key} value={key}>
                  {studio.experimental(key)}
                </option>
              ))}
            </select>
          </label>
          {assignment.blueprint && (
            <section className="studio-capable">
              <h4>
                <Wrench size={16} />
                {l10n('moduleConfiguration.heading.availableEngineersFor')}
              </h4>
              {capable.map((name) => {
                const max = Math.max(
                  ...Object.entries(recipe.grades)
                    .filter(([, r]) => r.engineers.includes(name))
                    .map(([g]) => Number(g)),
                );
                const observed = engineerObservation(c, name);
                return (
                  <label
                    className={`studio-engineer-choice ${name === chosen ? 'selected' : ''}`}
                    key={name}
                  >
                    <input
                      type="radio"
                      name="studio-engineer"
                      checked={name === chosen}
                      onChange={() => setSelectedEngineer(name)}
                    />
                    <strong>{name}</strong>
                    <span>
                      {engineerReference(name)?.system ||
                        l10n('moduleConfiguration.text.homeUnknown')}
                    </span>
                    <span>{l10n('moduleConfiguration.message.maxG', { max })}</span>
                    <small>
                      {engineeringCopy.progress(accessStatus(c, name))}
                      {observed?.Rank != null
                        ? l10n('moduleConfiguration.text.reputationG', { Rank: observed.Rank })
                        : ''}
                    </small>
                  </label>
                );
              })}
              {!capable.length && <p>{l10n('moduleConfiguration.text.noCatalogEngineer')}</p>}
              <Button
                variant="outline"
                size="sm"
                disabled={!chosen}
                onClick={() =>
                  openStudioFeature('Engineers', c?.id ?? '', demo, {
                    engineer: chosen,
                    assignment,
                  })
                }
              >
                {l10n('moduleConfiguration.action.openEngineering')}
              </Button>
            </section>
          )}
          <h4>{l10n('moduleConfiguration.heading.requiredMaterials')}</h4>
          <MaterialRequirements requirements={requirements} c={c} demo={demo} />
          <details>
            <summary>{l10n('moduleConfiguration.text.engineeringPreviewSupported')}</summary>
            <table>
              <thead>
                <tr>
                  <th>{l10n('moduleConfiguration.text.property')}</th>
                  <th>{l10n('moduleConfiguration.text.catalogBase')}</th>
                  <th>{l10n('moduleConfiguration.text.targetGradeModel')}</th>
                </tr>
              </thead>
              <tbody>
                {(['mass', 'power', 'pgen', 'optmass', 'maxfuel'] as const)
                  .filter((k) => typeof module[k] === 'number')
                  .map((k) => (
                    <tr key={k}>
                      <td>{l10n(`moduleConfiguration.stat.${k}`)}</td>
                      <td>{formatNumber(module[k])}</td>
                      <td>{formatNumber(modeled?.[k])}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            <p>
              {l10n('moduleConfiguration.text.speedBoostRotation')}{' '}
              <strong>{l10n('moduleConfiguration.text.notModelled')}</strong>
              {l10n('moduleConfiguration.text.fullTargetGrade')}
            </p>
          </details>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              openStudioFeature('Components', c?.id ?? '', demo, { moduleId: module.id })
            }
          >
            {l10n('moduleConfiguration.action.findWhereBuy')}
          </Button>
        </>
      )}
      {issue && <p role="alert">{issue}</p>}
      {errors.map((e) => (
        <p className="error-line" key={e}>
          {e}
        </p>
      ))}
    </StudioModal>
  );
}
