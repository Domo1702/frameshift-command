import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DashboardMissions } from './DashboardMissions';
import { CurrentShipBanner } from './CurrentShipBanner';
import { useApp } from '../lib/store';
import type { Commander } from '../lib/types';

// A fixed clock: these checks compare against freshness windows, so they must not depend on when the run happens.
const fixedNow = Date.parse('2026-12-01T12:00:00Z');
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(fixedNow);
});
afterEach(() => {
  vi.useRealTimers();
});

afterEach(cleanup);
it('shows all active missions, preserves unknown fields and updates redirects and completion', () => {
  const c = {
    missions: Object.fromEntries(
      Array.from({ length: 6 }, (_, i) => [
        i,
        {
          MissionID: i,
          status: i === 5 ? 'Completed' : 'Active',
          LocalisedName: `Delivery ${i}`,
          ...(i === 0
            ? {
                DestinationSystem: 'Sirius',
                DestinationStation: 'Patterson',
                Reward: 1000,
                Expiry: new Date(Date.now() - 1000).toISOString(),
              }
            : {}),
        },
      ]),
    ),
  } as unknown as Commander;
  const view = render(<DashboardMissions c={c} />);
  expect(screen.getAllByRole('listitem')).toHaveLength(5);
  expect(screen.getByText('Sirius · Patterson')).toBeVisible();
  expect(screen.getByText('1,000 Cr')).toBeVisible();
  expect(screen.getByText('Reported deadline elapsed')).toBeVisible();
  expect(screen.getAllByText('Reward unknown')).toHaveLength(4);
  expect(screen.getAllByText('Deadline unknown')).toHaveLength(4);
  view.rerender(
    <DashboardMissions
      c={{
        ...c,
        missions: {
          '0': { ...c.missions['0'], DestinationSystem: 'Achenar', DestinationStation: 'Dawes' },
          '1': { ...c.missions['1'], status: 'Completed' },
        },
      }}
    />,
  );
  expect(screen.getAllByRole('listitem')).toHaveLength(1);
  expect(screen.getByText('Achenar · Dawes')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Open Missions' }));
  expect(useApp.getState().page).toBe('Missions');
});

it('changes the banner with the current ship and recovers from an illustration error on a hull change', () => {
  const c = {
    current_ship: '0',
    ships: {
      '0': { Ship: 'python', ShipName: 'Wayfarer' },
      '1': { Ship: 'anaconda', ShipName: 'Explorer' },
    },
  } as unknown as Commander;
  const view = render(<CurrentShipBanner c={c} />);
  expect(screen.getByText('Python · Wayfarer')).toBeVisible();
  expect(screen.getByAltText('Python cinematic artwork')).toHaveAttribute(
    'src',
    '/ships/artwork/python.webp',
  );
  fireEvent.error(screen.getByAltText('Python cinematic artwork'));
  expect(screen.getByAltText('Python ship artwork')).toHaveAttribute(
    'src',
    '/ships/photos/python.webp',
  );
  fireEvent.error(screen.getByAltText('Python ship artwork'));
  expect(screen.getByAltText('Python hull illustration')).toBeVisible();
  fireEvent.error(screen.getByAltText('Python hull illustration'));
  expect(screen.getByText('Ship artwork unavailable')).toBeVisible();
  view.rerender(<CurrentShipBanner c={{ ...c, current_ship: '1' }} />);
  expect(screen.getByAltText('Anaconda cinematic artwork')).toBeVisible();
  expect(screen.getByText('Anaconda · Explorer')).toBeVisible();
  view.rerender(<CurrentShipBanner c={{ ...c, current_ship: 'missing' }} />);
  expect(screen.getByText('No current ship recorded')).toBeVisible();
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
});
