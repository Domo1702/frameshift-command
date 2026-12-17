import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { hasKey } from './closed-sets';
import { formatNumber } from './utils';
import { engineeringTypeModule, isPlannerList, type PlannerValue } from './engineer-planner';
import type { EngineerAccess } from './generated/EngineerAccess';
import { useModuleNames } from './use-module-names';
import { localizedText } from './localized-text';
import { englishLocale } from '../localization/locale-registry';
import {
  gameLabel,
  miningGameLabel,
  useGameTermLocale,
} from '../localization/terminology/presentation';

const progressKeys = {
  Known: 'status.progress.known',
  Invited: 'status.progress.invited',
  Acquainted: 'status.progress.acquainted',
  Unlocked: 'status.progress.unlocked',
  Barred: 'status.progress.barred',
  Unknown: 'status.progress.unknown',
} as const satisfies Record<EngineerAccess, string>;

/**
 * The engineering screens' words in the display language: planner copy with the game terms in it, an engineering
 * type the reference names (`Frame Shift Drive`) by its game name, and an engineer's recorded access.
 */
export function useEngineeringCopy() {
  const { t: l10n, i18n } = useTranslation('engineering');
  const locale = useGameTermLocale();
  const names = useModuleNames();
  return useMemo(() => {
    const english = locale === englishLocale;
    function text(value: PlannerValue): string {
      if (typeof value !== 'object') return String(value);
      if (isPlannerList(value)) return value.map(text).join(', ');
      if ('key' in value)
        return localizedText(i18n, {
          key: value.key,
          values: Object.fromEntries(
            Object.entries(value.values ?? {}).map(([k, v]) => [k, text(v)]),
          ),
        });
      if ('good' in value) {
        if (english) return value.good;
        return value.material
          ? gameLabel(locale, 'material', value.id, value.good)
          : miningGameLabel(locale, value.id, value.good);
      }
      if ('blueprint' in value) return names.blueprint(value.blueprint, value.english);
      if ('number' in value) return formatNumber(value.number);
      return english
        ? value.combatRank
        : gameLabel(locale, 'combatRank', value.combatRank, value.combatRank);
    }
    const type = (name: string) => {
      const module = engineeringTypeModule(name);
      if (module) return names.name(module);
      // Armour is no module kind; the specialty word names it.
      return name === 'Armour' ? l10n('engineerReference.specialty.bh') : name;
    };
    const progress = (status: string) =>
      hasKey(progressKeys, status) ? l10n(progressKeys[status]) : l10n(progressKeys.Unknown);
    return { text, type, progress, blueprint: names.blueprint };
  }, [i18n, l10n, locale, names]);
}
