import { useSyncExternalStore } from 'react';
import { command } from './bridge';
import { serialQueue } from './serial-queue';
import type { NavigationAction } from './generated/NavigationAction';
export type { NavigationAction };

export type NavigationActionArgs = {
  commanderId: string;
  demo: boolean;
  /** What to change, typed by the backend (`navigation::NavigationAction`). */
  request: NavigationAction;
};

const actions = serialQueue();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());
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
  const run = actions.run('route', () => command<void>('navigation_action', args));
  changed();
  return run.finally(changed);
}

/** Whether a route action, from any caller, is queued or running. */
export const navigationActionPending = () => actions.pending() > 0;

/** The Navigation screen disables its actions while this is true, including while Elite Intel tracks a route. */
export function useNavigationActionPending(): boolean {
  return useSyncExternalStore(subscribe, navigationActionPending);
}
