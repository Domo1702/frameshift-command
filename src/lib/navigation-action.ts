import { useSyncExternalStore } from 'react';
import { command } from './bridge';

export type NavigationActionArgs = {
  commanderId: string;
  demo: boolean;
  action: string;
  value: unknown;
};

let queue: Promise<unknown> = Promise.resolve();
let running = 0;
const listeners = new Set<() => void>();
const changed = (by: number) => {
  running += by;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/**
 * Every route action goes through here, from the Navigation screen or from Elite Intel, one at a time and in the
 * order asked. Each action sees the state the one before it left, so a voice Track cannot interleave with a save
 * the commander started on screen. A refusal rejects only its own action; the next still runs.
 */
export function navigationAction(args: NavigationActionArgs): Promise<void> {
  changed(1);
  const run = queue.then(() => command<void>('navigation_action', args));
  queue = run.catch(() => undefined);
  return run.finally(() => changed(-1));
}

/** Whether a route action, from any caller, is queued or running. */
export const navigationActionPending = () => running > 0;

/** The Navigation screen disables its actions while this is true, including while Elite Intel tracks a route. */
export function useNavigationActionPending(): boolean {
  return useSyncExternalStore(subscribe, navigationActionPending);
}
