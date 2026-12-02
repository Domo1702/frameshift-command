import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationManager, type NotificationInput } from './notification-core';

// A fixed clock: these checks compare against freshness windows, so they must not depend on when the run happens.
const fixedNow = Date.parse('2026-12-01T12:00:00Z');
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(fixedNow);
});
afterEach(() => {
  vi.useRealTimers();
});
const now = fixedNow;
const input = (key: string, systemKey = '1'): NotificationInput => ({
  scope: 'live:F1',
  category: 'hge',
  severity: 'potential',
  title: key,
  description: 'Fresh finding',
  systemKey,
  system: systemKey === '1' ? 'Sol' : 'Sirius',
  source: 'Journal',
  sourceId: key,
  verification: 'predicted',
  timestamp: new Date(now).toISOString(),
  dedupKey: key,
});
function manager() {
  const m = new NotificationManager();
  m.setContext({ scope: 'live:F1', systemKey: '1', watching: true, replay: false });
  return m;
}
describe('Discovery visit ownership', () => {
  it('keeps the same visit across refresh/restart but gives return visits a fresh identity', () => {
    const m = manager(),
      first = m.receive(input('first'), now)!;
    expect(first.visitId).toBeTruthy();
    m.setContext({ ...m.context });
    expect(m.archives['live:F1'].visit?.id).toBe(first.visitId);
    const b = manager();
    b.restore(
      'live:F1',
      JSON.parse(JSON.stringify(m.archives['live:F1'])) as (typeof m.archives)['live:F1'],
    );
    expect(b.archives['live:F1'].visit?.id).toBe(first.visitId);
    b.setContext({ ...b.context, systemKey: '2' });
    const second = b.receive(input('second', '2'), now)!;
    expect(second.visitId).not.toBe(first.visitId);
    b.setContext({ ...b.context, systemKey: '1' });
    expect(b.archives['live:F1'].visit?.id).not.toBe(first.visitId);
    expect(b.archives['live:F1'].records).toHaveLength(2);
  });
  it('does not relabel older archives as discoveries in the new visit', () => {
    const m = manager();
    const legacy = {
      ...input('legacy'),
      id: 'legacy',
      read: false,
      dismissed: false,
      receivedAt: now,
      finishedAt: now,
    };
    m.restore('live:F1', { version: 1, records: [legacy], seen: [] });
    expect(m.archives['live:F1'].visit?.id).toBeTruthy();
    expect(m.archives['live:F1'].records[0].visitId).toBeUndefined();
  });
  it('clears only the current visit while retaining other visits and duplicate protection', () => {
    const m = manager(),
      first = m.receive(input('first'), now)!;
    m.setContext({ ...m.context, systemKey: '2' });
    m.receive(input('second', '2'), now);
    m.clearVisit('live:F1');
    expect(m.archives['live:F1'].records.map((r) => r.id)).toEqual([first.id]);
    expect(m.receive(input('second', '2'), now)).toBeUndefined();
  });
  it('clears one current-visit category without touching other panels, visits or deduplication', () => {
    const m = manager(),
      old = m.receive(input('older'), now)!;
    m.setContext({ ...m.context, systemKey: '2' });
    const hge = m.receive(input('hge', '2'), now)!;
    const miningInput = { ...input('mining', '2'), category: 'mining' as const };
    m.receive(miningInput, now);
    const exo = m.receive({ ...input('exo', '2'), category: 'exobiology' }, now)!;
    m.advance(now, true, false);
    expect(m.current?.event.id).toBe(hge.id);
    m.clearVisit('live:F1', 'mining');
    expect(m.current?.event.id).toBe(hge.id);
    expect(m.queue.map((p) => p.event.id)).toEqual([exo.id]);
    expect(m.archives['live:F1'].records.map((r) => r.id)).toEqual([old.id, hge.id, exo.id]);
    expect(m.receive(miningInput, now + 1)).toBeUndefined();
    m.finish(now + 1);
    m.advance(now + 2, true, false);
    m.clearVisit('live:F1', 'exobiology');
    expect(m.current).toBeNull();
    expect(m.archives['live:F1'].records.map((r) => r.id)).toEqual([old.id, hge.id]);
  });
});
