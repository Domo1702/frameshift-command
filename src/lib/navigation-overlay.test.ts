import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { listen } from '@tauri-apps/api/event';
import { command } from './bridge';
import { hudDefaults, useNavigationHud, type HudView } from './navigation-overlay';

vi.mock('./bridge', () => ({ command: vi.fn(), desktop: true }));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn() }));
const mocked = vi.mocked(command);
const listened = vi.mocked(listen);
const view = (commanderId: string): HudView => ({
  settings: hudDefaults,
  commanderId,
  demo: false,
  supported: true,
});
/** The handler the hook registered for an event, so a test can deliver one. */
function handler<T>(event: string) {
  const call = listened.mock.calls.find(([name]) => name === event);
  if (!call) throw new Error(`No listener for ${event}`);
  return call[1] as (e: { payload: T }) => void;
}
beforeEach(() => {
  mocked.mockReset();
  listened.mockReset();
});
afterEach(cleanup);

describe('the navigation HUD view', () => {
  it('reads the overlay state, follows its events and shows hotkey errors', async () => {
    const stop = vi.fn();
    listened.mockResolvedValue(stop);
    mocked.mockResolvedValueOnce(view('A'));
    const { result, unmount } = renderHook(() => useNavigationHud());
    await waitFor(() => expect(result.current.view.commanderId).toBe('A'));
    expect(mocked).toHaveBeenCalledWith('get_navigation_overlay');
    act(() => handler<HudView>('navigation-state')({ payload: view('B') }));
    expect(result.current.view.commanderId).toBe('B');
    act(() => handler<string>('navigation-hotkey-error')({ payload: 'Ctrl+Alt+N is taken' }));
    expect(result.current.error).toBe('Ctrl+Alt+N is taken');
    unmount();
    await waitFor(() => expect(stop).toHaveBeenCalledTimes(2));
  });
  it('applies new settings from the backend answer and clears a previous error', async () => {
    listened.mockResolvedValue(() => {});
    mocked.mockResolvedValueOnce(view('A'));
    const { result } = renderHook(() => useNavigationHud());
    await waitFor(() => expect(result.current.view.commanderId).toBe('A'));
    mocked.mockRejectedValueOnce('window unavailable');
    await act(() => result.current.action('recover'));
    expect(result.current.error).toBe('window unavailable');
    const visible = { ...view('A'), settings: { ...hudDefaults, visible: true } };
    mocked.mockResolvedValueOnce(visible);
    await act(() => result.current.configure(visible.settings));
    expect(mocked).toHaveBeenLastCalledWith('configure_navigation_overlay', {
      value: visible.settings,
    });
    expect(result.current.view.settings.visible).toBe(true);
    expect(result.current.error).toBe('');
  });
});
