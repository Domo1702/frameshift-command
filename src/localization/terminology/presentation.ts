import { useTranslation } from 'react-i18next';
import { englishLocale, isLocale, type LocaleId } from '../locale-registry';
import { findGameTerm, resolveGameTerm, type JournalGameTerm } from './resolve';
import type { GameTermCategory } from './identity';
import type { Organic } from '../../lib/generated/Organic';
import { organicName } from '../../lib/explorer';

export function useGameTermLocale() {
  const { i18n } = useTranslation();
  return isLocale(i18n.language) ? i18n.language : englishLocale;
}

export function gameLabel(
  locale: LocaleId,
  category: GameTermCategory,
  id: string | number | null | undefined,
  fallback?: string,
  journal?: { readonly sourceId: string; readonly terms: readonly JournalGameTerm[] },
) {
  if (id == null || id === '') return fallback ?? '';
  return resolveGameTerm(category, id, locale, { fallback, journal }).label;
}

/**
 * FrameShift's mining ids (`miningName`) that are not the game's commodity symbol: Void Opals are `Opal`. Read only
 * for another language, so English keeps the name each screen gave.
 */
const miningSymbols: Readonly<Record<string, string>> = { voidopal: 'Opal', voidopals: 'Opal' };
export function miningGameLabel(locale: LocaleId, mineral: string, fallback?: string) {
  const id = (locale !== englishLocale && miningSymbols[mineral]) || mineral;
  const category = findGameTerm('commodity', id)
    ? 'commodity'
    : findGameTerm('material', id)
      ? 'material'
      : 'miningResource';
  return gameLabel(locale, category, id, fallback);
}

export function organicGameLabel(
  locale: LocaleId,
  row: Organic,
  terms: readonly JournalGameTerm[],
) {
  const journal =
    row.evidence?.provider === 'Journal' ? { sourceId: row.evidence.source_id, terms } : undefined;
  for (const [category, id] of [
    ['variant', row.Variant],
    ['species', row.Species],
    ['genus', row.Genus],
  ] as const) {
    if (!id) continue;
    const result = resolveGameTerm(category, id, locale, { journal });
    if (result.status === 'journal' || result.canonicalId) return result.label;
  }
  // WHY: older snapshots can carry only a captured name. With an ID, keep a
  // readable identifier if language evidence was unavailable.
  return row.Species || row.Genus
    ? gameLabel(locale, row.Species ? 'species' : 'genus', row.Species ?? row.Genus)
    : organicName(row);
}
