import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CommandSystem, CommandTraders } from './CommandOverview';
import { command } from '../lib/bridge';
import type { Commander, ProviderResult } from '../lib/types';
vi.mock('../lib/bridge', async (original) => ({
  ...(await original<typeof import('../lib/bridge')>()),
  command: vi.fn(),
}));
const c = {
  id: 'TEST',
  system: {
    StarSystem: 'Sol',
    Factions: [
      { Name: 'Known', Influence: 0.68 },
      { Name: 'Unknown' },
      { Name: 'Invalid', Influence: -1 },
    ],
  },
  signals: {},
  hotspots: {},
  missions: {},
  current_ship: '1',
  ships: { '1': { Ship: 'anaconda' } },
} as unknown as Commander;
beforeEach(() => vi.mocked(command).mockReset());
afterEach(cleanup);
describe('Command dashboard observations and controls', () => {
  it('separates system details from the commander and retains faction details without invented stats', () => {
    render(<CommandSystem c={c} demo={false} />);
    fireEvent.click(screen.getByText('Faction influence (3)'));
    expect(screen.getByText('68%')).toBeVisible();
    expect(
      [...document.querySelectorAll('.command-faction strong')].map((el) => el.textContent),
    ).toEqual(['68%', 'Unknown', 'Unknown']);
    expect(document.querySelectorAll('.command-faction .track')).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: 'Active Missions' })).not.toBeInTheDocument();
    expect(document.querySelectorAll('.system-intelligence-grid > section')).toHaveLength(0);
    expect(screen.queryByRole('figure', { name: 'Current ship' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Predicted HGE Candidates' })).toBeNull();
    expect(document.querySelectorAll('.hge-candidate-row')).toHaveLength(0);
    expect(screen.getByText('Services not recorded')).toBeVisible();
    expect(screen.getByRole('region', { name: 'System details' })).toBeVisible();
    expect(document.querySelector('details.command-system-details')).toBeNull();
    expect(document.querySelector('.hge-candidate-context')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Nearby Signal Sources' })).not.toBeInTheDocument();
  });
  it('requires consent and a real journal origin before searching traders', () => {
    const view = render(<CommandTraders c={c} demo={false} enabled={false} />);
    expect(screen.getByRole('button', { name: 'Find Nearest' })).toBeDisabled();
    view.rerender(<CommandTraders c={c} demo={true} enabled={true} />);
    expect(screen.getByRole('button', { name: 'Find Nearest' })).toBeDisabled();
    expect(command).not.toHaveBeenCalled();
  });
  it('queries the selected trader category from current position and labels stale results', async () => {
    vi.mocked(command).mockResolvedValue({
      provider: 'Spansh',
      classification: 'CACHED',
      retrieved_at: '2020-01-01',
      expires_at: '2020-01-02',
      source_id: 'https://spansh.co.uk/api/stations/search',
      data: {
        results: [
          {
            id: 1,
            name: 'Test station',
            system_name: 'Sirius',
            distance: 8.6,
            material_trader: 'Raw',
          },
        ],
      },
    } as ProviderResult);
    render(<CommandTraders c={c} demo={false} enabled={true} />);
    fireEvent.click(screen.getByRole('button', { name: 'Raw' }));
    fireEvent.click(screen.getByRole('button', { name: 'Find Nearest' }));
    expect(await screen.findByText('Test station')).toBeVisible();
    expect(command).toHaveBeenCalledWith(
      'query_spansh',
      expect.objectContaining({
        search: expect.objectContaining({ system: 'Sol', radius: 100, category: 'Raw' }),
      }),
    );
    expect(screen.queryByText(/Stale cache/)).not.toBeInTheDocument();
    expect(document.querySelector('.command-traders')).toHaveAttribute(
      'title',
      expect.stringContaining('Stale cache'),
    );
  });
});
