import type { JournalRecord } from './types';

export type ConditionRange = {
  min?: number;
  max?: number;
  strictMin?: boolean;
  maxInclusive?: boolean;
};
export type OccurrenceRule = {
  species: string;
  name: string;
  bodies?: string[];
  atmospheres?: string[];
  gravity?: ConditionRange;
  pressure?: ConditionRange;
  temperature?: ConditionRange;
  arrival?: ConditionRange;
  nebula?: ConditionRange;
  composition?: { name: string; min: number; strictMin?: boolean };
  volcanism?: string[];
  volcanic?: boolean;
  requiredSystemStars?: string[];
  systemAddress?: number;
  temperatureAdvisory?: boolean;
  disabled?: string;
  branches?: OccurrenceRule[];
};
const norm = (v: unknown) =>
  typeof v === 'string'
    ? v
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .replace('sulfur', 'sulphur')
    : '';
const star = (v: unknown) => {
  const s = norm(v);
  return s.startsWith('d') ? 'd' : s.startsWith('w') ? 'w' : s;
};
/** Evaluate independently represented observed conditions; missing inputs never establish a match. */
export function occurrenceConditions(
  rule: OccurrenceRule,
  body: JournalRecord,
  system: readonly JournalRecord[] = [],
) {
  const missing: string[] = [];
  const fail = () => ({ excluded: true, missing });
  if (rule.disabled) return fail();
  if (rule.systemAddress != null && body.SystemAddress == null && body.system_address == null)
    return fail();
  if (
    rule.temperature &&
    (rule.temperature.min != null || rule.temperature.max != null) &&
    typeof body.SurfaceTemperature !== 'number'
  )
    return fail();
  if (rule.bodies?.length && !rule.bodies.some((v) => norm(v) === norm(body.PlanetClass)))
    return fail();
  if (rule.atmospheres?.length && !rule.atmospheres.some((v) => norm(v) === norm(body.Atmosphere)))
    return fail();
  for (const [range, raw, scale, label] of [
    [rule.gravity, body.SurfaceGravity, 9.80665, 'Gravity'],
    [rule.pressure, body.SurfacePressure, 101325, 'Surface pressure'],
    [rule.temperature, body.SurfaceTemperature, 1, 'Surface temperature'],
    [rule.arrival, body.DistanceFromArrivalLS, 1, 'Arrival distance'],
    [rule.nebula, body.DistanceToNebula, 1, 'Nebula distance'],
  ] as const) {
    if (!range || (range.min == null && range.max == null)) continue;
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) {
      missing.push(`${label} unavailable`);
      continue;
    }
    // Undo only the floating-point noise introduced by unit conversion.
    const v = Math.round((raw / scale) * 1e12) / 1e12;
    const below = range.min != null && (range.strictMin ? v <= range.min : v < range.min);
    const above = range.max != null && (range.maxInclusive ? v > range.max : v >= range.max);
    if (below || above) {
      if (label === 'Surface temperature' && rule.temperatureAdvisory)
        missing.push('Outside published temperature band; tentative OD-style possibility');
      else return fail();
    }
  }
  if (rule.composition) {
    const c = rule.composition,
      rows = body.AtmosphereComposition;
    if (!Array.isArray(rows) || !rows.length) missing.push('Atmospheric composition unavailable');
    else {
      const value = rows.find((r) => norm(r?.Name) === norm(c.name))?.Percent ?? 0;
      if (
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        value < 0 ||
        value > 100 ||
        (c.strictMin ? value <= c.min : value < c.min)
      )
        return fail();
    }
  }
  if (rule.volcanism?.length || rule.volcanic != null) {
    if (typeof body.Volcanism !== 'string') return fail();
    else {
      const v = norm(body.Volcanism),
        active = !['', 'none', 'novolcanism'].includes(v);
      if (rule.volcanic != null && active !== rule.volcanic) return fail();
      if (rule.volcanism?.length && !rule.volcanism.some((t) => norm(t) === v)) return fail();
    }
  }
  if (rule.requiredSystemStars?.length) {
    const stars = system.filter((s) => s.StarType);
    if (!stars.length) missing.push('System star classes unavailable');
    else if (
      !stars.some((s) => rule.requiredSystemStars!.some((t) => star(t) === star(s.StarType)))
    )
      return fail();
  }
  if (rule.systemAddress != null) {
    const address = body.SystemAddress ?? body.system_address;
    if (address == null) missing.push('System address unavailable');
    else if (String(address) !== String(rule.systemAddress)) return fail();
  }
  if (rule.branches?.length) {
    const viable = rule.branches
      .map((b) => occurrenceConditions(b, body, system))
      .filter((r) => !r.excluded)
      .sort((a, b) => a.missing.length - b.missing.length);
    if (!viable.length) return fail();
    missing.push(...viable[0].missing);
  }
  return { excluded: false, missing: [...new Set(missing)] };
}
