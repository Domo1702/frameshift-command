import { beforeEach, describe, expect, it, vi } from 'vitest';
import { command } from './bridge';
import {
  editPowerTarget,
  freshPowerWorkspace,
  loadPowerWorkspace,
  removePowerTarget,
  savePowerTarget,
  updatePowerWorkspace,
  usePowerWorkspace,
} from './powerplay-workspace';
import type { PowerSystem } from './powerplay';
import { journalEvidence } from '../test/arrival-fixtures';

vi.mock('./bridge', () => ({ command: vi.fn(), desktop: true }));
const mocked = vi.mocked(command);
// Each test uses its own scope: the module keeps in-flight loads and its save queue per scope.
let n = 0;
const nextScope = () => `live:QA${++n}`;
const system = (id: string): PowerSystem => ({
  id,
  name: `System ${id}`,
  powers: [],
  conflicts: {},
  observed_at: '2026-11-01T12:00:00Z',
  evidence: journalEvidence(),
  model: 'test',
});
const state = () => usePowerWorkspace.getState();
beforeEach(() => {
  mocked.mockReset();
  usePowerWorkspace.setState({ entries: {}, loaded: {}, errors: {} });
});

describe('loading a Powerplay workspace', () => {
  it('fills in defaults, keeps only known views and at most 200 targets', async () => {
    const scope = nextScope();
    mocked.mockResolvedValueOnce({
      view: 'Removed view',
      filters: { query: 'Sol' },
      targets: Array.from({ length: 250 }, (_, i) => ({ id: String(i) })),
    });
    await loadPowerWorkspace(scope);
    expect(mocked).toHaveBeenCalledWith('get_preference', { key: `powerplay_workspace:${scope}` });
    const w = state().entries[scope];
    expect(w.view).toBe(freshPowerWorkspace().view);
    expect(w.filters).toEqual({ ...freshPowerWorkspace().filters, query: 'Sol' });
    expect(w.applied).toEqual(freshPowerWorkspace().applied);
    expect(w.targets).toHaveLength(200);
    expect(state().loaded[scope]).toBe(true);
  });
  it('keeps a saved view the app still has', async () => {
    const scope = nextScope();
    mocked.mockResolvedValueOnce({ view: 'Strategy' });
    await loadPowerWorkspace(scope);
    expect(state().entries[scope].view).toBe('Strategy');
  });
  it('shares one request between overlapping loads and does not reload a loaded scope', async () => {
    const scope = nextScope();
    let finish!: (value: unknown) => void;
    mocked.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const first = loadPowerWorkspace(scope),
      second = loadPowerWorkspace(scope);
    expect(mocked).toHaveBeenCalledTimes(1);
    finish(null);
    await Promise.all([first, second]);
    await loadPowerWorkspace(scope);
    expect(mocked).toHaveBeenCalledTimes(1);
    mocked.mockResolvedValueOnce(null);
    await loadPowerWorkspace(scope, true);
    expect(mocked).toHaveBeenCalledTimes(2);
  });
  it('reports a failed load and leaves the scope unloaded, so it can be retried', async () => {
    const scope = nextScope();
    mocked.mockRejectedValueOnce('disk unavailable');
    await loadPowerWorkspace(scope);
    expect(state().errors[scope]).toBe('Could not load Powerplay workspace: disk unavailable');
    expect(state().loaded[scope]).toBeUndefined();
    mocked.mockResolvedValueOnce(null);
    await loadPowerWorkspace(scope);
    expect(state().loaded[scope]).toBe(true);
    expect(state().errors[scope]).toBe('');
  });
});

describe('saving a Powerplay workspace', () => {
  async function loaded() {
    const scope = nextScope();
    mocked.mockResolvedValueOnce(null);
    await loadPowerWorkspace(scope);
    mocked.mockReset();
    return scope;
  }
  it('ignores changes before the workspace has loaded, so a default never overwrites a saved one', async () => {
    const scope = nextScope();
    expect(await updatePowerWorkspace(scope, { view: 'Targets' })).toBeUndefined();
    expect(mocked).not.toHaveBeenCalled();
    expect(state().entries[scope]).toBeUndefined();
  });
  it('shows a change at once and saves the whole workspace through the desktop command', async () => {
    const scope = await loaded();
    mocked.mockResolvedValueOnce(undefined);
    const saved = updatePowerWorkspace(scope, { view: 'Targets' });
    expect(state().entries[scope].view).toBe('Targets');
    expect(await saved).toBe(true);
    expect(mocked).toHaveBeenCalledWith('set_powerplay_workspace', {
      scope,
      value: { ...freshPowerWorkspace(), view: 'Targets' },
    });
  });
  it('saves changes in order, each with everything before it', async () => {
    const scope = await loaded();
    let finishFirst!: () => void;
    mocked
      .mockReturnValueOnce(new Promise<void>((resolve) => (finishFirst = resolve)))
      .mockResolvedValueOnce(undefined);
    const first = updatePowerWorkspace(scope, { view: 'Targets' });
    const second = updatePowerWorkspace(scope, { scenario: 'Fortified' });
    await vi.waitFor(() => expect(mocked).toHaveBeenCalledTimes(1));
    finishFirst();
    await Promise.all([first, second]);
    expect(mocked.mock.calls.map(([, args]) => (args?.value as { view: string }).view)).toEqual([
      'Targets',
      'Targets',
    ]);
    expect((mocked.mock.calls[1][1]?.value as { scenario: string }).scenario).toBe('Fortified');
  });
  it('reports a failed save on the page, resolves false, and clears the message on the next success', async () => {
    const scope = await loaded();
    mocked.mockRejectedValueOnce('read-only database');
    expect(await updatePowerWorkspace(scope, { view: 'Targets' })).toBe(false);
    expect(state().errors[scope]).toBe('Changes could not be saved: read-only database');
    expect(state().entries[scope].view).toBe('Targets');
    mocked.mockResolvedValueOnce(undefined);
    expect(await updatePowerWorkspace(scope, { view: 'Systems' })).toBe(true);
    expect(state().errors[scope]).toBe('');
  });
});

describe('saved Powerplay targets', () => {
  async function loaded() {
    const scope = nextScope();
    mocked.mockResolvedValueOnce(null);
    await loadPowerWorkspace(scope);
    mocked.mockReset();
    mocked.mockResolvedValue(undefined);
    return scope;
  }
  it('saves a system once, keeps a copy of its record, and removes it again', async () => {
    const scope = await loaded();
    const record = system('1');
    savePowerTarget(scope, record, 'Saved');
    savePowerTarget(scope, record, 'Saved');
    const targets = state().entries[scope].targets;
    expect(targets).toHaveLength(1);
    expect(targets[0]).toMatchObject({ id: '1', note: '', priority: 'Normal', type: 'Saved' });
    record.name = 'Changed later';
    expect(state().entries[scope].targets[0].record.name).toBe('System 1');
    removePowerTarget(scope, '1');
    expect(state().entries[scope].targets).toEqual([]);
  });
  it('stops at 200 saved targets', async () => {
    const scope = await loaded();
    for (let i = 0; i < 201; i++) savePowerTarget(scope, system(String(i)));
    expect(state().entries[scope].targets).toHaveLength(200);
  });
  it('edits only the chosen target and keeps notes to 500 characters', async () => {
    const scope = await loaded();
    savePowerTarget(scope, system('1'));
    savePowerTarget(scope, system('2'));
    expect(await editPowerTarget(scope, '1', { note: 'x'.repeat(600), priority: 'High' })).toBe(
      true,
    );
    const [first, second] = state().entries[scope].targets;
    expect(first.note).toHaveLength(500);
    expect(first.priority).toBe('High');
    expect(second).toMatchObject({ note: '', priority: 'Normal' });
  });
});
