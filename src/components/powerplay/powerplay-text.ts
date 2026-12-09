import { useTranslation } from 'react-i18next';
import { english } from '../../localization/catalogues';
import { journalEventText } from '../../lib/tactical-hud/copy';
import type { PowerActivity } from '../../lib/powerplay';
import { isRawToken, namedKey, spellOut } from '../system-search/game-text';

const states = english.powerplay.powerplayTerms.state;
const events = english.powerplay.powerplayTerms.event;
const models = english.powerplay.powerplayTerms.model;
/** What the backend records for a collection or delivery: `PowerplayCollect: 12 × Some goods; merits not inferred`. */
const quantityDetail = /^\w+: (\d+) × (.+); merits not inferred$/;

/** Words for Powerplay values the journal names with its own tokens: system states, events, the game model. */
export function usePowerplayText() {
  const { t } = useTranslation(['powerplay', 'common']);
  /** A system's Powerplay state (`Fortified`, `InPrepareRadius`, `HomeSystem`). */
  const state = (value?: string | null) => {
    if (!value?.trim()) return undefined;
    const key = namedKey(states, value);
    return key ? t(`powerplayTerms.state.${key}`) : spellOut(value);
  };
  /** A Powerplay journal event (`PowerplayMerits`) as words. */
  const event = (value: string) => {
    const key = namedKey(events, value);
    return key ? t(`powerplayTerms.event.${key}`) : journalEventText(value);
  };
  /** What a recorded activity adds to its event, in words; empty when the record says nothing more. */
  const detail = (row: Pick<PowerActivity, 'event' | 'detail'>) => {
    const text = row.detail?.trim() ?? '';
    if (!text || text === row.event) return '';
    if (text.startsWith('Merit balance reconciled')) return t('powerplayTerms.detail.reconciled');
    if (text.startsWith('Power differs')) return t('powerplayTerms.detail.otherPower');
    const quantity = quantityDetail.exec(text);
    if (quantity) {
      const kind = quantity[2].trim();
      return t('powerplayTerms.detail.quantity', {
        amount: quantity[1],
        kind: isRawToken(kind) || /[_$;]/.test(kind) ? spellOut(kind) : kind,
      });
    }
    if (text.includes('quantity or resource unknown'))
      return t('powerplayTerms.detail.quantityUnknown');
    return '';
  };
  /** Which Powerplay the record follows (`powerplay-2`, `legacy`). */
  const model = (value?: string | null) => {
    const key = value ? namedKey(models, value) : undefined;
    return key ? t(`powerplayTerms.model.${key}`) : t('common:status.unknown');
  };
  return { state, event, detail, model };
}
