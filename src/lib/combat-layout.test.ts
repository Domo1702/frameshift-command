import { expect, it } from 'vitest';
import { combatOrder, combatPanelIds, moveCombatPanel } from './combat-layout';

it('recovers an incomplete or invalid saved order without losing any panels', () => {
  for (const value of [null, [], 'bad', { order: 'bad' }])
    expect(combatOrder(value)).toEqual(combatPanelIds);
  expect(combatOrder({ order: ['loadout', 'loadout', null, {}, 'unknown', 'ship'] })).toEqual([
    'loadout',
    'ship',
    'target',
    'session',
    'activity',
    'history',
  ]);
});
it('moves panels across rows in both directions without dropping hidden panel positions', () => {
  const order = combatOrder(null);
  expect(moveCombatPanel(order, 'loadout', 'target')).toEqual([
    'loadout',
    'target',
    'ship',
    'session',
    'activity',
    'history',
  ]);
  expect(moveCombatPanel(order, 'target', 'loadout')).toEqual([
    'ship',
    'session',
    'activity',
    'history',
    'loadout',
    'target',
  ]);
  expect(moveCombatPanel(order, 'ship', 'ship')).toBe(order);
  expect(order).toEqual(combatPanelIds);
});
