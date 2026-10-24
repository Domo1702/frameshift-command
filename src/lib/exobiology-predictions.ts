import rules from '../../data/exobiology-rules.json';
import reference from '../../data/exobiology-reference.json';
import type { JournalRecord } from './types';

export const biologyRuleVersion = rules.version;
export const biologyRuleSource = rules.source;
const species = new Map(reference.species.map((s) => [s.id, s]));
export type EnvironmentPrediction = {
  id: string;
  name: string;
  genus: string;
  value: number;
  confidence: 'Supported' | 'Environmental';
  evidence: string[];
  source: string;
  model: string;
};
export const bioNormalize = (s: unknown) =>
  typeof s === 'string' ? s.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
export function environmentPredictions(body: JournalRecord): EnvironmentPrediction[] {
  // Missing observations cannot satisfy a condition. Thin must be explicitly recorded;
  // landability alone does not establish a suitable Odyssey atmosphere.
  if (body.Landable !== true || !bioNormalize(body.Atmosphere).startsWith('thin')) return [];
  const atmosphere = bioNormalize(body.AtmosphereType);
  if (!atmosphere || typeof body.PlanetClass !== 'string') return [];
  const genuses: JournalRecord[] = Array.isArray(body.genuses) ? body.genuses : [];
  return rules.rules.flatMap((raw) => {
    const rule = raw as typeof raw & {
      bodies?: string[];
      gravityLt?: number;
      temperatureGt?: number;
      temperatureLt?: number;
      arrivalGt?: number;
    };
    const s = species.get(rule.species);
    if (
      !s ||
      !rule.atmospheres.some((a) => bioNormalize(a) === atmosphere) ||
      (rule.bodies && !rule.bodies.some((b) => bioNormalize(b) === bioNormalize(body.PlanetClass)))
    )
      return [];
    const numeric = (value: unknown, limit: number | undefined, greater: boolean) =>
      limit == null ||
      (typeof value === 'number' &&
        Number.isFinite(value) &&
        (greater ? value > limit : value < limit));
    if (
      !numeric(
        typeof body.SurfaceGravity === 'number' ? body.SurfaceGravity / 9.80665 : undefined,
        rule.gravityLt,
        false,
      ) ||
      !numeric(body.SurfaceTemperature, rule.temperatureGt, true) ||
      !numeric(body.SurfaceTemperature, rule.temperatureLt, false) ||
      !numeric(body.DistanceFromArrivalLS, rule.arrivalGt, true)
    )
      return [];
    // An explicit zero signal survey or a DSS genus list excluding this genus outweighs a model.
    const biological = (Array.isArray(body.signals) ? body.signals : []).find((r: JournalRecord) =>
      bioNormalize(r.Type).includes('biological'),
    );
    if (biological?.Count === 0) return [];
    const genusMatch = genuses.some((g) => bioNormalize(g.Genus).includes(bioNormalize(s.genus)));
    if (genuses.length > 0 && !genusMatch) return [];
    const evidence = [`Landable ${body.PlanetClass}; ${body.Atmosphere}`];
    if (rule.gravityLt != null) evidence.push(`Gravity below ${rule.gravityLt} G`);
    if (rule.temperatureGt != null) evidence.push(`Temperature above ${rule.temperatureGt} K`);
    if (rule.temperatureLt != null) evidence.push(`Temperature below ${rule.temperatureLt} K`);
    if (rule.arrivalGt != null) evidence.push(`Arrival distance above ${rule.arrivalGt} Ls`);
    if (genusMatch) evidence.push('DSS genus matches; species still unconfirmed');
    else if (biological?.Count > 0)
      evidence.push('Biological signals present; genus/species unconfirmed');
    else evidence.push('No biological survey yet; environmental candidate only');
    return [
      {
        id: s.id,
        name: s.name,
        genus: s.genus,
        value: s.value,
        confidence: genusMatch ? ('Supported' as const) : ('Environmental' as const),
        evidence,
        source: rules.source,
        model: rules.version,
      },
    ];
  });
}
