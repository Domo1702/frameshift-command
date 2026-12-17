import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import {
  act,
  cleanup,
  fireEvent,
  render as renderView,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { type ReactElement } from 'react';
import { QueryWrapper } from '../test/query-wrapper';
import { Engineers } from './Inventory';
import { command } from '../lib/bridge';
import { plannerPreference } from '../lib/engineer-planner';
import type { Commander } from '../lib/types';
import { translator } from '../localization/i18n';

const render = (ui: ReactElement) => renderView(ui, { wrapper: QueryWrapper });
vi.mock('../lib/bridge', async (original) => ({
  ...(await original<typeof import('../lib/bridge')>()),
  command: vi.fn(),
}));
const c = {
  id: 'QA:Live',
  name: 'Planner QA',
  mode: 'Live',
  engineers: { one: { Engineer: 'Felicity Farseer', Progress: 'Invited', EngineerID: 1 } },
  materials: {},
  companion: {},
  ranks: null,
  system: { StarSystem: 'Sol', StarPos: [0, 0, 0] },
  ships: {},
  stored_modules: [],
  warnings: [],
} as unknown as Commander;
const preferences = new Map<string, unknown>();
beforeEach(() => {
  preferences.clear();
  vi.mocked(command).mockReset();
  vi.mocked(command).mockImplementation((name, args) => {
    const key = String(args?.key);
    if (name === 'get_preference') return Promise.resolve(preferences.get(key) ?? null);
    if (name === 'set_preference') preferences.set(key, structuredClone(args?.value));
    return Promise.resolve(null);
  });
});
afterEach(cleanup);
it('preserves overview, offers a functional plan, saves shortages and manual pins without unlocking', async () => {
  render(<Engineers c={c} demo={false} />);
  expect(screen.getByRole('heading', { name: 'Commander Progress' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Engineering Planner' }));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Save engineering goal' })).toBeEnabled(),
  );
  expect(screen.getByRole('button', { name: 'Select engineer Elvira Martuuk' })).toBeVisible();
  expect(screen.getByLabelText('Engineering focus')).toHaveValue('Jump Range / FSD');
  expect(screen.getByRole('region', { name: 'Estimated roll materials' })).toHaveTextContent(
    'Unknown',
  );
  fireEvent.change(screen.getByLabelText('Goal name'), { target: { value: 'My FSD target' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save engineering goal' }));
  await screen.findByRole('article', { name: 'Engineering goal My FSD target' });
  expect(c.engineers.one.Progress).toBe('Invited');
  fireEvent.click(screen.getByRole('button', { name: 'Save manual blueprint pin' }));
  await waitFor(() => expect(preferences.get('engineer_plan:local:QA:Live')).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: 'Mark locally complete' }));
  await screen.findByText('Locally complete');
  expect(c.engineers.one.Progress).toBe('Invited');
  cleanup();
  render(<Engineers c={c} demo={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Engineering Planner' }));
  await screen.findByRole('article', { name: 'Engineering goal My FSD target' });
}, 15_000);
it('preserves manual evidence, exposes contradictions on live updates and isolates profiles/replay', async () => {
  const view = render(<Engineers c={c} demo={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Unlock Tree' }));
  const row = screen.getByRole('article', { name: 'Requirement 1 Meta Alloy' });
  fireEvent.click(within(row).getByText('Manual tracking'));
  await waitFor(() =>
    expect(within(row).getByRole('button', { name: 'Save manual record' })).toBeEnabled(),
  );
  fireEvent.change(within(row).getByLabelText('Local completion'), { target: { value: 'yes' } });
  fireEvent.change(within(row).getByLabelText('Recorded amount'), { target: { value: '1' } });
  fireEvent.click(within(row).getByRole('button', { name: 'Save manual record' }));
  await waitFor(() => expect(row).toHaveTextContent('Manually recorded'));
  view.rerender(
    <Engineers
      c={{
        ...c,
        companion: {
          'EngineerContribution:1': {
            Engineer: 'Felicity Farseer',
            Type: 'Commodity',
            Commodity: 'metaalloy',
            TotalQuantity: 0,
          },
        },
      }}
      demo={false}
    />,
  );
  await waitFor(() => expect(row).toHaveTextContent('conflicts'));
  expect(preferences.get(plannerPreference(c.id, false))).toBeTruthy();
  view.rerender(<Engineers c={{ ...c, id: 'QA:Legacy' }} demo={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Unlock Tree' }));
  expect(screen.getByRole('article', { name: 'Requirement 1 Meta Alloy' })).not.toHaveTextContent(
    'Manually recorded',
  );
  view.rerender(<Engineers c={c} demo={true} />);
  fireEvent.click(screen.getByRole('button', { name: 'Unlock Tree' }));
  expect(screen.getByRole('article', { name: 'Requirement 1 Meta Alloy' })).not.toHaveTextContent(
    'Manually recorded',
  );
  await act(async () => {});
});
it('keeps saved plans intact when loading fails and does not allow writes until recovered', async () => {
  vi.mocked(command).mockRejectedValue(new Error('Database temporarily unavailable'));
  render(<Engineers c={c} demo={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Engineering Planner' }));
  await screen.findAllByRole('alert');
  expect(screen.getByRole('button', { name: 'Save engineering goal' })).toBeDisabled();
  expect(vi.mocked(command).mock.calls.filter(([name]) => name === 'set_preference')).toHaveLength(
    0,
  );
});
it('shows the planner in the display language, with game terms in their game names', async () => {
  await act(() => translator.change('de-DE'));
  try {
    render(<Engineers c={c} demo={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Engineering-Planer' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Engineering-Ziel speichern' })).toBeEnabled(),
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Engineering-Planer');
    const focus = screen.getByLabelText('Engineering-Fokus');
    expect(focus).toHaveValue('Jump Range / FSD');
    expect(within(focus).getByRole('option', { name: 'Sprungreichweite / FSA' })).toBeVisible();
    const profile = screen.getByRole('heading', { level: 2, name: 'Felicity Farseer' })
      .parentElement as HTMLElement;
    expect(profile).toHaveTextContent('Eingeladen');
    expect(
      screen.getByRole('region', { name: 'Modifikationsarten von Felicity Farseer' }),
    ).toHaveTextContent('Frameshiftantrieb');
    expect(screen.getByRole('button', { name: 'System Deciat kopieren' })).toHaveTextContent(
      'Kopieren',
    );
    expect(screen.getByLabelText('Engineering-Kategorie')).toHaveValue('Frame Shift Drive');
    expect(screen.getByLabelText('Bauplan')).toHaveTextContent('Erhöhte FSA-Reichweite');
    expect(screen.getByLabelText('Experimenteller Effekt')).toHaveTextContent('Mass Manager');
    const requirement = screen.getByRole('article', {
      name: 'Anforderung: 1 × Meta-Legierungen',
    });
    expect(requirement).toHaveTextContent('Unbekannt');
    expect(
      screen.getByRole('article', { name: 'Anforderung: Rang (Erkundung): Scout' }),
    ).toHaveTextContent('Erreichen Sie den erforderlichen Rang (Erkundung).');
    expect(screen.queryByText(/Special Fsd|Journal confirmed|Pinned blueprint/)).toBeNull();
  } finally {
    await act(() => translator.change('en-GB'));
  }
});
it('saves FrameShift goal words as what they say, words them in the display language and reads older goals', async () => {
  const key = plannerPreference(c.id, false);
  preferences.set(key, {
    schema: 1,
    goals: [
      {
        id: 'older',
        name: 'Unlock Elvira Martuuk',
        desired: 'Unlock the selected engineers and their real prerequisites',
        state: 'active',
        engineers: ['Elvira Martuuk'],
        created: '2026-10-14T10:00:00Z',
        notes: '',
      },
    ],
    checks: {},
  });
  render(<Engineers c={c} demo={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Engineering Planner' }));
  await screen.findByRole('article', { name: 'Engineering goal Unlock Elvira Martuuk' });
  fireEvent.click(await screen.findByRole('button', { name: 'Add unlock goal' }));
  const goal = await screen.findByRole('article', {
    name: 'Engineering goal Unlock Felicity Farseer',
  });
  expect(goal).toHaveTextContent('Unlock the selected engineers and their real prerequisites');
  const saved = preferences.get(key) as { goals: { name: string; wording?: unknown }[] };
  expect(saved.goals[1]).toMatchObject({
    name: '',
    desired: '',
    wording: { kind: 'engineerUnlock' },
  });
  await act(() => translator.change('de-DE'));
  try {
    expect(
      await screen.findByRole('article', { name: /Felicity Farseer freischalten/ }),
    ).toHaveTextContent(
      'Die gewählten Ingenieure und ihre tatsächlichen Voraussetzungen freischalten',
    );
    // An older goal keeps the words it was saved with.
    expect(screen.getByRole('article', { name: /Unlock Elvira Martuuk/ })).toBeVisible();
  } finally {
    await act(() => translator.change('en-GB'));
  }
});
