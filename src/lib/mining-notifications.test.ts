import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { miningBodyNotifications } from './mining-notifications';
import type { PristineSpot } from './arrival-alerts';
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
const spot = (
  ring: string,
  mineral = 'Platinum',
  source: 'Mapped' | 'Reported' = 'Mapped',
): PristineSpot => ({
  key: `${ring}:${mineral}`,
  ring,
  mineral,
  source,
  count: 2,
  freshLocal: source === 'Mapped',
});
const group = (spots = [spot('Sol 1 A Ring')], informationSpots: PristineSpot[] = []) =>
  miningBodyNotifications({ spots, informationSpots }, { spots, informationSpots });
const input = (patch: Partial<NotificationInput> = {}): NotificationInput => ({
  ...group()[0],
  scope: 'live:F1',
  category: 'mining',
  system: 'Sol',
  systemKey: '1',
  timestamp: new Date(now).toISOString(),
  ...patch,
});
function manager() {
  const m = new NotificationManager();
  m.setContext({ scope: 'live:F1', systemKey: '1', watching: true, replay: false }, now);
  return m;
}

describe('Mining body notifications', () => {
  it('groups multiple rings and resources by parent body without mixing bodies', () => {
    const findings = group([
      spot('Sol 1 A Ring'),
      spot('Sol 1 B Ring', 'Painite'),
      spot('Sol 2 A Ring'),
    ]);
    expect(findings).toHaveLength(2);
    expect(findings[0]).toMatchObject({
      body: 'Sol 1',
      description:
        '4 hotspots across 2 rings. Evidence and reserve status are listed per resource.',
    });
    expect(findings[0].miningFindings?.map((f) => f.material)).toEqual(['Platinum', 'Painite']);
  });
  it('preserves per-resource evidence and unknown reserves in mixed-source bodies', () => {
    const [finding] = group([spot('Sol 1 A Ring')], [spot('Sol 1 B Ring', 'Tritium', 'Reported')]);
    expect(finding.verification).toBe('unknown');
    expect(finding.miningFindings).toEqual([
      expect.objectContaining({ source: 'journal', pristine: true }),
      expect.objectContaining({ source: 'community', pristine: false }),
    ]);
    expect(group([spot('Sol 1 A Ring', 'Platinum', 'Reported')])[0]).toMatchObject({
      severity: 'potential',
      verification: 'community',
    });
  });
  it('uses explicit parent names and only emits bodies with fresh changes, including their earlier findings', () => {
    const a = { ...spot('Unusual ring name'), body: 'Sol 1' },
      b = spot('Sol 1 B Ring', 'Painite'),
      other = spot('Sol 2 A Ring');
    const findings = miningBodyNotifications(
      { spots: [a, b, other], informationSpots: [] },
      { spots: [b] },
    );
    expect(findings).toHaveLength(1);
    expect(findings[0].miningFindings).toHaveLength(2);
    expect(findings[0].body).toBe('Sol 1');
  });
  it('keeps large snapshots within the manager dedup limit', () => {
    const findings = group(
      Array.from({ length: 40 }, (_, i) => spot('Sol 1 A Ring', `Resource ${i}`)),
    )[0];
    const m = manager();
    expect(m.receive(input(findings), now)?.miningFindings).toHaveLength(40);
  });
  it('updates queued and active presentations in place without extending the popup duration', () => {
    const m = manager(),
      first = m.receive(input(), now)!;
    const update = group([spot('Sol 1 A Ring'), spot('Sol 1 B Ring', 'Painite')])[0];
    expect(m.receive(input(update), now + 1)?.id).toBe(first.id);
    expect(m.queue).toHaveLength(1);
    expect(m.queue[0].event.miningFindings).toHaveLength(2);
    m.advance(now + 2, true, true);
    const until = m.current!.until;
    m.receive(input(group([spot('Sol 1 A Ring'), spot('Sol 1 B Ring', 'Tritium')])[0]), now + 3);
    expect(m.current!.event.id).toBe(first.id);
    expect(m.current!.event.miningFindings?.[1].material).toBe('Tritium');
    expect(m.current!.until).toBe(until);
    expect(m.archives['live:F1'].records).toHaveLength(1);
  });
  it('updates a completed card after restart without replaying a popup and can correct counts', () => {
    const a = manager();
    a.receive(input(), now);
    a.advance(now, true, false);
    a.finish(now + 3000);
    const b = manager();
    b.restore(
      'live:F1',
      JSON.parse(JSON.stringify(a.archives['live:F1'])) as (typeof a.archives)['live:F1'],
      now + 4000,
    );
    const more = group([{ ...spot('Sol 1 A Ring'), count: 3 }])[0];
    b.receive(input(more), now + 5000);
    expect(b.queue).toHaveLength(0);
    expect(b.archives['live:F1'].records[0].miningFindings?.[0].count).toBe(3);
    b.receive(input(), now + 6000);
    expect(b.archives['live:F1'].records[0].miningFindings?.[0].count).toBe(2);
    expect(b.archives['live:F1'].records).toHaveLength(1);
  });
  it('never merges separate bodies, systems or visits, nor revives cleared or dismissed cards', () => {
    const m = manager(),
      first = m.receive(input(), now)!;
    m.dismiss(first.scope, first.id, now + 1);
    m.receive(input(group([spot('Sol 1 A Ring'), spot('Sol 1 B Ring')])[0]), now + 2);
    expect(first.dismissed).toBe(true);
    expect(m.queue).toHaveLength(0);
    const other = m.receive(input(group([spot('Sol 2 A Ring')])[0]), now + 3)!;
    expect(other.id).not.toBe(first.id);
    m.setContext({ ...m.context, systemKey: '2' });
    const remote = m.receive(input({ systemKey: '2' }), now + 4)!;
    expect(remote.id).not.toBe(first.id);
    m.setContext({ ...m.context, systemKey: '1' });
    const returned = m.receive(input(group([spot('Sol 1 C Ring')])[0]), now + 5)!;
    expect(returned.visitId).not.toBe(first.visitId);
    m.clearVisit('live:F1');
    expect(m.receive(input(group([spot('Sol 1 C Ring')])[0]), now + 6)).toBeUndefined();
  });
});
