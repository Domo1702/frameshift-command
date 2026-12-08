import type { LanguagePreferences } from '../lib/generated/LanguagePreferences';
import type { LocalizationSnapshot } from '../lib/generated/LocalizationSnapshot';
import { englishLocale, isLocale, localeInfo } from './locale-registry';

export const localeEvent = 'localization-changed';

export function defaultPreferences(fresh: boolean): LanguagePreferences {
  return {
    applicationMode: fresh ? 'system' : 'manual',
    applicationLocale: englishLocale,
    speechMode: 'application',
    speechLocale: englishLocale,
  };
}

export function isPreferences(value: unknown): value is LanguagePreferences {
  return (
    !!value &&
    typeof value === 'object' &&
    'applicationMode' in value &&
    (value.applicationMode === 'game' ||
      value.applicationMode === 'system' ||
      value.applicationMode === 'manual') &&
    'applicationLocale' in value &&
    isLocale(value.applicationLocale) &&
    'speechMode' in value &&
    (value.speechMode === 'application' || value.speechMode === 'manual') &&
    'speechLocale' in value &&
    isLocale(value.speechLocale)
  );
}

export function isSnapshot(value: unknown): value is LocalizationSnapshot {
  if (
    !value ||
    typeof value !== 'object' ||
    !(
      'revision' in value &&
      typeof value.revision === 'number' &&
      Number.isSafeInteger(value.revision) &&
      value.revision >= 0
    ) ||
    !('preferences' in value && isPreferences(value.preferences)) ||
    !('preferredLocale' in value && isLocale(value.preferredLocale)) ||
    !('applicationLocale' in value && isLocale(value.applicationLocale)) ||
    !('speechLocale' in value && isLocale(value.speechLocale)) ||
    !('supertonicCode' in value && typeof value.supertonicCode === 'string') ||
    !('speechImplemented' in value && typeof value.speechImplemented === 'boolean') ||
    !('preview' in value && typeof value.preview === 'boolean')
  )
    return false;
  const speech = localeInfo(value.speechLocale);
  return (
    value.supertonicCode === speech.supertonicCode &&
    value.speechImplemented === speech.speechImplemented
  );
}

export const englishSnapshot: LocalizationSnapshot = {
  revision: 0,
  preferences: defaultPreferences(false),
  preferredLocale: englishLocale,
  applicationLocale: englishLocale,
  speechLocale: englishLocale,
  supertonicCode: localeInfo(englishLocale).supertonicCode,
  speechImplemented: true,
  preview: false,
};
