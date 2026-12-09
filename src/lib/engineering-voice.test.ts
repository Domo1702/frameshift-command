import { beforeEach, describe, expect, it, vi } from 'vitest';
import { command } from './bridge';
import { engineeringVoice } from './engineering-voice';
import { newBuild } from './builder';
import { catalog } from './catalog';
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
const engineered = {
  ...newBuild('python'),
  id: 'a',
  name: 'Explorer',
  modules: {
    'core:2': {
      moduleId: catalog.modules.find(
        (m) => m.group === 'fsd' && m.class === 5 && m.rating === 'A' && !m.preEngineered,
      )!.id,
      enabled: true,
      priority: 1,
      blueprint: 'FSD_LongRange',
      grade: 5,
    },
  },
};
beforeEach(() => {
  mocked.mockReset();
  snapshot(false, 'F1:Live');
});

describe('build engineering for Elite Intel', () => {
  it('refuses while nothing is loaded, in the simulated replay, or with no commander', async () => {
    useApp.setState({ snapshot: null });
    expect(await engineeringVoice.engineering('a')).toMatchObject({ code: 'not_ready' });
    snapshot(true, 'F1:Live');
    expect(await engineeringVoice.engineering('a')).toMatchObject({ code: 'simulated' });
    snapshot(false);
    expect(await engineeringVoice.engineering('a')).toMatchObject({ code: 'no_commander' });
    expect(mocked.mock.calls.filter(([name]) => name === 'list_builds')).toEqual([]);
  });
  it('answers an unknown build id plainly', async () => {
    mocked.mockResolvedValue([engineered]);
    expect(await engineeringVoice.engineering('missing')).toMatchObject({
      ok: false,
      code: 'unknown_build',
    });
  });
  it("answers the running commander's saved build, named in the client language asked", async () => {
    mocked.mockImplementation((name: string) =>
      Promise.resolve(name === 'journal_learned_names' ? [] : [engineered]),
    );
    const english = await engineeringVoice.engineering('a');
    expect(mocked).toHaveBeenCalledWith('list_builds', { commanderId: 'F1:Live' });
    if (!('engineering' in english)) throw Error('expected engineering');
    expect(english.fid).toBe('F1');
    expect(english.engineering.modules[0]).toMatchObject({
      name: 'Frame Shift Drive',
      blueprintName: 'Increased range',
    });
    const german = await engineeringVoice.engineering('a', undefined, 'de');
    expect(mocked).toHaveBeenCalledWith('journal_learned_names', { locale: 'de-DE' });
    if (!('engineering' in german)) throw Error('expected engineering');
    expect(german.engineering.modules[0].name).toBe('Frameshiftantrieb');
    expect(german.engineering.modules[0].blueprintName).not.toBe('Increased range');
  });
});

describe('finding an engineer for Elite Intel', () => {
  const fsd = catalog.modules.find(
    (m) => m.group === 'fsd' && m.class === 5 && m.rating === 'A' && !m.preEngineered,
  )!;
  it('refuses in the simulated replay or with no commander', async () => {
    snapshot(true, 'F1:Live');
    expect(await engineeringVoice.findEngineer(fsd.symbol)).toMatchObject({ code: 'simulated' });
    snapshot(false);
    expect(await engineeringVoice.findEngineer(fsd.symbol)).toMatchObject({
      code: 'no_commander',
    });
  });
  it('answers for the running commander, the module named in the client language asked', async () => {
    mocked.mockResolvedValue([]);
    const english = await engineeringVoice.findEngineer(fsd.symbol, 5);
    if (!('engineers' in english)) throw Error('expected engineers');
    expect(english.fid).toBe('F1');
    expect(english.module.name).toBe('Frame Shift Drive');
    expect(english.engineers.length).toBeGreaterThan(0);
    const german = await engineeringVoice.findEngineer(fsd.symbol, 5, 'de');
    if (!('engineers' in german)) throw Error('expected engineers');
    expect(german.module.name).toBe('Frameshiftantrieb');
    expect(await engineeringVoice.findEngineer('Int_Nothing')).toMatchObject({
      code: 'unknown_module',
    });
  });
});
