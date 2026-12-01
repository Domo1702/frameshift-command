import type { Commander } from './types';
import type { NotificationInput } from './notification-core';

import type { OperationAlert } from './generated/OperationAlert';
export type { OperationAlert };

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
