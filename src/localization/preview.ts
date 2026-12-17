import type { LanguagePreferences } from '../lib/generated/LanguagePreferences';
import type { LocalizationSnapshot } from '../lib/generated/LocalizationSnapshot';
import { defaultPreferences, isPreferences } from './contract';
import { browserLocale, englishLocale, isLocale, localeInfo } from './locale-registry';

export const previewLanguageKey = 'preview:localization_v1';

export function previewLanguage(): LocalizationSnapshot {
  let stored: unknown;
  try {
    stored = JSON.parse(localStorage.getItem(previewLanguageKey) ?? 'null');
  } catch {
    // WHY: a malformed simulator preference must not prevent the browser preview from opening.
  }
  const preferences = isPreferences(stored) ? stored : defaultPreferences(true);
  const detected = browserLocale(navigator.languages);
  const preferred =
    preferences.applicationMode === 'manual' ? preferences.applicationLocale : detected;
  const preferredLocale = isLocale(preferred) ? preferred : englishLocale;
  const speech = preferences.speechMode === 'manual' ? preferences.speechLocale : preferredLocale;
  const speechLocale = isLocale(speech) ? speech : englishLocale;
  const revision =
    stored &&
    typeof stored === 'object' &&
    'revision' in stored &&
    typeof stored.revision === 'number' &&
    Number.isSafeInteger(stored.revision) &&
    stored.revision >= 1
      ? stored.revision
      : 1;
  return {
    revision,
    preferences,
    preferredLocale,
    applicationLocale: preferredLocale,
    speechLocale,
    supertonicCode: localeInfo(speechLocale).supertonicCode,
    speechImplemented: localeInfo(speechLocale).speechImplemented,
    preview: true,
  };
}

export function savePreviewLanguage(preferences: LanguagePreferences): LocalizationSnapshot {
  if (!isPreferences(preferences)) throw new Error('Choose a supported language');
  const current = previewLanguage();
  localStorage.setItem(
    previewLanguageKey,
    JSON.stringify({
      ...preferences,
      revision: current.revision + 1,
    }),
  );
  return previewLanguage();
}
