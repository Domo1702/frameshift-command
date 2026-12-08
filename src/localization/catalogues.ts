import combat from './locales/en-GB/combat.json';
import commander from './locales/en-GB/commander.json';
import common from './locales/en-GB/common.json';
import dashboard from './locales/en-GB/dashboard.json';
import engineering from './locales/en-GB/engineering.json';
import errors from './locales/en-GB/errors.json';
import exobiology from './locales/en-GB/exobiology.json';
import exploration from './locales/en-GB/exploration.json';
import mining from './locales/en-GB/mining.json';
import navigation from './locales/en-GB/navigation.json';
import notifications from './locales/en-GB/notifications.json';
import overlay from './locales/en-GB/overlay.json';
import powerplay from './locales/en-GB/powerplay.json';
import settings from './locales/en-GB/settings.json';
import speech from './locales/en-GB/speech.json';
import trade from './locales/en-GB/trade.json';
import { englishLocale, type LocaleId } from './locale-registry';

export const english = {
  combat,
  commander,
  common,
  dashboard,
  engineering,
  errors,
  exobiology,
  exploration,
  mining,
  navigation,
  notifications,
  overlay,
  powerplay,
  settings,
  speech,
  trade,
};
export type Namespace = keyof typeof english;
export const namespaces = Object.keys(english);

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: typeof english;
    strictKeyChecks: true;
    returnNull: false;
  }
}

export const bundles = import.meta.glob<unknown>('./locales/*/*.json', {
  import: 'default',
  eager: true,
});

type Catalogue = { [key: string]: Catalogue | string };

export function speechPreviewSample(locale: LocaleId) {
  const catalogue = bundles[`./locales/${locale}/speech.json`];
  if (!isCatalogue(catalogue)) return '';
  const { preview } = catalogue;
  return preview && typeof preview !== 'string' && typeof preview.customSample === 'string'
    ? preview.customSample
    : '';
}

export function isCatalogue(value: unknown): value is Catalogue {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length > 0 &&
    Object.values(value).every(
      (entry: unknown) =>
        (typeof entry === 'string' && entry.trim().length > 0) || isCatalogue(entry),
    )
  );
}

export function readCatalogues(locale: LocaleId, report: (key: string) => void) {
  if (locale === englishLocale) return english;
  const catalogues: Record<string, Catalogue> = {};
  for (const ns of namespaces) {
    const resource = bundles['./locales/' + locale + '/' + ns + '.json'];
    // WHY: incomplete Preview packs can omit a namespace and inherit the English bundle.
    if (resource === undefined) continue;
    if (isCatalogue(resource)) catalogues[ns] = resource;
    else report('unusable-catalogue:' + locale + ':' + ns);
  }
  return catalogues;
}

function accent(text: string): string {
  return text.replace(/[aeiouAEIOU]/g, (ch) => {
    const letters = 'aeiouAEIOU';
    return ('áéíóúÁÉÍÓÚ'[letters.indexOf(ch)] ?? ch).repeat(2);
  });
}

export function pseudoText(value: string): string {
  const tokens = value.split(/(\{\{[^{}]+\}\}|<[^>]+>)/);
  return '⟦' + tokens.map((part, i) => (i % 2 ? part : accent(part))).join('') + '⟧';
}

export function pseudoCatalogue(tree: Catalogue): Catalogue {
  return Object.fromEntries(
    Object.entries(tree).map(([key, entry]) => [
      key,
      typeof entry === 'string' ? pseudoText(entry) : pseudoCatalogue(entry),
    ]),
  );
}
