import { useTranslation } from 'react-i18next';
import { english } from '../../localization/catalogues';
import { findGameTerm } from '../../localization/terminology/resolve';
import { gameLabel, useGameTermLocale } from '../../localization/terminology/presentation';
import { keysOf } from '../../lib/closed-sets';

/** A localisation key the journal sends when it has no `_Localised` text (`$economy_HighTech;`). */
export const isRawToken = (value: string) => /^\$.*;$/.test(value.trim());

/**
 * A game or provider token (`CivilUnrest`, `$economy_HighTech;`, `K_OrangeGiant`) as plain words, for a value
 * no catalogue names: "Civil unrest", "High tech", "K orange giant". Upper-case codes such as `DA` stay as they are.
 */
export function spellOut(value: string) {
  const words = value
    .trim()
    .replace(/^\$/, '')
    .replace(/(?:_name)?;$/i, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word, i) => (i > 0 && /^[A-Z][a-z]/.test(word) ? word.toLowerCase() : word));
  const text = words.join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The key in `names` a value names, ignoring case, spaces and punctuation (`Civil War`, `CivilWar`). */
export function namedKey<T extends object>(names: T, value: string) {
  const plain = value.replace(/[^a-z0-9]/gi, '').toLowerCase();
  return keysOf(names).find((key) => key.toLowerCase() === plain);
}

const factionStates = english.exploration.explorationTerms.factionState;
const classifications = english.exploration.explorationTerms.classification;

/**
 * Words for values System Search, the HGE Finder and the Explorer show: faction states, how a record is
 * classified, star classes. A value nothing names is spelled out, never shown as the raw token.
 */
export function useGameText() {
  const { t } = useTranslation(['exploration', 'common']);
  const locale = useGameTermLocale();
  /** A faction state as the journal (`CivilUnrest`) or a provider (`Civil Unrest`) names it. */
  const factionState = (value?: string | null) => {
    if (!value?.trim()) return undefined;
    const key = namedKey(factionStates, value);
    return key ? t(`explorationTerms.factionState.${key}`) : spellOut(value);
  };
  /** How a record is classified (`COMMUNITY_REPORTED`, `LIVE_CONFIRMED`, `POSSIBLE`). */
  const classification = (value?: string | null) => {
    const key = value?.trim() ? namedKey(classifications, value) : 'unknown';
    return key ? t(`explorationTerms.classification.${key}`) : spellOut(value ?? '');
  };
  /** A star class: the catalogue's name when it has one, otherwise the code spelled out (`K orange giant`). */
  const starClass = (value?: string | null) => {
    if (!value?.trim()) return '';
    return findGameTerm('starClass', value)
      ? gameLabel(locale, 'starClass', value)
      : spellOut(value);
  };
  return { factionState, classification, starClass };
}
