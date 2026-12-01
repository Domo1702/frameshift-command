import type { Commander } from './types';
import type { NotificationInput } from './notification-core';

/** An alert the backend decided (`alert_rules.rs`): what fired, how serious, and where it may be delivered. */
export type OperationAlert = {
  id: string;
  timestamp: string;
  system: string;
  kind: string;
  category: 'mining' | 'combat';
  severity: 'info' | 'success' | 'warning' | 'critical';
  title: string;
  detail: string;
  name?: string | null;
  value?: number | null;
  popup: boolean;
  speech: boolean;
};

/** Presents a backend alert as a notification. Decides nothing about whether it fires. */
export function alertNotification(c: Commander, alert: OperationAlert): NotificationInput {
  return {
    id: `operations:${alert.id}`,
    scope: `live:${c.id}`,
    category: alert.category,
    severity: alert.severity === 'warning' || alert.severity === 'critical' ? 'high' : 'info',
    title: alert.title,
    description: alert.detail,
    source: 'Journal',
    sourceId: alert.id,
    verification: 'journal',
    timestamp: alert.timestamp,
    system: alert.system,
    systemKey: String(c.system?.SystemAddress ?? alert.system),
    dedupKey: `operations:${alert.id}`,
    destination: { module: alert.category === 'mining' ? 'Mining' : 'Combat Operations' },
    operation: {
      kind: alert.kind,
      name: alert.name ?? undefined,
      value: alert.value ?? undefined,
      speech: alert.speech,
    },
  };
}
