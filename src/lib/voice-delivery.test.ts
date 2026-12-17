import { beforeEach, expect, it, vi } from 'vitest';
const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('./bridge', () => ({ desktop: true, command: invoke }));
beforeEach(() => {
  vi.resetModules();
  invoke.mockReset();
  invoke.mockImplementation((name: string) =>
    Promise.resolve(name === 'voice_enqueue' ? true : null),
  );
});
const event = () => ({
  scope: 'live:VOICE:Live',
  systemKey: '1',
  category: 'hge' as const,
  severity: 'high' as const,
  title: 'High Grade Emissions confirmed',
  description: 'Synthetic',
  source: 'Live journal',
  sourceId: 'one',
  verification: 'journal' as const,
  timestamp: new Date().toISOString(),
  dedupKey: 'one',
});
async function setup() {
  const n = await import('./notifications');
  n.notificationManager.setContext({
    scope: 'live:VOICE:Live',
    systemKey: '1',
    watching: true,
    replay: false,
  });
  return n;
}
it('hands off accepted events independently of hidden/off visuals without double audio', async () => {
  const n = await setup();
  n.notificationManager.settings.location = 'off';
  await n.emitNotification(event());
  const record = n.notificationManager.archives['live:VOICE:Live'].records[0];
  expect(invoke).toHaveBeenCalledWith('voice_enqueue', {
    event: expect.objectContaining({ id: record.id }) as unknown,
  });
  await n.notificationBeep(record.id);
  expect(invoke.mock.calls.filter((c) => c[0] === 'notification_sound')).toHaveLength(0);
  await n.emitNotification(event());
  expect(invoke.mock.calls.filter((c) => c[0] === 'voice_enqueue')).toHaveLength(1);
});
it('preserves the existing beep for speech-ineligible events', async () => {
  invoke.mockImplementation((name: string) =>
    Promise.resolve(name === 'voice_enqueue' ? false : null),
  );
  const n = await setup();
  await n.emitNotification(event());
  const record = n.notificationManager.archives['live:VOICE:Live'].records[0];
  await n.notificationBeep(record.id);
  expect(invoke).toHaveBeenCalledWith('notification_sound', { id: record.id });
});
it('does not deliver restored history, simulated replay, disabled categories or overlay tests as live speech', async () => {
  const n = await setup();
  await n.loadNotifications('live:VOICE:Live');
  n.notificationManager.settings.categories.hge = false;
  await n.emitNotification(event());
  n.notificationManager.settings.categories.hge = true;
  n.notificationManager.setContext({
    scope: 'live:VOICE:Live',
    systemKey: '1',
    watching: true,
    replay: true,
  });
  await n.emitNotification(event());
  n.notificationManager.restore('live:VOICE:Live', { records: [] });
  n.notificationManager.receive({ ...event(), test: true, verification: 'test' });
  expect(invoke.mock.calls.filter((c) => c[0] === 'voice_enqueue')).toHaveLength(0);
});
