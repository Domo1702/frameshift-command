import { useTranslation } from 'react-i18next';
import { english } from '../localization/catalogues';
import { journalEventText } from './tactical-hud/copy';
import type { PowerActivity } from './powerplay';
import { activityDetailWords } from './powerplay-text';
import { namedKey, spelledOut } from '../localization/game-text';

const states = english.powerplay.powerplayTerms.state;
const events = english.powerplay.powerplayTerms.event;
const models = english.powerplay.powerplayTerms.model;

/** Words for Powerplay values the journal names with its own tokens: system states, events, the game model. */
export function usePowerplayText() {
  const { t } = useTranslation(['powerplay', 'common']);
  /** A system's Powerplay state (`Fortified`, `InPrepareRadius`, `HomeSystem`). */
  const state = (value?: string | null) => {
    if (!value?.trim()) return undefined;
    const key = namedKey(states, value);
    return key ? t(`powerplayTerms.state.${key}`) : spelledOut(value);
  };
  /** A Powerplay journal event (`PowerplayMerits`) as words. */
  const event = (value: string) => {
    const key = namedKey(events, value);
    return key ? t(`powerplayTerms.event.${key}`) : journalEventText(value);
  };
  /** What a recorded activity adds to its event, in words; undefined when the record says nothing more. */
  const detail = (activity: Pick<PowerActivity, 'detail'>) => {
    const words = activityDetailWords(activity);
    if (!words) return undefined;
    if ('spelled' in words) return words.spelled;
    return words.key === 'quantity'
      ? t('powerplayTerms.detail.quantity', { amount: words.amount, kind: words.kind })
      : t(`powerplayTerms.detail.${words.key}`);
  };
  /** Which Powerplay the record follows (`powerplay-2`, `legacy`). */
  const model = (value?: string | null) => {
    const key = value ? namedKey(models, value) : undefined;
    return key ? t(`powerplayTerms.model.${key}`) : t('common:status.unknown');
  };
  return { state, event, detail, model };
}
