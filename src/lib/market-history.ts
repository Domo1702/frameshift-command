import { command, desktop } from './bridge';
import { findCommodity, observationAge, type MarketRow } from './markets';
import { preferences, compare, type Comparison, type Observation } from './market-intelligence';
import { useMarkets } from './market-workspace';
import { useApp } from './store';

type History = { rows: Observation[]; bytes: number };
const pending = new Map<string, Promise<void>>();
const cooldowns = new Map<string, number>();
let batches = 0;
export function historyRequest<T>(scope: string, request: Record<string, unknown>) {
  const settings = preferences(useMarkets.getState().entries[scope]?.value.intelligence);
  const call = () =>
    command<T>('market_history', { scope, request: { ...request, days: settings.days } });
  const result = (pending.get(scope) ?? Promise.resolve()).then(call);
  const done = result.then(
    () => {},
    () => {},
  );
  pending.set(scope, done);
  void done.then(() => {
    if (pending.get(scope) === done) pending.delete(scope);
  });
  return result;
}
export function readHistory(scope: string, commodity: string, from: number, to: number) {
  return historyRequest<History>(scope, {
    action: 'read',
    commodity: findCommodity(commodity)?.name ?? commodity,
    from,
    to,
  });
}
export function cleanRows(rows: MarketRow[], legacy = false) {
  return rows.flatMap((r) => {
    const item = findCommodity(r.commodity);
    if (
      !item ||
      !r.station?.trim() ||
      !r.system?.trim() ||
      observationAge(r.observedAt) == null ||
      observationAge(r.retrievedAt) == null ||
      !['Journal', 'Spansh', 'EDData'].includes(r.source) ||
      (legacy && r.source !== 'Journal')
    )
      return [];
    const {
      marketId,
      station,
      system,
      buy,
      sell,
      supply,
      demand,
      pad,
      planetary,
      stationType,
      observedAt,
      retrievedAt,
      source,
      coordinates,
      permit,
      systemAddress,
    } = r;
    return [
      {
        marketId,
        station,
        system,
        commodity: item.name,
        commodityId: item.id,
        symbol: item.symbol,
        buy,
        sell,
        supply,
        demand,
        pad,
        planetary,
        stationType,
        observedAt,
        retrievedAt,
        source,
        coordinates,
        permit,
        systemAddress,
        environment: legacy ? 'Legacy' : 'Live',
        verified: source === 'Journal',
        flags: [
          !marketId ? 'missing-id' : '',
          !pad ? 'missing-pad' : '',
          supply == null ? 'missing-stock' : '',
          demand == null ? 'missing-demand' : '',
        ].filter(Boolean),
      },
    ];
  });
}
export function historyError(scope: string) {
  useMarkets.setState((s) => ({ historyErrors: { ...s.historyErrors, [scope]: true } }));
}
export function recordHistory(scope: string, rows: MarketRow[]) {
  const entry = useMarkets.getState().entries[scope];
  const settings = preferences(entry?.value.intelligence);
  if (
    !desktop ||
    !entry?.ready ||
    !settings.history ||
    !scope.startsWith('market-workspace:live:') ||
    !rows.length
  )
    return;
  const valid = cleanRows(rows, scope.endsWith(':Legacy'));
  for (let i = 0; i < valid.length; i += 500) {
    if (batches >= 32) {
      historyError(scope);
      return;
    }
    batches++;
    void historyRequest<Comparison[]>(scope, {
      action: 'record',
      rows: valid.slice(i, i + 500),
      verify: settings.verify,
    })
      .then((pairs) => {
        useMarkets.setState((s) => ({ revision: (s.revision ?? 0) + 1 }));
        const state = useMarkets.getState();
        if (
          !settings.notify ||
          !state.entries[scope]?.value.intelligence?.notify ||
          !useApp.getState().arrivalAlerts ||
          state.activeScope !== scope ||
          Date.now() - (cooldowns.get(scope) ?? 0) < settings.cooldown * 60000
        )
          return;
        const hit = pairs.find(
          (pair) =>
            Math.abs(compare(pair, 'sell').percent ?? 0) >= settings.threshold ||
            Math.abs(compare(pair, 'buy').percent ?? 0) >= settings.threshold,
        );
        if (hit) {
          cooldowns.set(scope, Date.now());
          useMarkets.setState({
            notice: {
              key: 'trade:intel.changed',
              values: { station: hit.after.station, commodity: hit.after.commodity },
            },
          });
        }
      })
      .catch(() => historyError(scope))
      .finally(() => {
        batches--;
      });
  }
}
