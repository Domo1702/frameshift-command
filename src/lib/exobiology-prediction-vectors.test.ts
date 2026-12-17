import type { BodyFacts } from './explorer';
import { describe, expect, it } from 'vitest';
import comparison from '../../fixtures/exobiology-od-comparison.json';
import vectors from './generated/exobiology-prediction-vectors.json';
import { environmentPredictions } from './exobiology-predictions';

type Change = {
  remove?: string[];
  set?: Record<string, unknown>;
  context?: boolean;
  coords?: boolean;
  bodies?: BodyFacts[];
  coordinates?: number[];
};
const cases = new Map(comparison.cases.map((c) => [c.name, c]));

/** The screens' prediction engine must predict what the Rust engine predicts (finding 65). */
describe('exobiology predictions match the Rust engine', () => {
  it.each(vectors.map((v) => [`${v.case} · ${v.variant}`, v] as const))('%s', (_, v) => {
    const base = cases.get(v.case);
    if (!base) throw new Error(`Unknown corpus case ${v.case}`);
    const change = v.change as Change;
    const body: BodyFacts = structuredClone(base.body);
    for (const field of change.remove ?? []) delete (body as Record<string, unknown>)[field];
    Object.assign(body, change.set ?? {});
    const predicted = environmentPredictions(body, {
      bodies: change.context === false ? [] : (change.bodies ?? base.context),
      coords: change.coords === false ? undefined : (change.coordinates ?? base.coords),
    })
      .map((p) => ({
        id: p.id,
        tentative: p.tentative ?? false,
        supported: p.confidence === 'Supported',
      }))
      .sort((a, b) => a.id.localeCompare(b.id));
    expect(predicted).toEqual(v.predicted);
  });
});
