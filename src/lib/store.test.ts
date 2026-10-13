import { expect, it } from 'vitest';
import { migrateDashboardLayout, widgetIds } from './store';

it('upgrades existing dashboards and removes the retired ship widget while retaining other choices', () => {
  const layout = migrateDashboardLayout({
    order: ['engineers', 'ship', 'system', 'materials', 'missions', 'ship'],
    hidden: ['ship', 'missions', 'ai'],
    sizes: { ship: 'wide', materials: 'wide', traders: 'tall' },
  });
  expect(layout.order.slice(0, 4)).toEqual(['engineers', 'system', 'missions', 'materials']);
  expect(layout.order).toHaveLength(widgetIds.length);
  expect(layout.hidden).toEqual(['ai']);
  expect(layout.sizes).toEqual({ materials: 'wide', traders: 'tall' });
  expect(migrateDashboardLayout(layout)).toEqual(layout);
});
