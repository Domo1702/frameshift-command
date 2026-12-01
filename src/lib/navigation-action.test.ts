import { expect, it, vi } from 'vitest';
vi.mock('./bridge', () => ({ command: vi.fn() }));
import { command } from './bridge';
import { navigationAction, navigationActionPending } from './navigation-action';

const args = (action: 'track' | 'delete') => ({
  commanderId: 'F1:Live',
  demo: false,
  request: { action, value: 'r' },
});

it('runs route actions one at a time, in order, and is pending until the last settles', async () => {
  let finishFirst!: () => void;
  vi.mocked(command)
    .mockImplementationOnce(() => new Promise<void>((resolve) => (finishFirst = resolve)) as never)
    .mockResolvedValueOnce(undefined as never);
  const first = navigationAction(args('delete'));
  const second = navigationAction(args('track'));
  expect(navigationActionPending()).toBe(true);
  await vi.waitFor(() => expect(command).toHaveBeenCalledTimes(1));
  expect(command).toHaveBeenLastCalledWith('navigation_action', args('delete'));

  finishFirst();
  await first;
  await second;
  expect(command).toHaveBeenLastCalledWith('navigation_action', args('track'));
  expect(navigationActionPending()).toBe(false);
});

it('rejects only the refused action and still runs the next', async () => {
  vi.mocked(command)
    .mockReset()
    .mockRejectedValueOnce('Route not found' as never)
    .mockResolvedValueOnce(undefined as never);
  const refused = navigationAction(args('track'));
  const next = navigationAction(args('delete'));
  await expect(refused).rejects.toBe('Route not found');
  await expect(next).resolves.toBeUndefined();
  expect(navigationActionPending()).toBe(false);
});
