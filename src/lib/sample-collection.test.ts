import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { observation } from '../test/arrival-fixtures';
import { sampleCollection } from './sample-collection';
import { NotificationManager, defaultNotificationSettings } from './notification-core';

// A fixed clock: these checks compare against freshness windows, so they must not depend on when the run happens.
const fixedNow = Date.parse('2026-12-01T12:00:00Z');
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(fixedNow);
});
afterEach(() => {
  vi.useRealTimers();
});
const row = observation({
  event: 'ScanOrganic',
  scan_type: 'Log',
  species_id: '$Codex_Ent_Stratum_07_Name;',
  species: 'Stratum Tectonicas',
  system_key: '1',
  body_id: 2,
});
it('uses recorded names and progress while retaining unknown partial sampling', () => {
  expect(sampleCollection(undefined, row)).toMatchObject({
    name: 'Stratum Tectonicas',
    progress: 1,
    complete: false,
  });
  expect(sampleCollection(undefined, { ...row, scan_type: 'Sample' })).toMatchObject({
    progress: null,
  });
  expect(
    sampleCollection(undefined, {
      ...row,
      scan_type: 'Sample',
      collection: {
        progress: 2,
        complete: false,
        variant: 'Stratum Tectonicas - Emerald',
        variant_id: null,
      },
    }),
  ).toMatchObject({ name: 'Stratum Tectonicas - Emerald', progress: 2 });
  expect(sampleCollection(undefined, { ...row, scan_type: 'Analyse' })).toMatchObject({
    progress: 3,
    complete: true,
  });
  expect(sampleCollection(undefined, { ...row, event: 'Scan' })).toBeUndefined();
});
function manager() {
  const m = new NotificationManager();
  m.setContext({ scope: 'live:QA', systemKey: '1', watching: true, replay: false });
  return m;
}
const notice = (id: string) => ({
  scope: 'live:QA',
  systemKey: '1',
  category: 'exobiology' as const,
  severity: 'info' as const,
  title: id,
  description: 'Synthetic',
  source: 'Journal',
  sourceId: id,
  verification: 'journal' as const,
  timestamp: new Date().toISOString(),
  dedupKey: id,
});
it('fresh samples bypass an older popup and queued discoveries without losing history', () => {
  const m = manager();
  m.receive({ ...notice('older'), severity: 'high' });
  m.advance(Date.now(), true, false);
  m.receive({ ...notice('waiting'), category: 'mining' });
  m.queue.forEach((p) => {
    p.queuedAt -= 15000;
  });
  m.receive({
    ...notice('sample'),
    sampleCollection: { name: 'Stratum Tectonicas', progress: 1, complete: false },
  });
  expect(m.current).toBeNull();
  m.advance(Date.now(), true, false);
  expect(m.current?.event.title).toBe('sample');
  expect(m.archives['live:QA'].records.find((r) => r.title === 'older')?.reason).toContain(
    'Superseded',
  );
  expect(m.queue.some((p) => p.event.title === 'waiting')).toBe(true);
});
it('sample toggle and validation do not disable other findings or accept guessed progress', () => {
  const m = manager();
  m.settings.sampleCollections = false;
  expect(
    m.receive({
      ...notice('sample'),
      sampleCollection: { name: 'A', progress: 1, complete: false },
    }),
  ).toBeUndefined();
  expect(m.receive(notice('finding'))).toBeDefined();
  m.settings = defaultNotificationSettings();
  expect(
    m.receive({
      ...notice('invalid'),
      sampleCollection: { name: 'A', progress: 4, complete: true },
    }),
  ).toBeUndefined();
});
