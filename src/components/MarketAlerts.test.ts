import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { checkMarketAlert } from './MarketAlerts';
import { searchMarkets, type MarketAlert, type MarketRow } from '../lib/markets';
import { useMarkets } from '../lib/market-workspace';
import { useApp } from '../lib/store';
import type { Commander, Snapshot } from '../lib/types';

// WHY: the market search goes to the backend and the destination to the Elite Intel socket; here both are
// stand-ins, so a test sees what would be sent.
const { alertDestination } = vi.hoisted(() => ({ alertDestination: vi.fn() }));
vi.mock('./EliteIntelIntegration', () => ({ eliteIntel: { alertDestination } }));
vi.mock('../lib/markets', async (original) => ({
  ...(await original<typeof import('../lib/markets')>()),
  searchMarkets: vi.fn(),
}));
vi.mock('../lib/bridge', () => ({ command: vi.fn(() => Promise.resolve()), desktop: false }));

const scope = 'market-workspace:live:F1234567:Jameson';
const alert: MarketAlert = {
  id: 'a1',
  name: 'Gold',
  query: {
    system: 'Sol',
    commodity: 'Gold',
    side: 'sell',
    radius: 100,
    large_pad: false,
    planetary: true,
    max_age: 24,
    min_volume: 1,
    page: 0,
    provider: 'auto',
  },
  price: 40000,
  volume: 10,
  enabled: true,
  interval: 15,
};
const row = (id: string, system: string, systemAddress: string): MarketRow => ({
  id,
  station: 'Hub',
  system,
  commodity: 'Gold',
  buy: null,
  sell: 45000,
  supply: null,
  demand: 500,
  distance: 20,
  pad: 'L',
  observedAt: new Date().toISOString(),
  retrievedAt: new Date().toISOString(),
  source: 'Spansh',
  systemAddress,
});
const commander = {
  id: 'F1234567:Jameson',
  system: { StarSystem: 'Sol', SystemAddress: 10477373803 },
  // WHY: the destination reads only the commander's id and system.
} as unknown as Commander;

function found(...rows: MarketRow[]) {
  vi.mocked(searchMarkets).mockResolvedValue({
    provider: 'Spansh',
    retrieved_at: '',
    expires_at: '',
    classification: 'PUBLIC',
    source_id: 'test',
    data: { results: rows, page: 0, hasMore: false },
    // WHY: the alert check reads only the report's rows.
  } as unknown as Awaited<ReturnType<typeof searchMarkets>>);
}
function saved(change: Partial<MarketAlert> = {}) {
  useMarkets.setState({
    entries: { [scope]: { ready: true, value: { alerts: [{ ...alert, ...change }], routes: [] } } },
    activeScope: scope,
    notice: undefined,
  });
}
const check = (notify = true) => checkMarketAlert(scope, alert, false, notify);

beforeEach(() => {
  useApp.setState({
    arrivalAlerts: true,
    snapshot: {
      demo: false,
      state: { active: commander.id, commanders: { [commander.id]: commander } },
      // WHY: only the active commander and the replay flag are read.
    } as unknown as Snapshot,
  });
  found(row('m1', 'Diaguandri', '670417429889'));
  saved();
});
afterEach(() => {
  alertDestination.mockClear();
  useApp.setState({ snapshot: null });
});

it('tells Elite Intel where a new match in another system is, when the pop-up shows it', async () => {
  await check();
  expect(useMarkets.getState().notice?.values).toMatchObject({ system: 'Diaguandri' });
  expect(alertDestination).toHaveBeenCalledExactlyOnceWith({
    fid: 'F1234567',
    system: 'Diaguandri',
    address: '670417429889',
  });
});

it('sends nothing for a match already reported', async () => {
  await check();
  await check();
  expect(alertDestination).toHaveBeenCalledOnce();
});

it('sends nothing when no pop-up is shown: a manual check, a disabled alert or Market Alerts off', async () => {
  await check(false);
  saved({ enabled: false });
  await check();
  saved();
  useApp.setState({ arrivalAlerts: false });
  await check();
  expect(useMarkets.getState().notice).toBeUndefined();
  expect(alertDestination).not.toHaveBeenCalled();
});

it('shows a match in the commander’s own system without sending it', async () => {
  found(row('m2', 'Sol', '10477373803'));
  await check();
  expect(useMarkets.getState().notice?.values).toMatchObject({ system: 'Sol' });
  expect(alertDestination).not.toHaveBeenCalled();
});
