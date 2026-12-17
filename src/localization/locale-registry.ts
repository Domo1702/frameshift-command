import registry from './registry.json';

export const englishLocale = 'en-GB';
export type LocaleId = keyof typeof registry;
export const locales = Object.keys(registry).filter(isLocale);

export function isLocale(value: unknown): value is LocaleId {
  return typeof value === 'string' && Object.hasOwn(registry, value);
}

export function localeInfo(locale: LocaleId) {
  return registry[locale];
}

/** Used by the browser simulator. The desktop receives the resolved locale from Rust. */
export function browserLocale(languages: readonly string[]): LocaleId {
  for (const value of languages) {
    const tag = value.trim().toLowerCase();
    // WHY: match the desktop's alias rules while rejecting malformed browser preference tags.
    if (tag.length > 80 || !/^[a-z]{2,3}(?:[-_][a-z0-9]{1,8})*$/.test(tag)) continue;
    const language = tag.split(/[-_]/, 1)[0];
    const found = locales.find((locale) => registry[locale].osAliases.includes(language));
    if (found) return found;
  }
  return englishLocale;
}
