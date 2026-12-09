import { useTranslation } from 'react-i18next';
import { english } from '../../localization/catalogues';
import { journalEventText } from '../../lib/tactical-hud/copy';
import { formatTime } from '../../lib/utils';
import type { Prediction } from '../../lib/explorer';
import { isRawToken, namedKey, spellOut, useGameText } from '../system-search/game-text';

const terms = english.exploration.explorationTerms;

/**
 * Words for what the Explorer shows from the journal: event names, atmosphere gases, composition parts, and the
 * evidence behind an organism. A value no catalogue names is spelled out, never shown as the journal's token.
 */
export function useExplorerText() {
  const { t } = useTranslation(['exploration', 'common']);
  const { classification } = useGameText();
  /** A journal event (`SAASignalsFound`) as words. */
  const event = (value: string) => {
    const key = namedKey(terms.event, value);
    return key ? t(`explorationTerms.event.${key}`) : journalEventText(value);
  };
  /** An atmosphere gas as the journal names it (`SulphurDioxide`). */
  const gas = (value: string) => {
    const key = namedKey(terms.gas, value);
    return key ? t(`explorationTerms.gas.${key}`) : spellOut(value);
  };
  /** A part of a body's solid composition (`Ice`, `Rock`, `Metal`). */
  const composition = (value: string) => {
    const key = namedKey(terms.composition, value);
    return key ? t(`explorationTerms.composition.${key}`) : spellOut(value);
  };
  /** A name the journal gave, or nothing when it sent only its `$…;` key. */
  const named = (value?: string | null) => (value && !isRawToken(value) ? value : '');
  /** Why an organism is listed: journal evidence in words; documented rule evidence as the rules give it. */
  const evidence = (row: Prediction) =>
    row.classification === 'CONFIRMED'
      ? row.record
        ? row.record.last_recorded
          ? t('explorationTerms.organicEvidence.observed', {
              date: formatTime(row.record.last_recorded),
            })
          : t('explorationTerms.organicEvidence.observedUndated')
        : t('explorationTerms.organicEvidence.genusOnly')
      : row.evidence;
  return { event, gas, composition, named, evidence, classification };
}
