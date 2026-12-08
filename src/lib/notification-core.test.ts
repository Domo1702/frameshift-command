import { describe, it, expect } from 'vitest';
import { createTranslator } from '../localization/i18n';
import { renderNotificationCopy } from './notification-copy';
import {
  NotificationManager,
  defaultNotificationSettings,
  normalizeNotificationSettings,
  type NotificationInput,
  type NotificationArchive,
} from './notification-core';
const now = Date.parse('2026-10-26T12:00:00Z');
const event = (id = 'one', patch: Partial<NotificationInput> = {}): NotificationInput => ({
  scope: 'live:F1',
  category: 'hge',
  severity: 'potential',
  title: id,
  description: 'Fresh report',
  system: 'Sol',
  systemKey: '1',
  source: 'Journal',
  sourceId: id,
  verification: 'predicted',
  timestamp: new Date(now).toISOString(),
  dedupKey: id,
  ...patch,
});
function manager() {
  const m = new NotificationManager();
  m.setContext({ scope: 'live:F1', systemKey: '1', watching: true, replay: false }, now);
  return m;
}
describe('Unified notification manager', () => {
  it('renders the same accepted notice and archived descriptor in the current locale', async () => {
    const m = manager();
    const translation = createTranslator(() => {});
    await translation.initialize('en-GB');
    let accepted = 0;
    m.accepted = () => {
      accepted++;
    };
    const input = event('test-id', {
      localizedCopy: {
        title: 'events.miningDetected',
        detail: {
          key: 'events.miningSummary',
          values: { hotspots: 1234, rings: 2 },
        },
      },
    });
    m.receive(input, now);
    m.advance(now, true, false);
    const current = m.current;
    const archive = JSON.stringify(m.archives[input.scope]);
    await translation.change('fr-FR');
    expect(
      renderNotificationCopy(current?.event.localizedCopy, translation.engine, 'fr-FR'),
    ).toEqual({
      title: 'Point chaud de minage détecté',
      detail: 'Points chauds : 1\u202f234 · Anneaux : 2',
    });
    await translation.change('ru-RU');
    expect(
      renderNotificationCopy(current?.event.localizedCopy, translation.engine, 'ru-RU').title,
    ).toBe('Обнаружена горячая точка добычи');
    expect(m.current).toBe(current);
    expect(JSON.stringify(m.archives[input.scope])).toBe(archive);
    const restored = manager();
    restored.restore(input.scope, JSON.parse(archive) as NotificationArchive, now);
    expect(restored.archives[input.scope].records[0].localizedCopy).toEqual(input.localizedCopy);
    expect(m.receive(input, now)).toBeUndefined();
    expect(accepted).toBe(1);
    expect(m.current?.until).toBe(now + 3000);
    expect(
      renderNotificationCopy(
        {
          title: 'events.constructor',
          detail: { key: 'events.miningSummary', values: { rings: 2 } },
        },
        translation.engine,
        'ru-RU',
      ),
    ).toEqual({ title: undefined, detail: undefined });
  });
  it('defaults to app, three seconds, all categories, overlay/sound off', () => {
    const s = defaultNotificationSettings();
    expect(s.location).toBe('app');
    expect(s.duration).toBe(3);
    expect(Object.values(s.categories).every(Boolean)).toBe(true);
    expect(s.overlay.enabled || s.sound).toBe(false);
  });
  it('validates persisted settings and opacity', () => {
    expect(
      normalizeNotificationSettings({
        duration: 9 as 3,
        location: 'bad' as 'app',
        overlay: { ...defaultNotificationSettings().overlay, opacity: 5 },
      }),
    ).toMatchObject({ duration: 3, location: 'app', overlay: { opacity: 1 } });
  });
  it.each(['exobiology', 'hge', 'mining', 'powerplay'] as const)(
    'disables %s collection individually',
    (category) => {
      const m = manager();
      m.settings.categories[category] = false;
      expect(m.receive(event('x', { category }), now)).toBeUndefined();
      expect(m.queue).toHaveLength(0);
    },
  );
  it('off continues enabled history without a popup', () => {
    const m = manager();
    m.settings.location = 'off';
    expect(m.receive(event(), now)?.finishedAt).toBe(now);
    m.advance(now, true, true);
    expect(m.current).toBeNull();
    expect(m.archives['live:F1'].records).toHaveLength(1);
  });
  it.each([3, 5, 10] as const)('expires after %s seconds and records completion', (duration) => {
    const m = manager();
    m.settings.duration = duration;
    m.receive(event(), now);
    m.advance(now, true, false);
    expect(m.current?.surfaces).toEqual({ app: true, game: false });
    m.advance(now + duration * 1000 - 1, true, false);
    expect(m.current).not.toBeNull();
    m.advance(now + duration * 1000, true, false);
    expect(m.current).toBeNull();
    expect(m.archives['live:F1'].records[0].finishedAt).toBe(now + duration * 1000);
  });
  it('both uses one event/ID/history record and one clock', () => {
    const m = manager();
    m.settings.location = 'both';
    m.settings.overlay.enabled = true;
    const r = m.receive(event(), now);
    m.advance(now, true, true);
    expect(m.current?.surfaces).toEqual({ app: true, game: true });
    expect(m.current?.event.id).toBe(r?.id);
    expect(m.archives['live:F1'].records).toHaveLength(1);
  });
  it('game mode never displays in the app and waits for game focus', () => {
    const m = manager();
    m.settings.location = 'game';
    m.settings.overlay.enabled = true;
    m.receive(event(), now);
    m.advance(now, true, false);
    expect(m.current).toBeNull();
    m.advance(now + 1000, true, true);
    expect(m.current?.surfaces).toEqual({ app: false, game: true });
  });
  it('display changes end current without duplicate presentation', () => {
    const m = manager();
    m.receive(event(), now);
    m.advance(now, true, true);
    m.setSettings({ ...m.settings, location: 'both' }, now + 1);
    m.advance(now + 2, true, true);
    expect(m.current).toBeNull();
    expect(m.archives['live:F1'].records).toHaveLength(1);
  });
  it('deduplicates repeated IDs but admits predicted to confirmed transitions and other sites', () => {
    const m = manager();
    expect(m.receive(event(), now)).toBeDefined();
    expect(m.receive(event(), now)).toBeUndefined();
    expect(m.receive(event('one', { verification: 'journal' }), now)).toBeDefined();
    expect(m.receive(event('one', { bodyKey: 'other' }), now)).toBeDefined();
  });
  it('persists dedup and history across restart without replaying popups', () => {
    const a = manager();
    a.receive(event(), now);
    const b = manager();
    b.restore(
      'live:F1',
      JSON.parse(JSON.stringify(a.archives['live:F1'])) as (typeof a.archives)['live:F1'],
      now + 1,
    );
    expect(b.queue).toHaveLength(0);
    expect(b.archives['live:F1'].records[0].finishedAt).toBe(now + 1);
    expect(b.receive(event(), now + 2)).toBeUndefined();
    b.clear('live:F1');
    expect(b.receive(event(), now + 3)).toBeUndefined();
  });
  it('urgent events lead but cannot starve ordinary ones', () => {
    const m = manager();
    m.receive(event('ordinary'), now);
    for (let i = 0; i < 5; i++) m.receive(event(`urgent${i}`, { severity: 'high' }), now);
    const shown = [];
    for (let i = 0; i < 3; i++) {
      m.advance(now + i * 3000, true, true);
      shown.push(m.current?.event.title);
    }
    expect(shown).toEqual(['urgent0', 'urgent1', 'ordinary']);
  });
  it('system jumps end irrelevant popups and preserve archive', () => {
    const m = manager();
    m.receive(event(), now);
    m.advance(now, true, true);
    m.setContext({ ...m.context, systemKey: '2' }, now + 1);
    expect(m.current).toBeNull();
    expect(m.archives['live:F1'].records).toHaveLength(1);
  });
  it('commander activity may remain relevant across a jump', () => {
    const m = manager();
    m.receive(event('rank', { category: 'powerplay', relevance: 'commander' }), now);
    m.advance(now, true, true);
    m.setContext({ ...m.context, systemKey: '2' }, now + 1);
    expect(m.current?.event.title).toBe('rank');
  });
  it('profile changes, disconnect and replay suppress live events', () => {
    for (const patch of [{ scope: 'live:F2' }, { watching: false }, { replay: true }]) {
      const m = manager();
      m.receive(event(), now);
      m.advance(now, true, true);
      m.setContext({ ...m.context, ...patch }, now + 1);
      expect(m.current).toBeNull();
      expect(m.receive(event('new'), now + 2)).toBeUndefined();
    }
  });
  it('offline or unfocused events expire to history without a delayed burst', () => {
    const m = manager();
    m.receive(event(), now);
    m.advance(now + 31000, false, false);
    expect(m.queue).toHaveLength(0);
    expect(m.archives['live:F1'].records[0].finishedAt).toBe(now + 31000);
  });
  it('stale, future and expired reports remain history only', () => {
    const m = manager();
    for (const p of [
      { timestamp: new Date(now - 121000).toISOString() },
      { timestamp: new Date(now + 6000).toISOString() },
      { expiresAt: now },
    ])
      m.receive(event(JSON.stringify(p), p), now);
    expect(m.queue).toHaveLength(0);
    expect(m.archives['live:F1'].records).toHaveLength(3);
  });
  it('read/dismiss/clear work without deleting dedup tombstones', () => {
    const m = manager(),
      r = m.receive(event(), now)!;
    m.read(r.scope, r.id);
    expect(r.read).toBe(true);
    m.dismiss(r.scope, r.id, now + 1);
    expect(r.dismissed).toBe(true);
    expect(m.queue).toHaveLength(0);
    m.clear(r.scope);
    expect(m.archives[r.scope].records).toHaveLength(0);
    expect(m.archives[r.scope].seen).toHaveLength(1);
  });
  it('test events are explicitly labelled and never enter history or persistent dedup', () => {
    const m = manager();
    m.settings.location = 'game';
    m.settings.overlay.enabled = true;
    m.receive(event('test', { test: true, verification: 'test' }), now);
    m.advance(now, true, true);
    expect(m.current?.event.test).toBe(true);
    expect(m.archives['live:F1'].records).toHaveLength(0);
  });
  it('rejects malformed values and bounds queued/history storage', () => {
    const m = manager();
    expect(
      m.receive(event('bad', { estimatedValue: { credits: NaN, basis: 'organic' } }), now),
    ).toBeUndefined();
    for (let i = 0; i < 400; i++) m.receive(event(String(i)), now);
    expect(m.archives['live:F1'].records).toHaveLength(250);
    expect(m.queue).toHaveLength(128);
  });
});
