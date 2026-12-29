import { tradeRoutes } from './markets';
self.onmessage = (event: MessageEvent<Parameters<typeof tradeRoutes>>) =>
  self.postMessage(tradeRoutes(...event.data));
