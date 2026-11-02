import { it, expect } from 'vitest';
import {
  NotificationManager,
  defaultNotificationSettings,
  type NotificationInput,
} from './notification-core';
const now = Date.parse('2026-11-02T10:00:00Z');
const event: NotificationInput = {
  id: 'navigation:test',
  scope: 'live:F1',
  category: 'navigation',
  severity: 'info',
  title: 'Next waypoint ready',
  description: 'Review the next system',
  source: 'Navigation',
  sourceId: 'fixture',
  verification: 'unknown',
  timestamp: new Date(now).toISOString(),
  dedupKey: 'nav:1',
  relevance: 'commander',
  navigation: { kind: 'waypoint', speech: false },
  delivery: { app: false, game: true },
};
it('per-event channels cannot bypass global consent and game-only does not leak to the app', () => {
  const m = new NotificationManager();
  m.setContext({ scope: 'live:F1', systemKey: '1', watching: true, replay: false }, now);
  m.settings = {
    ...defaultNotificationSettings(),
    location: 'both',
    overlay: { ...defaultNotificationSettings().overlay, enabled: true },
  };
  m.receive(event, now);
  m.advance(now, true, true);
  expect(m.current?.surfaces).toEqual({ app: false, game: true });
  const off = new NotificationManager();
  off.setContext({ scope: 'live:F1', systemKey: '1', watching: true, replay: false }, now);
  off.settings = { ...defaultNotificationSettings(), location: 'off' };
  off.receive(event, now);
  off.advance(now, true, true);
  expect(off.current).toBeNull();
});
