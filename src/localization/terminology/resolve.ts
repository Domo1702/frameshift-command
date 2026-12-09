import { englishLocale, type LocaleId } from '../locale-registry';
import type { JournalGameTerm as JournalDto } from '../../lib/generated/JournalGameTerm';
import { isRawToken, spelledOut } from '../game-text';
import { identity, safeTerm, termSearchText, type GameTermCategory } from './identity';
import { approvedName, gameTerms, type GameTerm } from './registry';

type Identifiers = {
  readonly canonical: Map<string, GameTerm>;
  readonly aliases: Map<string, GameTerm | null>;
};
const identifiers = new Map<GameTermCategory, Identifiers>();

function termIdentifiers(category: GameTermCategory): Identifiers {
  const cached = identifiers.get(category);
  if (cached) return cached;
  const canonical = new Map<string, GameTerm>();
  const aliases = new Map<string, GameTerm | null>();
  for (const term of gameTerms(category)) {
    canonical.set(identity(category, term.id), term);
    for (const name of [term.english, ...(term.aliases ?? []), ...(term.deprecatedAliases ?? [])]) {
      const key = identity(category, name);
      aliases.set(key, aliases.has(key) && aliases.get(key) !== term ? null : term);
    }
  }
  const result = { canonical, aliases };
  identifiers.set(category, result);
  return result;
}

export function findGameTerm(category: GameTermCategory, id: string | number) {
  const { canonical, aliases } = termIdentifiers(category);
  const key = identity(category, id);
  return canonical.get(key) ?? aliases.get(key);
}

/** An observation paired by the journal reader with the header in the same file. */
export type JournalGameTerm = Readonly<Omit<JournalDto, 'category' | 'locale'>> & {
  readonly category: GameTermCategory;
  readonly locale: LocaleId;
};
type DisplayContext = {
  /** Existing English reference label or a legacy display for an unknown entity. */
  readonly fallback?: string;
  readonly journal?: { readonly sourceId: string; readonly terms: readonly JournalGameTerm[] };
};
type TermResolution = {
  readonly label: string;
  readonly rawId: string;
  readonly canonicalId: string | null;
  readonly status: 'journal' | 'resource' | 'english' | 'fallback' | 'unknown' | 'ambiguous';
  readonly source?: string;
};

export function resolveGameTerm(
  category: GameTermCategory,
  id: string | number,
  locale: LocaleId,
  context?: DisplayContext,
): TermResolution {
  const rawId = String(id);
  const term = findGameTerm(category, id);
  const canonicalId = term?.id ?? null;
  const key = identity(category, id);
  const journal = context?.journal;
  const observed = journal?.terms.find((row) => {
    if (
      row.category !== category ||
      row.locale !== locale ||
      row.sourceId !== journal.sourceId ||
      !safeTerm(row.label) ||
      isRawToken(row.label)
    )
      return false;
    return (
      identity(category, row.id) === key || (!!term && findGameTerm(category, row.id) === term)
    );
  });
  if (observed) return { label: observed.label, rawId, canonicalId, status: 'journal' };
  const resource = term && approvedName(term, locale);
  if (resource) {
    return {
      label: resource.text,
      rawId,
      canonicalId,
      status: 'resource',
      source: resource.source,
    };
  }
  if (term) {
    return { label: term.english, rawId, canonicalId, status: 'english', source: term.source };
  }
  // WHY: future symbols remain visible as text while the original identity is kept in rawId.
  const fallback = context?.fallback;
  if (safeTerm(fallback) && !isRawToken(fallback)) {
    return {
      label: fallback,
      rawId,
      canonicalId,
      status: term === null ? 'ambiguous' : 'fallback',
    };
  }
  // An id no term or fallback names is spelled out as words, never shown as the symbol it is. A module's `Int_` or
  // `Hpt_` prefix names its kind of slot, not the module, so it is left out.
  const words = category === 'module' ? rawId.replace(/^\s*\$?(?:int|hpt)_/i, '') : rawId;
  return {
    label: safeTerm(rawId) ? spelledOut(words) : '',
    rawId,
    canonicalId,
    status: term === null ? 'ambiguous' : 'unknown',
  };
}

export function resolveSpeechGameTerm(
  category: GameTermCategory,
  id: string | number,
  speechLocale: LocaleId,
  context?: DisplayContext,
) {
  return resolveGameTerm(category, id, speechLocale, context);
}

type SearchRow = { readonly term: GameTerm; readonly names: readonly string[] };
const searchIndexes = new Map<GameTermCategory, Map<LocaleId, readonly SearchRow[]>>();
const collators = new Map<LocaleId, Intl.Collator>();

export function compareGameLabels(
  a: string,
  b: string,
  aId: string,
  bId: string,
  locale: LocaleId,
) {
  let collator = collators.get(locale);
  if (!collator) {
    collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
    collators.set(locale, collator);
  }
  return collator.compare(a, b) || (aId < bId ? -1 : aId > bId ? 1 : 0);
}

function searchIndex(category: GameTermCategory, locale: LocaleId) {
  let byLocale = searchIndexes.get(category);
  if (!byLocale) {
    byLocale = new Map();
    searchIndexes.set(category, byLocale);
  }
  let rows = byLocale.get(locale);
  if (!rows) {
    rows = gameTerms(category).map((term) => {
      const name = approvedName(term, locale);
      return {
        term,
        names: [
          ...new Set(
            [
              term.id,
              term.english,
              ...(term.aliases ?? []),
              ...(term.deprecatedAliases ?? []),
              ...(name ? [name.text, ...(name.aliases ?? [])] : []),
            ].map(termSearchText),
          ),
        ],
      };
    });
    byLocale.set(locale, rows);
  }
  return rows;
}

export function searchGameTerms(category: GameTermCategory, query: string, locale: LocaleId) {
  const needle = termSearchText(query);
  if (!needle) return [];
  const exact = findGameTerm(category, query);
  const matches = [];
  for (const { term, names } of searchIndex(category, locale)) {
    const rank =
      term === exact
        ? 0
        : names.includes(needle)
          ? 1
          : names.some((name) => name.startsWith(needle))
            ? 2
            : names.some((name) => name.includes(needle))
              ? 3
              : undefined;
    if (rank !== undefined) {
      matches.push({ id: term.id, label: approvedName(term, locale)?.text ?? term.english, rank });
    }
  }
  return matches.sort(
    (a, b) => a.rank - b.rank || compareGameLabels(a.label, b.label, a.id, b.id, locale),
  );
}

export const englishGameTerm = (category: GameTermCategory, id: string | number) =>
  resolveGameTerm(category, id, englishLocale);
