import type { Commander } from './types';
import type { NotificationInput } from './notification-core';
import type { NotificationCopy } from './notification-copy';

import type { OperationAlert } from './generated/OperationAlert';
export type { OperationAlert };

const titles: Record<string, NotificationCopy['title']> = {
  hull: 'hull.title',
  'shield-up': 'operations.shieldUp',
  'shield-down': 'operations.shieldDown',
  attack: 'operations.attack',
  interdicted: 'operations.interdicted',
  'interdiction-escape': 'operations.escaped',
  'fighter-destroyed': 'operations.fighterDestroyed',
  bounty: 'operations.bounty',
  bond: 'operations.bond',
  core: 'operations.core',
  cargo: 'operations.cargoFilling',
  'cargo-full': 'operations.cargoFull',
};
const details: Record<string, NonNullable<NotificationCopy['detail']>['key']> = {
  'Ship shields lost': 'operations.shieldsLost',
  'Check your ship': 'operations.checkShip',
  'Attack reported against fighter': 'operations.attackFighter',
  'Attack reported against mothership': 'operations.attackMothership',
  'Attack reported against your vehicle': 'operations.attackVehicle',
  'Incoming attack reported': 'operations.incomingAttack',
  'Submission reported': 'operations.submission',
  'Forced drop reported': 'operations.forcedDrop',
  'Interdiction outcome reported': 'operations.interdictionOutcome',
  'Escape reported': 'operations.escapeReported',
  'Fighter loss reported': 'operations.fighterLoss',
};

function operationCopy(alert: OperationAlert): NotificationCopy {
  let title = Object.hasOwn(titles, alert.kind) ? titles[alert.kind] : undefined;
  if (alert.kind === 'heat' || alert.kind === 'heat-mining')
    title = alert.title === 'Heat damage' ? 'operations.heatDamage' : 'operations.overheating';
  if (alert.kind === 'composition')
    title =
      alert.severity === 'success'
        ? 'operations.compositionExcellent'
        : 'operations.compositionRecommended';
  const key = Object.hasOwn(details, alert.detail) ? details[alert.detail] : undefined;
  const result: NotificationCopy = title ? { title } : {};
  if (key) result.detail = { key };
  if ((alert.kind === 'bounty' || alert.kind === 'bond') && alert.value != null)
    result.detail = { key: 'operations.reward', values: { credits: alert.value } };
  return result;
}

/** Presents a backend alert as a notification. Decides nothing about whether it fires. */
export function alertNotification(c: Commander, alert: OperationAlert): NotificationInput {
  return {
    id: `operations:${alert.id}`,
    scope: `live:${c.id}`,
    category: alert.category,
    severity: alert.severity === 'warning' || alert.severity === 'critical' ? 'high' : 'info',
    title: alert.title,
    description: alert.detail,
    localizedCopy: operationCopy(alert),
    ...(alert.localizedDetail && { localizedDetail: alert.localizedDetail }),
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
