import { afterEach, describe, expect, it, vi } from 'vitest';
import { createUpdateController, updateInterval, type UpdatePackage } from './updates';

function release(version = '0.1.26'): UpdatePackage {
  return {
    version,
    body: 'Larger dashboard text',
    download: vi.fn().mockResolvedValue(undefined),
    install: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  };
}
afterEach(() => vi.useRealTimers());
describe('Application updates', () => {
  it('checks at startup and six-hour intervals without installing automatically', async () => {
    vi.useFakeTimers();
    const update = release();
    const check = vi.fn().mockResolvedValue(update);
    const controller = createUpdateController(check);
    const stop = controller.start();
    await vi.advanceTimersByTimeAsync(3000);
    expect(check).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot().available?.version).toBe('0.1.26');
    expect(update.install).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(updateInterval - 3000);
    expect(check).toHaveBeenCalledTimes(2);
    stop();
    await vi.advanceTimersByTimeAsync(updateInterval);
    expect(check).toHaveBeenCalledTimes(2);
  });
  it('persists automatic opt-out but permits a manual check', async () => {
    vi.useFakeTimers();
    const storage = { getItem: vi.fn().mockReturnValue('false'), setItem: vi.fn() };
    const check = vi.fn().mockResolvedValue(null);
    const controller = createUpdateController(check, true, storage);
    const stop = controller.start();
    await vi.advanceTimersByTimeAsync(updateInterval);
    expect(check).not.toHaveBeenCalled();
    await controller.check(true);
    expect(controller.getSnapshot().phase).toBe('current');
    expect(controller.getSnapshot().checkedAt).toBeDefined();
    controller.setAutomatic(true);
    expect(storage.setItem).toHaveBeenCalledWith('frameshift-updates-v1', 'true');
    stop();
  });
  it('suppresses concurrent checks and installation during a check', async () => {
    let resolve!: (value: UpdatePackage | null) => void;
    const check = vi.fn(
      () =>
        new Promise<UpdatePackage | null>((done) => {
          resolve = done;
        }),
    );
    const controller = createUpdateController(check);
    const pending = controller.check();
    await controller.check();
    await controller.install();
    expect(check).toHaveBeenCalledTimes(1);
    resolve(null);
    await pending;
    expect(controller.getSnapshot().phase).toBe('current');
  });
  it('keeps a known update after offline failure and retries successfully', async () => {
    const update = release();
    const check = vi
      .fn()
      .mockResolvedValueOnce(update)
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValueOnce(null);
    const controller = createUpdateController(check);
    await controller.check();
    await controller.check(true);
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'error',
      error: 'Offline',
      available: { version: '0.1.26' },
    });
    await controller.check(true);
    expect(controller.getSnapshot().available).toBeNull();
    expect(update.close).toHaveBeenCalledTimes(1);
  });
  it('reminds again on manual checks and when a different release arrives', async () => {
    const check = vi.fn().mockResolvedValue(release());
    const controller = createUpdateController(check);
    await controller.check();
    controller.dismiss();
    await controller.check();
    expect(controller.getSnapshot().dismissed).toBe(true);
    await controller.check(true);
    expect(controller.getSnapshot().dismissed).toBe(false);
    controller.dismiss();
    check.mockResolvedValue(release('0.1.27'));
    await controller.check();
    expect(controller.getSnapshot().dismissed).toBe(false);
  });
  it('downloads before installing, reports progress and rejects duplicate clicks', async () => {
    const update = release();
    const controller = createUpdateController(vi.fn().mockResolvedValue(update));
    let complete!: () => void;
    update.download = vi.fn<UpdatePackage['download']>(async (onEvent) => {
      onEvent({ event: 'Started', data: { contentLength: 100 } });
      onEvent({ event: 'Progress', data: { chunkLength: 40 } });
      await new Promise<void>((resolve) => {
        complete = resolve;
      });
      onEvent({ event: 'Finished' });
    });
    await controller.check();
    const pending = controller.install();
    await controller.install();
    await controller.check();
    controller.dismiss();
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'downloading',
      downloaded: 40,
      total: 100,
      dismissed: false,
    });
    expect(update.install).not.toHaveBeenCalled();
    expect(update.download).toHaveBeenCalledTimes(1);
    complete();
    await pending;
    expect(update.install).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot().phase).toBe('installing');
  });
  it('never installs when signature verification/download fails, and allows retry', async () => {
    const update = release();
    vi.mocked(update.download).mockRejectedValueOnce(new Error('Invalid signature'));
    const controller = createUpdateController(vi.fn().mockResolvedValue(update));
    await controller.check();
    await controller.install();
    expect(update.install).not.toHaveBeenCalled();
    expect(controller.getSnapshot()).toMatchObject({ phase: 'error', error: 'Invalid signature' });
    await controller.install();
    expect(update.install).toHaveBeenCalledTimes(1);
  });
  it('does nothing in browser preview and tolerates unavailable preference storage', async () => {
    const check = vi.fn().mockResolvedValue(null);
    const controller = createUpdateController(check, false, {
      getItem: () => {
        throw new Error('Unavailable');
      },
      setItem: () => {
        throw new Error('Unavailable');
      },
    });
    controller.setAutomatic(false);
    await controller.check(true);
    await controller.install();
    expect(check).not.toHaveBeenCalled();
    expect(controller.getSnapshot().automatic).toBe(false);
  });
});
