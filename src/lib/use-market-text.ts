import { useTranslation } from 'react-i18next';
import { ageLabel, type MarketRow } from './markets';
import { localizedText } from './localized-text';
import { english } from '../localization/catalogues';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
import { namedKey, spelledOut } from '../localization/game-text';

const categories = english.trade.searchTerms.category;
const sources = english.trade.searchTerms.source;
/** Words for market values: commodity names and categories, where a price came from, landing pads. */
export function useMarketText() {
  const { t, i18n } = useTranslation(['trade', 'common']);
  const locale = useGameTermLocale();
  /** A commodity row's name in the display language. */
  const commodity = (row: Pick<MarketRow, 'commodity' | 'commodityId'>) =>
    gameLabel(locale, 'commodity', row.commodityId ?? row.commodity, row.commodity);
  /** A commodity category as the catalogue files it (`Legal Drugs`, `NonMarketable`). */
  const category = (value: string) => {
    const key = namedKey(categories, value);
    return key ? t(`searchTerms.category.${key}`) : spelledOut(value);
  };
  /** Where a market row came from: the journal, a replay, or a provider named as it is. */
  const source = (value: string) => {
    const key = namedKey(sources, value);
    return key ? t(`searchTerms.source.${key}`) : value;
  };
  /** The largest landing pad, `L`/`M`/`S` as the game writes them. */
  const pad = (value?: string | null) =>
    value && ['S', 'M', 'L'].includes(value) ? value : t('common:status.unknown');
  /** How old a market observation is (`5m`, `2h 10m`, `3d`). */
  const age = (stamp: string | null) => localizedText(i18n, ageLabel(stamp));
  return { commodity, category, source, pad, age };
}
