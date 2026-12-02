import { isOneOf } from './closed-sets';
import { record } from './source-row';
export const combatPanelIds = [
  'target',
  'ship',
  'session',
  'activity',
  'history',
  'loadout',
] as const;
export type CombatPanelId = (typeof combatPanelIds)[number];
export function combatOrder(value: unknown): CombatPanelId[] {
  const raw = record(value)?.order;
  const saved = Array.isArray(raw) ? raw.filter((v) => isOneOf(combatPanelIds, v)) : [];
  return [...new Set([...saved, ...combatPanelIds])];
}
export function moveCombatPanel(order: CombatPanelId[], from: CombatPanelId, to: CombatPanelId) {
  if (from === to || !order.includes(from) || !order.includes(to)) return order;
  const next = order.filter((id) => id !== from);
  next.splice(order.indexOf(to), 0, from);
  return next;
}
