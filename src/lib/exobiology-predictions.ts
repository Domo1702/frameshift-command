import rules from '../../data/exobiology-rules.json';
import reference from '../../data/exobiology-reference.json';
import type { JournalRecord } from './types';
import { contextRules, contextVersion, speciesContext } from './exobiology-context';

export const biologyRuleVersion = `${rules.version}+${contextVersion}`;
export const biologyRuleSource = rules.source;
const species = new Map(reference.species.map((s) => [s.id, s]));
type PredictionRule = {
  species: string;
  atmospheres: string[];
  bodies?: string[];
  gravityLt?: number;
  temperatureGt?: number;
  temperatureLt?: number;
  arrivalGt?: number;
  volcanismAny?: string[];
  starTypes?: string[];
  starLuminosities?: string[];
};
export type PredictionContext = { bodies?: readonly JournalRecord[]; coords?: unknown };
export type EnvironmentPrediction = {
  id: string;
  name: string;
  genus: string;
  value: number;
  confidence: 'Supported' | 'Environmental';
  evidence: string[];
  source: string;
  model: string;
  tentative?: boolean;
};
export const bioNormalize = (s: unknown) =>
  typeof s === 'string' ? s.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
export function governingStars(body: JournalRecord, context: PredictionContext): JournalRecord[] {
  const result: JournalRecord[] = [],
    visited = new Set<number>();
  let declaredStar = false;
  const visit = (row: JournalRecord, depth: number) => {
    if (depth > 32) return;
    for (const parent of Array.isArray(row.Parents) ? row.Parents : []) {
      for (const [kind, id] of Object.entries(parent)) {
        if (kind === 'Star') declaredStar = true;
        if (!['Star', 'Planet', 'Null'].includes(kind) || typeof id !== 'number' || visited.has(id))
          continue;
        visited.add(id);
        const record = context.bodies?.find((b) => b.BodyID === id);
        if (kind === 'Star' && record?.StarType) result.push(record);
        else if (record) visit(record, depth + 1);
      }
    }
  };
  visit(body, 0);
  // Binary barycentres may have no separately scanned parent-star record.
  // Keep the fallback scoped to the supplied system, and never override an
  // explicitly declared but missing star with an unrelated system star.
  return result.length || declaredStar ? result : (context.bodies ?? []).filter((b) => b.StarType);
}
export function environmentPredictions(
  body: JournalRecord,
  context: PredictionContext = {},
): EnvironmentPrediction[] {
  // Missing observations cannot satisfy a condition. Thin must be explicitly recorded;
  // landability alone does not establish a suitable Odyssey atmosphere.
  if (body.Landable !== true || !bioNormalize(body.Atmosphere).startsWith('thin')) return [];
  const atmosphere = bioNormalize(body.AtmosphereType);
  if (!atmosphere || typeof body.PlanetClass !== 'string') return [];
  const genuses: JournalRecord[] = Array.isArray(body.genuses) ? body.genuses : [];
  const stars = governingStars(body, context);
  const seen = new Set<string>();
  return (rules.rules as PredictionRule[]).flatMap((rule) => {
    const s = species.get(rule.species);
    if (
      !s ||
      seen.has(rule.species) ||
      !rule.atmospheres.some((a) => a === '*' || bioNormalize(a) === atmosphere) ||
      (rule.bodies && !rule.bodies.some((b) => bioNormalize(b) === bioNormalize(body.PlanetClass)))
    )
      return [];
    if (
      rule.volcanismAny &&
      !rule.volcanismAny.some((v) => bioNormalize(body.Volcanism).includes(bioNormalize(v)))
    )
      return [];
    if (
      rule.starTypes &&
      !stars.some(
        (star) =>
          rule.starTypes!.includes(star.StarType) &&
          (!rule.starLuminosities ||
            rule.starLuminosities.some((l) => bioNormalize(l) === bioNormalize(star.Luminosity))),
      )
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
      (!contextRules[rule.species]?.temperatureAdvisory &&
        (!numeric(body.SurfaceTemperature, rule.temperatureGt, true) ||
          !numeric(body.SurfaceTemperature, rule.temperatureLt, false))) ||
      !numeric(body.DistanceFromArrivalLS, rule.arrivalGt, true)
    )
      return [];
    const extra = speciesContext(rule.species, body, stars, context.coords);
    if (extra.excluded) return [];
    const outsideBand =
      contextRules[rule.species]?.temperatureAdvisory &&
      (!numeric(body.SurfaceTemperature, rule.temperatureGt, true) ||
        !numeric(body.SurfaceTemperature, rule.temperatureLt, false));
    // OD's Cornibus override retains possibilities outside the published band.
    // Retain that interoperability case explicitly as tentative, not a newly
    // asserted factual temperature range or a confirmed species.
    if (outsideBand && extra.missing.length) return [];
    if (outsideBand)
      extra.missing.push('Outside published temperature band; tentative OD-style possibility');
    // An explicit zero signal survey or a DSS genus list excluding this genus outweighs a model.
    const biological = (Array.isArray(body.signals) ? body.signals : []).filter(
      (r: JournalRecord) => bioNormalize(r.Type).includes('biological'),
    );
    const signalCount =
      biological.length &&
      biological.every(
        (r: JournalRecord) =>
          typeof r.Count === 'number' && Number.isFinite(r.Count) && r.Count >= 0,
      )
        ? biological.reduce((total: number, r: JournalRecord) => total + r.Count, 0)
        : undefined;
    if (signalCount === 0) return [];
    const genusMatch = genuses.some((g) => bioNormalize(g.Genus).includes(bioNormalize(s.genus)));
    if (genuses.length > 0 && !genusMatch) return [];
    const evidence = [`Landable ${body.PlanetClass}; ${body.Atmosphere}`];
    if (rule.gravityLt != null) evidence.push(`Gravity below ${rule.gravityLt} G`);
    if (rule.temperatureGt != null && !outsideBand)
      evidence.push(`Temperature above ${rule.temperatureGt} K`);
    if (rule.temperatureLt != null && !outsideBand)
      evidence.push(`Temperature below ${rule.temperatureLt} K`);
    if (rule.arrivalGt != null) evidence.push(`Arrival distance above ${rule.arrivalGt} Ls`);
    if (rule.volcanismAny) evidence.push(`Recorded volcanism matches: ${body.Volcanism}`);
    if (rule.starTypes)
      evidence.push('Identified governing A/V star matches the documented subset');
    if (genusMatch) evidence.push('DSS genus matches; species still unconfirmed');
    else if (signalCount != null && signalCount > 0)
      evidence.push('Biological signals present; genus/species unconfirmed');
    else evidence.push('No biological survey yet; environmental candidate only');
    evidence.push(...extra.evidence, ...extra.missing);
    seen.add(rule.species);
    return [
      {
        id: s.id,
        name: s.name,
        genus: s.genus,
        value: s.value,
        confidence:
          genusMatch && !extra.missing.length ? ('Supported' as const) : ('Environmental' as const),
        evidence,
        source: rules.source,
        model: biologyRuleVersion,
        tentative: extra.missing.length > 0,
      },
    ];
  });
}
