import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
vi.mock('../../lib/bridge', () => ({ desktop: false, command: vi.fn(async () => null) }));
import { ExplorerNotifications } from './ExplorerNotifications';
import { useApp } from '../../lib/store';
import { useExplorerWorkspace, newExplorerSession } from '../../lib/explorer-workspace';
import { emitNotification } from '../../lib/notifications';
vi.mock('../../lib/notifications', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  emitNotification: vi.fn(),
}));
import type { Commander, Snapshot } from '../../lib/types';
let revision = 0;
it('FSS and DSS attach compact species data and emit one card per scan refinement', () => {
  useExplorerWorkspace.getState().entries['live:QA:Live'].notifications.biology = true;
  const view = render(<ExplorerNotifications c={commander()} demo={false} watching />);
  for (const event of ['FSSBodySignals', 'SAASignalsFound', 'SAAScanComplete']) {
    const c = commander(event);
    Object.assign(c.explorer!.recent![0], {
      event,
      system: 'Synthetic A',
      body: 'Synthetic A AB 1 e',
      biological_confirmed: true,
    });
    c.explorer!.recent![0].exobiology.body = 'Synthetic A AB 1 e';
    view.rerender(<ExplorerNotifications c={c} demo={false} watching />);
  }
  expect(emitNotification).toHaveBeenCalledTimes(2);
  expect(emitNotification).toHaveBeenLastCalledWith(
    expect.objectContaining({
      scanSpecies: { body: 'AB 1 e', species: ['Stratum Tectonicas'] },
    }),
  );
});
it('ScanOrganic emits one collection event instead of a preceding duplicate opportunity', () => {
  const c = commander();
  useExplorerWorkspace.getState().entries['live:QA:Live'].notifications.sampling = true;
  const view = render(<ExplorerNotifications c={c} demo={false} watching />);
  const next = commander('sample');
  Object.assign(next.explorer!.recent![0], {
    event: 'ScanOrganic',
    scan_type: 'Log',
    species: 'Stratum Tectonicas',
    species_id: '$Codex_Ent_Stratum_07_Name;',
    collection: { progress: 1, complete: false },
  });
  view.rerender(<ExplorerNotifications c={next} demo={false} watching />);
  expect(emitNotification).toHaveBeenCalledTimes(1);
  expect(emitNotification).toHaveBeenCalledWith(
    expect.objectContaining({
      title: 'First genetic sample recorded',
      sampleCollection: {
        name: 'Stratum Tectonicas',
        progress: 1,
        complete: false,
        separationMetres: 500,
      },
      estimatedValue: { credits: 19010800, basis: 'organic' },
    }),
  );
});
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
  vi.mocked(emitNotification).mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it('sends predicted and confirmed valuable candidates to the unified manager with conservative values', () => {
  const view = render(<ExplorerNotifications c={commander()} demo={false} watching />);
  view.rerender(<ExplorerNotifications c={commander('1')} demo={false} watching />);
  expect(emitNotification).toHaveBeenLastCalledWith(
    expect.objectContaining({
      category: 'exobiology',
      severity: 'potential',
      verification: 'predicted',
      estimatedValue: { credits: 19010800, basis: 'organic' },
    }),
  );
  view.rerender(<ExplorerNotifications c={commander('2', true)} demo={false} watching />);
  expect(emitNotification).toHaveBeenLastCalledWith(
    expect.objectContaining({ category: 'exobiology', severity: 'high', verification: 'journal' }),
  );
  const count = vi.mocked(emitNotification).mock.calls.length;
  view.rerender(<ExplorerNotifications c={commander('3', true)} demo={false} watching />);
  expect(emitNotification).toHaveBeenCalledTimes(count);
  expect(view.container).toBeEmptyDOMElement();
});
it('does not render its own popup or block behind legacy arrival state', () => {
  const view = render(<ExplorerNotifications c={commander()} demo={false} watching />);
  act(() => useApp.setState({ arrivalPopupActive: true }));
  view.rerender(<ExplorerNotifications c={commander('1')} demo={false} watching />);
  expect(emitNotification).toHaveBeenCalledTimes(1);
  expect(view.container).toBeEmptyDOMElement();
});
it('rejects history/replay/disconnect and baselines reconnect quietly', () => {
  const view = render(<ExplorerNotifications c={commander()} demo={false} watching />);
  view.rerender(
    <ExplorerNotifications c={commander('history', false, true)} demo={false} watching />,
  );
  view.rerender(<ExplorerNotifications c={commander('1')} demo watching />);
  view.rerender(<ExplorerNotifications c={commander('2')} demo={false} watching />);
  expect(emitNotification).not.toHaveBeenCalled();
  view.rerender(<ExplorerNotifications c={commander('3')} demo={false} watching />);
  expect(emitNotification).toHaveBeenCalledTimes(1);
  view.rerender(<ExplorerNotifications c={commander('3')} demo={false} watching={false} />);
  view.rerender(<ExplorerNotifications c={commander('3')} demo={false} watching />);
  expect(emitNotification).toHaveBeenCalledTimes(1);
});

it('ignores route and arrival status even with legacy preferences enabled while retaining findings', () => {
  const entry = useExplorerWorkspace.getState().entries['live:QA:Live'];
  entry.notifications.route = true;
  entry.notifications.destination = true;
  const view = render(<ExplorerNotifications c={commander()} demo={false} watching />);
  for (const event of ['NavRoute', 'Route', 'FSDJump', 'CarrierJump', 'Location']) {
    const c = commander(event);
    delete c.explorer!.recent![0].exobiology;
    c.explorer!.recent![0].event = event;
    c.explorer!.route = { Route: [{ current: true }] };
    view.rerender(<ExplorerNotifications c={c} demo={false} watching />);
  }
  expect(emitNotification).not.toHaveBeenCalled();
  view.rerender(<ExplorerNotifications c={commander('world-candidate')} demo={false} watching />);
  expect(emitNotification).toHaveBeenCalledWith(
    expect.objectContaining({
      category: 'exobiology',
      verification: 'predicted',
      title: 'EXOBIOLOGY · Valuable candidate',
    }),
  );
});
