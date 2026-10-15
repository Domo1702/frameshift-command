import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Dashboard } from './Dashboard';
import { CommandSystem } from './CommandOverview';
import { CurrentShipBanner } from './CurrentShipBanner';
import { NearbyMiningSpots } from './NearbyMiningSpots';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useApp } from '../lib/store';
import type { Commander } from '../lib/types';
import type { MiningSpotScan } from '../lib/mining-spots';

const commander = {
  id: 'C',
  name: 'Test Commander',
  mode: 'Live',
  credits: 0,
  current_ship: '1',
  ships: { '1': { Ship: 'python', ShipName: 'Actual ship' } },
  system: {
    StarSystem: 'Actual system',
    SystemFaction: { Name: 'Actual faction' },
    SystemGovernment: '$government_Democracy;',
    SystemEconomy_Localised: 'High Tech',
    Population: 42,
    StarPos: [1, 2, 3],
    StationName: 'Actual station',
    StationType: 'Coriolis',
    StationServices: ['Refuel', 'Repair'],
    station_services_name: 'Actual station',
    station_evidence: { provider: 'Journal', observed_at: '2026-10-14T00:00:00Z' },
  },
  materials: {},
  engineers: {},
  missions: {},
  signals: {},
  hotspots: {},
  companion: {},
  stored_modules: [],
  warnings: [],
} as unknown as Commander;
beforeEach(() => {
  useApp.getState().resetLayout();
  useApp.setState({ page: 'Dashboard' });
});
afterEach(cleanup);

it('uses separate reference widgets without fictional actions or mockup commander values', () => {
  const view = render(
    <QueryClientProvider client={new QueryClient()}>
      <Dashboard c={commander} demo={false} ask={vi.fn()} />
    </QueryClientProvider>,
  );
  expect(
    [...view.container.querySelectorAll('.command-grid > .widget')].map(
      (el) => el.className.match(/widget-(\w+)/)?.[1],
    ),
  ).toEqual(['banner', 'system', 'station', 'ai']);
  expect(screen.getByText('CMDR Test Commander')).toBeVisible();
  expect(screen.getByLabelText('Commander credits')).toHaveTextContent('0 Cr');
  expect(screen.getByText('Python · Actual ship')).toBeVisible();
  expect(view.container.querySelector('.widget-system .current-ship-banner')).toBeNull();
  expect(screen.getByRole('heading', { name: 'AI SEARCH / ASSISTANT' })).toBeVisible();
  expect(screen.queryByRole('heading', { name: 'Materials Watchlist' })).toBeNull();
  expect(screen.queryByRole('button', { name: /Track|Galaxy Map/i })).toBeNull();
  expect(screen.queryByText(/ALEX RYDER|785 MJ|412\.0/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Open Live Galaxy' }));
  expect(useApp.getState().page).toBe('Live Galaxy');
});

it('renders only recorded government, station and services and withdraws stale station information', () => {
  const view = render(<CommandSystem c={commander} demo={false} />);
  expect(screen.getByText('Democracy')).toBeVisible();
  expect(screen.getByText('1.00 / 2.00 / 3.00')).toBeVisible();
  expect(screen.getByText('Actual faction')).toBeVisible();
  expect(screen.getByText('Refuel')).toBeVisible();
  expect(screen.getByText('Repair')).toBeVisible();
  view.rerender(
    <CommandSystem
      c={{
        ...commander,
        system: { StarSystem: 'New system', StationType: 'Coriolis', StationServices: ['Repair'] },
      }}
      demo={false}
    />,
  );
  expect(screen.getByText('In flight / unknown')).toBeVisible();
  expect(screen.getByText('Services not recorded')).toBeVisible();
  expect(screen.queryByText('Repair')).toBeNull();
  expect(screen.queryByText('Coriolis')).toBeNull();
});

it('updates commander and zero credits and leaves unsupported readings explicitly unavailable', () => {
  const view = render(<CurrentShipBanner c={commander} />);
  expect(screen.getByLabelText('Commander credits')).toHaveTextContent('0 Cr');
  expect(screen.getAllByText('Unavailable')).toHaveLength(3);
  view.rerender(<CurrentShipBanner c={{ ...commander, name: 'Second Commander', credits: 500 }} />);
  expect(screen.getByText('CMDR Second Commander')).toBeVisible();
  expect(screen.getByLabelText('Commander credits')).toHaveTextContent('500 Cr');
  view.rerender(<CurrentShipBanner c={{ ...commander, current_ship: 'unknown', credits: null }} />);
  expect(screen.getByText('Credits unknown')).toBeVisible();
  expect(screen.getByText('No current ship recorded')).toBeVisible();
  expect(screen.queryByRole('img')).toBeNull();
});

it('filters reported mining without inventing reserves or claiming confirmed pristine hotspots', () => {
  const rows = ['Platinum', 'Painite'].map((material) => ({
    material,
    queried: true,
    loading: false,
    spot: {
      system: 'A reported system',
      ring: 'A Ring',
      count: 1,
      distance: 5,
      source: 'Reported' as const,
    },
  }));
  render(
    <NearbyMiningSpots
      c={commander}
      demo={false}
      enabled
      scan={
        {
          origin: 'Actual system',
          radius: 100,
          eligible: true,
          busy: false,
          rows,
          refresh: vi.fn(),
        } as MiningSpotScan
      }
    />,
  );
  fireEvent.change(screen.getByLabelText('Dashboard mining commodity'), {
    target: { value: 'Painite' },
  });
  const table = screen.getByRole('table', { name: 'Mining opportunities' });
  expect(within(table).getByText('Painite')).toBeVisible();
  expect(within(table).queryByText('Platinum')).toBeNull();
  expect(within(table).getByText('Unknown')).toBeVisible();
  expect(within(table).getByText('Reported')).toBeVisible();
  expect(within(table).queryByText(/Pristine|Confirmed/)).toBeNull();
});
