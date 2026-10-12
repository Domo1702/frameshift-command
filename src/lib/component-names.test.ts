import { describe, expect, it } from 'vitest';
import outfittingText from '../../data/outfitting.csv?raw';
import {
  componentName,
  componentSize,
  shipName,
  journalSlotName,
  engineeringName,
} from './catalog';

describe('Journal component display names', () => {
  it('resolves the reported localization token and all armour finishes on new hull aliases', () => {
    expect(componentName('$smallcombat01_nx_armour_grade3_name;')).toBe('Military Grade Composite');
    for (const ship of ['Anaconda', 'SmallCombat01_NX', 'MediumTransport01', 'UnknownFutureHull']) {
      for (const [suffix, expected] of Object.entries({
        grade1: 'Lightweight Alloy',
        grade2: 'Reinforced Alloy',
        grade3: 'Military Grade Composite',
        mirrored: 'Mirrored Surface Composite',
        reactive: 'Reactive Surface Composite',
      }))
        expect(componentName(`$${ship}_Armour_${suffix}_name;`)).toBe(expected);
    }
  });
  it('recognizes wrapped case-insensitive journal modules with class and mount distinctions', () => {
    expect(componentName('Int_CargoRack_Size6_Class1')).toBe('6E Cargo Rack');
    expect(
      componentName({ Name: 'Int_Hyperdrive_Size5_Class5', Name_Localised: 'Frame Shift Drive' }),
    ).toBe('5A Frame Shift Drive');
    expect(
      componentName({
        Name: 'Int_ShieldGenerator_Size6_Class3',
        Name_Localised: 'Shield Generator',
      }),
    ).toBe('6C Shield Generator');
    expect(
      componentName({
        Name: 'Int_ShieldGenerator_Size6_Class3',
        Name_Localised: '6c Shield Generator',
      }),
    ).toBe('6C Shield Generator');
    expect(
      componentName({ Name: 'Anaconda_Armour_Grade3', Name_Localised: 'Military Grade Composite' }),
    ).toBe('Military Grade Composite');
    expect(componentSize('Int_CargoRack_Size6_Class1')).toBe(6);
    expect(componentSize('Int_Hyperdrive_Size5_Class1')).toBe(5);
    expect(componentSize('$Hpt_ShieldBooster_Size0_Class5_name;')).toBe(0);
    expect(componentSize('$smallcombat01_nx_armour_grade3_name;')).toBe('hull');
    expect(componentSize('int_futuremodule')).toBeNull();
    expect(
      componentName({
        Item: '$INT_HYPERDRIVE_SIZE5_CLASS5_name;',
        Item_Localised: '$int_hyperdrive_size5_class5_name;',
      }),
    ).toBe('5A Frame Shift Drive');
    expect(componentName({ Name: '$Hpt_PulseLaser_Gimbal_Small_name;' })).toBe(
      '1G Pulse Laser (Gimballed)',
    );
    expect(componentName({ Item: 'not_in_catalog', Item_Localised: 'Localized new module' })).toBe(
      'Localized new module',
    );
    expect(
      componentName({ Name: 'not_in_catalog', Name_Localised: 'Localized stored module' }),
    ).toBe('Localized stored module');
  });
  it('resolves every bundled FDevIDs component identifier without exposing localization syntax', () => {
    for (const row of outfittingText.trim().split(/\r?\n/).slice(1)) {
      const symbol = row.split(',')[1];
      const label = componentName(`$${symbol}_name;`);
      expect(label, symbol).not.toMatch(/\$|;|_name|^Unknown component$/);
    }
  });
  it('handles absent and unknown records and displays readable ship, slot and engineering names', () => {
    expect(componentName()).toBe('Unknown component');
    expect(componentName({ Item: null })).toBe('Unknown component');
    expect(componentName('$Int_FutureWidget_name;')).toBe('Future Widget');
    expect(shipName('$smallcombat01_nx_name;')).toBe('Kestrel Mk II');
    expect(journalSlotName('Slot03_Size6')).toBe('Optional internal 3 (class 6)');
    expect(journalSlotName('TinyHardpoint2')).toBe('Utility mount 2');
    expect(journalSlotName('FrameShiftDrive')).toBe('Frame shift drive');
    expect(engineeringName('FSD_LongRange')).toBe('Increased range');
  });
});
