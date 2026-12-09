import { describe, expect, it } from 'vitest';
import { catalog } from './catalog';
import {
  compatible,
  evaluate,
  importBuild,
  jumpRange,
  newBuild,
  preset,
  slotsFor,
} from './builder';
import { LocalizedError, localizedErrorText } from './localized-text';
import { createTranslator } from '../localization/i18n';

/** What `run` throws; fails the test when it returns. */
function thrown(run: () => unknown): unknown {
  try {
    run();
  } catch (e) {
    return e;
  }
  throw new Error('expected a throw');
}
describe('Ship constraints and calculations', () => {
  it('uses catalog core, optional, and utility slots', () => {
    const slots = slotsFor('python');
    expect(slots.filter((s) => s.category === 'standard')).toHaveLength(7);
    expect(slots.filter((s) => s.category === 'hardpoints' && s.size === 0)).toHaveLength(4);
  });
  it('rejects oversized modules, utility/hardpoint confusion, and military cargo', () => {
    const core = slotsFor('python').find((s) => s.group === 'fsd')!;
    const oversized = catalog.modules.find((m) => m.group === 'fsd' && m.class === 7)!;
    expect(compatible(core, oversized)).toBe(false);
    const utility = slotsFor('python').find((s) => s.size === 0)!;
    expect(
      compatible(
        utility,
        catalog.modules.find((m) => m.group === 'mc')!,
      ),
    ).toBe(false);
    const military = slotsFor('alliance_chieftain').find((s) => s.eligible?.hr)!;
    expect(
      compatible(
        military,
        catalog.modules.find((m) => m.group === 'cr' && m.class === 1)!,
      ),
    ).toBe(false);
  });
  it('matches a hand-calculated jump formula and accounts for fuel/mass', () => {
    const fsd = { optmass: 1000, maxfuel: 4, fuelmul: 0.01, fuelpower: 2 };
    expect(jumpRange(fsd, 500, 4)).toBe(40);
    expect(jumpRange(fsd, 1000, 4)).toBe(20);
    expect(jumpRange(fsd, 500, 16)).toBe(40);
    expect(jumpRange(fsd, 500, 0)).toBe(0);
    expect(jumpRange(fsd, Number.NaN, 4)).toBe(0);
  });
  it('build presets produce deterministic mass, cost and equipment', () => {
    const build = preset(newBuild('python'), 'Trading');
    const a = evaluate(build),
      b = evaluate(structuredClone(build));
    expect(a).toEqual(b);
    expect(a.errors).toEqual([]);
    expect(a.cargoCapacity).toBeGreaterThan(100);
    expect(a.fuelCapacity).toBe(32);
    expect(a.mass).toBeGreaterThan(350);
    expect(a.range).toBeGreaterThan(0);
  });
  it('makes incomplete fit statistics explicit and rejects forged imports', () => {
    expect(evaluate(newBuild()).range).toBeNull();
    expect(() => importBuild({ schema: 2 })).toThrow();
    const build = newBuild();
    build.modules['core:2'] = { moduleId: 'invalid', enabled: true, priority: 1 };
    expect(() => importBuild(build)).toThrow('unknown module');
  });
  it('refuses an imported build that fails its checks, naming every problem in catalogue text', async () => {
    const build = newBuild();
    build.modules['core:2'] = { moduleId: 'invalid', enabled: true, priority: 1 };
    build.cargo = -1;
    const refused = thrown(() => importBuild(build));
    expect(refused).toBeInstanceOf(LocalizedError);
    const { text, message } = refused as LocalizedError;
    expect(text.key).toBe('commander:buildFile.error.failedChecks');
    expect(message).toBe(
      'Build does not pass its checks: Incompatible or unknown module in Frame shift drive, ' +
        'Cargo and fuel must be finite and nonnegative',
    );
    const german = createTranslator(() => undefined);
    await german.initialize('de-DE');
    expect(localizedErrorText(german.engine, refused)).toBe(
      'Die Konfiguration besteht die Prüfungen nicht: Inkompatibles oder unbekanntes Modul in ' +
        'Frameshiftantrieb, Fracht und Treibstoff müssen endlich und nicht negativ sein',
    );
  });
  it('calculates specified engineering recipe roll costs', () => {
    const b = preset(newBuild('python'), 'Trading');
    b.modules['core:2'] = {
      ...b.modules['core:2'],
      blueprint: 'FSD_LongRange',
      grade: 5,
      rolls: 2,
    };
    const recipe = catalog.blueprints.FSD_LongRange.grades['5'].components;
    for (const [name, count] of Object.entries(recipe))
      expect(evaluate(b).requirements[name]).toBe(Number(count) * 2);
    expect(evaluate(b).range).toBeGreaterThan(
      evaluate(preset(newBuild('python'), 'Trading')).range!,
    );
  });
  it('power priorities expose cumulative shedding without changing inventory', () => {
    const b = preset(newBuild('python'), 'Combat');
    b.modules['core:0'].enabled = false;
    const evaluation = evaluate(b);
    expect(evaluation.availablePower).toBe(0);
    expect(evaluation.poweredPriorities.some((p) => !p.powered)).toBe(true);
  });
});
