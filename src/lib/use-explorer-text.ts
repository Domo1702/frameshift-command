import { useTranslation } from 'react-i18next';
import { english } from '../localization/catalogues';
import { journalEventText } from './tactical-hud/copy';
import { formatTime } from './utils';
import type { Prediction } from './explorer';
import type { SpeciesEvidence } from './exobiology-predictions';
import { journalName, organismEvidence } from './explorer-text';
import { localizedText } from './localized-text';
import { namedKey, spelledOut } from '../localization/game-text';
import { englishLocale } from '../localization/locale-registry';
import { useGameText } from '../localization/use-game-text';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';

const terms = english.exploration.explorationTerms;

/**
 * Words for what the Explorer shows from the journal: event names, atmosphere gases, composition parts, and the
 * evidence behind an organism. A value no catalogue names is spelled out, never shown as the journal's token.
 */
export function useExplorerText() {
  const { t, i18n } = useTranslation(['exploration', 'common']);
  const { classification } = useGameText();
  const locale = useGameTermLocale();
  /** A journal event (`SAASignalsFound`) as words. */
  const event = (value: string) => {
    const key = namedKey(terms.event, value);
    return key ? t(`explorationTerms.event.${key}`) : journalEventText(value);
  };
  /** An atmosphere gas as the journal names it (`SulphurDioxide`). */
  const gas = (value: string) => {
    const key = namedKey(terms.gas, value);
    return key ? t(`explorationTerms.gas.${key}`) : spelledOut(value);
  };
  /** A part of a body's solid composition (`Ice`, `Rock`, `Metal`). */
  const composition = (value: string) => {
    const key = namedKey(terms.composition, value);
    return key ? t(`explorationTerms.composition.${key}`) : spelledOut(value);
  };
  /** A body's class or atmosphere as the journal names it; English keeps the journal's own words. */
  const bodyTerm = (category: 'planetClass' | 'atmosphere', value: string) =>
    locale === englishLocale ? value : gameLabel(locale, category, value, value);
  /** One reason a species is listed, in words. */
  const speciesEvidence = (item: SpeciesEvidence) =>
    'key' in item
      ? localizedText(i18n, item)
      : localizedText(i18n, {
          key: 'exobiology:speciesEvidence.landable',
          values: {
            planetClass: bodyTerm('planetClass', item.landable.planetClass),
            atmosphere: bodyTerm('atmosphere', item.landable.atmosphere),
          },
        });
  /** Why an organism is listed: journal evidence in words; documented rule evidence as sentences. */
  const evidence = (row: Prediction) => {
    const why = organismEvidence(row);
    // WHY: each reason is a clause without its full stop; every catalogue language ends a sentence with one.
    if ('rules' in why) return why.rules.map((item) => speciesEvidence(item) + '.').join(' ');
    return why.key === 'observed'
      ? t('explorationTerms.organicEvidence.observed', { date: formatTime(why.recorded) })
      : t(`explorationTerms.organicEvidence.${why.key}`);
  };
  return {
    event,
    gas,
    composition,
    named: journalName,
    evidence,
    speciesEvidence,
    classification,
  };
}
