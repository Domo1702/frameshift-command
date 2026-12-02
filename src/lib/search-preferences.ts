import { isOneOf } from './closed-sets';
export const searchRadii = [100, 250, 500, 1000, 5000] as const;
export type SearchRadius = (typeof searchRadii)[number];
export const normalizeSearchRadius = (value: unknown): SearchRadius =>
  isOneOf(searchRadii, value) ? value : 100;

// Soft preference: recent nearby reports beat similarly close stale/undated reports.
// Older records remain usable. This score is not a spawn probability.
export function reportAgePenalty(date: unknown, now = Date.now()) {
  const stamp = typeof date === 'string' ? Date.parse(date) : NaN;
  if (!Number.isFinite(stamp) || stamp > now + 300000) return 50;
  return Math.min(30, Math.max(0, Math.floor((now - stamp) / 86400000)));
}
export function compareNearbyReports(
  a: { distance: number },
  b: { distance: number },
  dateA: unknown,
  dateB: unknown,
  now = Date.now(),
) {
  return (
    a.distance + reportAgePenalty(dateA, now) - (b.distance + reportAgePenalty(dateB, now)) ||
    a.distance - b.distance
  );
}
export function reportRecency(date: unknown, now = Date.now()) {
  const penalty = reportAgePenalty(date, now);
  return penalty === 50 ? 'Age unknown' : penalty <= 7 ? 'Recent record' : 'Older record';
}
