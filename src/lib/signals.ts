import type { Commander, Signal } from './types';

/** The fields that name a signal. */
type SignalNaming = Pick<
  Signal,
  'SignalName' | 'SignalName_Localised' | 'SignalType' | 'USSType' | 'USSType_Localised'
>;
import { spelledOut } from '../localization/game-text';

export function isHighGradeSignal(s: SignalNaming) {
  return (
    /veryvaluable/i.test(s.USSType ?? '') ||
    /high grade emissions/i.test(s.SignalName_Localised ?? s.SignalName ?? '')
  );
}

// Localised journal values take precedence; fallback labels cover common USS tokens.
const names: Record<string, string> = {
  veryvaluablesalvage: 'High Grade Emissions',
  valuablesalvage: 'Encoded Emissions',
  salvage: 'Degraded Emissions',
  combat: 'Weapons Fire',
  distress: 'Distress Call',
  convoy: 'Convoy Dispersal Pattern',
  missiontarget: 'Mission Signal Source',
  nonhuman: 'Non-Human Signal Source',
};
export function signalName(s: SignalNaming): string {
  if (s.USSType_Localised) return s.USSType_Localised;
  if (s.SignalName_Localised) return s.SignalName_Localised;
  const type = (s.USSType ?? s.SignalName ?? '')
    .replace(/^\$USS_Type_/i, '')
    .replace(/;$/, '')
    .toLowerCase();
  const symbol = s.SignalName || s.USSType || s.SignalType;
  return names[type] ?? (symbol ? spelledOut(symbol) : 'Unknown');
}
export const isUssSignal = (s: SignalNaming) =>
  !!s.USSType ||
  s.SignalType === 'USS' ||
  /\$USS_|unidentified signal source/i.test(s.SignalName ?? '');
export function beaconSupercruise(c: Commander | undefined) {
  const scan = c?.signal_scan;
  const flight = c?.signal_flight;
  return !!(
    scan &&
    flight &&
    flight.system === c?.system?.StarSystem &&
    scan.system === c?.system?.StarSystem &&
    flight.in_supercruise === true &&
    Date.parse(flight.evidence?.observed_at ?? '') >= Date.parse(scan.evidence?.observed_at ?? '')
  );
}
export function currentSignals(c: Commander | undefined, now: number, includeExpired = false) {
  return Object.values(c?.signals ?? {}).filter((s) => {
    const expiry = Date.parse(s.evidence?.expires_at ?? '');
    return (
      !!c?.system?.StarSystem &&
      s.system === c.system.StarSystem &&
      (s.SystemAddress == null ||
        c.system.SystemAddress == null ||
        s.SystemAddress === c.system.SystemAddress) &&
      (includeExpired || !Number.isFinite(expiry) || expiry > now)
    );
  });
}
/** Whole seconds until the signal's reported expiry (0 once expired); null when no expiry is reported. */
export function signalSecondsLeft(s: Pick<Signal, 'evidence'>, now: number) {
  const expiry = Date.parse(s.evidence?.expires_at ?? '');
  if (!Number.isFinite(expiry)) return null;
  return Math.max(0, Math.ceil((expiry - now) / 1000));
}
