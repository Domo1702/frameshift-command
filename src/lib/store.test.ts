import { expect, it } from 'vitest';
import {
  migrateDashboardLayout,
  migrateRedesignedDashboardLayout,
  migrateConsoleDashboardLayout,
  useApp,
  widgetIds,
  normalizeDiscoveriesHeight,
} from './store';

it('bounds stored discovery heights and preserves the automatic-height preference', () => {
  expect(normalizeDiscoveriesHeight(null)).toBeNull();
  expect(normalizeDiscoveriesHeight(NaN)).toBeNull();
  expect(normalizeDiscoveriesHeight('900')).toBeNull();
  expect(normalizeDiscoveriesHeight(-10)).toBe(300);
  expect(normalizeDiscoveriesHeight(9000)).toBe(2800);
  expect(normalizeDiscoveriesHeight(576.8)).toBe(577);
});

it('upgrades existing dashboards and removes the retired ship widget while retaining other choices', () => {
  const layout = migrateDashboardLayout({
    order: ['engineers', 'ship', 'system', 'materials', 'missions', 'ship'],
    hidden: ['ship', 'missions', 'ai'],
    sizes: { ship: 'wide', materials: 'wide', traders: 'tall' },
  });
  expect(layout.order.slice(0, 4)).toEqual(['engineers', 'system', 'missions', 'materials']);
  expect(layout.order).toHaveLength(widgetIds.length - 4);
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
  expect(layout.order).toHaveLength(widgetIds.length - 1);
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
  ).toBe(widgetIds.length - 1);
});

it('migrates to the four essential sections with retained sizing and an idempotent reset', () => {
  const original = {
    order: ['materials', 'system', 'banner', 'ai'],
    hidden: ['ai', 'banner'],
    sizes: { banner: 'tall', materials: 'wide', system: 'normal' },
  };
  const migrated = migrateConsoleDashboardLayout(original);
  expect(migrated).toEqual({
    order: ['banner', 'system', 'station', 'ai'],
    hidden: [],
    sizes: { banner: 'tall', system: 'normal' },
  });
  expect(migrateConsoleDashboardLayout(migrated)).toEqual(migrated);
  useApp.getState().resetLayout();
  expect(useApp.getState().layout.order).toEqual(['banner', 'system', 'station', 'ai']);
});
