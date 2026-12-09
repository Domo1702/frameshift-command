import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EliteIntelSettings } from './EliteIntelIntegration';
import {
  EliteIntelClient,
  eliteIntelDefaultAddress,
  type EliteIntelConfig,
} from '../lib/elite-intel';

const clients: EliteIntelClient[] = [];
afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.stop());
});
async function fixture() {
  const socket = {
    readyState: 0,
    onopen: null,
    onclose: null,
    onmessage: null,
    onerror: null,
    close: vi.fn(),
    send: vi.fn(),
  };
  const save = vi.fn<(config: EliteIntelConfig) => Promise<unknown>>().mockResolvedValue(undefined);
  const client = new EliteIntelClient({
    load: () => Promise.resolve(null),
    save,
    navigate: vi.fn(),
    createSocket: () => socket,
  });
  clients.push(client);
  await client.start();
  render(<EliteIntelSettings client={client} />);
  return { client, socket, save };
}

it('offers an opt-in connection, persists the switch and stops it immediately', async () => {
  const { client, socket, save } = await fixture();
  const enable = screen.getByRole('checkbox', { name: 'Enable Elite Intel connection' });
  expect(enable).not.toBeChecked();
  expect(screen.getByRole('button', { name: 'Connect' })).toBeDisabled();
  fireEvent.click(enable);
  await waitFor(() => expect(enable).toBeChecked());
  expect(save).toHaveBeenCalledWith({
    enabled: true,
    address: eliteIntelDefaultAddress,
    autoReconnect: true,
    hudSpeech: true,
  });
  expect(client.getSnapshot().phase).toBe('connecting');
  fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
  expect(socket.close).toHaveBeenCalledOnce();
  // The connection's status comes first; the speech status follows it while the speech switch is on.
  expect(screen.getAllByRole('status')[0]).toHaveTextContent('Select Connect to resume');
  fireEvent.click(enable);
  await waitFor(() => expect(enable).not.toBeChecked());
  expect(save.mock.calls.at(-1)?.[0].enabled).toBe(false);
});

it('validates advanced addresses without saving invalid input and can restore the default', async () => {
  const { save } = await fixture();
  fireEvent.click(screen.getByText('Advanced connection settings'));
  const address = screen.getByRole('textbox', { name: 'Elite Intel socket address' });
  fireEvent.change(address, { target: { value: 'ws://external.example:7497' } });
  fireEvent.click(screen.getByRole('button', { name: 'Apply address' }));
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent('127.0.0.1 or localhost'),
  );
  expect(save).not.toHaveBeenCalled();
  fireEvent.change(address, { target: { value: 'ws://localhost:8000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Apply address' }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ address: 'ws://localhost:8000', enabled: false }),
    ),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Use default' }));
  expect(address).toHaveValue(eliteIntelDefaultAddress);
});

it('reports a preference write failure without claiming the connection is enabled', async () => {
  const { save } = await fixture();
  save.mockRejectedValueOnce(Error('disk unavailable'));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Enable Elite Intel connection' }));
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save connection settings'),
  );
  expect(screen.getByRole('checkbox', { name: 'Enable Elite Intel connection' })).not.toBeChecked();
});
