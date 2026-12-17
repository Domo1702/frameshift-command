import type { Commander } from './types';
import { stationKind, stationTypeKey } from './station-location';

export const systemBackgrounds = [
  'blue-white',
  'orange-dwarf',
  'ringed-giant',
  'binary-stars',
  'rocky-worlds',
  'ice-nebula',
  'dense-asteroids',
  'stellar-energy',
  'exploration',
  'dark-atmosphere',
].map((id) => `/art/console/system-${id}.webp`);
export const orbitalBackgrounds = [
  'coriolis',
  'orbis',
  'ocellus',
  'industrial',
  'shipyard',
  'outpost',
  'high-tech',
  'refinery',
  'asteroid',
  'commercial',
].map((id) => `/art/console/orbital-${id}.webp`);
export const surfaceBackgrounds = [
  'desert',
  'ice-research',
  'crater',
  'spaceport',
  'agricultural',
  'mining',
  'night-pads',
  'military',
  'atmospheric',
  'frontier',
].map((id) => `/art/console/surface-${id}.webp`);
function index(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}
export function systemBackground(c?: Commander) {
  if (!c?.system?.StarSystem) return undefined;
  return systemBackgrounds[
    index(c.companion?.DashboardArtwork?.systemIndex) % systemBackgrounds.length
  ];
}
export function stationBackground(
  c: Commander | undefined,
  station: { StationType?: string | null },
) {
  const kind = stationKind(station.StationType);
  const number = index(c?.companion?.DashboardArtwork?.stationIndex);
  if (kind === 'surface') return surfaceBackgrounds[number % surfaceBackgrounds.length];
  if (kind === 'unknown') return undefined;
  const type = stationTypeKey(station.StationType);
  // Thematic, type-compatible illustrations; never presented as the actual station.
  const specific: Record<string, number> = {
    coriolis: 0,
    orbis: 1,
    ocellus: 2,
    outpost: 5,
    asteroidbase: 8,
  };
  // Alternate a matching exterior with neutral orbital facility environments.
  // Never substitute another named station silhouette for a known type.
  if (specific[type] != null) {
    const compatible = [
      orbitalBackgrounds[specific[type]],
      orbitalBackgrounds[3],
      orbitalBackgrounds[4],
      orbitalBackgrounds[7],
    ];
    return compatible[number % compatible.length];
  }
  const generic = [
    orbitalBackgrounds[3],
    orbitalBackgrounds[4],
    orbitalBackgrounds[6],
    orbitalBackgrounds[7],
    orbitalBackgrounds[9],
  ];
  return generic[number % generic.length];
}
