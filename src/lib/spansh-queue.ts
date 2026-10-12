import { command } from './bridge';
import type { JournalRecord, ProviderResult } from './types';
import { errorText } from './utils';

let tail: Promise<unknown> = Promise.resolve();
let lastStart = 0;
function wait(ms: number, signal: AbortSignal) {
  if (ms <= 0) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
  });
}
// One paced queue for automatic candidate requests; aborted jump contexts skip work.
export function queuedSpansh(search: JournalRecord, signal: AbortSignal) {
  const task = tail
    .catch(() => {})
    .then(async () => {
      signal.throwIfAborted();
      await wait(Math.max(0, 1600 - (Date.now() - lastStart)), signal);
      signal.throwIfAborted();
      lastStart = Date.now();
      try {
        return await command<ProviderResult>('query_spansh', { search, refresh: true });
      } catch (e) {
        if (!/throttled/i.test(errorText(e))) throw e;
        await wait(1600, signal);
        signal.throwIfAborted();
        lastStart = Date.now();
        return command<ProviderResult>('query_spansh', { search, refresh: true });
      }
    });
  tail = task;
  return task;
}
