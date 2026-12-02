import type { Commander } from './types';
import type { StationLocation } from './generated/StationLocation';

/** The station the commander is at, from the journal; its name is always known. */
export type CurrentStation = StationLocation & { StationName: string };

/** Requires explicit docked/on-foot observation, correct system and journal origin. */
export function currentStation(c: Commander | undefined, demo: boolean): CurrentStation | null {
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
    !Number.isFinite(Date.parse(row.evidence?.observed_at ?? ''))
  )
    return null;
  return { ...row, StationName: row.StationName };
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
