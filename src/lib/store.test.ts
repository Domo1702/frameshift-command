import { expect, it } from 'vitest';
import { migrateDashboardLayout, migrateRedesignedDashboardLayout, widgetIds } from './store';

it('upgrades existing dashboards and removes the retired ship widget while retaining other choices', () => {
  const layout = migrateDashboardLayout({
    order: ['engineers', 'ship', 'system', 'materials', 'missions', 'ship'],
    hidden: ['ship', 'missions', 'ai'],
    sizes: { ship: 'wide', materials: 'wide', traders: 'tall' },
  });
  expect(layout.order.slice(0, 4)).toEqual(['engineers', 'system', 'missions', 'materials']);
  expect(layout.order).toHaveLength(widgetIds.length - 3);
  expect(layout.hidden).toEqual(['ai']);
  expect(layout.sizes).toEqual({ materials: 'wide', traders: 'tall' });
  expect(migrateDashboardLayout(layout)).toEqual(layout);
});

it('splits the system widget in place while preserving custom order, visibility and sizes', () => {
  const old = {
    order: ['engineers', 'system', 'missions', 'materials', 'traders'],
    hidden: ['traders', 'commander', 'hge', 'mining'],
    sizes: { engineers: 'tall', materials: 'wide' },
  };
  const layout = migrateRedesignedDashboardLayout(old);
  expect(layout.order.slice(0, 7)).toEqual([
    'engineers',
    'banner',
    'system',
    'candidates',
    'opportunities',
    'missions',
    'materials',
  ]);
  expect(layout.order).toHaveLength(widgetIds.length);
  expect(layout.hidden).toEqual(old.hidden);
  expect(layout.sizes).toEqual(old.sizes);
  expect(migrateRedesignedDashboardLayout(layout)).toEqual(layout);
});

it('keeps hidden system contents hidden and does not unhide later customized widgets', () => {
  const split = migrateRedesignedDashboardLayout({
    order: ['system', 'missions'],
    hidden: ['system'],
  });
  expect(split.hidden).toEqual(['system', 'banner', 'candidates', 'opportunities']);
  const customized = {
    ...split,
    hidden: ['banner', 'opportunities', 'missions'],
    order: [...split.order].reverse(),
  };
  expect(migrateRedesignedDashboardLayout(customized)).toEqual(customized);
  expect(
    new Set(migrateRedesignedDashboardLayout({ order: ['bad', 'system', 'system'] }).order).size,
  ).toBe(widgetIds.length);
});
