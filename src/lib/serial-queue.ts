/**
 * A queue that runs async tasks one at a time, in the order they were submitted, separately per key. Each task sees
 * what the previous one left; a failed task rejects only its own promise and the next one still runs.
 * Create one per owner (a store or feature), not one per call.
 */
export function serialQueue() {
  const tails = new Map<string, Promise<unknown>>();
  let running = 0;
  return {
    run<T>(key: string, task: () => Promise<T>): Promise<T> {
      running++;
      // WHY: an earlier failure was already reported to its own caller; it must not block later tasks.
      const result = (tails.get(key) ?? Promise.resolve()).catch(() => undefined).then(task);
      const settle = () => {
        running--;
        if (tails.get(key) === tail) tails.delete(key);
      };
      const tail: Promise<unknown> = result.then(settle, settle);
      tails.set(key, tail);
      return result;
    },
    /** Tasks queued or running, across all keys. */
    pending: () => running,
  };
}
