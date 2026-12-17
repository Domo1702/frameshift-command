import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { english, namespaces, pseudoCatalogue, readCatalogues } from './catalogues';
import { englishLocale, locales, type LocaleId } from './locale-registry';

export function localizationDiagnostics(enabled: boolean) {
  const reported = new Set<string>();
  return (key: string) => {
    if (!enabled || reported.size >= 100 || reported.has(key)) return;
    reported.add(key);
    console.warn('Localization:', key);
  };
}

export function createTranslator(diagnostics = localizationDiagnostics(import.meta.env.DEV)) {
  const engine = createInstance().use(initReactI18next);
  const loaded = new Set<LocaleId>();
  return {
    engine,
    initialize: async (locale: LocaleId, pseudo = false) => {
      const resources = {
        [englishLocale]: pseudo ? pseudoCatalogue(english) : english,
        ...(locale !== englishLocale && { [locale]: readCatalogues(locale, diagnostics) }),
      };
      await engine.init({
        resources,
        lng: locale,
        defaultNS: 'common',
        ns: namespaces,
        fallbackLng: englishLocale,
        supportedLngs: locales,
        load: 'currentOnly',
        returnNull: false,
        returnEmptyString: false,
        interpolation: { escapeValue: false },
        missingInterpolationHandler: (_text, match: RegExpMatchArray) => {
          diagnostics('missing-argument:' + (match[1]?.trim() ?? 'unknown'));
          return '—';
        },
        parseMissingKeyHandler: (key) => {
          diagnostics('missing:' + key);
          return '—';
        },
        react: { useSuspense: false },
      });
      loaded.add(englishLocale);
      loaded.add(locale);
    },
    change: async (locale: LocaleId) => {
      if (!loaded.has(locale)) {
        for (const [ns, data] of Object.entries(readCatalogues(locale, diagnostics))) {
          engine.addResourceBundle(locale, ns, data);
        }
        loaded.add(locale);
      }
      if (engine.language !== locale) await engine.changeLanguage(locale);
    },
  };
}

export const translator = createTranslator();
