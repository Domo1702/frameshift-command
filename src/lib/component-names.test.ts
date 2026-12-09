import { describe, expect, it } from 'vitest';
import eddi from '../localization/terminology/eddi.json';
import outfittingText from '../../data/outfitting.csv?raw';
import {
  componentName,
  componentSize,
  shipName,
  journalSlotText,
  engineeringName,
} from './catalog';
import { englishText } from './localized-text';

/** A journal slot's name in the English master's words. */
const journalSlotName = (value: unknown) => englishText(journalSlotText(value));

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
    expect(componentName('$Int_FutureWidget_name;')).toBe('Internal module');
    expect(componentName('hpt_futurecannon_fixed_huge')).toBe('Hardpoint module');
    expect(componentName('something_unheard_of')).toBe('Unknown component');
    expect(shipName('$smallcombat01_nx_name;')).toBe('Kestrel Mk II');
    expect(journalSlotName('Slot03_Size6')).toBe('Optional internal 3 (class 6)');
    expect(journalSlotName('TinyHardpoint2')).toBe('Utility mount 2');
    expect(journalSlotName('FrameShiftDrive')).toBe('Frame shift drive');
    expect(engineeringName('FSD_LongRange')).toBe('Increased range');
  });
  it('names cosmetics and unlisted modules in words, never as a title-cased symbol', () => {
    for (const [symbol, expected] of Object.entries({
      paintjob_cobramkiii_default_52: 'Paint job',
      decal_explorer_elite05: 'Decal',
      nameplate_shipname_white: 'Nameplate',
      nameplate_shipid_doubleline_black: 'ID plate',
      bobble_christmastree: 'Bobblehead',
      string_lights_coloured: 'Coloured string lights',
      string_lights_future_blue: 'String lights',
      weaponcustomisation_red: 'Weapon colour: red',
      weaponcustomisation_sparkle: 'Weapon colour',
      enginecustomisation_purple: 'Engine colour: purple',
      voicepack_verity: 'Voice pack: Verity',
      cobramkiii_shipkit1_spoiler3: 'Ship kit: spoiler',
      anaconda_shipkit2raider_wings1: 'Ship kit: wings',
      python_shipkit1_tail2: 'Ship kit: tail',
      asp_shipkit1_bumper4: 'Ship kit: bumper',
      krait_mkii_shipkit1: 'Ship kit',
      cobramkiii_cockpit: 'Cockpit Canopy',
      modularcargobaydoor: 'Cargo Hatch',
      int_codexscanner: 'Composition Scanner',
      hpt_shipdatalinkscanner: 'Data Link Scanner',
      independent_fighter_armour_standard: 'Fighter Armour',
      hpt_beamlaser_fixed_indie_fighter: 'Beam Laser',
    }))
      expect(componentName({ Item: symbol }), symbol).toBe(expected);
    expect(componentName({ Item: 'int_fighterbay_size5_class1' })).toBe('5D Vessel Hangar');
    expect(componentName({ Item: 'int_buggybay_size2_class1' })).toMatch(
      /Planetary Vehicle Hangar/,
    );
    expect(componentName({ Item: 'int_guardianfsdbooster_size5' })).toMatch(/Guardian FSD Booster/);
    expect(componentName({ Item: 'paintjob_cobramkiii_default_52', name: 'paintjob_x' })).toBe(
      'Paint job',
    );
  });
  it('names SRVs, fighters, cosmetic slots and unknown identifiers in words', () => {
    expect(shipName('testbuggy')).toBe('SRV Scarab');
    expect(shipName('independent_fighter')).toBe('Taipan');
    expect(shipName('UnknownFutureHull')).toBe('Unknown future hull');
    for (const [slot, expected] of Object.entries({
      PaintJob: 'Paint job',
      Decal1: 'Decal 1',
      ShipName0: 'Nameplate 1',
      ShipID1: 'ID plate 2',
      Bobble03: 'Bobblehead 3',
      ShipKitSpoiler: 'Ship kit: spoiler',
      WeaponColour: 'Weapon colour',
      EngineColour: 'Engine colour',
      VesselVoice: 'Voice pack',
      DataLinkScanner: 'Data link scanner',
      CodexScanner: 'Composition scanner',
      DiscoveryScanner: 'Discovery scanner',
      PlanetaryApproachSuite: 'Planetary approach suite',
      ShipCockpit: 'Cockpit',
      SomeFutureSlot: 'Some future slot',
    }))
      expect(journalSlotName(slot), slot).toBe(expected);
    expect(engineeringName('Weapon_FutureBlueprint')).toBe('Weapon future blueprint');
  });
  it('names every module EDDI lists, the outfitting data or not, without a symbol', () => {
    for (const symbol of Object.keys(eddi.categories.module.symbols)) {
      const label = componentName({ Item: symbol });
      expect(label, symbol).not.toMatch(/_|\$|;|^Unknown component$/);
      expect(label.toLowerCase(), symbol).not.toBe(symbol.replace(/_/g, ' '));
    }
  });
});
