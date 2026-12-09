import type { Companion } from '../lib/generated/Companion';
import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DockedLocation } from './DockedLocation';
import { useApp } from '../lib/store';
import { commander, evidence } from '../test/arrival-fixtures';

const env = {
  ...evidence,
  classification: 'LIVE_CONFIRMED' as const,
  retrieved_at: new Date().toISOString(),
};
afterEach(cleanup);
it('expands actual docking services and returns to compact undocked state without stale details', () => {
  const companion: Companion = {};
  const c = { ...commander(), companion };
  const undocked = c.system!;
  const identity = { StarSystem: undocked.StarSystem, SystemAddress: undocked.SystemAddress };
  const docked = {
    StationName: 'Actual Port',
    StationType: 'Coriolis',
    StationFaction: { Name: 'Actual Faction' },
    StationServices: ['refuel', 'materialtrader', 'genomics'],
    LandingPads: { Small: 2, Medium: 1, Large: 0 },
  };
  // What the Rust projection writes on docking: the station record and the station fields on the system.
  c.companion.StationLocation = { ...docked, ...identity, Docked: true, evidence: env };
  c.system = {
    ...c.system,
    ...docked,
    Docked: true,
    station_services_name: 'Actual Port',
    station_evidence: env,
  };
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
  // On departure: the record moves to LastDockedLocation and the system keeps only its own fields.
  c.companion = { LastDockedLocation: c.companion.StationLocation };
  c.system = { ...undocked, Docked: false };
  view.rerender(tree());
  expect(screen.getByRole('heading', { name: 'CURRENT LOCATION — NOT DOCKED' })).toBeVisible();
  expect(screen.queryByText('Actual Port')).toBeNull();
  useApp.getState().setShowUnavailableServices(false);
});
it('names station types, states, economies and services in words, never as journal identifiers', () => {
  const c = { ...commander(), companion: {} as Companion };
  const station = {
    StationName: 'Crater Port',
    StationType: 'CraterOutpost',
    StationState: 'UnderRepairs',
    StationAllegiance: 'PilotsFederation',
    StationEconomy: '$economy_HighTech;',
    StationServices: ['refuel', 'socialspace', 'somefutureservice'],
  };
  const identity = {
    StarSystem: c.system!.StarSystem ?? '',
    SystemAddress: c.system!.SystemAddress ?? 0,
  };
  c.companion.StationLocation = { ...station, ...identity, Docked: true, evidence: env };
  c.system = { ...c.system, ...station, Docked: true, station_evidence: env };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DockedLocation c={c} demo={false} externalEnabled={false} />
    </QueryClientProvider>,
  );
  expect(screen.getByText('Surface Outpost')).toBeVisible();
  expect(screen.getByText('Under repairs')).toBeVisible();
  expect(screen.getByText('Pilots Federation')).toBeVisible();
  expect(screen.getByText('Social space')).toBeVisible();
  // A service FrameShift cannot name is still listed, spelled out from the journal's id.
  expect(screen.getByText('Somefutureservice')).toBeVisible();
  expect(screen.queryByText(/CraterOutpost|UnderRepairs|Socialspace|somefutureservice/)).toBeNull();
});
