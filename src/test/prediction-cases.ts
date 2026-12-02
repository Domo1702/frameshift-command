import cases from '../../fixtures/exobiology-prediction-cases.json';
import type { BodyFacts } from '../lib/explorer';

export type PredictionCase = {
  name: string;
  body: BodyFacts;
  context: BodyFacts[];
  coords?: unknown;
  expected: string[];
};

// WHY: some cases deliberately carry malformed journal input (a signal without its count) to check that the rules
// tolerate it, so the JSON cannot be typed as well-formed bodies without this cast.
export const predictionCases = cases as unknown as PredictionCase[];
