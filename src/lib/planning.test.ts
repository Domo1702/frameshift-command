import { describe, expect, it } from 'vitest';
import { catalog, moduleById } from './catalog';
import { evaluate, newBuild, preset, progressionBudget, optimizeJumpFit } from './builder';
import { exportSlef, importSlef } from './slef';
import { defense, shieldAtMass } from './defense';
import { LocalizedError } from './localized-text';
describe('Progression, constrained fitting and loadout exchange', () => {
  it('budgets all grades and permits explicitly completed grades', () => {
    expect(progressionBudget(5, 3)).toEqual({ '1': 0, '2': 0, '3': 0, '4': 4, '5': 5 });
    const b = preset(newBuild(), 'Trading');
    b.modules['core:2'] = {
      ...b.modules['core:2'],
      blueprint: 'FSD_LongRange',
      grade: 5,
      rollsByGrade: progressionBudget(5),
    };
    const expected: Record<string, number> = {};
    for (let g = 1; g <= 5; g++)
      for (const [name, n] of Object.entries(
        catalog.blueprints.FSD_LongRange.grades[String(g)].components,
      ))
        expected[name] = (expected[name] ?? 0) + Number(n) * g;
    expect(evaluate(b).requirements).toEqual(expected);
    b.modules['core:2'].rollsByGrade = { '6': 3 };
    expect(evaluate(b).errors.join()).toContain('progression');
  });
  it('roundtrips case-insensitive SLEF slots, engineering, priorities and armour', () => {
    const b = preset(newBuild('python'), 'Trading');
    b.bulkhead = 2;
    b.modules['core:2'] = {
      ...b.modules['core:2'],
      priority: 4,
      blueprint: 'FSD_LongRange',
      grade: 5,
      quality: 1,
      experimental: 'special_fsd_heavy',
    };
    const exported = exportSlef(b),
      imported = importSlef(exported)[0];
    expect(imported.bulkhead).toBe(2);
    expect(imported.modules).toEqual(b.modules);
    expect(imported.importWarnings).toEqual([]);
    expect(evaluate(imported).range).toBe(evaluate(b).range);
    expect(exported[0].data.Modules.find((m) => m.Slot === 'frameshiftdrive')?.Priority).toBe(3);
  });
  it('preserves unknown imports and partial quality as incomplete, rejects duplicate slots', () => {
    const raw = exportSlef(preset(newBuild(), 'Trading'));
    raw[0].data.Modules.push({
      Slot: 'UnknownSlot',
      Item: 'unknown_module',
      On: true,
      Priority: 0,
    });
    const imported = importSlef(raw)[0];
    expect(imported.importWarnings).toEqual([
      'Unsupported assignment: UnknownSlot / unknown_module',
    ]);
    expect(evaluate(imported).range).toBeNull();
    expect(() => exportSlef(imported)).toThrow('incomplete');
    raw[0].data.Modules.push({ ...raw[0].data.Modules[1] });
    expect(() => importSlef(raw)).toThrow('Duplicate');
  });
  it('refuses a loadout whose build fails its checks with catalogue text', () => {
    const raw = exportSlef(preset(newBuild(), 'Trading'));
    const drive = raw[0].data.Modules.find((m) => m.Slot === 'frameshiftdrive');
    if (drive) drive.Priority = 9;
    let refused: unknown;
    try {
      importSlef(raw);
    } catch (e) {
      refused = e;
    }
    expect(refused).toBeInstanceOf(LocalizedError);
    expect((refused as LocalizedError).text.key).toBe('commander:buildFile.error.failedChecks');
    expect((refused as LocalizedError).message).toMatch(
      /^Build does not pass its checks: Invalid power priority in /,
    );
  });
  it('imports planned fuel and cargo only as finite non-negative numbers', () => {
    const build = { ...preset(newBuild(), 'Trading'), fuel: 8, cargo: 64 };
    expect(importSlef(exportSlef(build))[0]).toMatchObject({ fuel: 8, cargo: 64 });
    for (const [fuel, cargo] of [
      ['8', { many: 1 }],
      [-1, Number.NaN],
      [null, undefined],
    ]) {
      // A loosely typed copy, as a file read from disk would be.
      const raw = JSON.parse(JSON.stringify(exportSlef(build))) as {
        header: { appCustomProperties: unknown };
      }[];
      raw[0].header.appCustomProperties = { plannedFuel: fuel, plannedCargo: cargo };
      expect(importSlef(raw)[0]).toMatchObject({ fuel: 0, cargo: 0 });
    }
  });
  it('bounds fitting search and never changes the input draft', () => {
    const original = preset(newBuild(), 'Trading');
    const before = structuredClone(original);
    const candidate = optimizeJumpFit(original, 1_000_000_000, 100)!;
    expect(candidate).toBeTruthy();
    expect(original).toEqual(before);
    const stats = evaluate(candidate);
    expect(stats.cost).toBeLessThanOrEqual(1_000_000_000);
    expect(stats.power).toBeLessThanOrEqual(stats.availablePower);
    expect(stats.cargoCapacity).toBeGreaterThanOrEqual(100);
    for (const [key, a] of Object.entries(original.modules))
      if (!['core:0', 'core:2'].includes(key)) expect(candidate.modules[key]).toEqual(a);
    expect(optimizeJumpFit(original, 1, 0)).toBeNull();
    expect(optimizeJumpFit(newBuild(), 1e9, 0)).toBeNull();
  });
  it('validates the shield mass curve and basic hull model independently', () => {
    const sg = catalog.modules.find((m) => m.group === 'sg' && m.class === 6 && m.rating === 'A')!;
    expect(shieldAtMass(sg.optmass!, 100, sg)).toBeCloseTo(100 * sg.optmul!);
    expect(shieldAtMass(sg.minmass!, 100, sg, 1.2)).toBeCloseTo(100 * sg.maxmul! * 1.2);
    expect(shieldAtMass(sg.maxmass! + 1, 100, sg)).toBeNull();
    const b = newBuild('python');
    expect(defense(b).hull).toBe(468);
    const guardian = catalog.modules.find((m) => m.group === 'gsrp')!;
    b.modules['internal:1'] = { moduleId: guardian.id, enabled: true, priority: 1 };
    expect(defense(b).shield).toBe(0); // A reinforcement cannot create a shield without a generator.
    delete b.modules['internal:1'];
    b.modules['internal:0'] = { moduleId: sg.id, enabled: true, priority: 1 };
    const a = defense(b).shield!;
    b.cargo = 100;
    b.fuel = 32;
    expect(defense(b).shield).toBe(a);
    b.modules['internal:0'].blueprint = 'ShieldGenerator_Reinforced';
    expect(defense(b).shield).toBeNull();
    expect(moduleById.has(sg.id)).toBe(true);
  });
});
