import { compare, difference, equivalents, exposure, timestamp } from './market-intelligence';
import { saleEstimate, type MarketAlert, type MarketRow } from './markets';

export const conditions = [
  'cargo',
  'coverage',
  'revenue',
  'cost',
  'margin',
  'change',
  'discrepancy',
] as const;
export type Conditions = Partial<Record<(typeof conditions)[number], number>> & {
  full?: boolean;
  returned?: boolean;
};
export function meetsConditions(alert: MarketAlert, row: MarketRow, evidence: MarketRow[]) {
  const rules = alert.conditions;
  if (!rules) return true;
  const side = alert.query.side;
  const previous = alert.prices?.[row.id];
  if (rules.returned && previous !== 0) return false;
  if (rules.change && Math.abs(difference(previous ?? null, row[side]).percent ?? 0) < rules.change)
    return false;
  if (
    rules.discrepancy &&
    !equivalents(evidence, row).some(
      (before) =>
        Math.abs(compare({ before, after: row }, side).percent ?? 0) >=
        (rules.discrepancy ?? Infinity),
    )
  )
    return false;
  const quantity = rules.cargo || alert.volume;
  if (side === 'buy') return !rules.full || (row.supply ?? 0) >= quantity;
  const sale = saleEstimate(row.sell ?? 0, quantity, row.demand ?? 0);
  if (!sale || (rules.full && sale.partial)) return false;
  if (rules.coverage && (exposure(quantity, row.demand).coverage ?? 0) < rules.coverage)
    return false;
  if (rules.revenue && sale.revenue < rules.revenue) return false;
  return (
    !rules.margin || (rules.cost != null && sale.revenue - sale.tonnes * rules.cost >= rules.margin)
  );
}
export function alertPrices(alert: MarketAlert, rows: MarketRow[]) {
  const side = alert.query.side;
  const result = { ...alert.prices };
  for (const row of rows) {
    const age = Date.now() - timestamp(row);
    if (!Number.isFinite(age) || age < 0 || age > alert.query.max_age * 3600000) continue;
    const amount = side === 'sell' ? row.demand : row.supply;
    if (row[side] != null && amount != null) result[row.id] = amount === 0 ? 0 : row[side];
  }
  return Object.fromEntries(Object.entries(result).slice(-1000));
}
export function dueNotice(
  last: number | undefined,
  cooldown: number,
  signature: string,
  old?: string,
  now = Date.now(),
) {
  return !!signature && signature !== old && (last == null || now - last >= cooldown * 60000);
}
