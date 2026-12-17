import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  NotificationManager,
  defaultNotificationSettings,
  type NotificationArchive,
} from './notification-core';

// A fixed clock: these checks compare against freshness windows, so they must not depend on when the run happens.
const fixedNow = Date.parse('2026-12-01T12:00:00Z');
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(fixedNow);
});
afterEach(() => {
  vi.useRealTimers();
});
it('ignores corrupt archive rows and normalizes read state without replay', () => {
  const m = new NotificationManager();
  m.restore(
    'live:F1',
    { records: [null, { scope: 'live:F1', id: 'bad' }] } as unknown as NotificationArchive,
    10,
  );
  expect(m.archives['live:F1'].records).toEqual([]);
});
it('settings test remains available when the exobiology category is disabled', () => {
  const m = new NotificationManager();
  m.settings = {
    ...defaultNotificationSettings(),
    location: 'game',
    categories: { exobiology: false, mining: true, hge: true, powerplay: true, combat: true },
    overlay: { ...defaultNotificationSettings().overlay, enabled: true },
  };
  m.receive({
    scope: 'test',
    category: 'exobiology',
    severity: 'info',
    title: 'Test',
    description: 'No live discovery',
    source: 'Settings',
    sourceId: 'test',
    verification: 'test',
    timestamp: new Date().toISOString(),
    dedupKey: 'test',
    test: true,
  });
  m.advance(Date.now(), false, true);
  expect(m.current?.event.test).toBe(true);
  expect(m.archives.test.records).toHaveLength(0);
});
