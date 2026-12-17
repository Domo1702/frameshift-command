import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { Materials } from './MaterialsPage';
import { command } from '../lib/bridge';
import type { Commander } from '../lib/types';
import { QueryWrapper } from '../test/query-wrapper';
import { evidence } from '../test/arrival-fixtures';

vi.mock('../lib/bridge', async (original) => ({
  ...(await original<typeof import('../lib/bridge')>()),
  command: vi.fn(),
}));
beforeEach(() => {
  vi.mocked(command).mockReset();
  vi.mocked(command).mockResolvedValue(null);
});
afterEach(cleanup);

it('names cargo and on-foot goods in words, with their counts, stolen goods and mission cargo', () => {
  const c = {
    id: 'QA:Live',
    materials: {},
    companion: {},
    ships: {},
    cargo: {
      Inventory: [
        { Name: 'gold', Count: 12, Stolen: 2 },
        {
          Name: 'unknowncommodityx',
          Name_Localised: '$unknowncommodityx_name;',
          Count: 1,
          MissionID: 7,
        },
      ],
      evidence,
    },
    backpack: {
      Items: [{ Name: 'healthmonitor', Name_Localised: 'Health Monitor', Count: 3 }],
      Components: [{ Name: 'circuitboard', Count: 1 }],
      incomplete: true,
    },
  } as unknown as Commander;
  render(<Materials c={c} demo={false} builds={[]} />, { wrapper: QueryWrapper });
  const cargo = screen.getByText('Cargo snapshot').closest('details')!;
  expect(within(cargo).getByText('Gold')).toBeInTheDocument();
  expect(cargo).toHaveTextContent('12 · 2 stolen');
  expect(cargo).toHaveTextContent('Unknowncommodityx');
  expect(cargo).toHaveTextContent('Mission cargo');
  expect(cargo).not.toHaveTextContent('$');
  const backpack = screen.getByText('Backpack snapshot').closest('details')!;
  expect(backpack).toHaveTextContent('Health Monitor');
  expect(backpack).toHaveTextContent('Circuitboard');
  expect(backpack).toHaveTextContent('Quantities may be incomplete');
  const locker = screen.getByText('Ship locker snapshot').closest('details')!;
  expect(locker).toHaveTextContent('No snapshot recorded');
});
