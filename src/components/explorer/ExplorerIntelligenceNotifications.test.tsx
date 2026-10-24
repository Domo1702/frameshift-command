import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
vi.mock('../../lib/bridge', () => ({ desktop: false, command: vi.fn(async () => null) }));
import { ExplorerNotifications } from './ExplorerNotifications';
import { useApp } from '../../lib/store';
import { useExplorerWorkspace, newExplorerSession } from '../../lib/explorer-workspace';
import { useExplorerOverlay, defaultOverlaySettings } from '../../lib/explorer-overlay';
import type { Commander, Snapshot } from '../../lib/types';
let revision=0;
function commander(id = '', confirmed = false, cached = false): Commander {
  return {
    id: 'QA:Live',
    mode: 'Live',
    system: { StarSystem: 'Synthetic A', SystemAddress: 1 },
    companion: {},
    surface_bodies: {},
    explorer: {
      current_system: '1',
      revision: ++revision,
      recent: id
        ? [
            {
              id,
              event: 'Scan',
              timestamp: new Date().toISOString(),
              evidence: { classification: cached ? 'CACHED' : 'LIVE_CONFIRMED' },
              exobiology: {
                signature: confirmed ? 'confirmed' : 'predicted',
                confirmed,
                body: 'Synthetic A 1',
                species: 'Stratum Tectonicas',
                value: 19010800,
              },
            },
          ]
        : [],
    },
  } as unknown as Commander;
}
beforeEach(() => {
  vi.useFakeTimers();
  useApp.setState({
    arrivalPopupActive: false,
    snapshot: { state: { active: 'QA:Live' }, connection: { status: 'Watching' } } as Snapshot,
  });
  useExplorerWorkspace.setState({
    entries: {
      'live:QA:Live': {
        ...newExplorerSession(),
        notifications: {
          route: false,
          destination: false,
          biology: false,
          analysis: false,
          sampling: false,
          codex: false,
          value: false,
        },
      },
    },
  });
  useExplorerOverlay.setState({
    loaded: true,
    config: {
      settings: { ...defaultOverlaySettings, mode: 'app' },
      supported: false,
      durationSeconds: 3,
      gameDetected: false,
      displays: [],
    },
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it('queues yellow then red opportunities for three seconds each and suppresses repeat signatures', () => {
  const view = render(<ExplorerNotifications c={commander()} demo={false} watching />);
  view.rerender(<ExplorerNotifications c={commander('1')} demo={false} watching />);
  expect(screen.getByLabelText('Explorer notifications')).toHaveTextContent('Valuable candidate');
  expect(screen.getByText('Est. base: 19,010,800 Cr')).toBeVisible();
  expect(view.container.querySelector('.exobiology-potential')).not.toBeNull();
  act(() => vi.advanceTimersByTime(1000));
  view.rerender(<ExplorerNotifications c={commander('2', true)} demo={false} watching />);
  act(() => vi.advanceTimersByTime(2001));
  expect(screen.getByLabelText('Explorer notifications')).toHaveTextContent(
    'High-value species confirmed',
  );
  expect(view.container.querySelector('.exobiology-high')).not.toBeNull();
  act(() => vi.advanceTimersByTime(3001));
  expect(screen.queryByLabelText('Explorer notifications')).toBeNull();
  view.rerender(<ExplorerNotifications c={commander('3', true)} demo={false} watching />);
  expect(screen.queryByLabelText('Explorer notifications')).toBeNull();
});
it('waits for an existing system alert without consuming its own display time', () => {
  const view = render(<ExplorerNotifications c={commander()} demo={false} watching />);
  act(() => useApp.setState({ arrivalPopupActive: true }));
  view.rerender(<ExplorerNotifications c={commander('1')} demo={false} watching />);
  act(() => vi.advanceTimersByTime(5000));
  expect(screen.queryByLabelText('Explorer notifications')).toBeNull();
  act(() => useApp.setState({ arrivalPopupActive: false }));
  expect(screen.getByLabelText('Explorer notifications')).toHaveTextContent('Valuable candidate');
  act(() => vi.advanceTimersByTime(2999));
  expect(screen.getByLabelText('Explorer notifications')).toBeVisible();
  act(() => vi.advanceTimersByTime(2));
  expect(screen.queryByLabelText('Explorer notifications')).toBeNull();
});
it('rejects history, replay and offline delivery and does not replay old alerts on reconnect', () => {
  const view = render(<ExplorerNotifications c={commander()} demo={false} watching />);
  view.rerender(
    <ExplorerNotifications c={commander('history', false, true)} demo={false} watching />,
  );
  expect(screen.queryByLabelText('Explorer notifications')).toBeNull();
  view.rerender(<ExplorerNotifications c={commander('1')} demo watching />);
  expect(screen.queryByLabelText('Explorer notifications')).toBeNull();
  view.rerender(<ExplorerNotifications c={commander('2')} demo={false} watching />);
  view.rerender(<ExplorerNotifications c={commander('3')} demo={false} watching />);
  expect(screen.getByLabelText('Explorer notifications')).toBeVisible();
  view.rerender(<ExplorerNotifications c={commander('3')} demo={false} watching={false} />);
  view.rerender(<ExplorerNotifications c={commander('3')} demo={false} watching />);
  expect(screen.queryByLabelText('Explorer notifications')).toBeNull();
});
