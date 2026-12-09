import { useTranslation } from 'react-i18next';
import { english } from './catalogues';
import { namedKey, spelledOut } from './game-text';
import { findGameTerm } from './terminology/resolve';
import { gameLabel, useGameTermLocale } from './terminology/presentation';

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
    return key ? t(`explorationTerms.factionState.${key}`) : spelledOut(value);
  };
  /** How a record is classified (`COMMUNITY_REPORTED`, `LIVE_CONFIRMED`, `POSSIBLE`). */
  const classification = (value?: string | null) => {
    const key = value?.trim() ? namedKey(classifications, value) : 'unknown';
    return key ? t(`explorationTerms.classification.${key}`) : spelledOut(value ?? '');
  };
  /** A star class: the catalogue's name when it has one, otherwise the code spelled out (`K orange giant`). */
  const starClass = (value?: string | null) => {
    if (!value?.trim()) return '';
    return findGameTerm('starClass', value)
      ? gameLabel(locale, 'starClass', value)
      : spelledOut(value);
  };
  return { factionState, classification, starClass };
}
