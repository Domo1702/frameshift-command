import { useEffect, useState } from 'react';
import { tradeRoutes, type TradeRoute } from './markets';

export function useMarketRoutes(...args: Parameters<typeof tradeRoutes>) {
  const [finished, setFinished] = useState<{ key: string; rows: TradeRoute[] }>();
  const large = args[0].length * args[1].length > 4096;
  const key = large ? JSON.stringify(args) : '';
  useEffect(() => {
    if (!key) return;
    const worker = new Worker(new URL('./market-route.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event: MessageEvent<TradeRoute[]>) =>
      setFinished({ key, rows: event.data });
    worker.postMessage(JSON.parse(key));
    return () => worker.terminate();
  }, [key]);
  return large ? (finished?.key === key ? finished.rows : []) : tradeRoutes(...args);
}
