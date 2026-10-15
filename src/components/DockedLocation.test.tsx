import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DockedLocation } from './DockedLocation';
import { observeStation, leaveStation } from '../lib/station-location';
import { useApp } from '../lib/store';
import { commander, evidence } from '../test/arrival-fixtures';
const env = {
  ...evidence,
  classification: 'LIVE_CONFIRMED' as const,
  retrieved_at: new Date().toISOString(),
};
afterEach(cleanup);
it('expands actual docking services and returns to compact undocked state without stale details', () => {
  const c = { ...commander(), companion: {} };
  observeStation(
    c,
    {
      StationName: 'Actual Port',
      StationType: 'Coriolis',
      StationFaction: { Name: 'Actual Faction' },
      StationServices: ['refuel', 'materialtrader', 'genomics'],
      LandingPads: { Small: 2, Medium: 1, Large: 0 },
    },
    env,
    true,
  );
  const client = new QueryClient();
  const tree = () => (
    <QueryClientProvider client={client}>
      <DockedLocation c={c} demo={false} externalEnabled={false} />
    </QueryClientProvider>
  );
  const view = render(tree());
  expect(screen.getByRole('heading', { name: 'STATION DOCKED AT' })).toBeVisible();
  expect(screen.getByText('Actual Faction')).toBeVisible();
  expect(screen.getByText('S 2 · M 1 · L 0')).toBeVisible();
  expect(screen.getByText('Vista Genomics')).toBeVisible();
  expect(screen.getByText('Material Trader — type unknown')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /Material Trader/ }));
  expect(useApp.getState().page).toBe('Traders');
  useApp.getState().setShowUnavailableServices(true);
  view.rerender(tree());
  expect(screen.getAllByText('Not listed').length).toBeGreaterThan(0);
  leaveStation(c);
  view.rerender(tree());
  expect(screen.getByRole('heading', { name: 'CURRENT LOCATION — NOT DOCKED' })).toBeVisible();
  expect(screen.queryByText('Actual Port')).toBeNull();
  useApp.getState().setShowUnavailableServices(false);
});
