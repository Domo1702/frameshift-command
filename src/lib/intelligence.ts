import { catalog, type Material } from './catalog';
import type { SpanshRow } from './spansh';
import mining from '../../data/mining.json';
import { LocalizedError } from './localized-text';

export { default as hgeRules } from '../../data/hge-rules.json';
export const hgeRuleSource = 'https://newp.io/engineeringguide';
export const hgeRuleVersion = '2026-10-11.1';
export const miningCatalogue = mining;
export const miningCommodities = mining.commodities.map((c) => c.name);
export const hotspotCommodities = mining.commodities.filter((c) => c.hotspot).map((c) => c.name);
export const miningName = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/^voidopals$/, 'voidopal')
    .replace(/^lowtemperaturediamonds$/, 'lowtemperaturediamond');
export function matchingFactions(
  system: Pick<SpanshRow, 'minor_faction_presences'>,
  state: string,
  allegiances: string[] = [],
) {
  return (system.minor_faction_presences ?? []).filter(
    (f) =>
      (!state || state === 'All' || f.state === state || f.active_states?.includes(state)) &&
      (!allegiances.length || allegiances.includes(f.allegiance ?? '')),
  );
}
export function reportedHotspots(bodies: SpanshRow[], mineral: string) {
  return bodies.flatMap((body) =>
    (body.rings ?? []).flatMap((ring) =>
      (ring.signals ?? [])
        .filter((s) => miningName(s.name ?? '') === miningName(mineral) && (s.count ?? 0) > 0)
        .map((s) => ({
          system: body.system_name,
          body: body.name,
          ring: ring.name,
          composition: ring.type,
          distance: body.distance,
          arrival: body.distance_to_arrival,
          mineral: s.name,
          count: s.count,
          observed: ring.signals_updated_at ?? null,
        })),
    ),
  );
}
export function marketFreshness(time: unknown, maxHours: number, now = Date.now()) {
  const observed = typeof time === 'string' ? Date.parse(time) : NaN;
  return (
    Number.isFinite(observed) && observed <= now + 300_000 && now - observed <= maxHours * 3_600_000
  );
}
export const tradableMaterials = catalog.materials.filter(
  (m) =>
    ['Raw', 'Manufactured', 'Encoded'].includes(m.category) &&
    m.family &&
    m.family !== '0' &&
    m.grade >= 1 &&
    m.grade <= 5,
);
export function tradeRatio(from: Material, to: Material) {
  if (
    !tradableMaterials.some((m) => m.symbol === from.symbol) ||
    !tradableMaterials.some((m) => m.symbol === to.symbol) ||
    from.symbol === to.symbol ||
    from.category !== to.category
  )
    throw new LocalizedError('engineering:materialTrade.error.differentMaterials');
  const difference = to.grade - from.grade;
  let pay = (from.family === to.family ? 1 : 6) * (difference > 0 ? 6 ** difference : 1);
  let receive = difference < 0 ? 3 ** -difference : 1;
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const divisor = gcd(pay, receive);
  pay /= divisor;
  receive /= divisor;
  return { pay, receive };
}
export function planTrade(
  from: Material,
  to: Material,
  wanted: number,
  owned?: number,
  targetOwned?: number,
) {
  const { pay, receive } = tradeRatio(from, to);
  if (!Number.isInteger(wanted) || wanted < 1 || wanted > 1000)
    throw new LocalizedError('engineering:materialTrade.error.wantedRange', { min: 1, max: 1000 });
  const bundles = Math.ceil(wanted / receive);
  const cost = bundles * pay,
    gained = bundles * receive;
  const hasInventory = owned != null && targetOwned != null;
  const fits =
    targetOwned == null || to.capacity == null ? null : targetOwned + gained <= to.capacity;
  return {
    pay,
    receive,
    cost,
    gained,
    bundles,
    affordable: owned == null ? null : owned >= cost,
    fits,
    afterFrom: owned == null ? null : owned - cost,
    afterTo: targetOwned == null ? null : targetOwned + gained,
    hasInventory,
  };
}
