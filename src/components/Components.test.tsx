import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render as renderView, screen, within } from '@testing-library/react';
import { type ReactElement } from 'react';
import { QueryWrapper } from '../test/query-wrapper';
import { Components } from './Components';
import { command } from '../lib/bridge';
import type { Commander, ProviderResult } from '../lib/types';

const render = (ui: ReactElement) => renderView(ui, { wrapper: QueryWrapper });

vi.mock('../lib/bridge', async (original) => ({
  ...(await original<typeof import('../lib/bridge')>()),
  command: vi.fn(),
}));
const mockCommand = vi.mocked(command);
const c = {
  id: 'TEST',
  system: {
    StarSystem: 'Sol',
    StarPos: [0, 0, 0],
    evidence: { observed_at: '2026-10-12T08:00:00Z' },
  },
} as unknown as Commander;
const response = {
  provider: 'Spansh',
  classification: 'COMMUNITY_REPORTED',
  retrieved_at: '2026-10-12T08:00:00Z',
  expires_at: '2099-01-01T00:00:00Z',
  source_id: 'https://spansh.co.uk/api/stations/search',
  data: {
    count: 1,
    page: 0,
    results: [
      {
        name: 'Test station',
        system_name: 'Sirius',
        distance: 8.6,
        distance_to_arrival: 100,
        outfitting_updated_at: '2026-10-10T08:00:00Z',
      },
    ],
  },
} as ProviderResult;
function filter(rating = 'E') {
  fireEvent.change(screen.getByLabelText('Component category'), {
    target: { value: 'Cargo racks' },
  });
  fireEvent.change(screen.getByLabelText('Component module size'), { target: { value: '6' } });
  fireEvent.change(screen.getByLabelText('Component rating'), { target: { value: rating } });
}
const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
beforeEach(() => {
  mockCommand.mockReset();
  writeText.mockClear();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});
afterEach(cleanup);
describe('component filters and nearest reported sellers', () => {
  it('combines the stored-module type/size filters with search and removes Category', () => {
    render(<Components c={c} demo={false} enabled={true} />);
    expect(screen.getByRole('option', { name: 'All Categories' })).toBeVisible();
    expect(screen.getByRole('option', { name: 'Frame Shift Drives' })).toBeVisible();
    expect(screen.getByRole('option', { name: 'Cargo Racks' })).toBeVisible();
    filter('all');
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows)
      expect(within(row).getAllByRole('cell')[0].querySelector('strong')).toHaveTextContent(
        /^6[DE] .*Cargo Rack$/,
      );
    expect(screen.getByText('6D Mk II Cargo Rack')).toBeVisible();
    expect(screen.queryByRole('columnheader', { name: 'Category' })).toBeNull();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'no such module' } });
    expect(screen.getByText('No components match these filters')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByLabelText('Component category')).toHaveValue('All types');
    expect(screen.getByLabelText('Component module size')).toHaveValue('all');
  });
  it('queries the current journal origin, shows source dates, and copies only the system', async () => {
    mockCommand.mockResolvedValue(response);
    render(<Components c={c} demo={false} enabled={true} />);
    filter();
    fireEvent.click(screen.getByRole('button', { name: 'Find nearest' }));
    expect(await screen.findByText('Sirius')).toBeVisible();
    expect(mockCommand).toHaveBeenCalledWith(
      'query_spansh',
      expect.objectContaining({
        search: expect.objectContaining({
          system: 'Sol',
          kind: 'outfitting',
          radius: 100,
          module_id: expect.any(String) as unknown,
          page: 0,
        }) as unknown,
      }) as unknown,
    );
    expect(screen.getByText(/Stock reported/)).toBeVisible();
    fireEvent.click(screen.getByText('Community report · source details'));
    expect(screen.getByText(/Community report · Retrieved/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Copy system for/ }));
    expect(await screen.findByText('System copied')).toBeVisible();
    expect(writeText).toHaveBeenCalledWith('Sirius');
  });
  it('disables external queries without consent or a position and during replay', () => {
    const view = render(<Components c={c} demo={false} enabled={false} />);
    filter();
    expect(screen.getByRole('button', { name: 'Find nearest' })).toBeDisabled();
    view.rerender(<Components c={c} demo={true} enabled={true} />);
    expect(screen.getByRole('button', { name: 'Find nearest' })).toBeDisabled();
    view.rerender(<Components demo={false} enabled={true} />);
    expect(screen.getByRole('button', { name: 'Find nearest' })).toBeDisabled();
    expect(mockCommand).not.toHaveBeenCalled();
  });
  it('discards an in-flight seller query when journal position changes', () => {
    let finish!: (value: ProviderResult) => void;
    mockCommand.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const view = render(<Components c={c} demo={false} enabled={true} />);
    filter();
    fireEvent.click(screen.getByRole('button', { name: 'Find nearest' }));
    expect(screen.getByRole('button', { name: 'Searching…' })).toBeDisabled();
    view.rerender(
      <Components c={{ ...c, system: { StarSystem: 'Achenar' } }} demo={false} enabled={true} />,
    );
    finish(response);
    expect(screen.getByRole('button', { name: 'Find nearest' })).toBeEnabled();
    expect(screen.queryByText('Sirius')).toBeNull();
  });
  it('offers bounded continuation when the provider only reports other variants', async () => {
    mockCommand.mockResolvedValue({ ...response, data: { count: 51, page: 0, results: [] } });
    render(<Components c={c} demo={false} enabled={true} />);
    filter();
    fireEvent.click(screen.getByRole('button', { name: 'Find nearest' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Search next 50 reports' }));
    expect(mockCommand).toHaveBeenLastCalledWith(
      'query_spansh',
      expect.objectContaining({
        search: expect.objectContaining({ page: 1 }) as unknown,
      }) as unknown,
    );
  });
});
