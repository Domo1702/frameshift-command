import rules from '../../data/exobiology-rules.json';
import reference from '../../data/exobiology-reference.json';
import type { BodyFacts } from './explorer';
import {
  occurrenceConditions,
  type ConditionGap,
  type OccurrenceRule,
} from './exobiology-conditions';
import { contextVersion, speciesContext } from './exobiology-context';
import type { CatalogueText } from './localized-text';

export const biologyRuleVersion = `${rules.version}+${contextVersion}`;
export const biologyRuleSource = rules.source;
// WHY: the JSON import types each rule by its own fields, so the list is read as occurrence rules. The file is
// bundled, and the desktop app parses the same file strictly at start-up (`reference_data::SpeciesRule`).
const occurrenceRules = rules.rules as unknown as OccurrenceRule[];
const species = new Map(reference.species.map((s) => [s.id, s]));
/**
 * One reason a species is listed, for the screen to put into words: catalogue text, or the body's class and
 * atmosphere as the journal names them, which the screen shows as game terms.
 */
export type SpeciesEvidence =
  | CatalogueText
  | { readonly landable: { readonly planetClass: string; readonly atmosphere: string } };
// WHY: the rules file names the advisories a prediction may carry in the model's English wording, which the desktop
// model (`exobiology_intelligence.rs`) compares too; each gap that is an advisory is matched through that wording.
const advisoryWording: Partial<Record<ConditionGap, string>> = {
  temperatureAdvisory: 'Outside published temperature band; tentative OD-style possibility',
};
const allowedAdvisory = (gap: ConditionGap) =>
  rules.predictionPolicy.allowedAdvisories.includes(advisoryWording[gap] ?? '');
export type PredictionContext = { bodies?: readonly BodyFacts[]; coords?: unknown };
export type EnvironmentPrediction = {
  id: string;
  name: string;
  genus: string;
  value: number;
  confidence: 'Supported' | 'Environmental';
  evidence: SpeciesEvidence[];
  source: string;
  model: string;
  tentative?: boolean;
};
export const bioNormalize = (s: unknown) =>
  typeof s === 'string' ? s.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
export function governingStars(body: BodyFacts, context: PredictionContext): BodyFacts[] {
  const result: BodyFacts[] = [],
    visited = new Set<number>();
  let declaredStar = false;
  const visit = (row: BodyFacts, depth: number) => {
    if (depth > 32) return;
    for (const parent of row.Parents ?? []) {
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
  body: BodyFacts,
  context: PredictionContext = {},
): EnvironmentPrediction[] {
  if (
    body.Landable !== true ||
    typeof body.PlanetClass !== 'string' ||
    typeof body.Atmosphere !== 'string'
  )
    return [];
  const landable = { planetClass: body.PlanetClass, atmosphere: body.Atmosphere };
  const described = bioNormalize(body.Atmosphere)
    .replace(/^(hotthick|thick|thin)/, '')
    .replace(/atmosphere$/, '')
    .replace('sulfur', 'sulphur');
  if (
    typeof body.AtmosphereType === 'string' &&
    bioNormalize(body.AtmosphereType).replace('sulfur', 'sulphur') !== described
  )
    return [];
  const genuses = body.genuses ?? [];
  const stars = governingStars(body, context);
  const biological = (body.signals ?? []).filter((r) =>
    bioNormalize(r.Type).includes('biological'),
  );
  const signalCount =
    biological.length && biological.every((r) => Number.isFinite(r.Count) && r.Count >= 0)
      ? biological.reduce((total, r) => total + r.Count, 0)
      : undefined;
  if (signalCount === 0) return [];
  return occurrenceRules.flatMap((rule) => {
    const s = species.get(rule.species);
    if (!s) return [];
    const genusMatch = genuses.some((g) => bioNormalize(g.Genus).includes(bioNormalize(s.genus)));
    if (genuses.length && !genusMatch) return [];
    const conditions = occurrenceConditions(rule, body, context.bodies);
    if (conditions.excluded) return [];
    const extra = speciesContext(rule.species, body, stars, context.coords);
    if (extra.excluded) return [];
    const missing = [...new Set([...conditions.missing, ...extra.missing])];
    // Unknown is not evidence that a required condition holds. The only
    // exception is a documented model advisory, with all real inputs present.
    if (!missing.every(allowedAdvisory)) return [];
    return [
      {
        id: s.id,
        name: s.name,
        genus: s.genus,
        value: s.value,
        confidence:
          genusMatch && !missing.length ? ('Supported' as const) : ('Environmental' as const),
        evidence: [
          { landable },
          {
            key: genusMatch
              ? 'exobiology:speciesEvidence.dssGenusMatches'
              : signalCount != null
                ? 'exobiology:speciesEvidence.signalsPresent'
                : 'exobiology:speciesEvidence.noSurvey',
          },
          { key: 'exobiology:speciesEvidence.auditedConditions' },
          ...extra.evidence,
          ...missing.map((gap) => ({ key: `exobiology:speciesEvidence.missing.${gap}` as const })),
        ],
        source: rules.source,
        model: biologyRuleVersion,
        tentative: missing.length > 0,
      },
    ];
  });
}
