import { expect, it } from 'vitest';
import { potentialHgeMaterials, ArrivalTracker } from './arrival-alerts';
import { commander, now } from '../test/arrival-fixtures';
it('matches allegiance and active states on the same faction without using pending or unknown conditions', () => {
  const c = commander('Sirius', 'FSDJump');
  c.system!.Factions = [
    { Name: 'Imperial', Allegiance: 'Empire', FactionState: 'Boom' },
    {
      Name: 'Locals',
      Allegiance: 'Independent',
      FactionState: 'None',
      PendingStates: [{ State: 'Outbreak' }],
    },
  ];
  expect(potentialHgeMaterials(c)).toEqual([]);
  c.system!.Factions[1]!.ActiveStates = [{ State: 'Outbreak' }];
  expect(potentialHgeMaterials(c)).toEqual(['Pharmaceutical Isolators']);
  const tracker = new ArrivalTracker();
  tracker.inspect(commander(), true, false, now);
  expect(tracker.inspect(c, true, false, now).opportunity?.potential).toEqual([
    'Pharmaceutical Isolators',
  ]);
  expect(tracker.inspect(c, true, false, now).opportunity).toBeNull();
  expect(new ArrivalTracker().inspect(c, true, false, now).opportunity).toBeNull();
});

it('accepts journal state spellings without spaces', () => {
  const c = commander();
  c.system!.Factions = [{ Name: 'Locals', Allegiance: 'Independent', FactionState: 'CivilUnrest' }];
  expect(potentialHgeMaterials(c)).toEqual(['Improvised Components']);
});
