import { englishLocale, isLocale, locales } from '../locale-registry';
import {
  gameTermCategories,
  identity,
  isGameTermCategory,
  safeTerm,
  termSearchText,
} from './identity';
import {
  approvedName,
  gameTerms,
  terminologySourceRevision,
  terminologyVersion,
  type GameTerm,
} from './registry';
import source from './eddi-source.json';
import eddi from './eddi.json';

const referenceSources = new Set([
  'fdev-shipyard',
  'fdev-outfitting',
  'fdev-commodity',
  'fdev-material',
  'mining-reference',
  'mining-method',
  'engineering-reference',
  'exobiology-reference',
  'journal-manual',
  'fitting',
  'powerplay-reference',
  'exobiology-rules',
]);
const verification = new Set(['community', 'official', 'reviewed', 'unverified']);

export function validateTerminology() {
  const problems: string[] = [];
  const validSource = (id: string) =>
    referenceSources.has(id) ||
    Object.values(source.categories).some((family) => 'eddi:' + family === id);
  if (
    source.schemaVersion !== 1 ||
    eddi.schemaVersion !== 1 ||
    !/^\d+\.\d+\.\d+$/.test(terminologyVersion) ||
    source.version !== terminologyVersion ||
    terminologySourceRevision !== source.revision ||
    !/^[a-f\d]{40}$/.test(source.revision) ||
    source.source !== 'https://github.com/EDCD/EDDI' ||
    source.license !== 'Apache-2.0'
  ) {
    problems.push('Invalid terminology version or source metadata');
  }
  const sourcedCultures = Object.entries(source.locales);
  if (
    sourcedCultures.length !== locales.length ||
    sourcedCultures.some(([locale]) => !isLocale(locale))
  ) {
    problems.push('Invalid terminology source locales');
  }
  for (const [category, resource] of Object.entries(eddi.categories)) {
    if (
      !isGameTermCategory(category) ||
      !Object.hasOwn(source.categories, category) ||
      source.categories[category as keyof typeof source.categories] !== resource.family
    ) {
      problems.push('Invalid terminology import category ' + category);
      continue;
    }
    for (const [id, row] of Object.entries(resource.entries)) {
      if (!safeTerm(id) || !safeTerm(row.english)) {
        problems.push('Invalid source entity ' + category + '/' + id);
      }
      for (const [locale, text] of Object.entries(row.names)) {
        if (!isLocale(locale) || locale === englishLocale || !safeTerm(text)) {
          problems.push('Invalid source name ' + category + '/' + id + '/' + locale);
        }
      }
    }
    for (const [, culture] of sourcedCultures) {
      const file = resource.family + (culture ? '.' + culture : '') + '.resx';
      if (!/^[a-f\d]{40}$/.test(source.blobs[file as keyof typeof source.blobs] ?? '')) {
        problems.push('Missing Git blob ' + file);
      }
    }
  }
  for (const category of gameTermCategories) {
    const terms = gameTerms(category);
    const canonicalIds = new Set<string>();
    for (const term of terms) {
      const field = category + '/' + term.id;
      const id = identity(category, term.id);
      if (!safeTerm(term.id) || !id || canonicalIds.has(id))
        problems.push('Invalid or duplicate ID ' + field);
      canonicalIds.add(id);
      if (!safeTerm(term.english)) problems.push('Invalid English name ' + field);
      if (!validSource(term.source)) problems.push('Missing English provenance ' + field);
    }
    for (const term of terms) {
      const field = category + '/' + term.id;
      const aliases = [...(term.aliases ?? []), ...(term.deprecatedAliases ?? [])];
      if (
        new Set(aliases).size !== aliases.length ||
        aliases.some(
          (alias) =>
            !safeTerm(alias) ||
            !identity(category, alias) ||
            (canonicalIds.has(identity(category, alias)) &&
              identity(category, alias) !== identity(category, term.id)),
        )
      ) {
        problems.push('Invalid, duplicate or canonical alias ' + field);
      }
      for (const [locale, name] of Object.entries(term.names ?? {})) {
        const key = field + '/' + locale;
        if (
          !isLocale(locale) ||
          locale === englishLocale ||
          !safeTerm(name.text) ||
          !validSource(name.source) ||
          !verification.has(name.status)
        ) {
          problems.push('Invalid localized name or provenance ' + key);
        }
        if (
          name.aliases &&
          (new Set(name.aliases).size !== name.aliases.length ||
            name.aliases.some((alias) => !safeTerm(alias)))
        ) {
          problems.push('Invalid localized alias ' + key);
        }
      }
    }
  }
  return problems;
}

function ambiguity(terms: readonly GameTerm[], names: (term: GameTerm) => readonly string[]) {
  const byName = new Map<string, Set<string>>();
  for (const term of terms) {
    for (const name of names(term)) {
      const key = termSearchText(name);
      const ids = byName.get(key) ?? new Set<string>();
      ids.add(term.id);
      byName.set(key, ids);
    }
  }
  return [...byName.values()].filter((ids) => ids.size > 1).length;
}

export function terminologyCoverage() {
  return gameTermCategories.map((category) => {
    const terms = gameTerms(category);
    const sources = new Map<string, number>();
    const record = (key: string) => sources.set(key, (sources.get(key) ?? 0) + 1);
    for (const term of terms) record('english/' + term.source);
    return {
      category,
      canonical: terms.length,
      english: terms.filter((term) => safeTerm(term.english)).length,
      locales: locales.map((locale) => {
        const english = locale === englishLocale;
        const verified = terms.filter((term) =>
          english ? safeTerm(term.english) : !!approvedName(term, locale),
        ).length;
        const unverified = terms.filter(
          (term) => term.names?.[locale]?.status === 'unverified',
        ).length;
        for (const term of terms) {
          const resource = term.names?.[locale];
          if (resource) record(locale + '/' + resource.status + '/' + resource.source);
        }
        return {
          locale,
          verified,
          unverified,
          missing: terms.length - verified - unverified,
          ambiguous: ambiguity(terms, (term) => {
            const name = approvedName(term, locale);
            return [
              term.english,
              ...(term.aliases ?? []),
              ...(term.deprecatedAliases ?? []),
              ...(name ? [name.text, ...(name.aliases ?? [])] : []),
            ];
          }),
        };
      }),
      sources: Object.fromEntries(
        [...sources.entries()].sort(([a], [b]) => a.localeCompare(b, 'en-GB')),
      ),
    };
  });
}

export function terminologyGlossary() {
  const rows = [
    [
      'Category',
      'Canonical identifier',
      'English',
      'Source',
      ...locales.filter((locale) => locale !== englishLocale),
    ],
  ];
  for (const category of gameTermCategories) {
    for (const term of gameTerms(category)) {
      rows.push([
        category,
        term.id,
        term.english,
        term.source,
        ...locales
          .filter((locale) => locale !== englishLocale)
          .map((locale) => {
            const name = term.names?.[locale];
            return name ? name.text + ' (' + name.status + ', ' + name.source + ')' : '—';
          }),
      ]);
    }
  }
  rows.splice(
    1,
    0,
    rows[0].map(() => '---'),
  );
  return [
    '# FrameShift terminology ' + terminologyVersion,
    '',
    ...rows.map(
      (row) => '| ' + row.map((field) => field.replaceAll('|', '\\|')).join(' | ') + ' |',
    ),
  ].join('\n');
}
