import { expect, it } from 'vitest';
import { loadoutStatusKey } from './loadout-freshness';

it('names the loadout statuses the backend records, and no other text', () => {
  expect(loadoutStatusKey('Verified at event time')).toBe(
    'commander:fleetView.loadoutStatus.verified',
  );
  expect(loadoutStatusKey('Changed since last Loadout; cached')).toBe(
    'commander:fleetView.loadoutStatus.changed',
  );
  expect(loadoutStatusKey('A status added later')).toBeUndefined();
  expect(loadoutStatusKey('toString')).toBeUndefined();
});
