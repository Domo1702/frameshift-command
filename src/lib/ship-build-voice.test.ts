import { beforeEach, describe, expect, it, vi } from 'vitest';
import { command } from './bridge';
import { shipBuildVoice } from './ship-build-voice';
import { newBuild } from './builder';
import { useApp } from './store';
import type { Snapshot } from './types';

vi.mock('./bridge', () => ({ command: vi.fn(), desktop: true }));
const mocked = vi.mocked(command);
function snapshot(demo: boolean, active?: string) {
  useApp.setState({
    snapshot: {
      demo,
      state: { active, commanders: active ? { [active]: { id: active, ships: {} } } : {} },
    } as unknown as Snapshot,
  });
}
const saved = (name: string, ship = 'anaconda') => ({ ...newBuild(ship), id: name, name });
beforeEach(() => {
  mocked.mockReset();
  snapshot(false, 'F1:Live');
});

describe('ship builds for Elite Intel', () => {
  it('refuses while nothing is loaded, in the simulated replay, or with no commander', async () => {
    useApp.setState({ snapshot: null });
    expect(await shipBuildVoice.list()).toMatchObject({ ok: false, code: 'not_ready' });
    snapshot(true, 'F1:Live');
    expect(await shipBuildVoice.list()).toMatchObject({ ok: false, code: 'simulated' });
    snapshot(false);
    expect(await shipBuildVoice.parts('x')).toMatchObject({ ok: false, code: 'no_commander' });
    // (The app store also reads its settings through `command`.)
    expect(mocked.mock.calls.filter(([name]) => name === 'list_builds')).toEqual([]);
  });
  it("lists the running commander's saved builds, by hull when asked", async () => {
    mocked.mockResolvedValue([saved('a'), saved('b', 'python'), { broken: true }]);
    const all = await shipBuildVoice.list();
    expect(mocked).toHaveBeenCalledWith('list_builds', { commanderId: 'F1:Live' });
    expect(all).toMatchObject({ ok: true, fid: 'F1' });
    expect('builds' in all && all.builds.map((b) => b.id).sort()).toEqual(['a', 'b']);
    const pythons = await shipBuildVoice.list('python');
    expect('builds' in pythons && pythons.builds.map((b) => b.id)).toEqual(['b']);
  });
  it('answers an unknown build id plainly', async () => {
    mocked.mockResolvedValue([saved('a')]);
    expect(await shipBuildVoice.parts('missing')).toEqual({
      ok: false,
      code: 'unknown_build',
      message: 'No saved build has that id.',
    });
  });
  it('gives the parts of a saved build for the running commander', async () => {
    mocked.mockResolvedValue([saved('a')]);
    const answer = await shipBuildVoice.parts('a');
    expect(answer).toMatchObject({ ok: true, fid: 'F1' });
    expect('parts' in answer && answer.parts).toBeTruthy();
  });
});
