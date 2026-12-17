import { speechPreviewSample } from '../localization/catalogues';
import { fromKeys, isOneOf, keysOf } from '../lib/closed-sets';
import { useLocalization } from '../localization/session';
import { isLocale } from '../localization/locale-registry';
import { messageText, readLocalizedMessage } from '../localization/messages';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { open } from '@tauri-apps/plugin-dialog';
import { command } from '../lib/bridge';
import type { CommandName } from '../lib/generated/commands';
import type { TFunction } from 'i18next';
import { localizedErrorText } from '../lib/localized-text';
import {
  configureVoice,
  voiceCategories,
  type VoiceStatus,
  type VoiceCategory,
} from '../lib/voice';
import {
  filterVoices,
  voiceBytes,
  withVoiceAssignment,
  type LibraryStatus,
  supertonicVoicePrefix,
} from '../lib/voice-library';
/**
 * `Setup` displays the pack installation controls before a voice is available.
 */
export type VoiceSection = 'Setup' | 'General' | 'Voice Assignments' | 'Voice Library' | 'Advanced';
/** The recommended (default) voice per category, by name: `HGE: Draven, rate +3 · Exobiology: Emma · ...`. */
function recommendedSummary(status: VoiceStatus, l10n: TFunction<'settings'>) {
  return voiceCategories
    .map((c) => {
      const { voice, rate } = status.defaultProfiles[c];
      const values = {
        category: l10n(`settingsTerms.voiceCategory.${c}`),
        voice:
          status.catalog.voices.find((v) => v.id === voice)?.name.split(' · ')[0] ??
          l10n('settingsTerms.voice.selectedVoice'),
        rate: `${rate > 0 ? '+' : ''}${rate}`,
      };
      return rate
        ? l10n('settingsTerms.voice.recommendedRate', values)
        : l10n('settingsTerms.voice.recommended', values);
    })
    .join(' · ');
}
/** The voice catalogue's filter values (`Male`, `installed`), by their catalogue word. */
const filterOptions = {
  gender: [
    ['Male', 'male'],
    ['Female', 'female'],
  ],
  language: [
    ['English', 'english'],
    ['Multilingual', 'multilingual'],
  ],
  accent: [
    ['American', 'american'],
    ['British', 'british'],
  ],
  availability: [
    ['installed', 'installed'],
    ['download', null],
  ],
} as const;
type OptionWord = Exclude<(typeof filterOptions)[keyof typeof filterOptions][number][1], null>;
const optionWords: Readonly<Record<string, OptionWord>> = Object.fromEntries(
  Object.values(filterOptions)
    .flat()
    .flatMap(([value, key]) => (key ? [[value, key]] : [])),
);
/** The backend's install phases, by their catalogue word; any other phase reads as work in progress. */
const phaseKeys: Readonly<Record<string, 'downloading' | 'verifying'>> = {
  Downloading: 'downloading',
  'Verifying and extracting': 'verifying',
};
export function VoiceLibrary({
  library,
  status,
  section,
  refresh,
  speechImplemented,
}: {
  library: LibraryStatus | null;
  status: VoiceStatus;
  section: VoiceSection;
  refresh: () => Promise<void>;
  speechImplemented: boolean;
}) {
  const { t: l10n, i18n } = useTranslation('settings');
  const { speechLocale } = useLocalization();
  const libraryError = readLocalizedMessage(library?.errorPresentation);
  const sampleDefault = isLocale(speechLocale) ? speechPreviewSample(speechLocale) : '';
  const speechAvailable =
    speechImplemented && !(library?.runtimeUpgradeAvailable && speechLocale !== 'en-GB');
  const [search, setSearch] = useState(''),
    [filters, setFilters] = useState<Record<string, string>>({}),
    [sample, setSample] = useState<string>(),
    [category, setCategory] = useState<VoiceCategory>('hge'),
    [error, setError] = useState(''),
    [pending, setPending] = useState(false);
  async function action(name: CommandName, args: Record<string, unknown> = {}) {
    setPending(true);
    setError('');
    try {
      await command(name, args);
      await refresh();
    } catch (e) {
      setError(localizedErrorText(i18n, e));
    } finally {
      setPending(false);
    }
  }
  const voices = filterVoices(library?.voices ?? [], search, filters);
  const assign = (voice: string) =>
    configureVoice({
      ...status.settings,
      profiles: {
        ...status.settings.profiles,
        [category]: withVoiceAssignment(status.settings.profiles[category], voice),
      },
    });
  const pack = library && (
    <section
      className="voice-pack"
      aria-label={l10n('voiceLibrary.accessible.supertonicVoicePack')}
    >
      <div>
        <h3>{l10n('voiceLibrary.heading.supertonicLocalNeural')}</h3>
        <p>{l10n('voiceLibrary.text.voicesSharedElite')}</p>
        <p className="subtle">
          {l10n('voiceLibrary.message.sharedDownload', {
            value: voiceBytes(library.downloadBytes),
            value2: ' ',
            value3: voiceBytes(library.installedBytes),
          })}
        </p>
      </div>
      <strong>
        {library.installed
          ? l10n('voiceLibrary.text.verifiedInstalled')
          : library.present
            ? l10n('voiceLibrary.text.packRequiresVerification')
            : l10n('voiceLibrary.text.notInstalled')}
      </strong>
      <div className="button-row">
        {(!library.present || library.runtimeUpgradeAvailable) && (
          <button
            disabled={pending || library.busy}
            onClick={() => void action('voice_library_install')}
          >
            {l10n(
              library.runtimeUpgradeAvailable
                ? 'language.runtimeUpdateAction'
                : 'voiceLibrary.action.downloadInstallSupertonic',
            )}
          </button>
        )}
        {(!library.present || library.runtimeUpgradeAvailable) && (
          <button
            disabled={pending || library.busy}
            onClick={() =>
              void (async () => {
                const files = await open({
                  multiple: !library.runtimeUpgradeAvailable,
                  filters: [{ name: 'Official Supertonic/runtime archives', extensions: ['bz2'] }],
                });
                if (files)
                  await action('voice_library_install', {
                    archives: Array.isArray(files) ? files : [files],
                  });
              })().catch((e) => setError(localizedErrorText(i18n, e)))
            }
          >
            {l10n(
              library.runtimeUpgradeAvailable
                ? 'language.runtimeImportAction'
                : 'voiceLibrary.action.importOriginalArchives',
            )}
          </button>
        )}
        {library.present && (
          <button
            disabled={pending || library.busy}
            onClick={() => void action('voice_library_maintain', { action: 'verify' })}
          >
            {l10n('voiceLibrary.action.verifyPack')}
          </button>
        )}
        {library.present && (
          <button
            disabled={pending || library.busy}
            onClick={() => void action('voice_library_maintain', { action: 'remove' })}
          >
            {l10n('voiceLibrary.action.removeUnusedPack')}
          </button>
        )}
        {library.busy && (
          <button onClick={() => void action('voice_library_cancel')}>
            {l10n('voiceLibrary.action.cancelInstallation')}
          </button>
        )}
      </div>
      {library.progress && library.progress.phase !== 'Installed' && (
        <div role="status">
          <span>
            {l10n(`settingsTerms.voicePhase.${phaseKeys[library.progress.phase] ?? 'working'}`)}
          </span>
          <progress
            aria-label={l10n('voiceLibrary.accessible.voicePackProgress')}
            value={library.progress.done}
            max={library.progress.total || 1}
          />
        </div>
      )}
      {library.error && (
        <p className="error-text">
          {libraryError && isLocale(i18n.language)
            ? messageText(i18n, i18n.language, libraryError)
            : library.error}
        </p>
      )}
      <details className="subtle">
        <summary>{l10n('voiceLibrary.text.importDetailsSources')}</summary>
        <p>
          {l10n('voiceLibrary.text.installOnlyRequest')}{' '}
          <a
            href="https://github.com/k2-fsa/sherpa-onnx/tree/v1.13.8"
            target="_blank"
            rel="noreferrer"
          >
            {l10n('voiceLibrary.text.sourcesLicences')}
          </a>
          {l10n('voiceLibrary.text.fullAttributionSaved')}
        </p>
      </details>
    </section>
  );
  if (section === 'Setup')
    return (
      <div className="voice-library">
        <section className="voice-pack">
          <h3>{l10n('voiceLibrary.heading.installVoiceEngine')}</h3>
          <p>{l10n('voiceLibrary.text.frameshiftSpeaksIts')}</p>
        </section>
        {pack}
      </div>
    );
  return (
    <div className="voice-library">
      {section === 'Voice Library' && (
        <>
          {pack}
          {library?.installed &&
            !library.settings.recommendationsDismissed &&
            voiceCategories.some(
              (c) => !status.settings.profiles[c].voice.startsWith(supertonicVoicePrefix),
            ) && (
              <div className="voice-pack">
                <h3>{l10n('voiceLibrary.heading.recommendedCategoryVoices')}</h3>
                <p>{recommendedSummary(status, l10n)}.</p>
                <button
                  onClick={() => {
                    const recommended = status.defaultProfiles;
                    configureVoice({
                      ...status.settings,
                      profiles: fromKeys(voiceCategories, (c) => ({
                        ...withVoiceAssignment(status.settings.profiles[c], recommended[c].voice),
                        rate: recommended[c].rate,
                      })),
                    });
                    void action('voice_library_configure', {
                      settings: { ...library.settings, recommendationsDismissed: true },
                    });
                  }}
                >
                  {l10n('voiceLibrary.action.applyRecommendedSupertonic')}
                </button>
                <button
                  onClick={() =>
                    void action('voice_library_configure', {
                      settings: { ...library.settings, recommendationsDismissed: true },
                    })
                  }
                >
                  {l10n('voiceLibrary.action.keepMyCurrent')}
                </button>
              </div>
            )}
          <label>
            {l10n('voiceLibrary.text.sampleText')}
            <textarea
              aria-label={l10n('voiceLibrary.accessible.voiceSampleText')}
              maxLength={350}
              value={sample ?? sampleDefault}
              onChange={(e) => setSample(e.target.value)}
            />
          </label>
          <div className="voice-library-filters">
            <label>
              {l10n('voiceLibrary.text.searchVoices')}
              <input
                aria-label={l10n('voiceLibrary.accessible.searchVoices')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            {keysOf(filterOptions).map((key) => (
              <label key={key}>
                {l10n(`settingsTerms.voiceFilter.${key}`)}
                <select
                  aria-label={l10n(`settingsTerms.voiceFilterAccessible.${key}`)}
                  value={filters[key] ?? ''}
                  onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
                >
                  <option value="">{l10n('voiceLibrary.option.all')}</option>
                  {filterOptions[key].map(([value, word]) => (
                    <option key={value} value={value}>
                      {word
                        ? l10n(`settingsTerms.voiceOption.${word}`)
                        : l10n('voiceLibrary.option.availableDownload')}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              {l10n('voiceLibrary.text.assign')}
              <select
                aria-label={l10n('voiceLibrary.accessible.libraryAssignmentCategory')}
                value={category}
                onChange={(e) => {
                  if (isOneOf(voiceCategories, e.target.value)) setCategory(e.target.value);
                }}
              >
                {voiceCategories.map((c) => (
                  <option key={c} value={c}>
                    {l10n(`settingsTerms.voiceCategory.${c}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="subtle">
            {l10n('voiceLibrary.message.voicesPreviewingNever', { length: voices.length })}
          </p>
          <div
            className="voice-browser"
            aria-label={l10n('voiceLibrary.accessible.availableVoices')}
          >
            {voices.map((v) => (
              <article className="voice-card" key={v.id}>
                <div>
                  <strong>{v.name}</strong>
                  <p>
                    {[v.provider, v.language, v.accent, v.gender]
                      .filter(Boolean)
                      .map((word) =>
                        Object.hasOwn(optionWords, word)
                          ? l10n(`settingsTerms.voiceOption.${optionWords[word]}`)
                          : word,
                      )
                      .join(' · ')}
                  </p>
                  <small>
                    {v.installed
                      ? l10n('voiceLibrary.text.installedPreviewAvailable')
                      : l10n('voiceLibrary.text.downloadSharedPack', {
                          value: voiceBytes(v.downloadBytes ?? 0),
                        })}
                  </small>
                </div>
                <div className="button-row">
                  <button
                    disabled={
                      !v.installed ||
                      !speechAvailable ||
                      pending ||
                      !(sample ?? sampleDefault).trim()
                    }
                    onClick={() => void action('voice_sample', { voice: v.id, text: sample ?? '' })}
                  >
                    {l10n('voiceLibrary.action.playSample')}
                    <span className="sr-only"> · {v.name}</span>
                  </button>
                  <button disabled={!v.installed} onClick={() => assign(v.id)}>
                    {l10n('voiceLibrary.message.assign', {
                      category: l10n(`settingsTerms.voiceCategory.${category}`),
                    })}
                  </button>
                </div>
              </article>
            ))}
            {!voices.length && <p>{l10n('voiceLibrary.text.noVoicesMatch')}</p>}
          </div>
        </>
      )}
      {section === 'Advanced' && library && (
        <>
          <section className="voice-pack">
            <h3>{l10n('voiceLibrary.heading.cpuInferenceGeneration')}</h3>
            <p>{l10n('voiceLibrary.text.oneLowPriority')}</p>
            <div className="voice-general">
              {(['threads', 'timeoutSeconds', 'cacheMb'] as const).map((key) => (
                <label key={key}>
                  {l10n(`settingsTerms.voiceEngine.${key}`)}
                  <input
                    type="number"
                    min={key === 'threads' ? 1 : key === 'timeoutSeconds' ? 3 : 0}
                    max={key === 'threads' ? 4 : key === 'timeoutSeconds' ? 15 : 512}
                    value={library.settings[key]}
                    onChange={(e) =>
                      void action('voice_library_configure', {
                        settings: { ...library.settings, [key]: Number(e.target.value) },
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </section>
          <section className="voice-pack">
            <h3>{l10n('voiceLibrary.heading.storage')}</h3>
            <p className="voice-path">{library.root}</p>
            <p>
              {l10n('voiceLibrary.message.audioCache', { value: voiceBytes(library.cacheBytes) })}
            </p>
            <div className="button-row">
              <button
                disabled={pending || library.busy}
                onClick={() => void action('voice_library_maintain', { action: 'clear-cache' })}
              >
                {l10n('voiceLibrary.action.clearAudioCache')}
              </button>
              <button
                disabled={pending || library.busy}
                onClick={() =>
                  void (async () => {
                    const folder = await open({ directory: true, multiple: false });
                    if (typeof folder === 'string')
                      await action('voice_library_configure', {
                        folder,
                        settings: library.settings,
                      });
                  })().catch((e) => setError(localizedErrorText(i18n, e)))
                }
              >
                {l10n('voiceLibrary.action.chooseModelStorage')}
              </button>
            </div>
            <p className="subtle">{l10n('voiceLibrary.text.createsDedicatedManaged')}</p>
          </section>
          <section className="voice-pack">
            <h3>{l10n('voiceLibrary.heading.lastGenerationDiagnostics')}</h3>
            {library.metrics ? (
              <p>
                {library.metrics.cacheHit
                  ? l10n('voiceLibrary.text.cachedAudio')
                  : l10n('voiceLibrary.text.generationMs', {
                      value: library.metrics.generationMs ?? 0,
                    })}{' '}
                {l10n('voiceLibrary.text.peakGeneratorMemory')}{' '}
                {library.metrics.peakWorkingSetBytes
                  ? voiceBytes(library.metrics.peakWorkingSetBytes)
                  : l10n('voiceLibrary.text.notMeasuredFor')}{' '}
                {l10n('voiceLibrary.text.modelReleased')}
              </p>
            ) : (
              <p>{l10n('voiceLibrary.text.noNeuralGeneration')}</p>
            )}
            <p className="subtle">{l10n('voiceLibrary.text.measurementsDescribePc')}</p>
          </section>
        </>
      )}
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
