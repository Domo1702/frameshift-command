import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { componentName } from './catalog';
import { localizedText } from './localized-text';
import { localizedComponentName, mountText, type ModuleNames } from './module-names';
import { gameNames, learnedNames } from './voice-game-names';
import { englishLocale, type LocaleId } from '../localization/locale-registry';
import { useGameTermLocale } from '../localization/terminology/presentation';
import { resolveGameTerm } from '../localization/terminology/resolve';

/** Names learned are re-read after this long, so a module bought while FrameShift runs gets its game name. */
const learnedFreshMs = 60_000;

/**
 * Names modules in FrameShift's display language: the name the game wrote in journals of that language, else
 * EDDI's translation, else the English label. Until the journal names are read, or when they cannot be, EDDI's.
 */
export function useModuleNames(): ModuleNames {
  const locale = useGameTermLocale();
  const { i18n } = useTranslation();
  const { data: learned } = useQuery({
    queryKey: ['learned-names', locale],
    queryFn: () => learnedNames(locale),
    staleTime: learnedFreshMs,
    enabled: locale !== englishLocale,
  });
  return useMemo(() => {
    const blueprint: ModuleNames['blueprint'] = (id, english) => blueprintName(locale, id, english);
    const mount: ModuleNames['mount'] = (code) => mountText(code, locale);
    if (locale === englishLocale)
      return {
        label: componentName,
        name: (module) => module.name,
        blueprint,
        mount,
      };
    // WHY: names still loading, or that could not be read (learnedNames reported why), leave EDDI's to name them.
    const names = gameNames(locale, learned ?? []);
    return {
      label: (value) =>
        localizedComponentName(value, locale, names, (text) => localizedText(i18n, text)),
      name: (module) =>
        (module.edID != null && names('module', String(module.edID), '')) ||
        names('module', module.symbol, module.name),
      blueprint,
      mount,
    };
  }, [locale, learned, i18n]);
}

/** A blueprint in `locale` when a translation exists, else `english`. */
function blueprintName(locale: LocaleId, id: string | null | undefined, english: string) {
  if (locale === englishLocale || !id) return english;
  const resolved = resolveGameTerm('blueprint', id, locale, { fallback: english });
  return resolved.status === 'resource' ? resolved.label : english;
}
