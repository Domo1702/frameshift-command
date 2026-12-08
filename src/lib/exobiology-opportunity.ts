import type { Observation } from './types';
import type { IntelligencePreferences } from './exobiology-prefs';
export function exobiologyOpportunity(row: Observation, prefs: IntelligencePreferences) {
  const candidate = row.exobiology;
  if (
    !prefs.enabled ||
    !prefs.notifications ||
    !candidate ||
    (candidate.confirmed !== true && !prefs.predictions) ||
    typeof candidate.signature !== 'string' ||
    typeof candidate.value !== 'number' ||
    !Number.isFinite(candidate.value) ||
    candidate.value < prefs.minimumValue
  )
    return undefined;
  const confirmed = candidate.confirmed === true;
  return {
    signature: candidate.signature,
    kind: confirmed ? 'exobiology-high' : 'exobiology-potential',
    place: [candidate.body, candidate.species].filter(Boolean).join(' · '),
    title: confirmed
      ? 'EXOBIOLOGY · High-value species confirmed'
      : 'EXOBIOLOGY · Valuable candidate',
    detail: `${candidate.body || 'Unknown body'} · ${candidate.species || 'Unknown species'} · ${confirmed ? 'Journal species identification' : 'Predicted · verify on surface'}`,
    value: { credits: candidate.value, basis: 'organic' as const },
  };
}
