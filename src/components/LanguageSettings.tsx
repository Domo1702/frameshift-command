import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { desktop } from '../lib/bridge';
import { CommandError } from '../lib/command-error';
import type { LanguagePreferences } from '../lib/generated/LanguagePreferences';
import { loadLibrary } from '../lib/voice-library';
import { englishLocale, isLocale, localeInfo, locales } from '../localization/locale-registry';
import { localizedErrorText } from '../lib/localized-text';
import { localization, useLocalization } from '../localization/session';

export function LanguageSettings() {
  const { t, i18n } = useTranslation(['settings', 'errors']);
  const state = useLocalization();
  const [failure, setFailure] = useState<{ error: unknown }>();
  const library = useQuery({
    queryKey: ['language-voice-availability'],
    queryFn: loadLibrary,
    enabled: desktop,
  });
  const preferences = state.preferences;
  const { applicationLocale, speechLocale, preferredLocale } = state;
  function save(patch: Partial<LanguagePreferences>) {
    setFailure(undefined);
    void localization.save(patch).catch((error: unknown) => setFailure({ error }));
  }
  function languageName(locale: string) {
    return isLocale(locale) ? localeInfo(locale).nativeName : localeInfo('en-GB').nativeName;
  }
  return (
    <div className="settings-disclosure-body">
      <label>
        {t('language.application')}
        <select
          value={preferences.applicationMode}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (value === 'game' || value === 'system' || value === 'manual') {
              save({ applicationMode: value });
            }
          }}
        >
          <option value="game">{t('language.game')}</option>
          <option value="system">{t('language.system')}</option>
          <option value="manual">{t('language.manual')}</option>
        </select>
      </label>
      <p className="subtle">{t('language.systemHelp')}</p>
      {preferences.applicationMode === 'manual' && (
        <label>
          {t('language.manual')}
          <select
            value={preferences.applicationLocale}
            onChange={(event) => {
              const value = event.currentTarget.value;
              if (isLocale(value)) save({ applicationLocale: value });
            }}
          >
            {locales.map((locale) => (
              <option value={locale} key={locale} lang={locale}>
                {localeInfo(locale).nativeName}
              </option>
            ))}
          </select>
        </label>
      )}
      <p role="status">{t('language.display', { language: languageName(applicationLocale) })}</p>
      {isLocale(preferredLocale) && localeInfo(preferredLocale).readiness === 'preview' ? (
        <p className="subtle">{t(state.preview ? 'language.preview' : 'language.pending')}</p>
      ) : (
        // WHY: the five translations ship before a native speaker has reviewed them, and wording problems are fixed
        // as commanders report them (decision 2026-12-09); say so and ask for reports.
        isLocale(preferredLocale) &&
        preferredLocale !== englishLocale && <p className="subtle">{t('language.reviewPending')}</p>
      )}
      <label>
        {t('language.speech')}
        <select
          value={preferences.speechMode === 'application' ? '' : preferences.speechLocale}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (!value) save({ speechMode: 'application' });
            else if (isLocale(value)) save({ speechMode: 'manual', speechLocale: value });
          }}
        >
          <option value="">{t('language.match')}</option>
          {locales.map((locale) => (
            <option value={locale} key={locale} lang={locale}>
              {localeInfo(locale).nativeName +
                (localeInfo(locale).speechImplemented ? '' : ' · ' + t('language.notReady'))}
            </option>
          ))}
        </select>
      </label>
      <p>
        {t('language.speechLanguage', { language: languageName(speechLocale) })}
        {!state.speechImplemented && ' · ' + t('language.notReady')}
      </p>
      <p className="subtle">
        {t('language.voice')} · {library.data?.packId ?? ''}{' '}
        {library.data?.installed && library.data.runtimeUpgradeAvailable && speechLocale !== 'en-GB'
          ? t('language.runtimeUpdateRequired')
          : library.data?.installed
            ? t('language.available')
            : desktop && library.isPending
              ? t('language.voiceLoading')
              : t('language.modelMissing')}
      </p>
      {failure && (
        <p role="alert">
          {failure.error instanceof CommandError && failure.error.presentation
            ? localizedErrorText(i18n, failure.error)
            : t('errors:languageSave')}
        </p>
      )}
    </div>
  );
}
