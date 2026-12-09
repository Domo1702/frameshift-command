import { render, act } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import { NavigationRuntime } from './NavigationRuntime';
import { emptyNavigation } from '../lib/navigation-plan';
import type { Commander } from '../lib/types';
const emit = vi.hoisted(() => vi.fn());
vi.mock('../lib/notifications', () => ({
  emitNotification: emit,
  notificationSystemKey: () => 'Sol',
}));
vi.mock('../lib/bridge', () => ({ command: vi.fn(), desktop: false }));
it('baseline, replay and profile switches are silent; fresh notices are opt-in and deduplicated', async () => {
  const c: Commander = {
    id: 'A',
    name: 'Synthetic',
    mode: 'Live',
    materials: {},
    ships: {},
    stored_modules: [],
    engineers: {},
    missions: {},
    signals: {},
    hotspots: {},
    cargo: null,
    backpack: null,
    ranks: null,
    reputation: null,
    companion: {},
    warnings: [],
    system: { StarSystem: 'Sol' },
    navigation: emptyNavigation(),
  };
  c.navigation!.settings.notifications.boost = true;
  const notice = (id: string) => ({
    id,
    kind: 'boost',
    timestamp: new Date().toISOString(),
    title: 'Supercharge confirmed',
    description: 'Check escape range',
  });
  c.navigation!.notices = [notice('old')];
  const view = render(<NavigationRuntime c={c} demo={false} watching active />);
  expect(emit).not.toHaveBeenCalled();
  const next = structuredClone(c);
  next.navigation!.notices.unshift(notice('new'));
  await act(() => {
    view.rerender(<NavigationRuntime c={next} demo={false} watching active />);
    return Promise.resolve();
  });
  expect(emit).toHaveBeenCalledTimes(1);
  await act(() => {
    view.rerender(<NavigationRuntime c={structuredClone(next)} demo={false} watching active />);
    return Promise.resolve();
  });
  expect(emit).toHaveBeenCalledTimes(1);
  await act(() => {
    view.rerender(<NavigationRuntime c={{ ...next, id: 'B' }} demo={false} watching active />);
    return Promise.resolve();
  });
  expect(emit).toHaveBeenCalledTimes(1);
  await act(() => {
    view.rerender(<NavigationRuntime c={next} demo watching active />);
    return Promise.resolve();
  });
  expect(emit).toHaveBeenCalledTimes(1);
  view.unmount();
});
