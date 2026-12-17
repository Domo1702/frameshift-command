import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUpdateController, type UpdatePackage } from '../lib/updates';
import type { DownloadEvent } from '@tauri-apps/plugin-updater';
let controller: ReturnType<typeof createUpdateController>;
vi.mock('../lib/updates', async (original) => {
  const actual = await original<typeof import('../lib/updates')>();
  return {
    ...actual,
    get appUpdates() {
      return controller;
    },
  };
});
import { UpdateBanner, UpdateSettings } from './AppUpdates';
let update: UpdatePackage;
afterEach(cleanup);
beforeEach(() => {
  update = {
    version: '0.1.26',
    body: '<b>Literal notes</b>\nNew dashboard controls.',
    close: vi.fn().mockResolvedValue(undefined),
    install: vi.fn().mockResolvedValue(undefined),
    download: vi.fn().mockResolvedValue(undefined),
  };
  controller = createUpdateController(vi.fn().mockResolvedValue(update));
});
describe('Update notice and Settings', () => {
  it('shows release notes as text, dismisses and restores through a manual Settings check', async () => {
    render(
      <>
        <UpdateBanner />
        <UpdateSettings />
      </>,
    );
    await act(() => controller.check());
    expect(screen.getByText('Update available — v0.1.26')).toBeVisible();
    fireEvent.click(screen.getByText('What’s new'));
    expect(screen.getByText(/Literal notes/).querySelector('b')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remind me later' }));
    expect(screen.queryByRole('region', { name: 'App update' })).toBeNull();
    await act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
      return Promise.resolve();
    });
    expect(screen.getByRole('region', { name: 'App update' })).toBeVisible();
  });
  it('shows indeterminate download progress and keeps installation blocked on failure', async () => {
    update.download = vi.fn((onEvent: (event: DownloadEvent) => void) => {
      onEvent({ event: 'Started', data: {} });
      onEvent({ event: 'Progress', data: { chunkLength: 2_000_000 } });
      return Promise.reject(new Error('Signature verification failed'));
    });
    render(<UpdateBanner />);
    await act(() => controller.check());
    await act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Update now' }));
      return Promise.resolve();
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Signature verification failed');
    expect(screen.getByRole('button', { name: 'Retry update' })).toBeEnabled();
    expect(update.install).not.toHaveBeenCalled();
  });
});
