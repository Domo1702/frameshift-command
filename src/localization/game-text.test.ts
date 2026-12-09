import { describe, expect, it } from 'vitest';
import { isRawToken, namedKey, spelledOut } from './game-text';

describe('spelledOut', () => {
  it.each([
    ['painite', 'Painite'],
    ['panthermkii', 'Panthermkii'],
    ['SRV_Scarab', 'SRV scarab'],
    ['DA', 'DA'],
    ['$int_powerplant_name;', 'Int powerplant'],
    ['$economy_HighTech;', 'High tech'],
    ['$government_Democracy;', 'Democracy'],
    ['$SYSTEM_SECURITY_high;', 'High'],
    ['$USS_Type_Salvage;', 'Salvage'],
    ['CivilUnrest', 'Civil unrest'],
    ['Civil Unrest', 'Civil unrest'],
    ['K_OrangeGiant', 'K orange giant'],
    ['Mission_Courier_Elections_name', 'Mission courier elections'],
    ['CarrierJumpRequest', 'Carrier jump request'],
    ['LIVE_CONFIRMED', 'Live confirmed'],
    ['Type9_Military', 'Type9 military'],
    ['$npc_name_decorate:#name=x;', 'Npc name decorate name x'],
    ['Wolf-Rayet', 'Wolf-rayet'],
    ['  ', ''],
  ])('reads %j as %j', (value, words) => {
    expect(spelledOut(value)).toBe(words);
  });
});

describe('isRawToken', () => {
  it('recognises the journal localisation syntax only', () => {
    expect(isRawToken(' $economy_HighTech; ')).toBe(true);
    expect(isRawToken('High Tech')).toBe(false);
    expect(isRawToken('$economy_HighTech')).toBe(false);
  });
});

describe('namedKey', () => {
  it('finds a key ignoring case, spaces and punctuation', () => {
    const names = { civilWar: 1, boom: 2 };
    expect(namedKey(names, 'Civil War')).toBe('civilWar');
    expect(namedKey(names, 'CIVIL_WAR')).toBe('civilWar');
    expect(namedKey(names, 'Bust')).toBeUndefined();
  });
});
