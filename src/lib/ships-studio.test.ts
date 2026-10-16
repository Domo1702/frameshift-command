import { expect, it } from 'vitest';
import { catalog } from './catalog';
import { evaluate, importBuild, engineeringRequirements } from './builder';
import {
  materialShortages,
  recordedDraft,
  storedBase,
  storedEngineering,
  studioScope,
  freshSession,
  fingerprint,
} from './ships-studio';
import type { Commander } from './types';

it('keeps missing loadouts distinct from empty drafts and rejects unsupported hulls', () => {
  expect(() => recordedDraft({ Ship: 'python' })).toThrow('No recorded loadout');
  expect(() => recordedDraft({ Ship: 'future_ship', Modules: [] })).toThrow('not supported');
  const empty = freshSession('python');
  expect(empty.baseline).toBe(fingerprint(empty.draft));
  expect(evaluate(empty.draft).range).toBeNull();
});
it('maps real journal slots and preserves engineering observations without guessing assignments', () => {
  const fsd = catalog.modules.find(
    (m) => m.group === 'fsd' && m.class === 5 && m.rating === 'A' && !m.preEngineered,
  )!;
  const record = {
    Ship: 'python',
    Modules: [
      {
        Slot: 'FrameShiftDrive',
        Item: fsd.symbol,
        On: false,
        Priority: 3,
        Engineering: {
          BlueprintName: 'FSD_LongRange',
          Level: 5,
          Quality: 0.7,
          Modifiers: [{ Label: 'FSDOptimalMass', Value: 1800 }],
        },
      },
      { Slot: 'UnknownSlot', Item: 'unknown_future_module' },
    ],
  };
  const before = JSON.stringify(record),
    b = recordedDraft(record);
  expect(b.modules['core:2']).toMatchObject({
    moduleId: fsd.id,
    priority: 4,
    enabled: false,
    quality: 0.7,
  });
  expect(b.recordedSource).toHaveProperty('Modules');
  expect(b.importWarnings?.join(' ')).toMatch(/Unsupported assignment/);
  expect(evaluate(b).range).toBeNull();
  expect(JSON.stringify(record)).toBe(before);
});
it('does not invent full engineering quality when a journal field is absent', () => {
  const fsd = catalog.modules.find((m) => m.group === 'fsd' && m.class === 5 && !m.preEngineered)!;
  const b = recordedDraft({
    Ship: 'python',
    Modules: [
      {
        Slot: 'FrameShiftDrive',
        Item: fsd.symbol,
        Engineering: { BlueprintName: 'FSD_LongRange', Level: 3 },
      },
    ],
  });
  expect(b.modules['core:2'].blueprint).toBeUndefined();
  expect(b.importWarnings?.join(' ')).toContain('Incomplete observed engineering');
});
it('recognizes legacy and structured stored engineering and normalizes exact module identities', () => {
  expect(storedBase({ Name: '$Int_Hyperdrive_Size5_Class5_name;' })?.group).toBe('fsd');
  expect(storedBase({ Name: 'future_unsupported_module' })).toBeUndefined();
  expect(storedEngineering({ EngineerModifications: 'FSD_LongRange', Level: 3 })).toMatchObject({
    engineered: true,
    blueprint: 'FSD_LongRange',
    grade: 3,
  });
  expect(
    storedEngineering({ Engineering: { BlueprintName: 'FSD_LongRange', Level: 5 } }).grade,
  ).toBe(5);
});
it('keeps unobserved inventory unknown and isolates commander and replay scopes', () => {
  const c = { id: 'QA:Live', materials: { iron: { count: 2 } } } as unknown as Commander;
  expect(materialShortages({ Iron: 5, Unknown: 1 }, c)).toMatchObject([
    { missing: 3 },
    { missing: null },
  ]);
  expect(studioScope(c, true)).not.toBe(studioScope(c, false));
  expect(studioScope(c, false)).not.toBe(studioScope({ ...c, id: 'QA:Legacy' }, false));
});
it('rejects malformed imported metadata and prototype hull names before they reach the interface', () => {
  const b = freshSession().draft;
  expect(() => importBuild({ ...b, ship: '__proto__' })).toThrow();
  expect(() => importBuild({ ...b, notes: { bad: true } })).toThrow('metadata');
  expect(() => importBuild({ ...b, updatedAt: 42 })).toThrow('metadata');
});
it('does not charge again for a completed recorded grade or the same fitted experimental effect', () => {
  const fsd = catalog.modules.find(
    (m) => m.group === 'fsd' && m.class === 5 && m.rating === 'A' && !m.preEngineered,
  )!;
  const draft = recordedDraft({
    Ship: 'python',
    Modules: [
      {
        Slot: 'FrameShiftDrive',
        Item: fsd.symbol,
        Engineering: {
          BlueprintName: 'FSD_LongRange',
          Level: 5,
          Quality: 1,
          ExperimentalEffect: 'special_fsd_heavy',
        },
      },
    ],
  });
  const a = draft.modules['core:2'];
  expect(a.rollsByGrade).toEqual({ '5': 0 });
  expect(engineeringRequirements(a)).toEqual({});
  const target = { ...a, experimental: 'special_fsd_fuelcapacity' };
  expect(Object.keys(engineeringRequirements(target)).length).toBeGreaterThan(0);
  expect(
    Object.keys(engineeringRequirements({ ...a, rollsByGrade: { '5': 1 } })).length,
  ).toBeGreaterThan(0);
});
