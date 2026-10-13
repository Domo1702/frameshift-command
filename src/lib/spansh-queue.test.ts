import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { command } from './bridge';
vi.mock('./bridge', () => ({ command: vi.fn() }));
beforeEach(() => {
  vi.resetModules();
  vi.mocked(command).mockReset();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());
it('paces background mining requests and prioritizes arrival evidence ahead of the backlog', async () => {
  const { queuedSpansh } = await import('./spansh-queue');
  let complete!: (value: any) => void;
  vi.mocked(command)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    )
    .mockResolvedValue({ data: {} });
  const signal = new AbortController().signal;
  const first = queuedSpansh({ kind: 'hotspots', mineral: 'Platinum' }, signal);
  const second = queuedSpansh({ kind: 'hotspots', mineral: 'Painite' }, signal);
  const arrival = queuedSpansh({ kind: 'pristine', system: 'Sol' }, signal);
  await vi.advanceTimersByTimeAsync(0);
  expect(command).toHaveBeenCalledTimes(1);
  complete({ data: {} });
  await vi.advanceTimersByTimeAsync(1599);
  expect(command).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(vi.mocked(command).mock.calls[1][1]?.search.kind).toBe('pristine');
  await vi.advanceTimersByTimeAsync(1600);
  expect(vi.mocked(command).mock.calls[2][1]?.search.kind).toBe('hotspots');
  await Promise.all([first, second, arrival]);
});
it('drops an obsolete queued system immediately and retries one throttle response', async () => {
  const { queuedSpansh } = await import('./spansh-queue');
  vi.mocked(command).mockRejectedValueOnce(new Error('Throttled')).mockResolvedValue({ data: {} });
  const active = new AbortController(),
    old = new AbortController();
  const first = queuedSpansh({ kind: 'hotspots', system: 'New' }, active.signal);
  const stale = queuedSpansh({ kind: 'hotspots', system: 'Old' }, old.signal).catch(
    (error) => error,
  );
  old.abort('Departed');
  expect(await stale).toBe('Departed');
  await vi.advanceTimersByTimeAsync(1600);
  await first;
  expect(command).toHaveBeenCalledTimes(2);
  expect(vi.mocked(command).mock.calls.every(([, args]) => args?.search.system === 'New')).toBe(
    true,
  );
});
