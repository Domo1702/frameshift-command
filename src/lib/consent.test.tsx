import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
vi.mock('./bridge', () => ({ command: vi.fn() }));
import { command } from './bridge';
import { useConsent } from './consent';

it('shares one consent value and changes it only after the backend stored it', async () => {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  vi.mocked(command).mockResolvedValueOnce(true);
  const first = renderHook(() => useConsent('spansh_opt_in'), { wrapper });
  const second = renderHook(() => useConsent('spansh_opt_in'), { wrapper });
  await waitFor(() => expect(first.result.current.enabled).toBe(true));
  expect(second.result.current.enabled).toBe(true);
  expect(command).toHaveBeenCalledTimes(1);

  vi.mocked(command).mockRejectedValueOnce('Database lock failed');
  await act(() => expect(first.result.current.set(false)).rejects.toBe('Database lock failed'));
  expect(second.result.current.enabled).toBe(true);

  vi.mocked(command).mockResolvedValueOnce(undefined);
  await act(() => first.result.current.set(false));
  expect(command).toHaveBeenLastCalledWith('set_preference', {
    key: 'spansh_opt_in',
    value: false,
  });
  await waitFor(() => expect(second.result.current.enabled).toBe(false));
});
