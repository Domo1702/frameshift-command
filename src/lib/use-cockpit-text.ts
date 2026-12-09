import { useTranslation } from 'react-i18next';
import { numeric } from './operations';
import { shipName } from './catalog';
import { useDisplayFormat } from '../localization/use-display-format';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';

/** Times of day and credit amounts in the display language, with the catalogue's words for a missing one. */
export function useCockpitFormat() {
  const { t: l10n } = useTranslation('combat');
  const format = useDisplayFormat();
  return {
    observed: (stamp?: string) =>
      stamp ? format.timeOfDay(stamp) : l10n('format.timeUnavailable'),
    credits: (n: unknown) =>
      numeric(n) ? format.credits(Math.round(n)) : l10n('format.valueUnavailable'),
  };
}
/** A hull's name in the display language; `fallback` when the commander has no ship on record. */
export function useShipLabel() {
  const termLocale = useGameTermLocale();
  return (symbol: unknown, fallback: string) =>
    typeof symbol === 'string' && symbol
      ? gameLabel(termLocale, 'ship', symbol, shipName(symbol))
      : fallback;
}
/** A commodity (`$lowtemperaturediamond_name;`, `platinum`) in the display language. */
export function useCommodityLabel() {
  const termLocale = useGameTermLocale();
  return (symbol: unknown, english: string) =>
    typeof symbol === 'string' && symbol
      ? gameLabel(termLocale, 'commodity', symbol, english)
      : english;
}
