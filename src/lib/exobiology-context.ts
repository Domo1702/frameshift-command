import table from '../../data/exobiology-context.json';
import type { BodyFacts } from './explorer';
import type { ConditionGap } from './exobiology-conditions';
import type { CatalogueText } from './localized-text';
import { galacticRegion } from './galactic-region';

export type ContextRule = {
  pressureMin?: number;
  pressureMax?: number;
  gravityMin?: number;
  gravityMax?: number;
  regions?: number[];
  variantStars?: string[];
  variantMaterials?: string[];
  compositionAny?: { name: string; min: number }[];
  noVolcanism?: boolean;
  temperatureAdvisory?: boolean;
};
export const contextVersion = table.version;
// WHY: the JSON import types each species by its own fields, so the table is read as context rules. The file is
// bundled, and the desktop app parses the same file strictly at start-up (`reference_data::ContextRule`).
export const contextRules = table.species as Record<string, ContextRule>;
const norm = (s: unknown) =>
  typeof s === 'string'
    ? s
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .replace('sulfur', 'sulphur')
    : '';
const starClass = (s: unknown) => {
  const n = norm(s);
  return n.startsWith('d') ? 'd' : n.startsWith('w') ? 'w' : n;
};
export function speciesContext(id: string, body: BodyFacts, stars: BodyFacts[], coords?: unknown) {
  const rule = contextRules[id],
    evidence: CatalogueText[] = [],
    missing: ConditionGap[] = [];
  if (!rule) return { excluded: false, evidence, missing };
  const region = galacticRegion(coords);
  if (rule.regions) {
    if (!region) missing.push('galacticRegion');
    else if (!rule.regions.includes(region.id)) return { excluded: true, evidence, missing };
    else
      evidence.push({
        key: 'exobiology:speciesEvidence.regionMatches',
        values: { region: region.name },
      });
  }
  for (const [field, scale, min, max, input, matches] of [
    [
      'SurfacePressure',
      101325,
      rule.pressureMin,
      rule.pressureMax,
      'surfacePressure',
      'exobiology:speciesEvidence.pressureMatches',
    ],
    [
      'SurfaceGravity',
      9.80665,
      rule.gravityMin,
      rule.gravityMax,
      'gravity',
      'exobiology:speciesEvidence.gravityMatches',
    ],
  ] as const) {
    if (min == null && max == null) continue;
    const raw = body[field];
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) {
      missing.push(input);
      continue;
    }
    const value = raw / scale;
    if ((min != null && value < min) || (max != null && value > max))
      return { excluded: true, evidence, missing };
    evidence.push({ key: matches });
  }
  if (rule.noVolcanism) {
    if (typeof body.Volcanism !== 'string') missing.push('volcanism');
    else if (!['', 'none', 'novolcanism'].includes(norm(body.Volcanism)))
      return { excluded: true, evidence, missing };
  }
  if (rule.compositionAny) {
    const composition = body.AtmosphereComposition;
    if (!Array.isArray(composition) || !composition.length) missing.push('atmosphereComposition');
    else if (
      !rule.compositionAny.some((c) =>
        composition.some(
          (r) =>
            norm(r?.Name) === norm(c.name) &&
            typeof r.Percent === 'number' &&
            Number.isFinite(r.Percent) &&
            r.Percent >= 0 &&
            r.Percent <= 100 &&
            r.Percent + 0.0001 >= c.min,
        ),
      )
    )
      return { excluded: true, evidence, missing };
    else evidence.push({ key: 'exobiology:speciesEvidence.compositionMatches' });
  }
  if (rule.variantStars?.length) {
    if (!stars.length) missing.push('parentStar');
    else if (
      !stars.some((s) =>
        (rule.variantStars ?? []).some((v) => starClass(v) === starClass(s.StarType)),
      )
    )
      return { excluded: true, evidence, missing };
    else evidence.push({ key: 'exobiology:speciesEvidence.starVariantPossible' });
  }
  if (rule.variantMaterials?.length) {
    if (!Array.isArray(body.Materials)) missing.push('surfaceMaterials');
    else if (
      !body.Materials.some(
        (m) =>
          (rule.variantMaterials ?? []).some((v) => norm(v) === norm(m?.Name)) &&
          typeof m.Percent === 'number' &&
          Number.isFinite(m.Percent) &&
          m.Percent > 0 &&
          m.Percent <= 100,
      )
    )
      return { excluded: true, evidence, missing };
    else evidence.push({ key: 'exobiology:speciesEvidence.materialVariantPossible' });
  }
  return { excluded: false, evidence, missing };
}
