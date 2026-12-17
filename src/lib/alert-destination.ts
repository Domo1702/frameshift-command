import { commanderFid } from './build-parts';
import type { Commander } from './types';

/**
 * Where an alert the commander was just shown points, when that is another system: Elite Intel holds it for two
 * minutes, so "take me there" plots a route to it (docs/ELITE-INTEL.md, "Take me there").
 */
export type AlertDestination = { fid: string; system: string; address: string };

/** Elite Intel reads an address as a Java `long`, which has at most 19 digits. */
const addressPattern = /^\d{1,19}$/;
const maxSystemName = 64;

/**
 * The destination of an alert naming `place`, or null when there is none to send: the place has no address or
 * name, or it is the system the commander is in, by address or, should an address be lost, by name.
 */
export function alertDestination(
  commander: Commander,
  place: { system: string; systemAddress?: string | null },
): AlertDestination | null {
  const system = place.system.trim();
  const address = place.systemAddress ?? '';
  if (!system || system.length > maxSystemName || !addressPattern.test(address)) return null;
  const here = commander.system;
  if (here?.SystemAddress != null && String(here.SystemAddress) === address) return null;
  if (here?.StarSystem && here.StarSystem.trim().toLowerCase() === system.toLowerCase())
    return null;
  return { fid: commanderFid(commander), system, address };
}
