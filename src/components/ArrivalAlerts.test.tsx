import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ArrivalAlerts, SystemNotifications } from './ArrivalAlerts';
import { commander, withHge, withMining, report, now } from '../test/arrival-fixtures';
import { queuedSpansh } from '../lib/spansh-queue';
import { useApp } from '../lib/store';

vi.mock('../lib/spansh-queue', () => ({ queuedSpansh: vi.fn() }));
const props = { demo: false, watching: true, enabled: true, spanshEnabled: false };
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.mocked(queuedSpansh).mockReset();
  useApp.setState({ systemNotifications: [], arrivalAlerts: true });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const c = commander();
  const tree = (value = c, overrides = {}) => (
    <QueryClientProvider client={client}>
      <input aria-label="Existing focus" />
      <ArrivalAlerts {...props} {...overrides} c={value} />
      <SystemNotifications c={value} demo={!!(overrides as { demo?: boolean }).demo} />
    </QueryClientProvider>
  );
  return { ...render(tree()), tree, c };
}
describe('Tactical Beacon lifetime', () => {
  it('moves the centre popup into system history at three seconds and keeps it through page changes and same-system location refreshes', () => {
    const { rerender, tree, c } = mount();
    const fresh = withHge(c);
    rerender(tree(fresh));
    act(() => vi.advanceTimersByTime(2999));
    expect(screen.getByRole('status')).toBeVisible();
    expect(screen.queryByRole('article')).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('article')).toHaveTextContent('journal-confirmed signal observed');
    expect(screen.getByRole('article')).toHaveTextContent('Signals may expire');
    expect(screen.getByRole('article').querySelector('.arrival-compact-progress')).toBeNull();
    useApp.getState().setPage('Mining');
    useApp.getState().setPage('Dashboard');
    rerender(
      tree({
        ...fresh,
        system: {
          ...fresh.system,
          evidence: { ...fresh.system!.evidence, observed_at: new Date(now + 3000).toISOString() },
        },
      }),
    );
    act(() => vi.advanceTimersByTime(120000));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.queryByRole('status')).toBeNull();
    expect(
      JSON.parse(localStorage.getItem('frameshift-ui-v1')!).state.systemNotifications,
    ).toBeUndefined();
    rerender(tree(commander('Sirius', 'FSDJump')));
    expect(screen.queryByRole('article')).toBeNull();
    expect(useApp.getState().systemNotifications).toEqual([]);
  });
  it('keeps expired signals as historical observations and clears history for profile changes and replay', () => {
    const { rerender, tree, c } = mount();
    const fresh = withHge(c);
    fresh.signals.hge.evidence = {
      ...fresh.signals.hge.evidence,
      expires_at: new Date(now + 5000).toISOString(),
    };
    rerender(tree(fresh));
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.getByRole('article')).toHaveTextContent('observed');
    expect(screen.getByRole('article')).not.toHaveTextContent('active journal-confirmed');
    rerender(tree({ ...fresh, id: 'F2:Live' }));
    expect(screen.queryByRole('article')).toBeNull();
    rerender(tree(commander('Other', 'FSDJump')));
    rerender(tree(withHge(commander('Other', 'FSDJump'))));
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss arrival alert' }));
    expect(screen.getByRole('article')).toBeVisible();
    rerender(tree(withHge(commander('Other', 'FSDJump')), { demo: true }));
    expect(screen.queryByRole('article')).toBeNull();
  });
  it('gives queued banners their own full visible lifetime and navigates to current-system research', () => {
    const { rerender, tree } = mount();
    const jumped = withHge(commander('Sirius', 'FSDJump'));
    jumped.system!.Factions = [{ Allegiance: 'Independent', FactionState: 'Outbreak' }];
    rerender(tree(jumped));
    expect(screen.getAllByRole('status')).toHaveLength(2);
    const ordinary = withMining(jumped);
    delete ordinary.surface_bodies!.body.reserve_level;
    rerender(tree(ordinary));
    expect(screen.queryByText('Mining hotspot detected')).toBeNull();
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.getByRole('status')).toHaveTextContent('Mining hotspot detected');
    expect(screen.getByRole('status')).toHaveClass('arrival-predicted');
    act(() => vi.advanceTimersByTime(2999));
    expect(screen.getByRole('status')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Mining hotspot detected/ }));
    expect(useApp.getState().page).toBe('Mining');
    expect(screen.queryByRole('status')).toBeNull();
    rerender(tree({ ...ordinary }));
    expect(screen.queryByRole('status')).toBeNull();
  });
  it('pauses the visible lifetime while the application is hidden', () => {
    let visibility = 'visible';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(
      () => visibility as DocumentVisibilityState,
    );
    const { rerender, tree, c } = mount();
    rerender(tree(withHge(c)));
    act(() => vi.advanceTimersByTime(1000));
    act(() => {
      visibility = 'hidden';
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.queryByRole('status')).toBeNull();
    act(() => vi.advanceTimersByTime(10000));
    act(() => {
      visibility = 'visible';
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByRole('status')).toBeVisible();
    act(() => vi.advanceTimersByTime(1999));
    expect(screen.getByRole('status')).toBeVisible();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole('status')).toBeNull();
  });
  it('shows at most two banners with priority first, each for three seconds without a scan or provider', () => {
    const { rerender, tree } = mount();
    const jumped = withMining({
      ...commander('Sirius', 'FSDJump'),
      system: {
        ...commander('Sirius', 'FSDJump').system,
        Factions: [{ Name: 'Federal faction', Allegiance: 'Federation', FactionState: 'None' }],
      },
    });
    rerender(tree(jumped));
    expect(screen.getAllByRole('status')).toHaveLength(2);
    expect(screen.getAllByRole('status')[0]).toHaveTextContent(
      'Pristine mining hotspot identified',
    );
    expect(screen.getAllByRole('status')[1]).toHaveTextContent('Proprietary Composites');
    expect(queuedSpansh).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(2999));
    rerender(tree({ ...jumped }));
    expect(screen.getAllByRole('status')).toHaveLength(2);
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole('status')).toBeNull();
  });
  it('removes withdrawn community evidence even when another local ring remains eligible', async () => {
    const remote = report();
    remote.data.results[0].rings[0].name = 'Remote B Ring';
    vi.mocked(queuedSpansh).mockResolvedValue(remote);
    const { rerender, tree } = mount();
    const jumped = commander('Sirius', 'FSDJump');
    rerender(tree(jumped, { spanshEnabled: true }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(screen.getByRole('status')).toHaveTextContent('Community Reported');
    rerender(tree(withMining(jumped), { spanshEnabled: true }));
    expect(screen.getAllByRole('status')).toHaveLength(2);
    rerender(tree(withMining(jumped), { spanshEnabled: false }));
    expect(screen.getByRole('status')).toHaveTextContent('Journal Confirmed');
  });
  it('appears for a live discovery, keeps focus and closes at exactly three seconds despite repeated snapshots', () => {
    const { rerender, tree, c } = mount();
    expect(screen.queryByRole('status')).toBeNull();
    screen.getByRole('textbox').focus();
    const fresh = withHge(c);
    rerender(tree(fresh));
    expect(screen.getByRole('status')).toHaveTextContent('Journal Confirmed');
    expect(screen.getByRole('textbox')).toHaveFocus();
    act(() => vi.advanceTimersByTime(2000));
    rerender(tree({ ...fresh }));
    act(() => vi.advanceTimersByTime(999));
    expect(screen.getByRole('status')).toBeVisible();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole('status')).toBeNull();
    rerender(tree({ ...fresh }));
    expect(screen.queryByRole('status')).toBeNull();
  });
  it('does not reopen after dismissal and removes a notice on a jump or replay', () => {
    const { rerender, tree, c } = mount();
    rerender(tree(withHge(c)));
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss arrival alert' }));
    rerender(tree(withHge(c)));
    expect(screen.queryByRole('status')).toBeNull();
    rerender(tree(commander('Sirius', 'FSDJump')));
    rerender(tree(withHge(commander('Sirius', 'FSDJump'))));
    expect(screen.getByRole('status')).toBeVisible();
    rerender(tree(commander('Other', 'FSDJump')));
    expect(screen.queryByRole('status')).toBeNull();
    rerender(tree(withHge(commander('Other', 'FSDJump'))));
    expect(screen.getByRole('status')).toBeVisible();
    rerender(tree(withHge(commander('Other', 'FSDJump')), { demo: true }));
    expect(screen.queryByRole('status')).toBeNull();
  });
  it('clears immediately when disabled and persists the preference', () => {
    const { rerender, tree, c } = mount();
    rerender(tree(withHge(c)));
    rerender(tree(withHge(c), { enabled: false }));
    expect(screen.queryByRole('status')).toBeNull();
    useApp.getState().setArrivalAlerts(false);
    expect(JSON.parse(localStorage.getItem('frameshift-ui-v1')!).state.arrivalAlerts).toBe(false);
    useApp.getState().setArrivalAlerts(true);
  });
});
