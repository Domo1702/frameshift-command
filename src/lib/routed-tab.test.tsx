import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { useState } from 'react';
import { requestTab, tabId, tabRequestLifetimeMs, useRoutedTab, useRoutedTabs } from './routed-tab';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  useRoutedTabs.setState({ request: null, visible: {} });
});

function Tabbed({ ready = true }: { ready?: boolean }) {
  const [tab, setTab] = useState('Buy');
  useRoutedTab(
    'Commodities',
    tabId(tab),
    (id) => setTab(id === 'my-cargo' ? 'My Cargo' : 'Sell'),
    ready,
  );
  return <p>{tab}</p>;
}

it('derives tab ids from on-screen names', () => {
  expect(tabId('My Cargo')).toBe('my-cargo');
  expect(tabId('System & Bodies')).toBe('system-bodies');
  expect(tabId('Trade planner')).toBe('trade-planner');
});

it('reports the visible tab, and forgets it when the page unmounts', () => {
  const { unmount } = render(<Tabbed />);
  expect(useRoutedTabs.getState().visible.Commodities).toBe('buy');
  unmount();
  expect(useRoutedTabs.getState().visible.Commodities).toBeUndefined();
});

it('applies a request made before the page mounts, once, and reports the new tab', () => {
  requestTab('Commodities', 'my-cargo');
  const { getByText } = render(<Tabbed />);
  expect(getByText('My Cargo')).toBeTruthy();
  expect(useRoutedTabs.getState().visible.Commodities).toBe('my-cargo');
  expect(useRoutedTabs.getState().request).toBeNull();
});

it('applies a request while the page is open', () => {
  const { getByText } = render(<Tabbed />);
  act(() => requestTab('Commodities', 'sell'));
  expect(getByText('Sell')).toBeTruthy();
});

it('leaves a request for another page alone', () => {
  render(<Tabbed />);
  act(() => requestTab('Materials', 'raw'));
  expect(useRoutedTabs.getState().request?.page).toBe('Materials');
});

it('waits until the page is ready, so its saved state cannot overwrite the request', () => {
  requestTab('Commodities', 'my-cargo');
  const { getByText, rerender } = render(<Tabbed ready={false} />);
  expect(getByText('Buy')).toBeTruthy();
  rerender(<Tabbed ready />);
  expect(getByText('My Cargo')).toBeTruthy();
});

it('drops a request nobody is waiting for any more', () => {
  vi.useFakeTimers();
  requestTab('Commodities', 'my-cargo');
  vi.advanceTimersByTime(tabRequestLifetimeMs + 1);
  const { getByText } = render(<Tabbed />);
  expect(getByText('Buy')).toBeTruthy();
  expect(useRoutedTabs.getState().request).toBeNull();
});
