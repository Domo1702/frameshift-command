import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { command } from './bridge';
import { useEngineeringPlanner } from './use-engineering-planner';
import { emptyPlanner, type PlannerRecord } from './engineer-planner';

vi.mock('./bridge', () => ({ command: vi.fn(), desktop: true }));
const mocked = vi.mocked(command);
const plan = (checks: PlannerRecord['checks'] = {}): PlannerRecord => ({
  ...emptyPlanner(),
  checks,
});
const withCheck = (key: string) => (p: PlannerRecord) => ({
  ...p,
  checks: { ...p.checks, [key]: { completed: true } },
});
beforeEach(() => mocked.mockReset());
afterEach(cleanup);

describe('the engineering planner store', () => {
  it('loads the saved plan for its key', async () => {
    mocked.mockResolvedValueOnce(plan({ a: { amount: 3 } }));
    const { result } = renderHook(() => useEngineeringPlanner('engineering_goals:local:A'));
    expect(result.current.ready).toBe(false);
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(mocked).toHaveBeenCalledWith('get_preference', { key: 'engineering_goals:local:A' });
    expect(result.current.value.checks).toEqual({ a: { amount: 3 } });
  });
  it('never saves over a stored plan it could not read, and can retry', async () => {
    mocked.mockResolvedValueOnce({ schema: 99 });
    const { result } = renderHook(() => useEngineeringPlanner('engineering_goals:local:A'));
    await waitFor(() => expect(result.current.error).toMatch(/Unsupported planner data/));
    expect(result.current.ready).toBe(false);
    let saved: boolean | undefined;
    await act(async () => {
      saved = await result.current.update(withCheck('a'));
    });
    expect(saved).toBe(false);
    expect(mocked).toHaveBeenCalledTimes(1);
    mocked.mockResolvedValueOnce(null);
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.error).toBe('');
  });
  it('saves a change and shows it once the save succeeded', async () => {
    mocked.mockResolvedValueOnce(null);
    const { result } = renderHook(() => useEngineeringPlanner('engineering_goals:local:A'));
    await waitFor(() => expect(result.current.ready).toBe(true));
    mocked.mockResolvedValueOnce(undefined);
    let saved: boolean | undefined;
    await act(async () => {
      saved = await result.current.update(withCheck('a'));
    });
    expect(saved).toBe(true);
    expect(mocked).toHaveBeenLastCalledWith('set_preference', {
      key: 'engineering_goals:local:A',
      value: plan({ a: { completed: true } }),
    });
    expect(result.current.value.checks).toEqual({ a: { completed: true } });
    expect(result.current.saving).toBe(false);
  });
  it('runs one save at a time and refuses a change while one is running', async () => {
    mocked.mockResolvedValueOnce(null);
    const { result } = renderHook(() => useEngineeringPlanner('engineering_goals:local:A'));
    await waitFor(() => expect(result.current.ready).toBe(true));
    let finish!: () => void;
    mocked.mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)));
    let first!: Promise<boolean>;
    act(() => {
      first = result.current.update(withCheck('a'));
    });
    expect(result.current.saving).toBe(true);
    let second: boolean | undefined;
    await act(async () => {
      second = await result.current.update(withCheck('b'));
    });
    expect(second).toBe(false);
    await act(async () => {
      finish();
      await first;
    });
    expect(result.current.value.checks).toEqual({ a: { completed: true } });
  });
  it('keeps the plan and reports the error when a save fails', async () => {
    mocked.mockResolvedValueOnce(plan({ a: { amount: 1 } }));
    const { result } = renderHook(() => useEngineeringPlanner('engineering_goals:local:A'));
    await waitFor(() => expect(result.current.ready).toBe(true));
    mocked.mockRejectedValueOnce('read-only database');
    let saved: boolean | undefined;
    await act(async () => {
      saved = await result.current.update(withCheck('b'));
    });
    expect(saved).toBe(false);
    expect(result.current.error).toBe('read-only database');
    expect(result.current.value.checks).toEqual({ a: { amount: 1 } });
  });
  it('ignores a late answer for the previous commander after switching', async () => {
    let finishOld!: (value: unknown) => void;
    mocked
      .mockReturnValueOnce(new Promise((resolve) => (finishOld = resolve)))
      .mockResolvedValueOnce(plan({ b: { amount: 2 } }));
    const { result, rerender } = renderHook(({ key }) => useEngineeringPlanner(key), {
      initialProps: { key: 'engineering_goals:local:A' },
    });
    rerender({ key: 'engineering_goals:local:B' });
    await waitFor(() => expect(result.current.ready).toBe(true));
    await act(async () => {
      finishOld(plan({ a: { amount: 1 } }));
      await Promise.resolve();
    });
    expect(result.current.value.checks).toEqual({ b: { amount: 2 } });
  });
});
