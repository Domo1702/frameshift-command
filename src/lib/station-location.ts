import type { Commander, Evidence, JournalRecord } from './types';

export const stationFields = [
  'StationName',
  'StationType',
  'StationServices',
  'StationFaction',
  'StationAllegiance',
  'StationGovernment',
  'StationGovernment_Localised',
  'StationEconomy',
  'StationEconomy_Localised',
  'StationEconomies',
  'StationState',
  'DistFromStarLS',
  'LandingPads',
  'MarketID',
  'station_services_name',
  'station_evidence',
];
// Mirrors the native journal projection for the isolated browser replay only.
export function rotateConsoleArtwork(c: Commander, kind: 'system' | 'station', key: string) {
  const state = (c.companion.DashboardArtwork ??= {});
  if (state[`${kind}Key`] !== key) {
    state[`${kind}Index`] =
      typeof state[`${kind}Key`] === 'string'
        ? Math.max(0, Number(state[`${kind}Index`]) || 0) + 1
        : 0;
    state[`${kind}Key`] = key;
  }
}
export function leaveStation(c: Commander) {
  if (c.companion.StationLocation) c.companion.LastDockedLocation = c.companion.StationLocation;
  delete c.companion.StationLocation;
  if (c.system) {
    stationFields.forEach((field) => delete c.system![field]);
    c.system.Docked = false;
  }
}
export function observeStation(
  c: Commander,
  event: JournalRecord,
  evidence: Evidence,
  docked: boolean,
) {
  const station = {
    ...event,
    StarSystem: event.StarSystem ?? c.system?.StarSystem,
    SystemAddress: event.SystemAddress ?? c.system?.SystemAddress,
    Docked: docked,
    evidence,
  };
  rotateConsoleArtwork(
    c,
    'station',
    `${station.StarSystem}:${event.MarketID ?? String(event.StationName).toLowerCase()}`,
  );
  c.companion.StationLocation = station;
  if (c.system) {
    stationFields
      .filter((field) => !field.startsWith('station_'))
      .forEach((field) => (c.system![field] = event[field]));
    Object.assign(c.system, {
      Docked: docked,
      station_services_name: event.StationName,
      station_evidence: evidence,
    });
  }
}
/** Requires explicit docked/on-foot observation, correct system and journal origin. */
export function currentStation(c: Commander | undefined, demo: boolean): JournalRecord | null {
  const row = c?.companion?.StationLocation;
  if (
    !row ||
    (row.Docked !== true && row.OnFoot !== true) ||
    typeof row.StationName !== 'string' ||
    !row.StationName.trim()
  )
    return null;
  if (
    row.StarSystem !== c?.system?.StarSystem ||
    (row.SystemAddress != null &&
      c?.system?.SystemAddress != null &&
      String(row.SystemAddress) !== String(c.system.SystemAddress))
  )
    return null;
  const simulated =
    row.evidence?.provider === 'Simulated' ||
    (row.evidence?.provider === 'Journal' &&
      typeof row.evidence.source_id === 'string' &&
      row.evidence.source_id.startsWith('Simulated replay'));
  if (
    (demo ? !simulated : row.evidence?.provider !== 'Journal' || simulated) ||
    !Number.isFinite(Date.parse(row.evidence?.observed_at))
  )
    return null;
  return row;
}

export type LocationKind = 'orbital' | 'surface' | 'unknown';
export function stationTypeKey(type: unknown) {
  const key = typeof type === 'string' ? type.toLowerCase().replace(/[^a-z]/g, '') : '';
  return ['coriolisstarport', 'orbisstarport', 'ocellusstarport'].includes(key)
    ? key.replace('starport', '')
    : key === 'odysseysettlement' || key === 'planetarysettlement'
      ? 'onfootsettlement'
      : key;
}
export function stationKind(type: unknown): LocationKind {
  if (typeof type !== 'string') return 'unknown';
  const key = stationTypeKey(type);
  if (
    [
      'onfootsettlement',
      'crateroutpost',
      'craterport',
      'planetaryport',
      'planetaryoutpost',
      'settlement',
      'surfacestation',
    ].includes(key)
  )
    return 'surface';
  if (
    [
      'coriolis',
      'orbis',
      'ocellus',
      'outpost',
      'asteroidbase',
      'megaship',
      'fleetcarrier',
    ].includes(key)
  )
    return 'orbital';
  return 'unknown';
}
