import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

const handlers = new Map<string, (event: { payload: unknown }) => void>();
const stop = vi.fn();
vi.mock('./bridge', () => ({ desktop: true }));
vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn((name: string, handler: (event: { payload: unknown }) => void) => {
    handlers.set(name, handler);
    return Promise.resolve(stop);
  }),
}));
import { useTauriEvent } from './use-tauri-event';

it('delivers payloads to the latest handler and stops listening on unmount', async () => {
  const first = vi.fn(),
    second = vi.fn();
  const { rerender, unmount } = renderHook(({ handler }) => useTauriEvent('ping', handler), {
    initialProps: { handler: first },
  });
  await vi.waitFor(() => expect(handlers.has('ping')).toBe(true));
  handlers.get('ping')!({ payload: 1 });
  rerender({ handler: second });
  handlers.get('ping')!({ payload: 2 });
  expect(first).toHaveBeenCalledWith(1);
  expect(second).toHaveBeenCalledWith(2);
  unmount();
  expect(stop).toHaveBeenCalled();
  handlers.get('ping')!({ payload: 3 });
  expect(second).toHaveBeenCalledTimes(1);
});
