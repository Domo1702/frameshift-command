import { text as textValue, type SourceRow } from './source-row';
import type { Engineering } from './generated/Engineering';
import { engineerReferences, engineerReference, engineerKey, commanderRank } from './engineers';
import { engineerServices, moduleNames } from './engineer-services';
import { engineerDistance } from './engineer-distances';
import {
  catalog,
  componentName,
  materialByName,
  materialBySymbol,
  moduleById,
  normalize,
  journalSymbol,
} from './catalog';
import { engineeringRequirements, evaluate, type Assignment, type Build } from './builder';
import { planTrade, tradableMaterials } from './intelligence';
import personal from '../../data/personal-engineering.json';
import type { Commander } from './types';
import {
  englishText,
  LocalizedError,
  type CatalogueKey,
  type CatalogueText,
  type CatalogueValues,
} from './localized-text';

export const plannerReferenceDate = '2026-10-14';
export const focuses = [
  'Jump Range / FSD',
  'Thrusters',
  'Shields',
  'Weapons & Combat',
  'Power Plant',
  'Power Distributor',
  'Armour & Hull',
  'Sensors & Utilities',
  'Other Ship Engineering',
  'Odyssey Suits',
  'Odyssey Weapons',
  'All Engineers',
] as const;
export type Focus = (typeof focuses)[number];
export type EngineerReference = (typeof engineerReferences)[number];
export type ManualCheck = { completed?: boolean; amount?: number; note?: string };
export type Requirement = {
  id: string;
  text: string;
  required?: number;
  current?: number;
  missing?: number;
  met?: boolean;
  evidence: 'Journal confirmed' | 'Manually recorded' | 'Derived' | 'Unknown';
  detail: string;
  action: string;
  conflict?: boolean;
  parent?: string;
};
export type EngineeringGoal = {
  id: string;
  name: string;
  desired: string;
  state: 'active' | 'paused' | 'complete';
  engineers: string[];
  created: string;
  notes: string;
  assignment?: Assignment;
  moduleSource?: string;
  buildId?: string;
  personalRecipe?: number;
};
export type PlannerRecord = {
  schema: 1;
  goals: EngineeringGoal[];
  checks: Record<string, ManualCheck>;
};
export const emptyPlanner = (): PlannerRecord => ({ schema: 1, goals: [], checks: {} });
export const plannerPreference = (id: string | undefined, demo: boolean) =>
  `engineering_goals:${demo ? 'simulated' : 'local'}:${id ?? 'none'}`;
export type PersonalRecipe = {
  equipment: string;
  name: string;
  grade: number | null;
  components: Record<string, number>;
  credits: number;
  engineers: string[];
  source: string;
};
// WHY: the JSON import types each recipe's `components` by its own keys, so the list is read as recipes. The file
// is bundled; engineer-planner.test.ts checks every recipe's fields.
export const personalRecipes = personal.recipes as unknown as PersonalRecipe[];

// Resolve referral aliases in the existing curated reference, not a second catalog.
// Yi Shen is an AND dependency: all three Colonia referral tasks are required.
export function prerequisites(name: string): string[] {
  const r = engineerReference(name);
  if (!r) return [];
  if (r.name === 'Yi Shen') return ['Baltanos', 'Eleanor Bresa', 'Rosa Dayette'];
  const alias = r.meeting.match(/^(.+?) referral/i)?.[1];
  if (!alias) return [];
  const parent = engineerReferences.find(
    (p) => p.name !== name && engineerKey(p.name).includes(engineerKey(alias)),
  );
  return parent ? [parent.name] : [];
}
export const engineerObservation = (c: Commander | undefined, name: string) =>
  Object.values(c?.engineers ?? {}).find((e) => engineerKey(e.Engineer) === engineerKey(name));
export function accessStatus(c: Commander | undefined, name: string) {
  const progress = engineerObservation(c, name)?.Progress;
  // Acquainted and Barred are Frontier states. Missing records are not proof of Locked.
  return progress ?? 'Unknown';
}
export function relevantEngineers(focus: Focus, kind: 'ship' | 'personal') {
  const patterns: Partial<Record<Focus, RegExp>> = {
    'Jump Range / FSD': /^Frame Shift Drive$/,
    Thrusters: /^Thrusters$/,
    Shields: /Shield/,
    'Weapons & Combat': /Laser|Cannon|Missile|Rail|Plasma|Torpedo|Mine Launcher/i,
    'Power Plant': /^Power Plant$/,
    'Power Distributor': /^Power Distributor$/,
    'Armour & Hull': /Armour|Hull/,
    'Sensors & Utilities':
      /Sensor|Scanner|Chaff|Heat Sink|Countermeasure|Point Defence|Life Support/,
    'Other Ship Engineering': /Limpet|Fuel|Refinery|Maintenance|Cargo|Interdictor/,
  };
  const direct = engineerReferences.filter(
    (r) =>
      r.kind === kind &&
      (focus === 'All Engineers' ||
        (kind === 'personal'
          ? personalRecipes.some(
              (p) =>
                p.engineers.includes(r.name) &&
                (focus === 'Odyssey Weapons'
                  ? p.equipment.includes('Tormentor')
                  : p.equipment.includes('Suit')),
            )
          : engineerServices(r.name).some((s) => patterns[focus]?.test(s.name)))),
  );
  const names = new Set<string>(direct.map((r) => r.name));
  const visit = (name: string) => {
    for (const p of prerequisites(name))
      if (!names.has(p)) {
        names.add(p);
        visit(p);
      }
  };
  direct.forEach((r) => visit(r.name));
  return {
    rows: engineerReferences.filter((r) => names.has(r.name) && r.kind === kind),
    direct: new Set(direct.map((r) => r.name)),
  };
}
export function depth(name: string): number {
  return Math.max(0, ...prerequisites(name).map((p) => depth(p) + 1));
}
const finite = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
const checkKey = (name: string, id: string) => `${engineerKey(name)}:${id}`;
export { checkKey };

function measured(c: Commander | undefined, text: string) {
  const stats = c?.companion?.Statistics;
  const distance = /([\d,]+) LY from starting system/i.exec(text);
  if (distance)
    return {
      required: Number(distance[1].replaceAll(',', '')),
      current: finite(stats?.Exploration?.Greatest_Distance_From_Start),
      detail:
        'Statistics: greatest distance from the career starting system, not distance from your current position.',
    };
  if (/mine 500 t/i.test(text))
    return {
      required: 500,
      current: finite(stats?.Mining?.Quantity_Mined),
      detail:
        'Lifetime Statistics mining quantity. This does not establish that a particular commodity was mined.',
    };
  if (/more than 50 markets/i.test(text))
    return {
      required: 51,
      current: finite(stats?.Trading?.Markets_Traded_With),
      detail: 'Lifetime Statistics distinct markets.',
    };
  if (/5 black markets/i.test(text))
    return {
      required: 5,
      current: finite(stats?.Smuggling?.Black_Markets_Traded_With),
      detail: 'Lifetime Statistics distinct black markets.',
    };
  if (/more than 15 bounty vouchers/i.test(text))
    return {
      required: 16,
      current: finite(stats?.Combat?.Bounties_Claimed),
      detail: 'Lifetime Statistics bounty claims.',
    };
  return null;
}
function contribution(
  c: Commander | undefined,
  name: string,
  text: string,
): { required?: number; current?: number } {
  // Ambiguous bond thresholds stay unknown; never choose one of the alternatives.
  if (/unresolved|sell|Travel|Complete|Reach|Visit/i.test(text)) return {};
  const number = text.match(/^([\d,]+)\s/);
  if (!number) return {};
  const required = Number(number[1].replaceAll(',', ''));
  const item = text.slice(number[0].length).replace(/^mined /i, '');
  const credit = /Cr/.test(item),
    type = credit ? (/bounty/i.test(item) ? 'bounty' : 'credits') : null;
  const symbol = materialByName.get(normalize(item))?.symbol;
  const aliases = new Set([normalize(item), symbol ? normalize(symbol) : '']);
  const observed = engineerObservation(c, name);
  const companion = c?.companion;
  const rows = (
    companion
      ? Object.keys(companion)
          .filter(isContributionKey)
          .map((key) => companion[key])
      : []
  ).filter(
    (v) =>
      (typeof v.Engineer === 'string' && v.Engineer
        ? engineerKey(v.Engineer) === engineerKey(name)
        : observed?.EngineerID != null && observed.EngineerID === v.EngineerID) &&
      (credit
        ? normalize(textValue(v.Type) ?? '') === type
        : aliases.has(normalize(textValue(v.Material ?? v.Commodity) ?? '')) &&
          ['commodity', 'materials', 'material'].includes(normalize(textValue(v.Type) ?? ''))),
  );
  // A single absolute counter; no summing duplicate snapshots or mixing factions.
  return { required, current: rows.length === 1 ? finite(rows[0].TotalQuantity) : undefined };
}
/** An `EngineerContribution:<engineer>:…` record key in `Commander.companion`. */
const isContributionKey = (key: string): key is `EngineerContribution:${string}` =>
  key.startsWith('EngineerContribution:');
export function requirements(
  c: Commander | undefined,
  name: string,
  checks: PlannerRecord['checks'] = {},
): Requirement[] {
  const r = engineerReference(name);
  if (!r) return [];
  const status = accessStatus(c, name);
  const result: Requirement[] = [];
  for (const parent of prerequisites(name)) {
    const invitation = ['Invited', 'Acquainted', 'Unlocked'].includes(status);
    const p = engineerReference(parent);
    if (!p) continue; // `prerequisites` names only known engineers.
    result.push({
      id: `referral-${engineerKey(parent)}`,
      parent,
      text: `${parent} referral`,
      met: invitation ? true : undefined,
      evidence: invitation ? 'Derived' : 'Unknown',
      detail:
        p.kind === 'ship'
          ? 'Work toward G3–G4 access with this engineer. The actual referral/invitation establishes completion; rank alone does not.'
          : `Complete the referring engineer’s access and referral task: ${p.referral ?? p.unlock}. All parents are required.`,
      action: `Select ${parent} and complete its referral requirements.`,
    });
  }
  const meeting =
    r.kind === 'ship'
      ? r.meeting
          .split(';')
          .filter((part) => !/referral|^Public$/i.test(part))
          .map((part) => part.trim())
      : [];
  meeting.forEach((text, i) => {
    // Rank conditions are represented separately, preserving any additional permit conditions.
    if (r.rank && /^(exploration|combat|trade|Federal Navy|Empire Outsider)/i.test(text)) return;
    const value = measured(c, text);
    result.push({
      id: `discovery-${i}`,
      text,
      ...value,
      evidence: value?.current != null ? 'Journal confirmed' : 'Unknown',
      detail:
        value?.detail ??
        'The retained journal does not establish this entire condition. Check reputation, permits or activity in game.',
      action: `Complete or verify: ${text}.`,
    });
  });
  if (r.rank && r.minimumRank != null) {
    const current = commanderRank(c, r.rank);
    result.push({
      id: 'rank',
      text: `${r.rank} rank: ${
        r.meeting
          .split(';')
          .find((p) => /exploration|combat|trade|Federal Navy|Empire/i.test(p))
          ?.trim() ?? `rank ${r.minimumRank}`
      }`,
      required: r.minimumRank,
      current,
      evidence: current != null ? 'Journal confirmed' : 'Unknown',
      detail: 'Rank / Promotion record. Numeric values are rank indices, not a percentage.',
      action: `Reach the required ${r.rank} rank.`,
    });
  }
  const delivered = contribution(c, name, r.unlock);
  result.push({
    id: 'unlock',
    text: r.unlock,
    ...delivered,
    evidence: delivered.current != null ? 'Journal confirmed' : 'Unknown',
    detail:
      delivered.required != null
        ? 'EngineerContribution TotalQuantity records delivery. Cargo or material stock alone does not prove delivery.'
        : 'This condition cannot be calculated reliably from the retained evidence; confirm it in game.',
    action:
      delivered.required != null
        ? `Acquire and deliver the remaining requirement to ${r.base}.`
        : `Complete or verify: ${r.unlock}.`,
  });
  if (r.referral) {
    const delivered = contribution(c, name, r.referral);
    result.push({
      id: 'outgoing-referral',
      text: `Referral to next engineer: ${r.referral}`,
      ...delivered,
      evidence: delivered.current != null ? 'Journal confirmed' : 'Unknown',
      detail:
        'This donation refers another engineer; it is separate from gaining access to this workshop.',
      action: `Provide ${r.referral} to ${r.name} for the next referral.`,
    });
  }
  return result.map((row) => {
    const calculated =
      row.current != null && row.required != null ? row.current >= row.required : row.met;
    const manual = checks[checkKey(name, row.id)];
    const inherited = status === 'Unlocked' && row.id !== 'outgoing-referral';
    const authoritative = row.evidence === 'Journal confirmed' || row.evidence === 'Derived';
    if (!authoritative && inherited)
      return {
        ...row,
        met: true,
        evidence: 'Derived',
        detail:
          'The journal records this engineer as Unlocked, establishing past access requirements. Exact delivered quantities are unavailable.',
        conflict: manual?.completed === false,
      };
    if (authoritative)
      return {
        ...row,
        met: calculated,
        missing:
          row.current != null && row.required != null
            ? Math.max(0, row.required - row.current)
            : undefined,
        conflict:
          (manual?.completed != null && calculated != null && manual.completed !== calculated) ||
          (manual?.amount != null && row.current != null && manual.amount !== row.current),
      };
    if (manual && (manual.completed != null || manual.amount != null)) {
      const current = manual.amount;
      const met =
        manual.completed ??
        (current != null && row.required != null ? current >= row.required : undefined);
      return {
        ...row,
        current,
        met,
        missing:
          current != null && row.required != null ? Math.max(0, row.required - current) : undefined,
        evidence: 'Manually recorded',
        detail: manual.note || 'Local note only. This does not establish actual in-game access.',
      };
    }
    return row;
  });
}
export function suggestedOrder(
  c: Commander | undefined,
  rows: EngineerReference[],
  checks: PlannerRecord['checks'],
) {
  // Topological ordering first; distance and observed progress only choose among ready peers.
  const remaining = new Set<string>(rows.map((r) => r.name)),
    output: EngineerReference[] = [];
  const score = (name: string) => [
    accessStatus(c, name) === 'Unlocked' ? 0 : accessStatus(c, name) === 'Invited' ? 1 : 2,
    requirements(c, name, checks).filter((r) => r.met !== true).length,
    engineerDistance(c, name).distance ?? Infinity,
  ];
  while (remaining.size) {
    const ready = rows.filter(
      (r) => remaining.has(r.name) && prerequisites(r.name).every((p) => !remaining.has(p)),
    );
    if (!ready.length) throw new Error('Invalid cyclic engineer reference');
    ready.sort((a, b) => {
      const x = score(a.name),
        y = score(b.name);
      return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || a.name.localeCompare(b.name);
    });
    output.push(ready[0]);
    remaining.delete(ready[0].name);
  }
  return output;
}
export function nextAction(
  c: Commander | undefined,
  name: string,
  checks: PlannerRecord['checks'],
) {
  if (accessStatus(c, name) === 'Barred')
    return 'Check the engineer’s access restrictions in game; recorded status is Barred.';
  const rows = requirements(c, name, checks);
  const conflict = rows.find((r) => r.conflict);
  if (conflict) return `Review conflicting manual and journal evidence: ${conflict.text}.`;
  const pending = rows.find((r) => r.id !== 'outgoing-referral' && r.met !== true);
  return (
    pending?.action ??
    (accessStatus(c, name) === 'Unlocked'
      ? `Visit ${engineerReference(name)?.base} to apply your planned upgrades.`
      : 'Verify the invitation and visit the workshop. Manual checklists do not establish actual access.')
  );
}
export function recordedStock(c: Commander | undefined, name: string): number | undefined {
  const m = materialByName.get(normalize(name)) ?? materialBySymbol.get(name.toLowerCase());
  const row = m ? c?.materials?.[m.symbol] : undefined;
  if (row) return finite(row.count);
  // Odyssey locker and backpack are snapshots; absent entries are not assumed zero.
  let total = 0,
    found = false;
  for (const record of [c?.companion?.ShipLocker, c?.backpack]) {
    if (!record || record.pending_refresh_at) continue;
    for (const group of [record.Items, record.Components, record.Consumables, record.Data])
      for (const item of group ?? []) {
        if (
          [item.Name, item.Name_Localised].some(
            (v) =>
              typeof v === 'string' &&
              normalize(v.replace(/^\$/, '').replace(/_name;?$/i, '')) === normalize(name),
          )
        ) {
          const count = finite(item.Count);
          if (count != null) {
            total += count;
            found = true;
          }
        }
      }
  }
  return found ? total : undefined;
}
export function materialPlan(
  c: Commander | undefined,
  assignment?: Assignment,
  personalRecipe?: number,
  build?: Build,
) {
  const recipe = personalRecipe != null ? personalRecipes[personalRecipe] : undefined;
  const cost =
    recipe?.components ??
    (assignment ? engineeringRequirements(assignment) : build ? evaluate(build).requirements : {});
  return Object.entries(cost)
    .filter(([, qty]) => qty > 0)
    .map(([name, required]) => {
      const material = materialByName.get(normalize(name)),
        owned = recordedStock(c, name),
        missing = owned != null ? Math.max(0, required - owned) : undefined;
      const trades =
        material && missing && missing <= 1000
          ? tradableMaterials
              .filter(
                (m) =>
                  m.category === material.category &&
                  m.symbol !== material.symbol &&
                  (recordedStock(c, m.name) ?? 0) > 0,
              )
              .flatMap((from) => {
                const trade = planTrade(
                  from,
                  material,
                  missing,
                  recordedStock(c, from.name),
                  owned,
                );
                return trade.affordable && trade.fits !== false
                  ? [`${trade.cost} ${from.name} → ${trade.gained} ${name}`]
                  : [];
              })
              .slice(0, 2)
          : [];
      return { name, required, owned, missing, grade: material?.grade, trades };
    });
}
export function buildEngineerPlan(c: Commander | undefined, build: Build) {
  const chosen = new Set<string>();
  for (const assignment of Object.values(build.modules)) {
    const { blueprint, grade } = assignment;
    if (!blueprint || !grade) continue;
    const module = moduleById.get(assignment.moduleId);
    if (!module) continue;
    const engineers = engineerReferences.filter(
      (r) =>
        r.kind === 'ship' &&
        engineerServices(r.name).some(
          (s) => s.name === moduleNames[module.group] && (s.grade ?? 0) >= grade,
        ) &&
        (
          catalog.engineeringModules[module.group]?.blueprints?.[blueprint]?.grades?.[String(grade)]
            ?.engineers ?? []
        ).some((n: string) => engineerKey(n) === engineerKey(r.name)),
    );
    engineers.sort(
      (a, b) =>
        (accessStatus(c, a.name) === 'Unlocked' ? 0 : 1) -
          (accessStatus(c, b.name) === 'Unlocked' ? 0 : 1) ||
        (engineerDistance(c, a.name).distance ?? Infinity) -
          (engineerDistance(c, b.name).distance ?? Infinity),
    );
    if (engineers[0]) chosen.add(engineers[0].name);
  }
  return [...chosen];
}
/** A module choice's name: `labelText` for the screen to translate, `label` in the English master's words. */
const moduleLabel = (key: CatalogueKey, values: CatalogueValues) => ({
  label: englishText({ key, values }),
  labelText: { key, values } satisfies CatalogueText,
});
/** @param name how a module is named in the labels: the English label unless a screen names it in its language */
export function recordedModules(
  c: Commander | undefined,
  builds: Build[],
  name: (symbol: string) => string = componentName,
) {
  const modules: {
    key: string;
    label: string;
    labelText: CatalogueText;
    moduleId: string;
    buildId?: string;
    engineering?: Engineering;
  }[] = [];
  for (const [shipId, ship] of Object.entries(c?.ships ?? {}))
    for (const row of ship.Modules ?? []) {
      const module = catalog.modules.find(
        (m) => !m.preEngineered && m.symbol.toLowerCase() === String(row.Item ?? '').toLowerCase(),
      );
      if (module)
        modules.push({
          key: `ship:${shipId}:${row.Slot}`,
          moduleId: module.id,
          ...moduleLabel('engineering:engineeringPlanner.module.recorded', {
            module: name(module.symbol),
            ship: ship.ShipName || ship.Ship || shipId,
            slot: row.Slot,
          }),
          engineering: row.Engineering,
        });
    }
  for (const [i, row] of (c?.stored_modules ?? []).entries()) {
    const module = catalog.modules.find(
      (m) =>
        !m.preEngineered &&
        m.symbol.toLowerCase() ===
          String(row.Name ?? '')
            .replace(/^\$/, '')
            .replace(/_name;?$/i, '')
            .toLowerCase(),
    );
    if (module)
      modules.push({
        key: `stored:${row.StorageSlot ?? i}`,
        moduleId: module.id,
        ...moduleLabel('engineering:engineeringPlanner.module.stored', {
          module: name(module.symbol),
        }),
      });
  }
  for (const build of builds.filter((b) => b.commanderId === c?.id))
    for (const [slot, a] of Object.entries(build.modules)) {
      const module = moduleById.get(a.moduleId);
      if (module)
        modules.push({
          key: `build:${build.id}:${slot}`,
          moduleId: module.id,
          buildId: build.id,
          ...moduleLabel('engineering:engineeringPlanner.module.planned', {
            module: name(module.symbol),
            build: build.name,
            slot,
          }),
        });
    }
  return modules;
}
export function goalModuleProgress(c: Commander | undefined, goal: EngineeringGoal) {
  if (!goal.assignment || !goal.moduleSource) return null;
  const module = moduleById.get(goal.assignment.moduleId);
  if (!module) return null;
  const recorded = recordedModules(c, []).find(
    (m) => m.key === goal.moduleSource && m.moduleId === module.id,
  );
  const craft = goal.moduleSource.startsWith('ship:')
    ? c?.companion?.[`EngineerCraft:${goal.moduleSource.slice(5)}`]
    : undefined;
  const craftMatches = craft && journalSymbol(craft.Module) === journalSymbol(module.symbol);
  const loadoutTime = goal.moduleSource.startsWith('ship:')
    ? c?.ships[goal.moduleSource.split(':')[1]]?.timestamp
    : undefined;
  const useCraft =
    craftMatches &&
    (!loadoutTime || Date.parse(textValue(craft.timestamp) ?? '') > Date.parse(loadoutTime));
  // The craft event or the loadout's engineering, read by field name.
  const observed: SourceRow | undefined = useCraft ? craft : recorded?.engineering;
  if (!observed)
    return { text: 'Module engineering progress is not recorded for this target.', met: undefined };
  const current = finite(observed.Level),
    quality = finite(observed.Quality),
    blueprint = textValue(observed.BlueprintName ?? observed.Blueprint);
  const matching = blueprint === goal.assignment.blueprint;
  const experimentalMatches =
    !goal.assignment.experimental || observed.ExperimentalEffect === goal.assignment.experimental;
  const complete =
    matching &&
    current != null &&
    current >= (goal.assignment.grade ?? Infinity) &&
    quality === 1 &&
    experimentalMatches;
  return {
    text: `${useCraft ? 'Journal engineering activity' : 'Last loadout snapshot'}: ${blueprint ?? 'unknown blueprint'} G${current ?? '?'}${quality != null && quality <= 1 ? ` · quality ${(quality * 100).toFixed(1)}%` : ''}. ${complete ? 'Target met at that event; review remaining rolls before marking the local goal complete.' : 'Target completion is not established. Review the recorded module and remaining roll budget.'}`,
    met: complete ? true : undefined,
  };
}
export function goalNextAction(
  c: Commander | undefined,
  goal: EngineeringGoal,
  checks: PlannerRecord['checks'],
  build?: Build,
) {
  const names = new Set(goal.engineers);
  const visit = (name: string) => {
    for (const parent of prerequisites(name))
      if (!names.has(parent)) {
        names.add(parent);
        visit(parent);
      }
  };
  goal.engineers.forEach(visit);
  const order = suggestedOrder(
    c,
    engineerReferences.filter((r) => names.has(r.name)),
    checks,
  );
  const unavailable = order.find((r) => accessStatus(c, r.name) !== 'Unlocked');
  if (unavailable) return nextAction(c, unavailable.name, checks);
  if (goal.assignment) {
    const observed = engineerObservation(c, goal.engineers[0]);
    if (typeof observed?.Rank === 'number' && observed.Rank < (goal.assignment.grade ?? 0))
      return `Improve ${goal.engineers[0]} workshop access from G${observed.Rank} to G${goal.assignment.grade}.`;
  }
  const materials = materialPlan(c, goal.assignment, goal.personalRecipe, build),
    missing = materials.find((r) => r.missing != null && r.missing > 0),
    unknown = materials.find((r) => r.owned == null);
  if (missing)
    return `Acquire ${missing.missing} ${missing.name}.${missing.trades[0] ? ` Possible recorded-stock trade: ${missing.trades[0]}.` : ' Open Materials or Traders to plan sourcing.'}`;
  if (unknown)
    return `Verify ${unknown.name} inventory before applying this goal; recorded stock is unknown.`;
  if (goalModuleProgress(c, goal)?.met)
    return 'The matching journal event establishes the module target at that time. Review the remaining roll budget and mark the local goal complete when satisfied.';
  if (goal.buildId && !build)
    return 'Restore or select the linked build; its current material budget is unavailable.';
  return nextAction(c, goal.engineers[0], checks);
}
export function validatePlanner(raw: unknown): PlannerRecord {
  if (raw == null) return emptyPlanner();
  if (typeof raw !== 'object' || Array.isArray(raw))
    throw new LocalizedError('engineering:engineeringPlanner.error.unreadable');
  // WHY: the saved planner is read in its own shape and then checked field by field below; anything else is refused
  // and the stored data kept.
  const value = raw as PlannerRecord;
  if (
    value.schema !== 1 ||
    !Array.isArray(value.goals) ||
    value.goals.length > 200 ||
    !value.checks ||
    typeof value.checks !== 'object' ||
    Array.isArray(value.checks)
  )
    throw new LocalizedError('engineering:engineeringPlanner.error.unsupported');
  const text = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
  const ids = new Set<string>();
  for (const goal of value.goals) {
    if (
      !goal ||
      !text(goal.id, 80) ||
      ids.has(goal.id) ||
      !text(goal.name, 120) ||
      !text(goal.desired, 240) ||
      !text(goal.notes, 1000) ||
      !text(goal.created, 40) ||
      !['active', 'paused', 'complete'].includes(goal.state) ||
      !Array.isArray(goal.engineers) ||
      !goal.engineers.length ||
      goal.engineers.some((n) => !engineerReference(n))
    )
      throw new LocalizedError('engineering:engineeringPlanner.error.invalidGoal');
    ids.add(goal.id);
    if (
      goal.personalRecipe != null &&
      (!Number.isInteger(goal.personalRecipe) || !personalRecipes[goal.personalRecipe])
    )
      throw new LocalizedError('engineering:engineeringPlanner.error.personalRecipeMissing');
    if (goal.assignment) {
      const a = goal.assignment,
        m = moduleById.get(a.moduleId);
      if (
        !m ||
        !a.blueprint ||
        typeof a.grade !== 'number' ||
        !Number.isInteger(a.grade) ||
        a.grade < 1 ||
        a.grade > 5 ||
        !catalog.engineeringModules[m.group]?.blueprints?.[a.blueprint]?.grades?.[
          String(a.grade)
        ] ||
        (a.experimental && !catalog.engineeringModules[m.group]?.specials?.includes(a.experimental))
      )
        throw new LocalizedError('engineering:engineeringPlanner.error.incompatibleUpgrade');
      if (
        a.rollsByGrade &&
        Object.keys(a.rollsByGrade).some((g) => !/^([1-5])$/.test(g) || Number(g) > (a.grade ?? 0))
      )
        throw new LocalizedError('engineering:engineeringPlanner.error.invalidRollBudget');
      engineeringRequirements(a);
    }
  }
  for (const [key, check] of Object.entries(value.checks))
    if (
      !text(key, 180) ||
      !check ||
      typeof check !== 'object' ||
      (check.completed != null && typeof check.completed !== 'boolean') ||
      (check.amount != null && (finite(check.amount) == null || check.amount > 1e9)) ||
      (check.note != null && !text(check.note, 240))
    )
      throw new LocalizedError('engineering:engineeringPlanner.error.invalidCheck');
  return structuredClone(value);
}
