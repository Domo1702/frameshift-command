import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { command } from './bridge';
import { nearbySearch } from '../test/arrival-fixtures';
import type { NearbySearch } from './generated/NearbySearch';
vi.mock('./bridge', () => ({ command: vi.fn() }));
// The queue always sends its search as `search`; the bridge types command arguments loosely.
const sentSearch = (args?: Record<string, unknown>) => args?.search as NearbySearch | undefined;
beforeEach(() => {
  vi.resetModules();
  vi.mocked(command).mockReset();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());
it('paces background mining requests and prioritizes arrival evidence ahead of the backlog', async () => {
  const { queuedSpansh } = await import('./spansh-queue');
  let complete!: (value: unknown) => void;
  vi.mocked(command)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    )
    .mockResolvedValue({ data: {} });
  const signal = new AbortController().signal;
  const first = queuedSpansh(nearbySearch({ kind: 'hotspots', mineral: 'Platinum' }), signal);
  const second = queuedSpansh(nearbySearch({ kind: 'hotspots', mineral: 'Painite' }), signal);
  const arrival = queuedSpansh(nearbySearch({ kind: 'pristine', system: 'Sol' }), signal);
  await vi.advanceTimersByTimeAsync(0);
  expect(command).toHaveBeenCalledTimes(1);
  complete({ data: {} });
  await vi.advanceTimersByTimeAsync(1599);
  expect(command).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(sentSearch(vi.mocked(command).mock.calls[1][1])?.kind).toBe('pristine');
  await vi.advanceTimersByTimeAsync(1600);
  expect(sentSearch(vi.mocked(command).mock.calls[2][1])?.kind).toBe('hotspots');
  await Promise.all([first, second, arrival]);
});
it('drops an obsolete queued system immediately and retries one throttle response', async () => {
  const { queuedSpansh } = await import('./spansh-queue');
  vi.mocked(command).mockRejectedValueOnce(new Error('Throttled')).mockResolvedValue({ data: {} });
  const active = new AbortController(),
    old = new AbortController();
  const first = queuedSpansh(nearbySearch({ kind: 'hotspots', system: 'New' }), active.signal);
  const stale = queuedSpansh(nearbySearch({ kind: 'hotspots', system: 'Old' }), old.signal).catch(
    (error: unknown) => error,
  );
  old.abort('Departed');
  // A reason given as text reaches the caller as an Error with that message.
  expect(await stale).toMatchObject({ message: 'Departed' });
  await vi.advanceTimersByTimeAsync(1600);
  await first;
  expect(command).toHaveBeenCalledTimes(2);
  expect(
    vi.mocked(command).mock.calls.every(([, args]) => sentSearch(args)?.system === 'New'),
  ).toBe(true);
});
