import { beforeEach, expect, it, vi } from 'vitest';
import { defaults } from './model';
import { runIntelligenceAction } from './intelligence-actions';
import type { Config } from './model';

const mocks = vi.hoisted(() => ({
  command: vi.fn<(name: string) => Promise<unknown>>(),
  presentation: vi.fn(),
  save: vi.fn(),
  state: vi.fn(),
}));
vi.mock('../bridge', () => ({ desktop: true, command: mocks.command }));
vi.mock('../store', () => ({ useApp: { getState: () => ({ snapshot: null }) } }));
vi.mock('../voice-commander', () => ({
  activeCommander: () => ({ ok: false, code: 'simulated', message: 'Simulated data' }),
  refused: () => true,
}));
vi.mock('./store', () => ({
  applyProduction: vi.fn(),
  hudPresentation: mocks.presentation,
  saveHudSettings: mocks.save,
  useHud: { getState: mocks.state },
}));

let config: Config;
beforeEach(() => {
  vi.resetAllMocks();
  config = defaults();
  mocks.state.mockImplementation(() => ({ config }));
  mocks.save.mockImplementation((update: (value: Config) => Config) => {
    config = update(config);
  });
  mocks.command.mockResolvedValue({
    revision: 28,
    adaptive: { layout: 'mining', presentationRevision: 3 },
  });
  mocks.presentation.mockResolvedValue({
    visible: false,
    reason: 'Galaxy map suppression',
    test: false,
    emergency: false,
  });
});

it('requires confirmation and exact arguments before touching existing settings', async () => {
  await expect(
    runIntelligenceAction('overlay.selectMode', { mode: 'mining' }, false),
  ).resolves.toMatchObject({ ok: false, code: 'confirmation_required' });
  await expect(
    runIntelligenceAction('overlay.selectMode', { mode: 'mining', shell: 'unexpected' }, true),
  ).resolves.toMatchObject({ ok: false, code: 'invalid_arguments' });
  expect(mocks.save).not.toHaveBeenCalled();
});

it('reports a selected mode as hidden when the native galaxy-map gate is active', async () => {
  await expect(
    runIntelligenceAction('overlay.selectMode', { mode: 'mining' }, true),
  ).resolves.toMatchObject({
    ok: true,
    revision: 28,
    readings: {
      requestedMode: 'mining',
      effectiveMode: 'mining',
      visible: false,
      reason: 'Galaxy map suppression',
      presentationRevision: 3,
    },
  });
  expect(mocks.presentation).toHaveBeenCalledWith(true);
});

it('uses a bounded relative scale and rejects the Mining cue in another layout', async () => {
  await expect(
    runIntelligenceAction(
      'layout.panel',
      {
        layout: 'mining',
        panel: 'left',
        percent: -20,
        relative: true,
      },
      true,
    ),
  ).resolves.toMatchObject({ ok: true });
  expect(config.layouts.mining.left.scale).toBe(0.8);
  await expect(
    runIntelligenceAction(
      'layout.panel',
      {
        layout: 'combat',
        panel: 'prospect-cue',
        enabled: false,
      },
      true,
    ),
  ).resolves.toMatchObject({ ok: false, code: 'invalid_arguments' });
  expect(mocks.save).toHaveBeenCalledTimes(1);
});

it('does not answer gameplay questions or mutate sessions from replay', async () => {
  await expect(runIntelligenceAction('mining.status', {}, false)).resolves.toMatchObject({
    ok: false,
    code: 'simulated',
  });
  await expect(
    runIntelligenceAction(
      'sessions.change',
      {
        activity: 'mining',
        operation: 'complete',
      },
      true,
    ),
  ).resolves.toMatchObject({ ok: false, code: 'simulated' });
  expect(mocks.command.mock.calls.map(([name]) => name)).toEqual([
    'tactical_hud_production',
    'tactical_hud_production',
  ]);
});
