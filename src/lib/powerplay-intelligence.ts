import type { Commander } from './types';
import type { PowerSystem } from './powerplay';
import { coordinates, distance } from './routes';
export type VaultSystem = PowerSystem & {
  address: string;
  source_uuid: string;
  timestamp_note: string;
  vulnerability: null;
};
export type VaultSearch = {
  reference: string;
  system: string;
  power: string;
  state: string;
  after: string;
  radius: number;
};
export type VaultReport = {
  provider: string;
  source_id: string;
  retrieved_at: string;
  expires_at: string;
  classification: 'COMMUNITY_REPORTED' | 'CACHED';
  powers: { id: string; name: string }[];
  reference: VaultSystem;
  rows: VaultSystem[];
  page: { hasNextPage: boolean; endCursor?: string };
  warning: string;
};
export type PowerIntelligencePrefs = {
  enabled: boolean;
  community: boolean;
  automatic: boolean;
  preferredPower: string;
  notifications: boolean;
  significant: boolean;
  radius: number;
};
export const powerIntelligenceDefaults: PowerIntelligencePrefs = {
  enabled: true,
  community: false,
  automatic: true,
  preferredPower: '',
  notifications: true,
  significant: true,
  radius: 100,
};
export const vaultSearch = (reference: string, patch: Partial<VaultSearch> = {}): VaultSearch => ({
  reference,
  system: '',
  power: '',
  state: '',
  after: '',
  radius: 100,
  ...patch,
});
export function intelligencePrefs(
  raw: Partial<PowerIntelligencePrefs> | null,
): PowerIntelligencePrefs {
  const p = { ...powerIntelligenceDefaults, ...raw };
  for (const k of ['enabled', 'community', 'automatic', 'notifications', 'significant'] as const)
    if (typeof p[k] !== 'boolean') p[k] = powerIntelligenceDefaults[k];
  return {
    ...p,
    radius: [100, 250, 500, 1000, 5000].includes(p.radius) ? p.radius : 100,
    preferredPower: typeof p.preferredPower === 'string' ? p.preferredPower.slice(0, 120) : '',
  };
}
export function vaultRows(report: VaultReport | undefined, search: VaultSearch, sort = 'distance') {
  const origin = coordinates(report?.reference.coords);
  return (report?.rows ?? [])
    .map((r) => ({
      ...r,
      distance: origin && coordinates(r.coords) ? distance(origin, r.coords!) : undefined,
    }))
    .filter(
      (r) =>
        r.distance != null &&
        r.distance <= search.radius &&
        (!search.power || r.power === search.power) &&
        (!search.state || r.state === search.state),
    )
    .sort((a, b) =>
      sort === 'name'
        ? a.name.localeCompare(b.name)
        : sort === 'updated'
          ? b.observed_at.localeCompare(a.observed_at)
          : (a.distance ?? Infinity) - (b.distance ?? Infinity),
    );
}
export function sourceDisagreement(
  local: PowerSystem | undefined,
  community: PowerSystem | undefined,
) {
  if (!local || !community) return [];
  return (['power', 'state'] as const)
    .filter((k) => local[k] != null && community[k] != null && local[k] !== community[k])
    .map(
      (k) =>
        `${k === 'power' ? 'Controlling Power' : 'State'}: journal “${local[k]}”, community “${community[k]}”`,
    );
}
export function opportunityReason(r: PowerSystem): string | undefined {
  if (Object.keys(r.conflicts).length)
    return 'Provider reports acquisition conflicts; inspect each reported fraction. No objective score is calculated.';
  return undefined;
}
export type PowerNotice = {
  scope: string;
  title: string;
  detail: string;
  kind: 'powerplay-change' | 'powerplay-significant';
};
export function journalPowerSystem(
  c: Commander | undefined,
  name = c?.system?.StarSystem,
  address = c?.system?.SystemAddress,
): PowerSystem | undefined {
  const systems = c?.powerplay?.systems ?? {};
  if (address != null && systems[String(address)]) return systems[String(address)];
  return Object.values(systems)
    .filter((r) => r.name === name)
    .sort((a, b) => b.observed_at.localeCompare(a.observed_at))[0];
}
export function journalPowerNotice(
  previous: Commander | undefined,
  c: Commander | undefined,
  scope: string,
  now = Date.now(),
): PowerNotice | undefined {
  if (!previous || !c || previous.id !== c.id) return;
  const before = previous.powerplay,
    after = c.powerplay;
  if (!before || !after || before.revision === after.revision) return;
  const system = c.system?.StarSystem;
  // A jump is a new observation, not proof that a previously visited system changed.
  if (
    system !== previous.system?.StarSystem ||
    c.system?.SystemAddress !== previous.system?.SystemAddress
  )
    return;
  const a = journalPowerSystem(previous),
    b = journalPowerSystem(c);
  if (
    a &&
    b &&
    b.evidence.classification === 'LIVE_CONFIRMED' &&
    Number.isFinite(Date.parse(b.observed_at)) &&
    now - Date.parse(b.observed_at) <= 15000 &&
    Date.parse(b.observed_at) <= now + 5000 &&
    sourceDisagreement(a, b).length
  )
    return {
      scope,
      title: 'Powerplay system change observed',
      detail: `${system} · ${b.power ?? 'Power unavailable'} · ${b.state ?? 'State unavailable'}`,
      kind: 'powerplay-significant',
    };
  const newest = after.recent.at(-1);
  if (newest?.id === before.recent.at(-1)?.id) return;
  if (
    newest?.evidence.classification !== 'LIVE_CONFIRMED' ||
    !Number.isFinite(Date.parse(newest.timestamp)) ||
    now - Date.parse(newest.timestamp) > 15000 ||
    Date.parse(newest.timestamp) > now + 5000
  )
    return;
  if (
    newest.event === 'PowerplayRank' &&
    before.rank != null &&
    after.rank != null &&
    before.rank !== after.rank
  )
    return {
      scope,
      title: 'Powerplay rank updated',
      detail: `${after.power ?? 'Recorded Power'} · Rank ${after.rank}`,
      kind: 'powerplay-change',
    };
  if (newest.event === 'PowerplayMerits' && newest.delta != null && newest.delta !== 0)
    return {
      scope,
      title: 'Powerplay merits updated',
      detail: `${after.power ?? 'Recorded Power'} · ${newest.total?.toLocaleString() ?? 'Unavailable'} merits (${newest.delta > 0 ? '+' : ''}${newest.delta})`,
      kind: 'powerplay-change',
    };
}
