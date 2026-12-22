import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { recorderControl } from '../lib/database';
import { RecorderSettings } from './RecorderSettings';

vi.mock('../lib/database', () => ({ recorderControl: vi.fn() }));

afterEach(cleanup);

it('requires opt-in and separate confirmation before clearing recorder history', async () => {
  let enabled = false;
  let bytes = 0;
  vi.mocked(recorderControl).mockImplementation((action) => {
    if (action === 'Enable') {
      enabled = true;
      bytes = 100;
    }
    if (action === 'Clear') {
      enabled = false;
      bytes = 0;
    }
    return Promise.resolve({
      enabled,
      recording: enabled,
      generation: enabled ? 1 : 0,
      failed: false,
      bytes,
      dropped: 0,
    });
  });
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <RecorderSettings />
    </QueryClientProvider>,
  );
  const toggle = screen.getByRole('checkbox', { name: 'Flight Recorder' });
  await waitFor(() => expect(toggle).toBeEnabled());
  expect(toggle).not.toBeChecked();
  fireEvent.click(toggle);
  await waitFor(() => expect(toggle).toBeChecked());
  const clear = screen.getByRole('button', { name: 'Clear recording history' });
  await waitFor(() => expect(clear).toBeEnabled());
  fireEvent.click(clear);
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(vi.mocked(recorderControl).mock.calls.map(([action]) => action)).not.toContain('Clear');
  fireEvent.click(screen.getByRole('button', { name: 'Clear recording history' }));
  fireEvent.click(screen.getByRole('button', { name: 'Stop recording and delete history' }));
  await waitFor(() => expect(toggle).not.toBeChecked());
  expect(vi.mocked(recorderControl).mock.calls.map(([action]) => action)).toContain('Clear');
});
