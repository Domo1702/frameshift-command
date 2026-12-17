import type { Prediction } from './explorer';
import type { SpeciesEvidence } from './exobiology-predictions';
import { isRawToken } from '../localization/game-text';

/** A name the journal gave, or nothing when it sent only its `$…;` key. */
export const journalName = (value?: string | null) => (value && !isRawToken(value) ? value : '');

/**
 * Why an organism is listed: a phrase under `exploration:explorationTerms.organicEvidence` for journal evidence
 * (`observed` with the time it was last recorded), or the documented rules' own evidence.
 */
export type OrganismEvidence =
  | { readonly key: 'observed'; readonly recorded: string }
  | { readonly key: 'observedUndated' | 'genusOnly' }
  | { readonly rules: readonly SpeciesEvidence[] };

/** Why an organism is listed: journal evidence for a confirmed one, the rules' evidence for a prediction. */
export function organismEvidence(row: Prediction): OrganismEvidence {
  if (row.classification !== 'CONFIRMED') return { rules: row.evidence };
  if (!row.record) return { key: 'genusOnly' };
  return row.record.last_recorded
    ? { key: 'observed', recorded: row.record.last_recorded }
    : { key: 'observedUndated' };
}
