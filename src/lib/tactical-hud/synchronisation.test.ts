import { describe, expect, it, vi } from 'vitest';
import { createHudSynchronisation, HudSyncFailure } from './synchronisation';

describe('HUD presentation delivery', () => {
  it('tries a transient failure at most three times, then permits an explicit retry', async () => {
    const request = { key: 'enabled' };
    const failure = new HudSyncFailure('artwork', 'artworkUnavailable');
    const deliver = vi.fn<() => Promise<boolean>>().mockRejectedValue(failure);
    const delay = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const sync = createHudSynchronisation(() => request, deliver, delay);
    await expect(sync.request()).rejects.toBe(failure);
    expect(deliver).toHaveBeenCalledTimes(3);
    expect(delay).toHaveBeenCalledTimes(2);
    await expect(sync.request()).rejects.toBe(failure);
    expect(deliver).toHaveBeenCalledTimes(3);
    deliver.mockResolvedValue(true);
    await sync.request(true);
    await sync.request();
    expect(deliver).toHaveBeenCalledTimes(4);
  });

  it('recovers automatically from a transient failure', async () => {
    const deliver = vi
      .fn<() => Promise<boolean>>()
      .mockRejectedValueOnce(new HudSyncFailure('transport', 'deliveryFailed'))
      .mockResolvedValueOnce(true);
    const sync = createHudSynchronisation(
      () => ({ key: 'enabled' }),
      deliver,
      () => Promise.resolve(),
    );
    await sync.request();
    expect(deliver).toHaveBeenCalledTimes(2);
  });

  it('does not retry a refused payload and continues with the newest settings', async () => {
    let request = { key: 'invalid' };
    const failure = new HudSyncFailure('presentationValidation', 'invalidPresentation');
    const deliver = vi.fn(({ key }: { key: string }) =>
      key === 'invalid' ? Promise.reject(failure) : Promise.resolve(true),
    );
    const sync = createHudSynchronisation(() => request, deliver);
    await expect(sync.request()).rejects.toBe(failure);
    await expect(sync.request()).rejects.toBe(failure);
    request = { key: 'disabled' };
    await sync.request();
    expect(deliver.mock.calls.map(([value]) => value.key)).toEqual(['invalid', 'disabled']);
  });

  it('never strands a disable submitted while a failed enable is in flight', async () => {
    let request = { key: 'enabled' };
    let rejectEnable: (error: Error) => void = () => {};
    const deliver = vi.fn(({ key }: { key: string }) =>
      key === 'enabled'
        ? new Promise<boolean>((_, reject) => {
            rejectEnable = reject;
          })
        : Promise.resolve(true),
    );
    const sync = createHudSynchronisation(() => request, deliver);
    const enabling = sync.request();
    await vi.waitFor(() => expect(deliver).toHaveBeenCalledTimes(1));
    request = { key: 'disabled' };
    const disabling = sync.request();
    rejectEnable(new HudSyncFailure('transport', 'deliveryFailed'));
    await Promise.all([enabling, disabling]);
    expect(deliver.mock.calls.map(([value]) => value.key)).toEqual(['enabled', 'disabled']);
  });

  it('sends the newest revision after an in-flight successful enable', async () => {
    let request = { key: 'enabled' };
    let finishEnable: (value: boolean) => void = () => {};
    const deliver = vi.fn(({ key }: { key: string }) =>
      key === 'enabled'
        ? new Promise<boolean>((resolve) => {
            finishEnable = resolve;
          })
        : Promise.resolve(true),
    );
    const sync = createHudSynchronisation(() => request, deliver);
    const enabling = sync.request();
    await vi.waitFor(() => expect(deliver).toHaveBeenCalledTimes(1));
    request = { key: 'disabled' };
    const disabling = sync.request();
    request = { key: 'newest-enabled' };
    const latest = sync.request();
    finishEnable(true);
    await Promise.all([enabling, disabling, latest]);
    expect(deliver.mock.calls.map(([value]) => value.key)).toEqual(['enabled', 'newest-enabled']);
  });

  it('refreshes the last accepted presentation when an abandoned edit returns to it', async () => {
    let request = { key: 'saved' };
    let finishEdit: (value: boolean) => void = () => {};
    const deliver = vi.fn(({ key }: { key: string }) =>
      key === 'edit'
        ? new Promise<boolean>((resolve) => {
            finishEdit = resolve;
          })
        : Promise.resolve(true),
    );
    const sync = createHudSynchronisation(() => request, deliver);
    await sync.request();
    request = { key: 'edit' };
    const editing = sync.request();
    await vi.waitFor(() => expect(deliver).toHaveBeenCalledTimes(2));
    request = { key: 'saved' };
    const reverting = sync.request();
    finishEdit(false);
    await Promise.all([editing, reverting]);
    expect(deliver.mock.calls.map(([value]) => value.key)).toEqual(['saved', 'edit', 'saved']);
  });
});
