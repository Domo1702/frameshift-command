import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { listen } from '@tauri-apps/api/event';
import { command } from './bridge';
import { carrierAction, saveCarrierSettings, useCarrierView } from './carrier-client';
import { carrierDefaults, type CarrierView } from './carrier';
import { useApp } from './store';
import type { Snapshot } from './types';

// `desktop` is read on each call, so one file can cover the desktop app and the browser preview.
const bridge = vi.hoisted(() => ({ desktop: true }));
vi.mock('./bridge', () => ({
  command: vi.fn(),
  get desktop() {
    return bridge.desktop;
  },
}));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn() }));
const mocked = vi.mocked(command);
const listened = vi.mocked(listen);
const view = (commanderId: string): CarrierView => ({
  carrier: null,
  commanderId,
  demo: false,
  supported: true,
  settings: carrierDefaults,
});
/** The handler the hook registered for an event, so a test can deliver one. */
function handler(event: string) {
  const call = listened.mock.calls.find(([name]) => name === event);
  if (!call) throw new Error(`No listener for ${event}`);
  return call[1] as (e: { payload: CarrierView }) => void;
}
beforeEach(() => {
  mocked.mockReset();
  listened.mockReset();
  bridge.desktop = true;
});
afterEach(cleanup);

describe('the carrier view on the desktop', () => {
  it('reads the backend state and follows its events', async () => {
    const stop = vi.fn();
    listened.mockResolvedValue(stop);
    mocked.mockResolvedValue(view('A'));
    const { result, unmount } = renderHook(() => useCarrierView());
    await waitFor(() => expect(result.current.commanderId).toBe('A'));
    expect(mocked).toHaveBeenCalledWith('get_carrier_state');
    act(() => handler('carrier-state')({ payload: view('B') }));
    expect(result.current.commanderId).toBe('B');
    unmount();
    expect(stop).toHaveBeenCalled();
  });
  it('keeps an event over an older read that answers after it', async () => {
    listened.mockReturnValue(new Promise(() => {}));
    let finish!: (v: CarrierView) => void;
    mocked.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useCarrierView());
    await waitFor(() => expect(listened).toHaveBeenCalled());
    act(() => handler('carrier-state')({ payload: view('New') }));
    await act(async () => {
      finish(view('Old'));
      await Promise.resolve();
    });
    expect(result.current.commanderId).toBe('New');
  });
  it('stops a listener that registers after the view has closed', async () => {
    const stop = vi.fn();
    let registered!: (off: () => void) => void;
    listened.mockReturnValue(new Promise((resolve) => (registered = resolve)));
    mocked.mockReturnValue(new Promise(() => {}));
    const { unmount } = renderHook(() => useCarrierView());
    unmount();
    await act(async () => {
      registered(stop);
      await Promise.resolve();
    });
    expect(stop).toHaveBeenCalled();
  });
  it('shows the error when saving the overlay settings fails', async () => {
    listened.mockResolvedValue(() => {});
    // The view reads again once its listener is in place, so answer by command.
    mocked.mockImplementation((name) =>
      name === 'configure_carrier_overlay'
        ? Promise.reject(new Error('overlay unavailable'))
        : Promise.resolve(view('A')),
    );
    const { result } = renderHook(() => useCarrierView());
    await waitFor(() => expect(result.current.commanderId).toBe('A'));
    await act(() => result.current.configure({ ...carrierDefaults, visible: true }));
    expect(result.current.error).toBe('Error: overlay unavailable');
  });
});

describe('the carrier view in the browser preview', () => {
  beforeEach(() => {
    bridge.desktop = false;
    useApp.setState({
      selected: null,
      snapshot: {
        demo: true,
        state: { active: 'A', commanders: { A: {} } },
      } as unknown as Snapshot,
    });
  });
  it('reads the selected commander and the saved settings, keeping them in range', async () => {
    mocked.mockResolvedValue({ visible: true, width: 9999, clickThrough: true });
    const { result } = renderHook(() => useCarrierView());
    await waitFor(() => expect(result.current.commanderId).toBe('A'));
    expect(mocked).toHaveBeenCalledWith('get_preference', { key: 'carrier_overlay_v1' });
    expect(result.current.settings).toMatchObject({
      visible: true,
      width: 440,
      clickThrough: true,
      locked: true,
    });
    expect(result.current.supported).toBe(false);
  });
  it('saves normalized settings and tells open views to reread them', async () => {
    mocked.mockResolvedValue(null);
    const reread = vi.fn();
    window.addEventListener('carrier-preferences', reread);
    await saveCarrierSettings({ ...carrierDefaults, scale: 5 });
    window.removeEventListener('carrier-preferences', reread);
    expect(mocked).toHaveBeenCalledWith('set_preference', {
      key: 'carrier_overlay_v1',
      value: { ...carrierDefaults, scale: 1.15 },
    });
    expect(reread).toHaveBeenCalledTimes(1);
  });
  it('recovers a lost overlay by showing it unlocked and clickable', async () => {
    mocked.mockResolvedValueOnce({ ...carrierDefaults, locked: true, clickThrough: true });
    mocked.mockResolvedValue(null);
    await carrierAction('recover');
    expect(mocked).toHaveBeenCalledWith('set_preference', {
      key: 'carrier_overlay_v1',
      value: { ...carrierDefaults, visible: true, locked: false, clickThrough: false },
    });
  });
});
