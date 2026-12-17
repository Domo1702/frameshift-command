import { text as textValue, type SourceRow } from './source-row';
import type { Engineering } from './generated/Engineering';
import { engineerReferences, engineerReference, engineerKey, commanderRank } from './engineers';
import { engineerServices, moduleNames } from './engineer-services';
import { engineerDistance } from './engineer-distances';
import {
  catalog,
  componentName,
  engineeringName,
  journalSlotText,
  shipName,
  materialByName,
  materialBySymbol,
  moduleById,
  normalize,
  journalSymbol,
} from './catalog';
import {
  engineeringRequirements,
  evaluate,
  slotsFor,
  type Assignment,
  type Build,
} from './builder';
import { planTrade, tradableMaterials } from './intelligence';
import personal from '../../data/personal-engineering.json';
import type { Commander } from './types';
import { englishText, LocalizedError, type CatalogueKey } from './localized-text';
import { isOneOf } from './closed-sets';
import { findGameTerm } from '../localization/terminology/resolve';
import { gameTerms } from '../localization/terminology/registry';
import eddi from '../localization/terminology/eddi.json';

/** A material or commodity in planner copy, by the English name it is shown with; `id` finds its game name. */
export type PlannerGood = {
  readonly good: string;
  readonly id: string;
  readonly material?: boolean;
};
/** A journal blueprint name (`FSD_LongRange`) in planner copy, shown as `english` until it is translated. */
export type PlannerBlueprint = { readonly blueprint: string; readonly english: string };
/** A combat rank (`Dangerous`) in planner copy. */
export type PlannerCombatRank = { readonly combatRank: string };
/** A quantity the screen groups in its language's digits (`5,000`, `5.000`). */
export type PlannerNumber = { readonly number: number };
export type PlannerValue =
  | string
  | number
  | PlannerCopy
  | PlannerGood
  | PlannerBlueprint
  | PlannerCombatRank
  | PlannerNumber
  | readonly PlannerValue[];
const englishNumber = new Intl.NumberFormat('en-IE', { maximumFractionDigits: 1 });
/**
 * Planner copy for the screen to show in its language: a catalogue key whose values may themselves be copy, game terms
 * the screen names, or a list of them joined by commas. {@link plannerEnglish} reads it in the English master's words.
 */
export type PlannerCopy = {
  readonly key: CatalogueKey;
  readonly values?: Readonly<Record<string, PlannerValue>>;
};
/** Whether planner copy is a list of values. */
export const isPlannerList = (value: PlannerValue): value is readonly PlannerValue[] =>
  Array.isArray(value);
const copy = (key: CatalogueKey, values?: Record<string, PlannerValue>): PlannerCopy => ({
  key,
  values,
});
/** Planner copy in the English master's words. */
export function plannerEnglish(value: PlannerValue): string {
  if (typeof value !== 'object') return String(value);
  if (isPlannerList(value)) return value.map(plannerEnglish).join(', ');
  if ('key' in value)
    return englishText({
      key: value.key,
      values: Object.fromEntries(
        Object.entries(value.values ?? {}).map(([name, v]) => [name, plannerEnglish(v)]),
      ),
    });
  if ('good' in value) return value.good;
  if ('blueprint' in value) return value.english;
  if ('number' in value) return englishNumber.format(value.number);
  return value.combatRank;
}
/** The reference's names for goods the game names otherwise (`Meta Alloy` is the commodity `MetaAlloys`). */
const goodAliases: Readonly<Record<string, string>> = {
  'Meta Alloy': 'MetaAlloys',
  'Sensor Fragments': 'UnknownEnergySource',
  'Xihe Companions': 'XiheCompanions',
  'Occupied Escape Pods': 'OccupiedCryoPod',
};
/**
 * A reference condition (`1 Meta Alloy`, `10 mined Painite`) as copy naming its good, when it is an amount of a
 * material or commodity the game names; any other condition is reference prose and stays as it reads.
 */
export function conditionCopy(text: string): PlannerValue {
  if (Object.hasOwn(referencePhrases, text)) return copy(referencePhrases[text]);
  for (const [pattern, key, name] of referencePatterns) {
    const found = pattern.exec(text)?.[1];
    if (found)
      return copy(key, {
        [name]: name === 'distance' ? { number: Number(found.replace(/,/g, '')) } : found,
      });
  }
  const rank = rankCondition(text, true);
  if (rank !== text) return rank;
  const match = /^([\d,]+) (mined )?(.+)$/.exec(text);
  if (!match) return text;
  const [, amount, mined, good] = match;
  const id = goodAliases[good] ?? good;
  const material = !findGameTerm('commodity', id) && !!findGameTerm('material', id);
  if (!material && !findGameTerm('commodity', id)) return text;
  return copy(
    mined
      ? 'engineering:engineeringPlanner.good.minedAmount'
      : 'engineering:engineeringPlanner.good.amount',
    { amount, good: { good, id, material } },
  );
}
/**
 * A whole reference line (`Qwent referral; 5,000 LY from starting system`) as copy: each condition named by
 * {@link conditionCopy}. A line the reference writes as one condition (`Federal combat bonds: …; source conditions
 * unresolved`) stays whole.
 */
export function referenceCopy(text: string): PlannerValue {
  if (Object.hasOwn(referencePhrases, text)) return conditionCopy(text);
  const [first, ...rest] = text.split('; ');
  if (!rest.length) return conditionCopy(text);
  return copy('engineering:engineerReference.list', {
    first: conditionCopy(first),
    rest: referenceCopy(rest.join('; ')),
  });
}
/** The engineer reference's conditions (`engineers.ts`), worded the same in every language's catalogue. */
const referencePhrases: Readonly<Record<string, CatalogueKey>> = {
  Public: 'engineering:engineerReference.phrase.public',
  permit: 'engineering:engineerReference.phrase.permit',
  'more than 15 bounty vouchers': 'engineering:engineerReference.phrase.bountyVouchers15',
  'trade at 5 black markets': 'engineering:engineerReference.phrase.blackMarkets5',
  'Eurybia Blue Mafia cordial/friendly': 'engineering:engineerReference.phrase.eurybiaBlueMafia',
  'more than 50 federal combat bonds': 'engineering:engineerReference.phrase.federalBonds50',
  'Federation friendly': 'engineering:engineerReference.phrase.federationFriendly',
  'Empire friendly': 'engineering:engineerReference.phrase.empireFriendly',
  'Sirius Corporation invitation and permit':
    'engineering:engineerReference.phrase.siriusInvitationPermit',
  'trade at more than 50 markets': 'engineering:engineerReference.phrase.markets50',
  'mine 500 t ore': 'engineering:engineerReference.phrase.mine500',
  'Alliance friendly, Alioth Independents allied':
    'engineering:engineerReference.phrase.allianceAlioth',
  'Colonia Council friendly': 'engineering:engineerReference.phrase.coloniaFriendly',
  '100 LY shuttle travel': 'engineering:engineerReference.phrase.shuttle100',
  '10 surface conflict zones': 'engineering:engineerReference.phrase.surfaceCz10',
  '10 Restore/Reactivation missions': 'engineering:engineerReference.phrase.restoreMissions10',
  'sell 5 Opinion Polls': 'engineering:engineerReference.phrase.opinionPolls5',
  'sell 5 Smear Campaign Plans': 'engineering:engineerReference.phrase.smearCampaign5',
  '6 covert theft/heist missions': 'engineering:engineerReference.phrase.covertMissions6',
  'sell 20 total Biological Sample/Employee Genetic Data/Genetic Research':
    'engineering:engineerReference.phrase.geneticData20',
  'sell 15 total Multimedia/Classic Entertainment/Cat Media':
    'engineering:engineerReference.phrase.entertainment15',
  'Sirius Corporation unfriendly or lower': 'engineering:engineerReference.phrase.siriusUnfriendly',
  'Visit 5 Colonia settlements': 'engineering:engineerReference.phrase.coloniaSettlements5',
  'Sell 10 Culinary/Cocktail Recipes in Colonia': 'engineering:engineerReference.phrase.recipes10',
  'Complete Baltanos/Bresa/Dayette referrals':
    'engineering:engineerReference.phrase.coloniaReferrals',
  '100,000 Cr bounty vouchers': 'engineering:engineerReference.phrase.bountyVouchersCr',
  '500,000 Cr': 'engineering:engineerReference.phrase.credits500k',
  'Federal combat bonds: 100,000 or 1,000,000 Cr; source conditions unresolved':
    'engineering:engineerReference.phrase.federalBondsLow',
  'Federal combat bonds: 1,000,000 or 10,000,000 Cr; source conditions unresolved':
    'engineering:engineerReference.phrase.federalBondsHigh',
  'No further referral requirement listed':
    'engineering:engineerReference.phrase.noFurtherReferral',
  'Referral tasks establish invitation': 'engineering:engineerReference.phrase.referralTasks',
  'Travel at least 100 LY in Apex shuttles': 'engineering:engineerReference.phrase.shuttleApex',
  'Complete 10 surface conflict zones': 'engineering:engineerReference.phrase.surfaceCzComplete',
  'Complete 10 Restore or Reactivation missions':
    'engineering:engineerReference.phrase.restoreComplete',
  'Sell 5 Opinion Polls to bartenders': 'engineering:engineerReference.phrase.opinionPollsBar',
  'Sell 5 Smear Campaign Plans to bartenders':
    'engineering:engineerReference.phrase.smearCampaignBar',
  'Complete 6 Covert Theft or Covert Heist missions':
    'engineering:engineerReference.phrase.covertComplete',
  'Sell 20 total Biological Samples, Employee Genetic Data or Genetic Research to bartenders':
    'engineering:engineerReference.phrase.geneticDataBar',
  'Sell 15 total Multimedia Entertainment, Classic Entertainment or Cat Media to bartenders':
    'engineering:engineerReference.phrase.entertainmentBar',
  'Reach Unfriendly reputation or lower with Sirius Corporation':
    'engineering:engineerReference.phrase.siriusUnfriendlyReach',
  'Visit 5 settlements in the Colonia system': 'engineering:engineerReference.phrase.coloniaVisit',
  'Sell 10 total Culinary Recipes or Cocktail Recipes to stations in Colonia':
    'engineering:engineerReference.phrase.recipesStations',
  'Reach Friendly reputation with Colonia Council':
    'engineering:engineerReference.phrase.coloniaFriendlyReach',
  'Complete the referral tasks for Baltanos, Eleanor Bresa and Rosa Dayette':
    'engineering:engineerReference.phrase.coloniaReferralTasks',
};
const referencePatterns: readonly (readonly [RegExp, CatalogueKey, string])[] = [
  [/^(.+) referral$/, 'engineering:engineerReference.referralFrom', 'engineer'],
  [/^([\d,]+) LY from starting system$/, 'engineering:engineerReference.fromStart', 'distance'],
  [/^(.+) permit$/, 'engineering:engineerReference.systemPermit', 'system'],
  [/^(.+) invitation$/, 'engineering:engineerReference.invitation', 'faction'],
];
/** A material the planner counts, by its catalogue name. */
const materialTerm = (name: string): PlannerGood => ({ good: name, id: name, material: true });

/** The engineering types the reference names that EDDI names otherwise. */
const typeAliases: Readonly<Record<string, string>> = { 'Guardian Shard Cannon': 'ShardCannon' };
const flat = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
const moduleKinds = eddi.categories.module;
const kindByName = new Map(
  Object.entries(moduleKinds.entries).map(([kind, row]) => [flat(row.english), kind]),
);
// A symbol FrameShift's module terms know stands for its kind: EDDI also lists fighter weapons and Guardian parts
// under a kind, and those have no term to name them by.
const kindSymbol = new Map<string, string>();
for (const [symbol, kind] of Object.entries(moduleKinds.symbols))
  if (!kindSymbol.has(kind) && findGameTerm('module', symbol)) kindSymbol.set(kind, symbol);
/**
 * A module of an engineering type the reference names (`Frame Shift Drive`): a journal symbol of that kind and the
 * reference's English name, for a screen to name the type in its language (`useModuleNames().name`). Undefined for a
 * type no module kind matches (`Armour`, Odyssey upgrades).
 */
export function engineeringTypeModule(english: string) {
  const kind = typeAliases[english] ?? kindByName.get(flat(english));
  // A kind EDDI lists no symbol for (the AFMU) is found by its English name among FrameShift's module terms.
  const symbol =
    (kind && kindSymbol.get(kind)) ??
    gameTerms('module').find((term) => flat(term.english) === flat(english))?.id;
  return symbol ? { symbol, name: english } : undefined;
}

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
  required?: number;
  current?: number;
  missing?: number;
  met?: boolean;
  evidence: 'Journal confirmed' | 'Manually recorded' | 'Derived' | 'Unknown';
  /** The requirement, why it is judged so, and what to do, for the screen to show in its language. */
  copy: {
    readonly text: PlannerValue;
    readonly detail: PlannerValue;
    readonly action: PlannerValue;
  };
  conflict?: boolean;
  parent?: string;
};
/** A requirement's words as copy. */
const worded = (text: PlannerValue, detail: PlannerValue, action: PlannerValue) => ({
  copy: { text, detail, action },
});
/** The catalogue name of each focus; the focus itself stays English, as saved goals and the unlock tree read it. */
export const focusKeys = {
  'Jump Range / FSD': 'engineering:engineeringWorkbench.focus.jumpRange',
  Thrusters: 'engineering:engineeringWorkbench.focus.thrusters',
  Shields: 'engineering:engineeringWorkbench.focus.shields',
  'Weapons & Combat': 'engineering:engineeringWorkbench.focus.weapons',
  'Power Plant': 'engineering:engineeringWorkbench.focus.powerPlant',
  'Power Distributor': 'engineering:engineeringWorkbench.focus.powerDistributor',
  'Armour & Hull': 'engineering:engineeringWorkbench.focus.armour',
  'Sensors & Utilities': 'engineering:engineeringWorkbench.focus.sensors',
  'Other Ship Engineering': 'engineering:engineeringWorkbench.focus.otherShip',
  'Odyssey Suits': 'engineering:engineeringWorkbench.focus.odysseySuits',
  'Odyssey Weapons': 'engineering:engineeringWorkbench.focus.odysseyWeapons',
  'All Engineers': 'engineering:engineeringWorkbench.focus.allEngineers',
} as const satisfies Record<Focus, CatalogueKey>;
/**
 * What kind of goal FrameShift made, so the screen words its name, aim and notes in the display language:
 * - `upgrade`: a planned upgrade, named by the upgrade itself;
 * - `draftUpgrade`: the same, sent from a Ships & Builds draft;
 * - `focusUnlock` / `engineerUnlock`: unlocking a focus's engineers, or `engineers[0]`;
 * - `buildEngineering`: applying the engineering a saved build plans, by the build's name when the goal was made.
 */
export type GoalWording =
  | { readonly kind: 'upgrade' }
  | { readonly kind: 'draftUpgrade' }
  | { readonly kind: 'focusUnlock'; readonly focus: Focus }
  | { readonly kind: 'engineerUnlock' }
  | { readonly kind: 'buildEngineering'; readonly build: string };
export type EngineeringGoal = {
  id: string;
  /**
   * `name`, `desired` and `notes` are the commander's own words, empty where `wording` gives FrameShift's. Goals saved
   * before `wording` hold FrameShift's English words here instead, and keep showing them.
   */
  name: string;
  desired: string;
  state: 'active' | 'paused' | 'complete';
  engineers: string[];
  created: string;
  notes: string;
  wording?: GoalWording;
  assignment?: Assignment;
  moduleSource?: string;
  buildId?: string;
  personalRecipe?: number;
};
/** A goal's name, aim and notes as copy: the commander's own words where they gave them, else FrameShift's. */
export type GoalCopy = {
  readonly name: PlannerValue;
  readonly desired: PlannerValue;
  readonly notes: PlannerValue;
};
/**
 * A goal's words, see {@link GoalCopy}. `moduleLabel` names the upgraded module; by default in English.
 */
export function goalCopy(
  goal: EngineeringGoal,
  moduleLabel: (symbol: string) => string = componentName,
): GoalCopy {
  const words = goal.wording ? wordingCopy(goal, goal.wording, moduleLabel) : undefined;
  return {
    name: goal.name || (words?.name ?? ''),
    desired: goal.desired || (words?.desired ?? ''),
    notes: goal.notes || (words?.notes ?? ''),
  };
}
function wordingCopy(
  goal: EngineeringGoal,
  wording: GoalWording,
  moduleLabel: (symbol: string) => string,
): GoalCopy {
  switch (wording.kind) {
    case 'upgrade': {
      const upgrade = upgradeCopy(goal, moduleLabel);
      return { name: upgrade, desired: upgrade, notes: '' };
    }
    case 'draftUpgrade':
      return {
        name: copy('engineering:engineeringGoal.name.draftUpgrade'),
        desired: upgradeCopy(goal, moduleLabel),
        notes: '',
      };
    case 'focusUnlock':
      return {
        name: copy('engineering:engineeringGoal.name.focusUnlock', {
          focus: copy(focusKeys[wording.focus]),
        }),
        desired: copy('engineering:engineeringGoal.desired.unlock'),
        notes: '',
      };
    case 'engineerUnlock':
      return {
        name: copy('engineering:engineeringGoal.name.engineerUnlock', {
          engineer: goal.engineers[0] ?? '',
        }),
        desired: copy('engineering:engineeringGoal.desired.unlock'),
        notes: '',
      };
    case 'buildEngineering':
      return {
        name: copy('engineering:engineeringGoal.name.buildEngineering', { build: wording.build }),
        desired: copy('engineering:engineeringGoal.desired.buildEngineering', {
          build: wording.build,
        }),
        notes: copy('engineering:engineeringGoal.notes.buildEngineering'),
      };
  }
}
/** A planned upgrade in words: the personal recipe, or the blueprint, grade and experimental on the module. */
function upgradeCopy(goal: EngineeringGoal, moduleLabel: (symbol: string) => string): PlannerValue {
  const recipe = goal.personalRecipe != null ? personalRecipes[goal.personalRecipe] : undefined;
  if (recipe) return `${recipe.name} · ${recipe.equipment}`;
  const a = goal.assignment;
  if (!a?.blueprint) return '';
  const module = moduleById.get(a.moduleId);
  const values = {
    blueprint: { blueprint: a.blueprint, english: engineeringName(a.blueprint) },
    grade: a.grade ?? '',
    module: module ? moduleLabel(module.symbol) : '',
  };
  return a.experimental
    ? copy('engineering:engineeringGoal.desired.upgradeExperimental', {
        ...values,
        experimental: catalog.specials[a.experimental]?.name ?? engineeringName(a.experimental),
      })
    : copy('engineering:engineeringGoal.desired.upgrade', values);
}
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
      detail: copy('engineering:engineeringPlanner.measured.distance'),
    };
  if (/mine 500 t/i.test(text))
    return {
      required: 500,
      current: finite(stats?.Mining?.Quantity_Mined),
      detail: copy('engineering:engineeringPlanner.measured.mining'),
    };
  if (/more than 50 markets/i.test(text))
    return {
      required: 51,
      current: finite(stats?.Trading?.Markets_Traded_With),
      detail: copy('engineering:engineeringPlanner.measured.markets'),
    };
  if (/5 black markets/i.test(text))
    return {
      required: 5,
      current: finite(stats?.Smuggling?.Black_Markets_Traded_With),
      detail: copy('engineering:engineeringPlanner.measured.blackMarkets'),
    };
  if (/more than 15 bounty vouchers/i.test(text))
    return {
      required: 16,
      current: finite(stats?.Combat?.Bounties_Claimed),
      detail: copy('engineering:engineeringPlanner.measured.bounties'),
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
const rankCategories: Readonly<Record<string, CatalogueKey>> = {
  Exploration: 'engineering:engineeringPlanner.rank.category.exploration',
  Combat: 'engineering:engineeringPlanner.rank.category.combat',
  Trade: 'engineering:engineeringPlanner.rank.category.trade',
  Federation: 'engineering:engineeringPlanner.rank.category.federation',
  Empire: 'engineering:engineeringPlanner.rank.category.empire',
};
/** A reference rank category (`Exploration`) as copy. */
const rankCategory = (rank: string): PlannerValue =>
  Object.hasOwn(rankCategories, rank) ? copy(rankCategories[rank]) : rank;
/** Each rank condition: its pattern, its key after the rank category, and its key standing alone. */
const rankConditions: readonly (readonly [RegExp, CatalogueKey, CatalogueKey])[] = [
  [
    /^exploration (.+)$/,
    'engineering:engineeringPlanner.rank.condition.exploration',
    'engineering:engineerReference.rankExploration',
  ],
  [
    /^combat (.+)$/,
    'engineering:engineeringPlanner.rank.condition.combat',
    'engineering:engineerReference.rankCombat',
  ],
  [
    /^trade (.+)$/,
    'engineering:engineeringPlanner.rank.condition.trade',
    'engineering:engineerReference.rankTrade',
  ],
  [
    /^Federal Navy (.+)$/,
    'engineering:engineeringPlanner.rank.condition.federalNavy',
    'engineering:engineerReference.rankFederalNavy',
  ],
  [
    /^Imperial Navy (.+)$/,
    'engineering:engineeringPlanner.rank.condition.imperialNavy',
    'engineering:engineerReference.rankImperialNavy',
  ],
];
/** A reference meeting condition that is a rank (`exploration Scout`, `Imperial Navy Outsider`). */
const rankConditionPattern = /^(exploration|combat|trade|Federal Navy|Imperial Navy) /i;
/**
 * A reference rank condition (`exploration Scout`) as copy; combat ranks are game terms with translations.
 * `alone` names the category too, for a condition shown without the planner's rank heading.
 */
function rankCondition(text: string, alone = false): PlannerValue {
  for (const [pattern, key, aloneKey] of rankConditions) {
    const rank = pattern.exec(text)?.[1];
    if (rank)
      return copy(alone ? aloneKey : key, {
        rank: /^combat /.test(text) ? { combatRank: rank } : rank,
      });
  }
  return text;
}
export function requirements(
  c: Commander | undefined,
  name: string,
  checks: PlannerRecord['checks'] = {},
): Requirement[] {
  const r = engineerReference(name);
  if (!r) return [];
  const status = accessStatus(c, name);
  const rows = [
    ...referralRequirements(name, status),
    ...meetingRequirements(c, r),
    ...rankRequirements(c, r),
    unlockRequirement(c, name, r),
    ...outgoingReferralRequirements(c, name, r),
  ];
  return rows.map((row) => judgedRequirement(row, status, checks[checkKey(name, row.id)]));
}
/** The referral each prerequisite engineer gives; an invitation or later progress proves it was given. */
function referralRequirements(name: string, status: string): Requirement[] {
  const invitation = ['Invited', 'Acquainted', 'Unlocked'].includes(status);
  return prerequisites(name).flatMap((parent): Requirement[] => {
    const p = engineerReference(parent);
    if (!p) return []; // `prerequisites` names only known engineers.
    return [
      {
        id: `referral-${engineerKey(parent)}`,
        parent,
        met: invitation ? true : undefined,
        evidence: invitation ? 'Derived' : 'Unknown',
        ...worded(
          copy('engineering:engineeringPlanner.requirement.referral', { engineer: parent }),
          p.kind === 'ship'
            ? copy('engineering:engineeringPlanner.requirement.referralShipDetail')
            : copy('engineering:engineeringPlanner.requirement.referralPersonalDetail', {
                task: conditionCopy(p.referral ?? p.unlock),
              }),
          copy('engineering:engineeringPlanner.requirement.referralAction', { engineer: parent }),
        ),
      },
    ];
  });
}
/** A ship engineer's meeting conditions other than its referral and rank, measured from the journal where it can be. */
function meetingRequirements(c: Commander | undefined, r: EngineerReference): Requirement[] {
  const meeting =
    r.kind === 'ship'
      ? r.meeting
          .split(';')
          .filter((part) => !/referral|^Public$/i.test(part))
          .map((part) => part.trim())
      : [];
  return meeting.flatMap((text, i): Requirement[] => {
    // Rank conditions are represented separately, preserving any additional permit conditions.
    if (r.rank && rankConditionPattern.test(text)) return [];
    const value = measured(c, text);
    return [
      {
        id: `discovery-${i}`,
        required: value?.required,
        current: value?.current,
        evidence: value?.current != null ? 'Journal confirmed' : 'Unknown',
        ...worded(
          conditionCopy(text),
          value?.detail ?? copy('engineering:engineeringPlanner.requirement.conditionDetail'),
          copy('engineering:engineeringPlanner.requirement.completeOrVerify', {
            condition: conditionCopy(text),
          }),
        ),
      },
    ];
  });
}
/** The minimum rank an engineer asks for, against the commander's recorded rank. */
function rankRequirements(c: Commander | undefined, r: EngineerReference): Requirement[] {
  if (!r.rank || r.minimumRank == null) return [];
  const current = commanderRank(c, r.rank);
  const condition = r.meeting
    .split(';')
    .map((part) => part.trim())
    .find((part) => rankConditionPattern.test(part));
  const category = rankCategory(r.rank);
  return [
    {
      id: 'rank',
      required: r.minimumRank,
      current,
      evidence: current != null ? 'Journal confirmed' : 'Unknown',
      ...worded(
        copy('engineering:engineeringPlanner.requirement.rank', {
          category,
          condition: condition
            ? rankCondition(condition)
            : copy('engineering:engineeringPlanner.rank.condition.index', {
                value: r.minimumRank,
              }),
        }),
        copy('engineering:engineeringPlanner.requirement.rankDetail'),
        copy('engineering:engineeringPlanner.requirement.rankAction', { category }),
      ),
    },
  ];
}
/** The engineer's unlock task, with the commander's recorded contribution when it is a delivery. */
function unlockRequirement(
  c: Commander | undefined,
  name: string,
  r: EngineerReference,
): Requirement {
  const delivered = contribution(c, name, r.unlock);
  const unlock = conditionCopy(r.unlock);
  return {
    id: 'unlock',
    ...delivered,
    evidence: delivered.current != null ? 'Journal confirmed' : 'Unknown',
    ...worded(
      unlock,
      delivered.required != null
        ? copy('engineering:engineeringPlanner.requirement.deliveryDetail')
        : copy('engineering:engineeringPlanner.requirement.uncalculatedDetail'),
      delivered.required != null
        ? copy('engineering:engineeringPlanner.requirement.deliverAction', { base: r.base })
        : copy('engineering:engineeringPlanner.requirement.completeOrVerify', {
            condition: unlock,
          }),
    ),
  };
}
/** The task for the referral this engineer gives to another, when it gives one. */
function outgoingReferralRequirements(
  c: Commander | undefined,
  name: string,
  r: EngineerReference,
): Requirement[] {
  if (!r.referral) return [];
  const delivered = contribution(c, name, r.referral);
  const referral = conditionCopy(r.referral);
  return [
    {
      id: 'outgoing-referral',
      ...delivered,
      evidence: delivered.current != null ? 'Journal confirmed' : 'Unknown',
      ...worded(
        copy('engineering:engineeringPlanner.requirement.outgoingReferral', {
          condition: referral,
        }),
        copy('engineering:engineeringPlanner.requirement.outgoingReferralDetail'),
        copy('engineering:engineeringPlanner.requirement.outgoingReferralAction', {
          condition: referral,
          engineer: r.name,
        }),
      ),
    },
  ];
}
/**
 * A requirement judged by its best evidence: the journal or a derivation first, then an unlocked engineer's
 * progress, then the commander's manual check; with no evidence it stays as it is.
 */
function judgedRequirement(
  row: Requirement,
  status: string,
  manual: ManualCheck | undefined,
): Requirement {
  const inherited = status === 'Unlocked' && row.id !== 'outgoing-referral';
  const authoritative = row.evidence === 'Journal confirmed' || row.evidence === 'Derived';
  if (!authoritative && inherited) return inheritedRequirement(row, manual);
  if (authoritative) return confirmedRequirement(row, manual);
  if (manual && (manual.completed != null || manual.amount != null))
    return manualRequirement(row, manual);
  return row;
}
/** A requirement an unlocked engineer no longer asks for; a manual "not done" is a conflict. */
function inheritedRequirement(row: Requirement, manual: ManualCheck | undefined): Requirement {
  return {
    ...row,
    met: true,
    evidence: 'Derived',
    ...worded(
      row.copy.text,
      copy('engineering:engineeringPlanner.requirement.unlockedDetail'),
      row.copy.action,
    ),
    conflict: manual?.completed === false,
  };
}
/** A requirement the journal or a derivation settles; a manual check that disagrees is a conflict. */
function confirmedRequirement(row: Requirement, manual: ManualCheck | undefined): Requirement {
  const calculated =
    row.current != null && row.required != null ? row.current >= row.required : row.met;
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
}
/** A requirement judged by the commander's manual check alone. */
function manualRequirement(row: Requirement, manual: ManualCheck): Requirement {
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
    ...worded(
      row.copy.text,
      manual.note || copy('engineering:engineeringPlanner.requirement.manualDetail'),
      row.copy.action,
    ),
  };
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
/** The next step toward an engineer's access, as copy. */
export function nextActionCopy(
  c: Commander | undefined,
  name: string,
  checks: PlannerRecord['checks'],
): PlannerValue {
  if (accessStatus(c, name) === 'Barred') return copy('engineering:engineeringPlanner.next.barred');
  const rows = requirements(c, name, checks);
  const conflict = rows.find((r) => r.conflict);
  if (conflict)
    return copy('engineering:engineeringPlanner.next.conflict', {
      requirement: conflict.copy.text,
    });
  const pending = rows.find((r) => r.id !== 'outgoing-referral' && r.met !== true);
  return (
    pending?.copy.action ??
    (accessStatus(c, name) === 'Unlocked'
      ? copy('engineering:engineeringPlanner.next.visit', {
          base: String(engineerReference(name)?.base),
        })
      : copy('engineering:engineeringPlanner.next.verifyInvitation'))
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
      const tradeCopy =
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
                  ? [
                      copy('engineering:engineeringPlanner.trade', {
                        cost: trade.cost,
                        from: materialTerm(from.name),
                        gained: trade.gained,
                        to: materialTerm(name),
                      }),
                    ]
                  : [];
              })
              .slice(0, 2)
          : [];
      return {
        name,
        required,
        owned,
        missing,
        grade: material?.grade,
        tradeCopy,
      };
    });
}
/**
 * The ship engineers who offer `module`'s kind up to `grade` and work `blueprint` at that grade: unlocked first,
 * then nearest. Empty when none FrameShift knows of can.
 */
export function engineersFor(
  c: Commander | undefined,
  module: { readonly group: string },
  blueprint: string,
  grade: number,
): EngineerReference[] {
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
  return engineers.sort(unlockedThenNearest(c));
}
/**
 * The ship engineers who offer `module`'s kind at `grade` or above, whatever the blueprint, as the game's own engineer
 * list reads: unlocked first, then nearest.
 */
export function engineersOffering(
  c: Commander | undefined,
  module: { readonly group: string },
  grade: number,
): EngineerReference[] {
  return engineerReferences
    .filter(
      (r) =>
        r.kind === 'ship' &&
        engineerServices(r.name).some(
          (s) => s.name === moduleNames[module.group] && (s.grade ?? 0) >= grade,
        ),
    )
    .sort(unlockedThenNearest(c));
}
const unlockedThenNearest =
  (c: Commander | undefined) => (a: EngineerReference, b: EngineerReference) =>
    (accessStatus(c, a.name) === 'Unlocked' ? 0 : 1) -
      (accessStatus(c, b.name) === 'Unlocked' ? 0 : 1) ||
    (engineerDistance(c, a.name).distance ?? Infinity) -
      (engineerDistance(c, b.name).distance ?? Infinity);
export function buildEngineerPlan(c: Commander | undefined, build: Build) {
  const chosen = new Set<string>();
  for (const assignment of Object.values(build.modules)) {
    const { blueprint, grade } = assignment;
    if (!blueprint || !grade) continue;
    const module = moduleById.get(assignment.moduleId);
    if (!module) continue;
    const [first] = engineersFor(c, module, blueprint, grade);
    if (first) chosen.add(first.name);
  }
  return [...chosen];
}
/** A build slot (`hardpoint:2`) in words, as the build planner names it. */
function buildSlotText(build: Build, slot: string): PlannerValue {
  const text = slotsFor(build.ship).find((s) => s.id === slot)?.text;
  return text ?? copy('commander:shipSlot.unknown');
}
/** @param name how a module is named in the labels: the English label unless a screen names it in its language */
export function recordedModules(
  c: Commander | undefined,
  builds: Build[],
  name: (symbol: string) => string = componentName,
) {
  const modules: {
    key: string;
    /** The module choice's name, for the screen to show in its language. */
    labelText: PlannerCopy;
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
          labelText: copy('engineering:engineeringPlanner.module.recorded', {
            module: name(module.symbol),
            ship: ship.ShipName || (ship.Ship ? shipName(ship.Ship) : shipId),
            slot: journalSlotText(row.Slot),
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
        labelText: copy('engineering:engineeringPlanner.module.stored', {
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
          labelText: copy('engineering:engineeringPlanner.module.planned', {
            module: name(module.symbol),
            build: build.name,
            slot: buildSlotText(build, slot),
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
    return { copy: copy('engineering:engineeringPlanner.progress.notRecorded'), met: undefined };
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
  const text = copy('engineering:engineeringPlanner.progress.summary', {
    source: copy(
      useCraft
        ? 'engineering:engineeringPlanner.progress.craft'
        : 'engineering:engineeringPlanner.progress.loadout',
    ),
    blueprint: blueprint
      ? { blueprint, english: engineeringName(blueprint) }
      : copy('engineering:engineeringPlanner.progress.unknownBlueprint'),
    grade: current ?? '?',
    quality:
      quality != null && quality <= 1
        ? copy('engineering:engineeringPlanner.progress.quality', {
            percent: (quality * 100).toFixed(1),
          })
        : '',
    verdict: copy(
      complete
        ? 'engineering:engineeringPlanner.progress.met'
        : 'engineering:engineeringPlanner.progress.notMet',
    ),
  });
  return { copy: text, met: complete ? true : undefined };
}
/** A goal's next step, as copy. */
export function goalNextActionCopy(
  c: Commander | undefined,
  goal: EngineeringGoal,
  checks: PlannerRecord['checks'],
  build?: Build,
): PlannerValue {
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
  if (unavailable) return nextActionCopy(c, unavailable.name, checks);
  if (goal.assignment) {
    const observed = engineerObservation(c, goal.engineers[0]);
    if (typeof observed?.Rank === 'number' && observed.Rank < (goal.assignment.grade ?? 0))
      return copy('engineering:engineeringPlanner.next.improveAccess', {
        engineer: goal.engineers[0],
        from: observed.Rank,
        to: String(goal.assignment.grade),
      });
  }
  const materials = materialPlan(c, goal.assignment, goal.personalRecipe, build),
    missing = materials.find((r) => r.missing != null && r.missing > 0),
    unknown = materials.find((r) => r.owned == null);
  if (missing)
    return copy('engineering:engineeringPlanner.next.acquire', {
      amount: String(missing.missing),
      good: materialTerm(missing.name),
      sourcing: missing.tradeCopy[0]
        ? copy('engineering:engineeringPlanner.next.possibleTrade', {
            trade: missing.tradeCopy[0],
          })
        : copy('engineering:engineeringPlanner.next.openSourcing'),
    });
  if (unknown)
    return copy('engineering:engineeringPlanner.next.verifyStock', {
      good: materialTerm(unknown.name),
    });
  if (goalModuleProgress(c, goal)?.met)
    return copy('engineering:engineeringPlanner.next.reviewRolls');
  if (goal.buildId && !build) return copy('engineering:engineeringPlanner.next.restoreBuild');
  return nextActionCopy(c, goal.engineers[0], checks);
}
/** Whether a saved goal's wording is one FrameShift writes. */
function validWording(wording: GoalWording): boolean {
  switch (wording.kind) {
    case 'upgrade':
    case 'draftUpgrade':
    case 'engineerUnlock':
      return true;
    case 'focusUnlock':
      return isOneOf(focuses, wording.focus);
    case 'buildEngineering':
      return typeof wording.build === 'string' && wording.build.length <= 120;
    default:
      return false;
  }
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
      goal.engineers.some((n) => !engineerReference(n)) ||
      (goal.wording != null && !validWording(goal.wording))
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
