import { expect, it } from 'vitest';
import { migrateConsoleDashboardLayout, useApp, normalizeDiscoveriesHeight } from './store';

it('bounds stored discovery heights and preserves the automatic-height preference', () => {
  expect(normalizeDiscoveriesHeight(null)).toBeNull();
  expect(normalizeDiscoveriesHeight(NaN)).toBeNull();
  expect(normalizeDiscoveriesHeight('900')).toBeNull();
  expect(normalizeDiscoveriesHeight(-10)).toBe(300);
  expect(normalizeDiscoveriesHeight(9000)).toBe(2800);
  expect(normalizeDiscoveriesHeight(576.8)).toBe(577);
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
