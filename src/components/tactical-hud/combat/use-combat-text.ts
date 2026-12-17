import { useTranslation } from 'react-i18next';
import { useDisplayFormat } from '../../../localization/use-display-format';

/** The panel's words and its credit, time, figure and percentage readings, in the display language. */
export function useCombatText() {
  const { t: l10n } = useTranslation(['combat', 'common']);
  const format = useDisplayFormat();
  const unreported = l10n('combatIntelligence.text.unreported');
  return {
    l10n,
    unreported,
    unavailable: l10n('combatIntelligence.text.unavailable'),
    fixed: format.fixed,
    credits: (value: number | null | undefined) =>
      value == null ? l10n('combatIntelligence.text.unconfirmed') : format.credits(value),
    moment: (value: number | string | null | undefined) =>
      value == null ? unreported : format.timestamp(value),
    /** A 0 to 100 percentage, in whole percent. */
    percent: (value: number | null | undefined) =>
      value == null ? unreported : format.percentage(value, 0),
  };
}
