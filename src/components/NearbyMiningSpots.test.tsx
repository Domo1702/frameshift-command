import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NearbyMiningSpots } from './NearbyMiningSpots';
import { useApp } from '../lib/store';
import type { MiningSpotScan } from '../lib/mining-spots';
const scan: MiningSpotScan = {
  origin: 'Sol',
  radius: 100,
  eligible: true,
  busy: false,
  refresh: vi.fn(),
  rows: [
    {
      material: 'Platinum',
      queried: true,
      loading: false,
      spot: {
        system: 'Nearby System',
        ring: 'Nearby System 1 A Ring',
        count: 2,
        distance: 12.4,
        source: 'Reported',
        reserve: 'Pristine',
      },
    },
  ],
};
const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
beforeEach(() => {
  useApp.setState({ searchRadii: { hge: 100, mining: 100 } });
  vi.mocked(scan.refresh).mockClear();
  writeText.mockClear();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});
afterEach(cleanup);
it('uses readable journal reserve labels and keeps missing reserves unknown', () => {
  const mapped: MiningSpotScan = {
    ...scan,
    rows: [
      {
        ...scan.rows[0],
        spot: { ...scan.rows[0].spot!, reserve: 'PristineResources', source: 'Mapped' },
      },
    ],
  };
  const view = render(<NearbyMiningSpots scan={mapped} demo={false} enabled />);
  expect(screen.getByText('Pristine', { selector: '.mining-reserve' })).toBeVisible();
  expect(screen.getByText('Mapped')).toBeVisible();
  view.rerender(
    <NearbyMiningSpots
      scan={{
        ...mapped,
        rows: [{ ...mapped.rows[0], spot: { ...mapped.rows[0].spot!, reserve: undefined } }],
      }}
      demo={false}
      enabled
    />,
  );
  expect(screen.getByText('Unknown', { selector: '.mining-reserve' })).toBeVisible();
});
it('shows real hotspot details, pristine evidence, distance and a system-only copy button', async () => {
  render(<NearbyMiningSpots scan={scan} demo={false} enabled />);
  expect(screen.getByText('Platinum', { selector: 'strong' })).toBeVisible();
  expect(screen.getByText('Reported')).toBeVisible();
  expect(screen.getByText('12.4 LY')).toBeVisible();
  expect(screen.getByText('Pristine', { selector: '.mining-reserve' })).toBeVisible();
  await act(() => {
    fireEvent.click(screen.getByRole('button', { name: 'Copy system Nearby System' }));
    return Promise.resolve();
  });
  expect(writeText).toHaveBeenCalledWith('Nearby System');
  expect(screen.getByRole('button', { name: 'Copy system Nearby System' })).toHaveTextContent(
    'Copied',
  );
  expect(screen.getByRole('group', { name: 'Mining search controls' })).not.toHaveTextContent(
    'Sol',
  );
});
it('shares the Mining range, retains HGE range, and supports refresh with busy guards', () => {
  const view = render(<NearbyMiningSpots scan={scan} demo={false} enabled />);
  fireEvent.change(screen.getByRole('combobox', { name: 'Dashboard mining search radius' }), {
    target: { value: '5000' },
  });
  expect(useApp.getState().searchRadii).toEqual({ hge: 100, mining: 5000 });
  fireEvent.click(screen.getByRole('button', { name: 'Refresh mining hotspots' }));
  expect(scan.refresh).toHaveBeenCalledOnce();
  view.rerender(<NearbyMiningSpots scan={{ ...scan, busy: true }} demo={false} enabled />);
  expect(screen.getByRole('button', { name: 'Refresh mining hotspots' })).toBeDisabled();
});
it('shows explicit empty, failure and consent states without claiming predicted mining', () => {
  const view = render(
    <NearbyMiningSpots
      scan={{
        ...scan,
        rows: [
          {
            material: 'Platinum',
            queried: true,
            loading: false,
            result: {
              provider: 'Spansh',
              classification: 'COMMUNITY_REPORTED',
              source_id: 'test',
              retrieved_at: '',
              expires_at: '',
              data: { count: 0 },
            },
          },
        ],
      }}
      demo={false}
      enabled
    />,
  );
  expect(screen.getByText('No indexed hotspot within 100 LY')).toBeVisible();
  view.rerender(
    <NearbyMiningSpots
      scan={{
        ...scan,
        rows: [{ material: 'Platinum', queried: false, loading: false, error: 'Offline' }],
      }}
      demo={false}
      enabled
    />,
  );
  expect(screen.getByText('Search unavailable')).toHaveAttribute('title', 'Offline');
  view.rerender(<NearbyMiningSpots demo={false} enabled={false} />);
  expect(
    within(screen.getByRole('region', { name: 'Nearby Mining Hotspots' })).getAllByText(
      'Enable Spansh searches',
    ),
  ).toHaveLength(30);
  expect(screen.queryByText('Predicted')).toBeNull();
});
