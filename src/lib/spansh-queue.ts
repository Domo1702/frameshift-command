import { command } from './bridge';
import type { ProviderResult } from './types';
import type { NearbySearch } from './generated/NearbySearch';
import { errorText } from './utils';

/** Why a request was abandoned: the signal's own reason (an AbortError when none was given), as an Error. */
function abortReason(signal: AbortSignal): Error {
  const reason: unknown = signal.reason;
  return reason instanceof Error ? reason : new Error(String(reason));
}
let lastStart = 0;
type Task = {
  search: NearbySearch;
  refresh: boolean;
  signal: AbortSignal;
  resolve: (value: ProviderResult) => void;
  reject: (reason: unknown) => void;
  abort: () => void;
};
const pending: Task[] = [];
let running = false;
function wait(ms: number, signal: AbortSignal) {
  if (ms <= 0) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(abortReason(signal));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
  });
}
// One paced queue. Arrival checks take precedence over a full mining scan;
// obsolete queued work is removed as soon as its jump context is abandoned.
const priority = (search: NearbySearch) =>
  ['intelligence', 'services', 'outfitting'].includes(search.kind)
    ? -1
    : search.kind === 'pristine'
      ? 0
      : search.kind === 'hotspots'
        ? 2
        : 1;
async function drain() {
  if (running) return;
  running = true;
  try {
    while (pending.length) {
      pending.sort((a, b) => priority(a.search) - priority(b.search));
      const task = pending.shift()!;
      task.signal.removeEventListener('abort', task.abort);
      try {
        task.signal.throwIfAborted();
        await wait(Math.max(0, 1600 - (Date.now() - lastStart)), task.signal);
        task.signal.throwIfAborted();
        lastStart = Date.now();
        let result: ProviderResult;
        try {
          result = await command<ProviderResult>('query_spansh', {
            search: task.search,
            refresh: task.refresh,
          });
        } catch (error) {
          if (!/throttled/i.test(errorText(error))) throw error;
          await wait(1600, task.signal);
          task.signal.throwIfAborted();
          lastStart = Date.now();
          result = await command<ProviderResult>('query_spansh', {
            search: task.search,
            refresh: task.refresh,
          });
        }
        task.signal.throwIfAborted();
        task.resolve(result);
      } catch (error) {
        task.reject(error);
      }
    }
  } finally {
    running = false;
  }
}
export function queuedSpansh(
  search: NearbySearch,
  signal: AbortSignal,
  refresh = true,
): Promise<ProviderResult> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(abortReason(signal));
      return;
    }
    const task: Task = {
      search,
      refresh,
      signal,
      resolve,
      reject,
      abort: () => {
        const index = pending.indexOf(task);
        if (index >= 0) pending.splice(index, 1);
        reject(abortReason(signal));
      },
    };
    pending.push(task);
    signal.addEventListener('abort', task.abort, { once: true });
    void drain();
  });
}
