import { NotificationManager, type NotificationInput } from './notification-core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// A fixed clock: these checks compare against freshness windows, so they must not depend on when the run happens.
const fixedNow = Date.parse('2026-12-01T12:00:00Z');
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(fixedNow);
});
afterEach(() => {
  vi.useRealTimers();
});
const start = fixedNow;
function prepared() {
  const m = new NotificationManager();
  m.setContext({ scope: 'live:F1', systemKey: '1', watching: true, replay: false }, start);
  m.settings.location = 'both';
  m.settings.overlay.enabled = true;
  const r = m.receive(
    {
      scope: 'live:F1',
      category: 'exobiology',
      severity: 'info',
      title: 'Prepared',
      description: 'Test',
      systemKey: '1',
      source: 'Journal',
      sourceId: '1',
      verification: 'journal',
      timestamp: new Date(start).toISOString(),
      dedupKey: '1',
    } satisfies NotificationInput,
    start,
  )!;
  m.advance(start, true, true, true);
  return { m, r };
}
it('native readiness starts the full common duration after preparation without a second event', () => {
  const { m, r } = prepared();
  expect(m.current?.awaitingGame).toBe(true);
  m.activateGame(r.id, start + 1100);
  expect(m.current?.until).toBe(start + 4100);
  expect(m.current?.awaitingGame).toBe(false);
  expect(m.archives[r.scope].records).toHaveLength(1);
  m.advance(start + 4099, true, true, true);
  expect(m.current).not.toBeNull();
  m.advance(start + 4100, true, true, true);
  expect(m.current).toBeNull();
});
it('a failed game surface falls back only when the app surface was selected', () => {
  const { m, r } = prepared();
  m.overlayFailed(r.id, start + 1000);
  expect(m.current?.surfaces).toEqual({ app: true, game: false });
  expect(m.current?.until).toBe(start + 4000);
  const b = prepared();
  b.m.current!.surfaces.app = false;
  b.m.overlayFailed(b.r.id, start + 1000);
  expect(b.m.current).toBeNull();
});
it('late readiness after a location change cannot resurrect a notification', () => {
  const { m, r } = prepared();
  m.setContext({ ...m.context, systemKey: '2' }, start + 1);
  m.activateGame(r.id, start + 2);
  expect(m.current).toBeNull();
});
it('preparation timeout is bounded and returns game-only events to history', () => {
  const { m, r } = prepared();
  m.current!.surfaces.app = false;
  m.advance(start + 5000, false, true, true);
  expect(m.current).toBeNull();
  expect(m.archives[r.scope].records[0].finishedAt).toBe(start + 5000);
});
