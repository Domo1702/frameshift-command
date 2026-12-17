import { useEffect, useState } from 'react';
import { command, desktop } from '../../lib/bridge';
import type { Evidence } from '../../lib/generated/Evidence';
import type { JournalTermObservation } from '../../lib/generated/JournalTermObservation';
import { localizationDiagnostics } from '../i18n';
import { isLocale } from '../locale-registry';
import { isGameTermCategory, safeTerm } from './identity';
import type { JournalGameTerm } from './resolve';

const empty: readonly JournalGameTerm[] = [];
const report = localizationDiagnostics(import.meta.env.DEV);

function isJournalTerm(row: unknown): row is JournalGameTerm {
  return (
    typeof row === 'object' &&
    row !== null &&
    'sourceId' in row &&
    typeof row.sourceId === 'string' &&
    'category' in row &&
    isGameTermCategory(row.category) &&
    'id' in row &&
    safeTerm(row.id) &&
    'locale' in row &&
    isLocale(row.locale) &&
    'label' in row &&
    safeTerm(row.label)
  );
}

function observations(evidence: readonly (Evidence | undefined)[]) {
  const distinct = new Map<string, JournalTermObservation>();
  for (const row of evidence) {
    if (row?.provider !== 'Journal' || !row.source_id || !row.observed_at) continue;
    const key = JSON.stringify([row.source_id, row.observed_at]);
    distinct.set(key, { sourceId: row.source_id, observedAt: row.observed_at });
  }
  return [...distinct.values()].slice(0, 64);
}

/** One bounded query per set of displayed observations. Late results belong only to their request. */
export function useJournalGameTerms(evidence: readonly (Evidence | undefined)[]) {
  const key = desktop ? JSON.stringify(observations(evidence)) : '[]';
  const [loaded, setLoaded] = useState<{ key: string; terms: readonly JournalGameTerm[] }>();
  useEffect(() => {
    if (key === '[]') return;
    let active = true;
    // The effect consumes the primitive key produced from observations() above.
    const requested = JSON.parse(key) as JournalTermObservation[];
    const sources = new Set(requested.map((row) => row.sourceId));
    void command<unknown>('journal_game_terms', { requested }).then(
      (value) => {
        if (!active) return;
        if (!Array.isArray(value) || value.length > requested.length * 9) {
          report('invalid-journal-terminology');
          return;
        }
        setLoaded({
          key,
          terms: value.filter(isJournalTerm).filter((row) => sources.has(row.sourceId)),
        });
      },
      () => report('journal-terminology-unavailable'),
    );
    return () => {
      active = false;
    };
  }, [key]);
  return loaded?.key === key ? loaded.terms : empty;
}
