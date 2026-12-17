import { describe, expect, it } from 'vitest';
import {
  accessStatus,
  buildEngineerPlan,
  checkKey,
  depth,
  emptyPlanner,
  materialPlan,
  personalRecipes,
  plannerPreference,
  prerequisites,
  relevantEngineers,
  requirements,
  suggestedOrder,
  validatePlanner,
  goalModuleProgress,
  goalNextActionCopy,
  goalCopy,
  type EngineeringGoal,
  conditionCopy,
  referenceCopy,
  plannerEnglish,
  engineeringTypeModule,
  recordedModules,
} from './engineer-planner';
import { engineerReferences } from './engineers';
import { catalog } from './catalog';
import { engineeringRequirements, evaluate, newBuild, progressionBudget } from './builder';
import type { Commander } from './types';
/** A goal's module progress in the English master's words. */
const progressText = (progress: ReturnType<typeof goalModuleProgress>) =>
  progress && plannerEnglish(progress.copy);
const commander = (extra: Partial<Commander> = {}) =>
  ({
    id: 'QA:Live',
    engineers: {},
    companion: {},
    materials: {},
    ranks: null,
    system: { StarSystem: 'Sol', StarPos: [0, 0, 0] },
    ...extra,
  }) as Commander;
describe('verified engineering progression', () => {
  it('preserves independent FSD alternatives and genuine branches for all supported engineers', () => {
    expect(prerequisites('Felicity Farseer')).toEqual([]);
    expect(prerequisites('Elvira Martuuk')).toEqual([]);
    expect(prerequisites('Professor Palin')).toEqual(['Marco Qwent']);
    expect(prerequisites('Chloe Sedesi')).toEqual(['Marco Qwent']);
    expect(prerequisites('Marco Qwent')).toEqual(['Elvira Martuuk']);
    expect(prerequisites('Juri Ishmaak')).toEqual(['Felicity Farseer']);
    expect(prerequisites('Yi Shen')).toEqual(['Baltanos', 'Eleanor Bresa', 'Rosa Dayette']);
    for (const r of engineerReferences) expect(depth(r.name)).toBeLessThan(5);
    const personal = relevantEngineers('All Engineers', 'personal').rows;
    expect(personal).toHaveLength(13);
    expect(relevantEngineers('All Engineers', 'ship').rows).toHaveLength(25);
    const fsd = relevantEngineers('Jump Range / FSD', 'ship');
    expect(fsd.rows.map((r) => r.name)).toContain('Elvira Martuuk');
    expect(prerequisites('Elvira Martuuk')).not.toContain('Felicity Farseer');
  });
  it('does not confuse missing records, acquainted, invited or barred with unlock', () => {
    const c = commander();
    expect(accessStatus(c, 'Felicity Farseer')).toBe('Unknown');
    for (const state of ['Acquainted', 'Invited', 'Barred', 'Unlocked'] as const) {
      c.engineers = { one: { Engineer: 'Felicity Farseer', Progress: state } };
      expect(accessStatus(c, 'Felicity Farseer')).toBe(state);
    }
    c.engineers = {};
    const checks = { [checkKey('Felicity Farseer', 'unlock')]: { completed: true } };
    expect(
      requirements(c, 'Felicity Farseer', checks).find((r) => r.id === 'unlock'),
    ).toMatchObject({ met: true, evidence: 'Manually recorded' });
    expect(accessStatus(c, 'Felicity Farseer')).toBe('Unknown');
  });
  it('uses absolute contribution totals rather than stock or duplicate deltas', () => {
    const c = commander({
      materials: { metaalloys: { name: 'metaalloys', category: 'Manufactured', count: 100 } },
      companion: {
        'EngineerContribution:1': {
          Engineer: 'Elvira Martuuk',
          Type: 'Commodity',
          Commodity: 'soontillrelics',
          Quantity: 1,
          TotalQuantity: 2,
        },
      },
    });
    expect(requirements(c, 'Elvira Martuuk').find((r) => r.id === 'unlock')).toMatchObject({
      required: 3,
      current: 2,
      missing: 1,
      met: false,
      evidence: 'Journal confirmed',
    });
    expect(requirements(c, 'Felicity Farseer').find((r) => r.id === 'unlock')).toMatchObject({
      required: 1,
      evidence: 'Unknown',
    });
    const unknown = requirements(c, 'Juri Ishmaak').find((r) => r.id === 'unlock')!;
    expect(unknown.required).toBeUndefined();
    expect(unknown.current).toBeUndefined();
  });
  it('calculates recorded ranks and lifetime travel, keeps uncertain referrals unknown, surfaces conflicts', () => {
    const c = commander({
      ranks: { Rank: { Explore: 1 } },
      companion: { Statistics: { Exploration: { Greatest_Distance_From_Start: 1200 } } },
    });
    const rank = requirements(c, 'Felicity Farseer', {
      [checkKey('Felicity Farseer', 'rank')]: { completed: true, amount: 2 },
    }).find((r) => r.id === 'rank')!;
    expect(rank).toMatchObject({ required: 2, current: 1, missing: 1, met: false, conflict: true });
    expect(
      requirements(c, 'Professor Palin').find((r) =>
        plannerEnglish(r.copy.text).includes('5,000 LY'),
      ),
    ).toMatchObject({ current: 1200, required: 5000, missing: 3800 });
    c.engineers = { one: { Engineer: 'Marco Qwent', Progress: 'Unlocked', Rank: 5 } };
    expect(
      requirements(c, 'Professor Palin').find((r) => r.parent === 'Marco Qwent')?.met,
    ).toBeUndefined();
    c.engineers.two = { Engineer: 'Professor Palin', Progress: 'Invited' };
    expect(
      requirements(c, 'Professor Palin').find((r) => r.parent === 'Marco Qwent'),
    ).toMatchObject({ met: true, evidence: 'Derived' });
  });
  it('reads a navy rank as the rank requirement, not as a separate condition', () => {
    const rows = requirements(commander({ ranks: { Rank: { Empire: 1 } } }), 'Hera Tani');
    expect(rows.map((r) => r.id)).not.toContain('discovery-0');
    const rank = rows.find((r) => r.id === 'rank')!;
    expect(rank).toMatchObject({ required: 1, current: 1 });
    expect(plannerEnglish(rank.copy.text)).toBe('Empire rank: Imperial Navy Outsider');
    expect(
      plannerEnglish(
        requirements(commander(), 'The Sarge').find((r) => r.id === 'rank')!.copy.text,
      ),
    ).toBe('Federation rank: Federal Navy Midshipman');
  });
  it('keeps all prerequisite ancestors before descendants even when distant', () => {
    const rows = relevantEngineers('Thrusters', 'ship').rows,
      order = suggestedOrder(commander(), rows, {}).map((r) => r.name);
    for (const r of rows)
      for (const p of prerequisites(r.name))
        expect((order as string[]).indexOf(p)).toBeLessThan(order.indexOf(r.name));
  });
});
describe('engineering recipe and storage safety', () => {
  it('uses only matching ship and slot activity, not another module or an unowned target', () => {
    const module = catalog.modules.find(
      (m) => m.symbol.toLowerCase() === 'int_hyperdrive_size5_class5',
    )!;
    const goal = {
      id: 'test',
      name: 'Upgrade',
      desired: 'G5 range',
      state: 'active' as const,
      created: '2026-10-14',
      notes: '',
      engineers: ['Felicity Farseer'],
      moduleSource: 'ship:42:FrameShiftDrive',
      assignment: {
        moduleId: module.id,
        enabled: true,
        priority: 1,
        blueprint: 'FSD_LongRange',
        grade: 5,
        rollsByGrade: progressionBudget(5),
      },
    };
    const c = commander({
      ships: {
        42: {
          timestamp: '2026-10-14T10:00:00Z',
          Modules: [
            {
              Slot: 'FrameShiftDrive',
              Item: module.symbol,
              Engineering: { BlueprintName: 'FSD_LongRange', Level: 3, Quality: 0.4 },
            },
          ],
        },
      },
      stored_modules: [],
      companion: {
        'EngineerCraft:42:FrameShiftDrive': {
          timestamp: '2026-10-14T10:01:00Z',
          Module: module.symbol,
          BlueprintName: 'FSD_LongRange',
          Level: 3,
          Quality: 0.8,
        },
      },
    });
    expect(progressText(goalModuleProgress(c, goal))).toContain('80.0%');
    expect(goalModuleProgress(c, goal)?.met).toBeUndefined();
    expect(
      progressText(goalModuleProgress(c, { ...goal, moduleSource: 'catalog:' + module.id })),
    ).toContain('not recorded');
    c.companion['EngineerCraft:42:FrameShiftDrive'] = {
      ...c.companion['EngineerCraft:42:FrameShiftDrive'],
      Module: 'different module',
    };
    expect(progressText(goalModuleProgress(c, goal))).toContain('40.0%');
    c.companion['EngineerCraft:42:FrameShiftDrive'] = {
      timestamp: '2026-10-14T10:01:00Z',
      Module: module.symbol,
      BlueprintName: 'FSD_LongRange',
      Level: 5,
      Quality: 1,
    };
    expect(goalModuleProgress(c, goal)?.met).toBe(true);
    expect(goal.state).toBe('active');
    c.engineers = { one: { Engineer: 'Felicity Farseer', Progress: 'Unlocked', Rank: 5 } };
    expect(plannerEnglish(goalNextActionCopy(c, goal, {}))).toContain('recorded stock is unknown');
    const ingredients = engineeringRequirements(goal.assignment);
    const ingredient = Object.keys(ingredients)[0],
      material = catalog.materials.find((m) => m.name === ingredient)!;
    c.materials[material.symbol] = {
      name: material.symbol,
      category: material.category,
      count: 0,
    };
    expect(plannerEnglish(goalNextActionCopy(c, goal, {}))).toContain(
      `Acquire ${ingredients[ingredient]} ${ingredient}`,
    );
  });
  it('shares the exact remaining roll and fixed experiment calculation with ship builds', () => {
    const module = catalog.modules.find((m) => m.group === 'fsd' && !m.preEngineered)!;
    const a = {
      moduleId: module.id,
      enabled: true,
      priority: 1,
      blueprint: 'FSD_LongRange',
      grade: 5,
      rollsByGrade: progressionBudget(5, 2),
      experimental: 'special_fsd_heavy',
    };
    const build = newBuild('anaconda');
    build.modules = { only: a };
    expect(evaluate(build).requirements).toEqual(engineeringRequirements(a));
    const c = commander();
    const plan = materialPlan(c, a);
    expect(plan.length).toBeGreaterThan(0);
    expect(plan.every((r) => r.owned == null && r.missing == null)).toBe(true);
    const first = plan[0],
      material = catalog.materials.find((m) => m.name === first.name)!;
    c.materials[material.symbol] = {
      name: material.symbol,
      category: material.category,
      count: 0,
    };
    expect(materialPlan(c, a)[0].missing).toBe(first.required);
    expect(buildEngineerPlan(c, build).length).toBeGreaterThan(0);
  });
  it('contains only attributed fixed personal recipes, no fictitious personal grades or experiments', () => {
    expect(new Set(personalRecipes.map((r) => r.equipment)).size).toBe(14);
    const recipe = personalRecipes.find(
      (r) => r.equipment === 'Maverick Suit' && r.name === 'Extra Backpack Capacity',
    )!;
    expect(recipe.components).toEqual({
      'Weapon Inventory': 5,
      'Chemical Inventory': 5,
      'Digital Designs': 5,
      'Epoxy Adhesive': 5,
      'Memory Chip': 3,
    });
    expect(recipe.credits).toBe(750000);
    expect(recipe.grade).toBeNull();
    expect(recipe.engineers).toContain('Domino Green');
    const index = personalRecipes.indexOf(recipe),
      c = commander({
        backpack: { Items: [{ Name: 'memorychip', Count: 1 }] },
        companion: { ShipLocker: { Items: [{ Name: 'memorychip', Count: 1 }] } },
      });
    expect(materialPlan(c, undefined, index).find((r) => r.name === 'Memory Chip')).toMatchObject({
      required: 3,
      owned: 2,
      missing: 1,
    });
    for (const r of personalRecipes) {
      expect(r.source).toMatch(/^https:\/\/inara.cz\/elite\/equipment-blueprint\/\d+\/$/);
      expect(Object.values(r.components).every((n) => Number.isInteger(n) && n > 0)).toBe(true);
      // The fields engineer-planner.ts reads the bundled file as.
      expect(typeof r.equipment === 'string' && typeof r.name === 'string').toBe(true);
      expect(r.grade === null || Number.isInteger(r.grade)).toBe(true);
      expect(Number.isFinite(r.credits)).toBe(true);
      expect(r.engineers.every((e) => typeof e === 'string')).toBe(true);
    }
  });
  it('isolates live, legacy, commanders and replay, preserving invalid data instead of resetting it', () => {
    expect(
      new Set([
        plannerPreference('A:Live', false),
        plannerPreference('A:Legacy', false),
        plannerPreference('B:Live', false),
        plannerPreference('A:Live', true),
      ]).size,
    ).toBe(4);
    expect(validatePlanner(null)).toEqual(emptyPlanner());
    expect(() => validatePlanner({ schema: 2 })).toThrow('preserved');
    const data = emptyPlanner();
    data.checks.a = { completed: true, amount: 2, note: 'Manual observation' };
    expect(validatePlanner(data)).toEqual(data);
    expect(validatePlanner(data)).not.toBe(data);
    expect(() => validatePlanner({ ...data, checks: { a: { amount: -1 } } })).toThrow('preserved');
  });
});

describe('goal words', () => {
  const fsd = catalog.modules.find(
    (m) => m.symbol.toLowerCase() === 'int_hyperdrive_size5_class5',
  )!;
  const goal = (extra: Partial<EngineeringGoal>): EngineeringGoal => ({
    id: 'goal',
    name: '',
    desired: '',
    state: 'active',
    engineers: ['Felicity Farseer'],
    created: '2026-10-14',
    notes: '',
    ...extra,
  });
  const english = (g: EngineeringGoal) => {
    const words = goalCopy(g);
    return [plannerEnglish(words.name), plannerEnglish(words.desired), plannerEnglish(words.notes)];
  };
  const assignment = {
    moduleId: fsd.id,
    enabled: true,
    priority: 1,
    blueprint: 'FSD_LongRange',
    grade: 5,
  };
  it('words each kind of goal FrameShift makes as it did when they were saved in English', () => {
    expect(english(goal({ wording: { kind: 'upgrade' }, assignment }))).toEqual([
      'Increased range G5 · 5A Frame Shift Drive',
      'Increased range G5 · 5A Frame Shift Drive',
      '',
    ]);
    expect(
      english(
        goal({
          wording: { kind: 'draftUpgrade' },
          assignment: { ...assignment, experimental: 'special_fsd_heavy' },
        }),
      ),
    ).toEqual([
      'Ship build upgrade',
      'Increased range G5 + Mass Manager · 5A Frame Shift Drive',
      '',
    ]);
    expect(english(goal({ wording: { kind: 'focusUnlock', focus: 'Jump Range / FSD' } }))).toEqual([
      'Jump Range / FSD progression',
      'Unlock the selected engineers and their real prerequisites',
      '',
    ]);
    expect(english(goal({ wording: { kind: 'engineerUnlock' } }))[0]).toBe(
      'Unlock Felicity Farseer',
    );
    expect(english(goal({ wording: { kind: 'buildEngineering', build: 'Explorer' } }))).toEqual([
      'Engineer Explorer',
      'Apply the engineering already planned in Explorer; ownership unverified',
      'Suggested workshops chosen from compatible engineers, favouring recorded access and proximity. Alternatives remain available in the tree.',
    ]);
    const recipe = personalRecipes.findIndex((r) => r.grade == null);
    expect(english(goal({ wording: { kind: 'upgrade' }, personalRecipe: recipe }))[0]).toBe(
      `${personalRecipes[recipe].name} · ${personalRecipes[recipe].equipment}`,
    );
  });
  it("keeps the commander's own words and an older goal's saved words", () => {
    expect(
      english(goal({ name: 'My FSD', notes: 'Mine', wording: { kind: 'upgrade' }, assignment })),
    ).toEqual(['My FSD', 'Increased range G5 · 5A Frame Shift Drive', 'Mine']);
    expect(english(goal({ name: 'Old name', desired: 'Old aim' }))).toEqual([
      'Old name',
      'Old aim',
      '',
    ]);
  });
  it('reads saved wording and refuses wording FrameShift does not write', () => {
    const data = {
      ...emptyPlanner(),
      goals: [goal({ wording: { kind: 'focusUnlock', focus: 'Thrusters' } })],
    };
    expect(validatePlanner(data)).toEqual(data);
    for (const wording of [
      { kind: 'focusUnlock', focus: 'Teleporters' },
      { kind: 'other' },
      'upgrade',
    ])
      expect(() => validatePlanner({ ...data, goals: [{ ...data.goals[0], wording }] })).toThrow(
        'preserved',
      );
  });
});

describe('engineer reference copy', () => {
  it('reads every reference text exactly as the reference writes it in English', () => {
    for (const r of engineerReferences) {
      expect(plannerEnglish(referenceCopy(r.meeting))).toBe(r.meeting);
      expect(plannerEnglish(conditionCopy(r.unlock))).toBe(r.unlock);
      if (r.referral) expect(plannerEnglish(conditionCopy(r.referral))).toBe(r.referral);
    }
  });
  it('makes every condition translatable but amounts of goods no source names', () => {
    const plain = engineerReferences
      .flatMap((r) => [...r.meeting.split('; '), r.unlock, r.referral ?? ''])
      .filter(Boolean)
      .filter((text) => typeof conditionCopy(text) === 'string');
    // Odyssey goods (Push, Settlement Defence Plans…) have no translation yet.
    expect(plain.every((text) => /^\d+ /.test(text))).toBe(true);
    expect(plain).toContain('5 Push');
  });
});

it('names engineering types by a module FrameShift knows, not a fighter weapon or Guardian part', () => {
  for (const type of ['Multi-cannon', 'Pulse Laser', 'Beam Laser', 'Shield Generator'])
    expect(engineeringTypeModule(type)?.symbol).not.toMatch(/fighter|guardian/i);
  expect(engineeringTypeModule('Auto Field-Maintenance Unit')).toBeDefined();
});

describe('recorded module choices', () => {
  it('names the slot, ship and build slot in words, never as journal or planner ids', () => {
    const build = { ...newBuild('python'), commanderId: 'QA:Live', name: 'Explorer' };
    const fsd = catalog.modules.find((m) => m.symbol === 'Int_Hyperdrive_Size5_Class5');
    if (!fsd) throw new Error('missing FSD');
    build.modules = { 'core:2': { moduleId: fsd.id, enabled: true, priority: 1 } };
    const c = commander({
      ships: {
        '7': {
          Ship: 'federation_corvette',
          Modules: [{ Slot: 'FrameShiftDrive', Item: 'int_hyperdrive_size5_class5' }],
        },
      },
    });
    const labels = recordedModules(c, [build]).map((m) => plannerEnglish(m.labelText));
    expect(labels).toContain(
      '5A Frame Shift Drive · Federal Corvette / Frame shift drive (recorded loadout)',
    );
    expect(labels).toContain(
      '5A Frame Shift Drive · plan Explorer / Frame shift drive (ownership unverified)',
    );
    for (const label of labels)
      expect(label).not.toMatch(/federation_corvette|core:2|FrameShiftDrive/);
  });
});
