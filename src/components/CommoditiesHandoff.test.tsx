import { afterEach, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Commodities } from './Commodities';
import { MarketUtilities } from './MarketUtilities';
import { useMarkets } from '../lib/market-workspace';
import { marketScope } from '../lib/markets';
import type { Commander } from '../lib/types';
import { commander, evidence } from '../test/arrival-fixtures';

afterEach(() => {
  cleanup();
  useMarkets.setState({ entries: {}, request: undefined });
});
const c: Commander = {
  ...commander('Sol'),
  companion: {},
  known_systems: { Achenar: { name: 'Achenar', coords: [67.5, -119.47, 24.84], evidence } },
};
const scope = marketScope(c, false);
const empty = { alerts: [], routes: [] };
function searchAchenarThenOpenCommodities() {
  const utilities = render(<MarketUtilities page="Galaxy Map" c={c} />);
  fireEvent.click(screen.getByRole('button', { name: 'Search markets here' }));
  utilities.unmount();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Commodities c={c} demo={false} spanshEnabled={false} aiReady={false} model="gpt-6-luna" />
    </QueryClientProvider>,
  );
}
// FS-WIN-FINAL-01: the current-system sync on mount must not overwrite a system requested from another screen.
it('keeps the system chosen with "Search markets here" when Commodities mounts with a loaded workspace', () => {
  useMarkets.setState({ entries: { [scope]: { ready: true, value: empty } } });
  searchAchenarThenOpenCommodities();
  expect(screen.getByLabelText('Reference System', { exact: true })).toHaveValue('Achenar');
  expect(useMarkets.getState().request).toBeUndefined();
});
it('keeps the requested system when the workspace finishes loading after Commodities mounts', () => {
  useMarkets.setState({ entries: { [scope]: { ready: false, value: empty } } });
  searchAchenarThenOpenCommodities();
  act(() => useMarkets.setState({ entries: { [scope]: { ready: true, value: empty } } }));
  expect(screen.getByLabelText('Reference System', { exact: true })).toHaveValue('Achenar');
  expect(useMarkets.getState().request).toBeUndefined();
});
