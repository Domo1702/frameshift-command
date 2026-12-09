import type { Commander } from './types';
import type { PowerSystem } from './powerplay';
import type { PowerplayReportNote } from './generated/PowerplayReportNote';
import { coordinates, distance } from './routes';
import { CommandError, commandError } from './command-error';
import { record } from './source-row';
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
  note: VaultReportNote | undefined;
};
/**
 * What the commander should know about where a report came from. A failed refresh keeps its failure, from the
 * backend or from the request itself, for the screen to put into words.
 */
export type VaultReportNote =
  | Exclude<PowerplayReportNote, { code: 'refreshFailed' }>
  | { readonly code: 'refreshFailed'; readonly error: unknown };
/** A report as `query_powerplay_intelligence` sends it, before its note is read. */
export type SentVaultReport = Omit<VaultReport, 'note'> & { note?: unknown };
/**
 * The report with its note read. Reports cached by earlier versions carried an English `warning` instead; the
 * backend replaces it, and a note this version does not know is left out rather than shown.
 */
export function vaultReport(sent: SentVaultReport): VaultReport {
  return { ...sent, note: reportNote(sent.note) };
}
function reportNote(value: unknown): VaultReportNote | undefined {
  const note = record(value);
  switch (note?.code) {
    case 'providerPaging':
    case 'cached':
    case 'refreshPaused':
      return { code: note.code };
    case 'refreshFailed':
      return { code: 'refreshFailed', error: commandError(note.error) };
  }
}
/**
 * When EliteHub pacing lets a refresh run again (milliseconds since the epoch), read from the backend's
 * `errors:elitehub.paused`; undefined for any other failure.
 */
export function refreshPausedUntil(e: unknown): number | undefined {
  if (!(e instanceof CommandError) || e.presentation?.messageKey !== 'errors:elitehub.paused')
    return undefined;
  const until = Date.parse(e.presentation.arguments.until);
  return Number.isFinite(until) ? until : undefined;
}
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
    .map((r) => {
      const at = coordinates(r.coords);
      return { ...r, distance: origin && at ? distance(origin, at) : undefined };
    })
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
/** A field on which the journal and the community report name different values. */
export type SourceDisagreement = { field: 'power' | 'state'; journal: string; community: string };
export function sourceDisagreement(
  local: PowerSystem | undefined,
  community: PowerSystem | undefined,
): SourceDisagreement[] {
  if (!local || !community) return [];
  return (['power', 'state'] as const).flatMap((field) => {
    const journal = local[field],
      reported = community[field];
    return journal != null && reported != null && journal !== reported
      ? [{ field, journal, community: reported }]
      : [];
  });
}
export type PowerNotice = {
  scope: string;
  title: string;
  detail: string;
  kind: 'powerplay-change' | 'powerplay-significant';
  power?: string | undefined;
  rank?: number;
};
export function journalPowerSystem(
  c: Commander | undefined,
  name = c?.system?.StarSystem,
  address: string | number | undefined = c?.system?.SystemAddress,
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
      power: after.power ?? undefined,
      rank: after.rank,
      detail: `${after.power ?? 'Recorded Power'} · Rank ${after.rank}`,
      kind: 'powerplay-change',
    };
}
