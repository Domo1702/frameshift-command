import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { command } from './bridge';
import { engineerPinPreference, useEngineerPins } from './use-engineer-pins';
import { engineerKey } from './engineers';

vi.mock('./bridge', () => ({ command: vi.fn(), desktop: true }));
const mocked = vi.mocked(command);
const key = engineerPinPreference('A', false);
beforeEach(() => mocked.mockReset());
afterEach(cleanup);

describe('engineer pins', () => {
  it('keys the saved pins by commander and mode', () => {
    expect(engineerPinPreference('A', false)).toBe('engineer_plan:local:A');
    expect(engineerPinPreference(undefined, true)).toBe('engineer_plan:simulated:local');
  });
  it('loads only text pins of a sensible length, keyed by engineer', async () => {
    mocked.mockResolvedValueOnce({
      'Felicity Farseer': 'FSD_LongRange',
      'Elvira Martuuk': 42,
      'Tod McQuinn': 'x'.repeat(241),
    });
    const { result } = renderHook(() => useEngineerPins(key));
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.pins).toEqual({ [engineerKey('Felicity Farseer')]: 'FSD_LongRange' });
  });
  it('treats anything other than an object as no pins', async () => {
    mocked.mockResolvedValueOnce(['FSD_LongRange']);
    const { result } = renderHook(() => useEngineerPins(key));
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.pins).toEqual({});
  });
  it('pins and unpins a blueprint, saving all pins each time', async () => {
    mocked.mockResolvedValueOnce(null).mockResolvedValue(undefined);
    const { result } = renderHook(() => useEngineerPins(key));
    await waitFor(() => expect(result.current.ready).toBe(true));
    await act(async () => {
      await result.current.pin('Felicity Farseer', 'FSD_LongRange');
    });
    const felicity = engineerKey('Felicity Farseer');
    expect(mocked).toHaveBeenLastCalledWith('set_preference', {
      key,
      value: { [felicity]: 'FSD_LongRange' },
    });
    expect(result.current.pins).toEqual({ [felicity]: 'FSD_LongRange' });
    await act(async () => {
      await result.current.pin('Felicity Farseer', '');
    });
    expect(mocked).toHaveBeenLastCalledWith('set_preference', { key, value: {} });
    expect(result.current.pins).toEqual({});
  });
  it('refuses an over-long blueprint and any pin before loading', async () => {
    let finish!: (value: unknown) => void;
    mocked.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useEngineerPins(key));
    let early: boolean | undefined;
    await act(async () => {
      early = await result.current.pin('Felicity Farseer', 'FSD_LongRange');
    });
    expect(early).toBe(false);
    await act(async () => {
      finish(null);
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.ready).toBe(true));
    let long: boolean | undefined;
    await act(async () => {
      long = await result.current.pin('Felicity Farseer', 'x'.repeat(241));
    });
    expect(long).toBe(false);
    expect(mocked).toHaveBeenCalledTimes(1);
  });
  it('keeps the pins and reports the error when a save fails', async () => {
    mocked.mockResolvedValueOnce({ 'Felicity Farseer': 'FSD_LongRange' });
    const { result } = renderHook(() => useEngineerPins(key));
    await waitFor(() => expect(result.current.ready).toBe(true));
    mocked.mockRejectedValueOnce('read-only database');
    let saved: boolean | undefined;
    await act(async () => {
      saved = await result.current.pin('Felicity Farseer', '');
    });
    expect(saved).toBe(false);
    expect(result.current.error).toBe('read-only database');
    expect(result.current.pins).toEqual({ [engineerKey('Felicity Farseer')]: 'FSD_LongRange' });
  });
  it('ignores a late answer for the previous commander after switching', async () => {
    let finishOld!: (value: unknown) => void;
    mocked
      .mockReturnValueOnce(new Promise((resolve) => (finishOld = resolve)))
      .mockResolvedValueOnce({});
    const { result, rerender } = renderHook(({ pref }) => useEngineerPins(pref), {
      initialProps: { pref: key },
    });
    rerender({ pref: engineerPinPreference('B', false) });
    await waitFor(() => expect(result.current.ready).toBe(true));
    await act(async () => {
      finishOld({ 'Felicity Farseer': 'FSD_LongRange' });
      await Promise.resolve();
    });
    expect(result.current.pins).toEqual({});
  });
});
