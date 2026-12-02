import { command } from './bridge';
import type { CockpitPreferences, OperationKind } from './operations';

/** Starts, stops or resets a mining or combat session, or saves its settings (`settings`, with `action: 'settings'`). */
export const operationsControl = (
  commanderId: string,
  demo: boolean,
  kind: OperationKind,
  action: 'start' | 'stop' | 'reset' | 'settings',
  settings: CockpitPreferences | null = null,
) => command<void>('operations_control', { commanderId, demo, kind, action, settings });
