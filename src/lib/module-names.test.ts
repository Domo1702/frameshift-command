import { expect, it } from 'vitest';
import { componentName } from './catalog';
import { localizedComponentName } from './module-names';
import type { CatalogueText } from './localized-text';
import { gameNames } from './voice-game-names';
import { gameLabel } from '../localization/terminology/presentation';

const german = gameNames('de-DE', []);

it('keeps size, class and mount around the translated name', () => {
  expect(localizedComponentName('Int_Hyperdrive_Size5_Class5', 'de-DE', german)).toBe(
    '5A Frameshiftantrieb',
  );
  expect(localizedComponentName('Hpt_BeamLaser_Gimbal_Medium', 'de-DE', german)).toBe(
    '2D Strahlenlaser (kardanisch)',
  );
  expect(
    localizedComponentName('Hpt_BeamLaser_Gimbal_Medium', 'fr-FR', gameNames('fr-FR', [])),
  ).toBe('2D Rayon Laser (rotatif)');
});

it('names a symbol a reward variant shares as the regular module, not as nothing', () => {
  expect(localizedComponentName('Int_CargoRack_Size6_Class1', 'de-DE', german)).toBe(
    '6E Frachtgestell',
  );
  expect(german('module', 'Int_CargoRack_Size6_Class1', 'x')).toBe('Frachtgestell');
});

it('reads journal rows, stored-module rows and catalogue modules alike', () => {
  expect(localizedComponentName({ Item: 'int_refinery_size4_class5' }, 'de-DE', german)).toBe(
    '4A Raffinerie',
  );
  expect(
    localizedComponentName(
      { Name: '$int_refinery_size4_class5_name;', Name_Localised: 'Refinery' },
      'de-DE',
      german,
    ),
  ).toBe('4A Raffinerie');
  expect(localizedComponentName({ symbol: 'Int_FuelScoop_Size7_Class5' }, 'de-DE', german)).toBe(
    '7A Treibstoffsammler',
  );
  expect(localizedComponentName('Anaconda_Armour_Grade3', 'de-DE', german)).toBe(
    'Militär-Komposit',
  );
});

it("prefers the game's own journal name to EDDI's", () => {
  const learned = gameNames('de-DE', [
    { category: 'module', id: 'int_refinery_size4_class5', label: 'Raffinerie (Spiel)' },
  ]);
  expect(localizedComponentName('Int_Refinery_Size4_Class5', 'de-DE', learned)).toBe(
    '4A Raffinerie (Spiel)',
  );
});

it('leaves English and unknown modules as the English label', () => {
  for (const value of [
    'Hpt_BeamLaser_Gimbal_Medium',
    { Name: 'Int_Unheard_Of', Name_Localised: 'Mystery' },
  ])
    expect(localizedComponentName(value, 'en-GB', gameNames('en-GB', []))).toBe(
      componentName(value),
    );
  expect(
    localizedComponentName({ Name: 'Int_Unheard_Of', Name_Localised: 'Mystery' }, 'de-DE', german),
  ).toBe('Mystery');
});

it('names a size the game data lacks as its kind, as EDDI does', () => {
  expect(german('module', 'Int_CorrosionProofCargoRack_Size6_Class1', 'x')).toBe(
    'Korrosionsbeständiges Frachtgestell',
  );
});

it("links a module EDDI's symbol list misses by its English name", () => {
  expect(german('module', 'Int_Repairer_Size1_Class5', 'x')).toBe(
    'Automatische Feldwartungs-Einheit',
  );
});

it("names blueprints as EDDI does, by the journal's blueprint name or FrameShift's English one", () => {
  for (const id of ['FSD_LongRange', 'fsd_longrange', 'Increased range'])
    expect(gameLabel('de-DE', 'blueprint', id, 'x')).toBe('Erhöhte FSA-Reichweite');
  expect(gameLabel('de-DE', 'blueprint', 'PowerDistributor_PriorityEngines', 'x')).toBe(
    'Antriebsfokussierter Energieverteiler',
  );
  expect(gameLabel('en-GB', 'blueprint', 'FSD_LongRange', 'x')).toBe('Increased range');
});

it('translates cosmetics and modules only EDDI lists', () => {
  const translate = (text: CatalogueText): string =>
    `<${text.key.replace('commander:shipTerms.', '')}${Object.keys(text.values ?? {}).length ? JSON.stringify(text.values) : ''}>`;
  expect(
    localizedComponentName({ Item: 'paintjob_cobramkiii_default_52' }, 'de-DE', german, translate),
  ).toBe('<cosmetic.paintJob>');
  expect(
    localizedComponentName({ Item: 'weaponcustomisation_red' }, 'de-DE', german, translate),
  ).toBe('<cosmetic.weaponColourNamed{"colour":"<colour.red>"}>');
  expect(localizedComponentName('modularcargobaydoor', 'de-DE', german, translate)).toBe(
    'Frachtluke',
  );
  expect(
    localizedComponentName(
      { Item: 'paintjob_x', Item_Localised: 'Lackierung (Spiel)' },
      'de-DE',
      german,
      translate,
    ),
  ).toBe('Lackierung (Spiel)');
});
