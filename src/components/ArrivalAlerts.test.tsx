import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ArrivalAlerts } from './ArrivalAlerts';
import { commander, withHge, withMining, report, now } from '../test/arrival-fixtures';
import { queuedSpansh } from '../lib/spansh-queue';
import { useApp } from '../lib/store';

vi.mock('../lib/spansh-queue', () => ({ queuedSpansh: vi.fn() }));
const props = { demo: false, watching: true, enabled: true, spanshEnabled: false };
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.mocked(queuedSpansh).mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const c = commander();
  const tree = (value = c, overrides = {}) => (
    <QueryClientProvider client={client}>
      <input aria-label="Existing focus" />
      <ArrivalAlerts {...props} {...overrides} c={value} />
    </QueryClientProvider>
  );
  return { ...render(tree()), tree, c };
}
describe('Tactical Beacon lifetime', () => {
  it('predicts immediately without a scan or provider and queues a mapped pristine notice for its own three seconds', () => {
    const { rerender, tree } = mount();
    const jumped = withMining({
      ...commander('Sirius', 'FSDJump'),
      system: {
        ...commander('Sirius', 'FSDJump').system,
        Factions: [{ Name: 'Federal faction', Allegiance: 'Federation', FactionState: 'None' }],
      },
    });
    rerender(tree(jumped));
    expect(screen.getByRole('status')).toHaveTextContent('Potential HGE materials');
    expect(screen.getByRole('status')).toHaveTextContent('Proprietary Composites');
    expect(queuedSpansh).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(2999));
    rerender(tree({ ...jumped }));
    expect(screen.getByRole('status')).toHaveTextContent('Potential HGE materials');
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole('status')).toHaveTextContent('Pristine hotspot confirmed');
    act(() => vi.advanceTimersByTime(2999));
    expect(screen.getByRole('status')).toHaveTextContent('Confirmed');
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
    expect(screen.getByRole('status')).toHaveTextContent('Reported hotspot');
    rerender(tree(withMining(jumped), { spanshEnabled: true }));
    expect(screen.getByRole('status')).toBeVisible();
    rerender(tree(withMining(jumped), { spanshEnabled: false }));
    expect(screen.queryByRole('status')).toBeNull();
  });
  it('appears for a live discovery, keeps focus and closes at exactly three seconds despite repeated snapshots', () => {
    const { rerender, tree, c } = mount();
    expect(screen.queryByRole('status')).toBeNull();
    screen.getByRole('textbox').focus();
    const fresh = withHge(c);
    rerender(tree(fresh));
    expect(screen.getByText('Confirmed', { selector: '.arrival-alert-badge' })).toBeVisible();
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
