import { useMemo, useState } from 'react';
import { Check, Wrench } from 'lucide-react';
import {
  catalog,
  moduleById,
  componentName,
  engineeringName,
  journalSymbol,
} from '../../lib/catalog';
import {
  compatible,
  engineered,
  engineeringRequirements,
  progressionBudget,
  validateBuild,
  type Assignment,
  type Build,
  type Slot,
} from '../../lib/builder';
import { engineerReference } from '../../lib/engineers';
import { accessStatus, engineerObservation } from '../../lib/engineer-planner';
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
  c?: Commander;
  demo: boolean;
  change: (a?: Assignment) => void;
  apply: () => void;
  cancel: () => void;
}) {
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
    issue = String(e);
  }
  const preview = { ...build, modules: { ...build.modules } };
  if (assignment) preview.modules[slot.id] = assignment;
  else delete preview.modules[slot.id];
  const errors = validateBuild(preview);
  const modeled = module && assignment ? engineered(module, assignment) : undefined;
  return (
    <StudioModal
      title="Module Configuration"
      onClose={cancel}
      actions={
        <>
          <span className="studio-caption">Changes apply to this local draft only.</span>
          <Button disabled={!!issue || errors.length > 0} onClick={apply}>
            <Check size={18} />
            Apply to Draft
          </Button>
          <Button variant="outline" onClick={cancel}>
            Cancel
          </Button>
        </>
      }
    >
      <h3 className="cyan">
        {slot.name} · class {slot.size}{' '}
        {module ? `— ${module.class}${module.rating} ${module.name}` : '— Empty slot'}
      </h3>
      <label>
        Compatible module
        <select
          aria-label="Compatible module"
          value={assignment?.moduleId ?? ''}
          onChange={(e) =>
            change(
              e.target.value ? { moduleId: e.target.value, enabled: true, priority: 1 } : undefined,
            )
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
      <label>
        Reuse recorded stored module (base fit only)
        <select
          aria-label="Reuse stored module"
          value=""
          onChange={(e) => {
            const record = c?.stored_modules[Number(e.target.value)];
            const match = candidates.find(
              (m) => m.symbol.toLowerCase() === journalSymbol(record?.Name ?? record?.Item),
            );
            if (match) change({ moduleId: match.id, enabled: true, priority: 1 });
          }}
        >
          <option value="">Choose a compatible recorded module…</option>
          {c?.stored_modules.map((m, i) =>
            candidates.some((v) => v.symbol.toLowerCase() === journalSymbol(m.Name ?? m.Item)) ? (
              <option key={i} value={i}>
                {componentName(m)} · {m.StarSystem || 'Unknown location'}
                {m.Engineering || m.EngineerModifications
                  ? ' · observed engineering retained in inventory, not applied'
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
              The recorded experimental effect is already fitted. Its materials are counted only if
              you select a different effect.
            </p>
          )}
          <div className="studio-module-base">
            {[
              ['Base Mass', `${formatNumber(module.mass)} t`],
              ['Base Power', `${formatNumber(module.power)} MW`],
              ['Base Cost', `${formatNumber(module.cost)} Cr`],
              ['Class / Rating', `${module.class}${module.rating}`],
            ].map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <div className="studio-form-grid">
            <label>
              Power priority
              <select
                aria-label="Power priority"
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
                aria-label="Module enabled"
                type="checkbox"
                checked={assignment.enabled}
                onChange={(e) => update({ enabled: e.target.checked })}
              />
              Module enabled
            </label>
          </div>
          <label>
            Engineering blueprint
            <select
              aria-label="Engineering blueprint"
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
              <option value="">Unengineered</option>
              {Object.keys(blueprints).map((key) => (
                <option key={key} value={key}>
                  {engineeringName(key)}
                </option>
              ))}
            </select>
          </label>
          {assignment.blueprint && (
            <>
              <div className="studio-form-grid">
                <label>
                  Target grade
                  <select
                    aria-label="Engineering grade"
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
                  Remaining rolls at target grade
                  <input
                    aria-label="Rolls at this grade"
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
                Plan all grades · G5 engineer reputation
              </Button>
              {assignment.rollsByGrade && (
                <div className="studio-rolls">
                  {Object.entries(assignment.rollsByGrade).map(([g, n]) => (
                    <label key={g}>
                      G{g} remaining rolls
                      <input
                        aria-label={`G${g} remaining rolls`}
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
                    Use target-grade budget only
                  </Button>
                </div>
              )}
              <p className="studio-caption">
                Budgets assume remaining rolls, not guaranteed outcomes or engineer access. Zero
                marks a completed grade.
              </p>
            </>
          )}
          <label>
            Experimental effect (materials only)
            <select
              aria-label="Experimental effect"
              value={assignment.experimental ?? ''}
              onChange={(e) => update({ experimental: e.target.value || undefined })}
            >
              <option value="">None</option>
              {(catalog.engineeringModules[module.group]?.specials ?? []).map((key: string) => (
                <option key={key} value={key}>
                  {catalog.specials[key]?.name ?? key}
                </option>
              ))}
            </select>
          </label>
          {assignment.blueprint && (
            <section className="studio-capable">
              <h4>
                <Wrench size={16} />
                Available Engineers For This Blueprint & Grade
              </h4>
              {capable.map((name) => {
                const max = Math.max(
                  ...Object.entries(recipe.grades)
                    .filter(([, r]: [string, any]) => r.engineers?.includes(name))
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
                    <span>{engineerReference(name)?.system || 'Home unknown'}</span>
                    <span>Max G{max}</span>
                    <small>
                      {accessStatus(c, name)}
                      {observed?.Rank != null ? ` · reputation G${observed.Rank}` : ''}
                    </small>
                  </label>
                );
              })}
              {!capable.length && <p>No catalog engineer supports this blueprint and grade.</p>}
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
                Open in Engineering
              </Button>
            </section>
          )}
          <h4>Required Materials</h4>
          <MaterialRequirements requirements={requirements} c={c} demo={demo} />
          <details>
            <summary>Engineering Preview · Supported Model</summary>
            <table>
              <thead>
                <tr>
                  <th>Property</th>
                  <th>Catalog Base</th>
                  <th>Target Grade Model</th>
                </tr>
              </thead>
              <tbody>
                {(['mass', 'power', 'pgen', 'optmass', 'maxfuel'] as const)
                  .filter((k) => typeof module[k] === 'number')
                  .map((k) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td>{formatNumber(module[k])}</td>
                      <td>{formatNumber(modeled?.[k])}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            <p>
              Speed, boost, rotation, DPS, resistance, thermals and experimental statistic changes:{' '}
              <strong>NOT MODELLED</strong>. Full target-grade estimates are not an exact
              reproduction of a partially engineered module.
            </p>
          </details>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              openStudioFeature('Components', c?.id ?? '', demo, { moduleId: module.id })
            }
          >
            View Component Search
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
