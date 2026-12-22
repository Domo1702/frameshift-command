import { afterEach, expect, it, vi } from 'vitest';
import { recording, snapshotEvent, intelEvent } from './flight-recorder';
import type { Boundary } from './generated/Boundary';
import { SnapshotReceiver } from './snapshot-stream';
import type { Snapshot } from './types';

afterEach(() => recording(0, () => Promise.resolve(false)));

it('reports revision gaps, refresh and stale delivery without retaining snapshots', async () => {
  const events: Boundary[] = [];
  recording(3, (_g, event) => {
    events.push(event);
    return Promise.resolve(true);
  });
  const latest: Snapshot = {
    stream_revision: 5,
    demo: false,
    state: { commanders: {}, active: null, events_processed: 1 },
    connection: { status: 'Watching', directory: 'path-canary' },
  };
  const receiver = new SnapshotReceiver(() => Promise.resolve(latest), vi.fn());
  await receiver.receive({ revision: 4, base_revision: 3, patch: { value: 'patch-canary' } });
  await receiver.receive({ revision: 4 });
  await vi.waitFor(() => expect(events).toHaveLength(6));
  expect(events.flatMap((e) => ('Snapshot' in e ? [e.Snapshot.stage] : []))).toEqual([
    'Received',
    'BaseMismatch',
    'Refresh',
    'Accepted',
    'Received',
    'Stale',
  ]);
  expect(JSON.stringify(events)).not.toContain('canary');
});

it('drops excess observations and never sends queued data after disabling', async () => {
  const events: Boundary[] = [];
  recording(1, (_g, event) => {
    events.push(event);
    return Promise.resolve(true);
  });
  for (let i = 0; i < 100; i++) snapshotEvent('Received', i);
  await vi.waitFor(() => expect(events).toContainEqual({ Loss: { count: 36 } }));
  expect(events).toHaveLength(65);
  snapshotEvent('Accepted', 999);
  recording(0, () => Promise.resolve(false));
  snapshotEvent('Accepted', 1000);
  await Promise.resolve();
  expect(events).toHaveLength(65);
});

it('measures elapsed time across UTC skew and isolates reused v1 IDs by epoch and purpose', async () => {
  const events: Boundary[] = [];
  const monotonic = vi.spyOn(performance, 'now').mockReturnValue(100);
  const utc = vi.spyOn(Date, 'now').mockReturnValue(2_000_000);
  try {
    recording(7, (_g, e) => {
      events.push(e);
      return Promise.resolve(true);
    });
    intelEvent('ToolCall', 1, 'id-canary');
    utc.mockReturnValue(1_000_000);
    monotonic.mockReturnValue(140);
    intelEvent('ToolOk', 1, 'id-canary');
    intelEvent('SpeechSent', 1, 'id-canary');
    intelEvent('ToolCall', 2, 'id-canary');
    intelEvent('Late', 2, 'other-canary');
  } finally {
    monotonic.mockRestore();
    utc.mockRestore();
  }
  await vi.waitFor(() => expect(events).toHaveLength(5));
  const rows = events.flatMap((e) => ('Intel' in e ? [e.Intel] : []));
  expect(rows.map((r) => r.request)).toEqual([1, 1, 2, 3, null]);
  expect(rows[1].duration_ms).toBe(40);
  expect(rows[4].duration_ms).toBeNull();
  expect(JSON.stringify(rows)).not.toContain('canary');
});

it('does not make refresh dependent on a working recorder', async () => {
  recording(9, () => Promise.reject(new Error('offline')));
  const receiver = new SnapshotReceiver(() => Promise.reject(new Error('fetch failed')), vi.fn());
  await expect(receiver.receive({ revision: 1 })).rejects.toThrow('fetch failed');
});
