import { expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { QueryWrapper } from '../test/query-wrapper';
import { moduleById } from './catalog';
import { evaluate, newBuild, slotsFor } from './builder';
import { translator } from '../localization/i18n';
import { useStudioText } from './use-studio-text';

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
  const { result } = renderHook(() => useStudioText(), { wrapper: QueryWrapper });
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
    const german = renderHook(() => useStudioText(), { wrapper: QueryWrapper });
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
