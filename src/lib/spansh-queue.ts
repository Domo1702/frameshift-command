import { command } from './bridge';
import type { JournalRecord, ProviderResult } from './types';
import { errorText } from './utils';

let lastStart = 0;
type Task = {
  search: JournalRecord;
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
// One paced queue. Arrival checks take precedence over a full mining scan;
// obsolete queued work is removed as soon as its jump context is abandoned.
const priority = (search: JournalRecord) =>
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
  search: JournalRecord,
  signal: AbortSignal,
  refresh = true,
): Promise<ProviderResult> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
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
        reject(signal.reason);
      },
    };
    pending.push(task);
    signal.addEventListener('abort', task.abort, { once: true });
    void drain();
  });
}
