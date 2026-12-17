import { beforeAll, describe, expect, it } from 'vitest';
import { createTranslator } from '../localization/i18n';
import { missionNameText } from './mission-names';

describe('missionNameText', () => {
  const translation = createTranslator(() => {});
  beforeAll(() => translation.initialize('en-GB'));
  it.each([
    [
      { Name: 'Mission_Courier_Elections_name', LocalisedName: 'Deliver the ballots' },
      'Deliver the ballots',
    ],
    [{ Name: 'Mission_Courier_Elections_name' }, 'Courier mission'],
    [{ Name: '$Mission_Massacre_Conflict_CivilWar_name;' }, 'Massacre mission'],
    [{ Name: 'Mission_Sightseeing_Celebrity' }, 'Passenger mission'],
    [{ Name: 'Mission_TheNewKind_Boom_name' }, 'The new kind boom'],
    [{ Name: '  ' }, ''],
    [{}, ''],
  ])('names %j as %j', (mission, name) => {
    expect(missionNameText(translation.engine, mission)).toBe(name);
  });
});
