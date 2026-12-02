import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ArrivalAlerts } from './ArrivalAlerts';
import { commander, withHge, withMining, now } from '../test/arrival-fixtures';
import { emitNotification } from '../lib/notifications';
vi.mock('../lib/spansh-queue', () => ({ queuedSpansh: vi.fn() }));
vi.mock('../lib/notifications', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  emitNotification: vi.fn(),
}));
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.mocked(emitNotification).mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
function mount() {
  const client = new QueryClient();
  const tree = (c = commander(), demo = false) => (
    <QueryClientProvider client={client}>
      <ArrivalAlerts c={c} demo={demo} watching spanshEnabled={false} />
    </QueryClientProvider>
  );
  return { ...render(tree()), tree };
}
describe('Arrival producers use unified manager', () => {
  it('baselines quietly then emits a confirmed HGE once with no module popup', () => {
    const { rerender, tree, container } = mount();
    expect(emitNotification).not.toHaveBeenCalled();
    rerender(tree(withHge(commander())));
    expect(emitNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        category: 'hge',
        severity: 'high',
        verification: 'journal',
        title: 'High Grade Emissions confirmed',
        destination: expect.objectContaining({ module: 'HGE Finder' }) as unknown,
      }),
    );
    const count = vi.mocked(emitNotification).mock.calls.length;
    rerender(tree(withHge(commander())));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(emitNotification).toHaveBeenCalledTimes(count);
    expect(container).toBeEmptyDOMElement();
  });
  it('distinguishes pristine local mining from ordinary confirmed hotspots', () => {
    const { rerender, tree } = mount();
    const c = withMining(commander('Sirius', 'FSDJump'));
    rerender(tree(c));
    expect(emitNotification).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'mining', severity: 'high', verification: 'journal' }),
    );
  });
  it('does not emit during replay', () => {
    const { rerender, tree } = mount();
    rerender(tree(withHge(commander()), true));
    expect(emitNotification).not.toHaveBeenCalled();
  });
  it('emits one body snapshot for a multi-resource scan and updates it for a later ring', () => {
    const { rerender, tree } = mount();
    const c = withMining(commander('Sirius', 'FSDJump'));
    c.surface_bodies!.body.body = 'Test';
    c.hotspots.painite = { ...c.hotspots.spot, type: 'Painite' };
    rerender(tree(c));
    const calls = () =>
      vi
        .mocked(emitNotification)
        .mock.calls.map(([e]) => e)
        .filter((e) => e.category === 'mining');
    expect(calls()).toHaveLength(1);
    expect(calls()[0].miningFindings).toHaveLength(2);
    const next = structuredClone(c);
    next.surface_bodies!.body.Rings!.push({ Name: 'Test B Ring' });
    next.hotspots.tritium = { ...next.hotspots.spot, body: 'Test B Ring', type: 'Tritium' };
    rerender(tree(next));
    expect(calls()).toHaveLength(2);
    expect(calls()[1].groupKey).toBe(calls()[0].groupKey);
    expect(calls()[1].miningFindings).toHaveLength(3);
  });
});
