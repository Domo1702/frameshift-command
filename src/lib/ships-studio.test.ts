import { expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { catalog, componentTypeText, journalSlotName, moduleById } from './catalog';
import {
  buildMessageText,
  evaluate,
  importBuild,
  importWarningMessage,
  engineeringRequirements,
  newBuild,
  slotsFor,
  type BuildMessage,
} from './builder';
import { englishText } from './localized-text';
import { translator } from '../localization/i18n';
import {
  unrecognisedModuleText,
  useStudioText,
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
it('reads stored engineering as StoredModules reports it and normalizes exact module identities', () => {
  expect(storedBase({ Name: '$Int_Hyperdrive_Size5_Class5_name;' })?.group).toBe('fsd');
  expect(storedBase({ Name: 'future_unsupported_module' })).toBeUndefined();
  expect(
    storedEngineering({ Name: 'x', EngineerModifications: 'FSD_LongRange', Level: 3 }),
  ).toMatchObject({
    engineered: true,
    blueprint: 'FSD_LongRange',
    grade: 3,
  });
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

it('keeps every builder finding in English and hands the screen the same words to translate', () => {
  const fsd = catalog.modules.find(
    (m) => m.group === 'fsd' && m.class === 5 && m.rating === 'A' && !m.preEngineered,
  )!;
  const draft = recordedDraft({
    Ship: 'python',
    loadout_status: 'Changed since last Loadout; cached',
    Modules: [
      { Slot: 'FrameShiftDrive', Item: fsd.symbol, Engineering: { Level: 5 } },
      { Slot: 'CargoHatch', Item: 'ModularCargoBayDoor', On: false },
      { Slot: 'Slot09_Size1', Item: 'unknown_future_module' },
    ],
  });
  const stats = evaluate({ ...draft, cargo: 1 });
  expect(stats.warnings).toEqual([
    'Cargo hatch power setting is not modeled',
    'Unsupported assignment: Slot09_Size1 / unknown_future_module',
    'Incomplete observed engineering for FrameShiftDrive; copied catalog base fitting only.',
    'Recorded loadout changed after its snapshot; review before planning.',
    'Incomplete core internals: Power plant, Thrusters, Life support, Power distributor, Sensors, Fuel tank',
  ]);
  expect(stats.errors).toEqual(['Cargo exceeds fitted capacity']);
  const english = (m: BuildMessage) => buildMessageText(m, englishText);
  expect(stats.messages.warnings.map(english)).toEqual(stats.warnings);
  expect(stats.messages.errors.map(english)).toEqual(stats.errors);
  expect(stats.messages.warnings[1]).toEqual({
    key: 'commander:buildCheck.importWarning.unsupportedAssignment',
    values: { slot: 'Slot09_Size1', item: 'unknown_future_module' },
  });
  expect(importWarningMessage('A warning no import writes')).toEqual({
    key: 'commander:buildCheck.verbatim',
    values: { text: 'A warning no import writes' },
  });
});
it('words module types, slots and placeholders in the catalogue as the libraries word them', () => {
  for (const type of ['Armour / bulkheads', 'Frame shift drives (FSD)', 'Cargo racks'])
    expect(englishText(componentTypeText(type)!)).toBe(type);
  expect(componentTypeText('Shield Generator')).toBeUndefined();
  const placeholders = catalog.modules.filter((m) => /^int_missing_/i.test(m.symbol));
  expect(placeholders.length).toBeGreaterThan(0);
  for (const m of placeholders) expect(englishText(unrecognisedModuleText(m)!)).toBe(m.name);
  expect(slotsFor('python').map((s) => s.name)).toEqual(
    expect.arrayContaining(['Hardpoint 1', 'Utility mount 6', 'Optional internal 1']),
  );
  expect(journalSlotName('Slot03_Size6')).toBe('Optional internal 3 (class 6)');
});
it('shows the Ships & Builds words in the display language and English as before', async () => {
  const words = (s: ReturnType<typeof useStudioText>) => ({
    slot: s.slot(slotsFor('python')[2]),
    journalSlot: s.journalSlot('MediumHardpoint2'),
    blueprint: s.blueprint('FSD_LongRange'),
    bulkhead: s.bulkhead('python', 2),
    placeholder: s.moduleName(moduleById.get('standard:fsd:4P:int_missing_hyperdrive')!),
    type: s.moduleType('Frame shift drives (FSD)', ''),
    moduleType: s.moduleType('Shield Generator', 'Int_ShieldGenerator_Size3_Class5'),
    message: s.message(evaluate(newBuild('python')).messages.warnings[0]),
  });
  const { result } = renderHook(() => useStudioText());
  expect(words(result.current)).toEqual({
    slot: 'Frame shift drive',
    journalSlot: 'Medium hardpoint 2',
    blueprint: 'Increased range',
    bulkhead: 'Military Grade Composite',
    placeholder: 'Unrecognised Frame Shift Drive',
    type: 'Frame shift drives (FSD)',
    moduleType: 'Shield Generator',
    message:
      'Incomplete core internals: Power plant, Thrusters, Frame shift drive, Life support, Power distributor, Sensors, Fuel tank',
  });
  await act(() => translator.change('de-DE'));
  try {
    const german = renderHook(() => useStudioText());
    expect(words(german.result.current)).toEqual({
      slot: 'Frameshiftantrieb',
      journalSlot: 'Mittlere Waffenhalterung 2',
      blueprint: 'Erhöhte FSA-Reichweite',
      bulkhead: 'Militär-Komposit',
      placeholder: 'Unerkannter Frameshiftantrieb',
      type: 'Frameshiftantriebe (FSA)',
      moduleType: 'Schildgenerator',
      message:
        'Unvollständige Kernmodule: Kraftwerk, Schubdüsen, Frameshiftantrieb, Lebenserhaltung, Energieverteiler, Sensoren, Treibstofftank',
    });
  } finally {
    await act(() => translator.change('en-GB'));
  }
});
