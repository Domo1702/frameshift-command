import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { Volume2, Square, RefreshCw } from 'lucide-react';
import { desktop } from '../lib/bridge';
import { useLocalization } from '../localization/session';
import {
  configureVoice,
  loadVoiceStatus,
  useVoice,
  voiceAction,
  voiceCategories,
  type VoiceCategory,
  type VoiceSettings,
} from '../lib/voice';
import './voice-settings.css';
import { VoiceLibrary, type VoiceSection } from './VoiceLibrary';
import { loadLibrary, withVoiceAssignment, type LibraryStatus } from '../lib/voice-library';

/** The settings sections, by the id each is stored under. */
const sectionKeys = {
  General: 'general',
  'Voice Assignments': 'assignments',
  'Voice Library': 'library',
  Advanced: 'advanced',
} as const satisfies Record<Exclude<VoiceSection, 'Setup'>, string>;
const styles: Record<VoiceCategory, string> = {
  hge: 'Calm, authoritative',
  exobiology: 'Scientific, clear',
  mining: 'Confident, informative',
  other: 'Neutral ship computer',
};
const options: Record<VoiceCategory, [string, string][]> = {
  hge: [
    ['hgeConfirmed', 'Confirmed HGEs'],
    ['hgePredicted', 'Predicted HGE opportunities'],
    ['hgeExpiring', 'Expiring confirmed signals'],
  ],
  exobiology: [
    ['bioSignals', 'Biological signals'],
    ['bioSpecies', 'Speak supported species names'],
    ['bioSamples', 'Genetic samples'],
    ['bioAnalysis', 'Completed analysis'],
    ['bioHighValue', 'High-value findings'],
  ],
  mining: [
    ['miningConfirmed', 'Confirmed hotspots'],
    ['miningPristine', 'Confirmed pristine reserves'],
    ['miningCommunity', 'Community-reported prospects'],
    ['miningOperations', 'Live mining cockpit alerts (opt-in)'],
  ],
  other: [
    ['powerplayImportant', 'Important confirmed Powerplay events'],
    ['combatOperations', 'Combat cockpit alerts (opt-in)'],
    ['navigationAnnouncements', 'Navigation guidance (opt-in)'],
  ],
};
export function VoiceSettingsPanel() {
  const { t: l10n } = useTranslation('settings');
  const { speechImplemented, speechLocale } = useLocalization();
  const [section, setSection] = useState<VoiceSection>('General');
  const labels = Object.fromEntries(
    voiceCategories.map((c) => [c, l10n(`settingsTerms.voiceCategory.${c}`)]),
  ) as Record<VoiceCategory, string>;
  const [library, setLibrary] = useState<LibraryStatus | null>(null);
  // WHY: the first screen depends on whether the voices are installed, so nothing is shown until that is known.
  const [libraryChecked, setLibraryChecked] = useState(false);
  const refreshLibrary = async () => {
    try {
      const s = await loadLibrary();
      if (s?.voices) setLibrary(s);
    } catch {
      // WHY: status stays usable when optional pack details cannot be read.
    } finally {
      setLibraryChecked(true);
    }
  };

  const status = useVoice((s) => s.status),
    error = useVoice((s) => s.error),
    pending = useVoice((s) => s.pending);
  useEffect(() => {
    let mounted = true;
    const poll = () => {
      void loadVoiceStatus();
      loadLibrary()
        .then((s) => {
          if (mounted && s?.voices) setLibrary(s);
        })
        .catch(() => {
          // WHY: keep showing the most recent known pack details.
        })
        .finally(() => {
          if (mounted) setLibraryChecked(true);
        });
    };
    poll();
    const t = setInterval(poll, 1000);
    return () => {
      mounted = false;
      clearInterval(t);
    };
  }, []);
  if (!desktop)
    return <p className="subtle">{l10n('voiceSettingsPanel.text.offlineVoiceAnnouncements')}</p>;
  if (!status || !libraryChecked)
    return <p role="status">{error || l10n('voiceSettingsPanel.text.detectingVoices')}</p>;
  const windows = status.platform === 'windows';
  if (!windows && library && !library.installed)
    return (
      <div className="voice-settings">
        <VoiceLibrary
          library={library}
          status={status}
          section="Setup"
          refresh={refreshLibrary}
          speechImplemented={speechImplemented}
        />
      </div>
    );
  const s = status.settings;
  const runtimeUpdateRequired = library?.runtimeUpgradeAvailable && speechLocale !== 'en-GB';
  const automatic = l10n('settingsTerms.voice.automatic'),
    noVoices = !status.catalog.voices.length || !speechImplemented || runtimeUpdateRequired;
  const patch = (p: Partial<VoiceSettings>) => configureVoice({ ...s, ...p });
  const profile = (category: VoiceCategory, p: Partial<VoiceSettings['profiles'][VoiceCategory]>) =>
    patch({ profiles: { ...s.profiles, [category]: { ...s.profiles[category], ...p } } });
  return (
    <div className="voice-settings">
      <div
        className="voice-subnav"
        role="group"
        aria-label={l10n('voiceSettingsPanel.accessible.voiceSettingsSections')}
      >
        {(
          ['General', 'Voice Assignments', 'Voice Library', 'Advanced'] satisfies VoiceSection[]
        ).map((name) => (
          <button key={name} aria-pressed={section === name} onClick={() => setSection(name)}>
            {l10n(`settingsTerms.voiceSection.${sectionKeys[name]}`)}
          </button>
        ))}
      </div>
      <div className="button-row">
        <button onClick={() => void voiceAction('voice_stop')}>
          <Square size={15} />
          {l10n('voiceSettingsPanel.action.stopPlayback')}
        </button>
      </div>
      {runtimeUpdateRequired && <p role="status">{l10n('language.runtimeUpdateRequired')}</p>}
      {section === 'General' && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={s.enabled}
              onChange={(e) => patch({ enabled: e.target.checked })}
            />
            {l10n('voiceSettingsPanel.text.enableVoiceAnnouncements')}
          </label>
          <p className="subtle">
            {l10n('voiceSettingsPanel.text.supertonicGeneratesAnnouncements')}
          </p>
          <div className="voice-general">
            <label>
              {l10n('voiceSettingsPanel.text.announcementLevel')}
              <select
                aria-label={l10n('voiceSettingsPanel.accessible.voiceAnnouncementLevel')}
                value={s.importantOnly ? 'important' : 'all'}
                onChange={(e) => patch({ importantOnly: e.target.value === 'important' })}
              >
                <option value="important">
                  {l10n('voiceSettingsPanel.option.importantDiscoveriesSamples')}
                </option>
                <option value="all">
                  {l10n('voiceSettingsPanel.option.allEnabledCategories')}
                </option>
              </select>
            </label>
            {windows ? (
              <label>
                {l10n('voiceSettingsPanel.text.speechOutputDevice')}
                <select
                  aria-label={l10n('voiceSettingsPanel.accessible.speechOutputDevice')}
                  value={s.output}
                  onChange={(e) => patch({ output: e.target.value })}
                >
                  <option value="">{l10n('voiceSettingsPanel.option.windowsDefaultOutput')}</option>
                  {s.output && !status.catalog.outputs.some((o) => o.id === s.output) && (
                    <option value={s.output}>
                      {l10n('voiceSettingsPanel.option.selectedOutputUnavailable')}
                    </option>
                  )}
                  {status.catalog.outputs.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="subtle">{l10n('voiceSettingsPanel.text.speechPlaysSystem')}</p>
            )}
            <label>
              {l10n('voiceSettingsPanel.text.masterSpeechVolume')}
              {s.volume}%
              <input
                aria-label={l10n('voiceSettingsPanel.accessible.masterSpeechVolume')}
                type="range"
                min="0"
                max="100"
                value={s.volume}
                onChange={(e) => patch({ volume: Number(e.target.value) })}
              />
            </label>
            <label>
              {l10n('voiceSettingsPanel.text.globalSpeechRate')}
              {s.rate > 0 ? '+' : ''}
              {s.rate}
              <input
                aria-label={l10n('voiceSettingsPanel.accessible.globalSpeechRate')}
                type="range"
                min="-5"
                max="5"
                value={s.rate}
                onChange={(e) => patch({ rate: Number(e.target.value) })}
              />
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={s.suppressRepeats}
              onChange={(e) => patch({ suppressRepeats: e.target.checked })}
            />
            {l10n('voiceSettingsPanel.text.suppressRepeatedAnnouncements')}
          </label>
          {windows && <p className="subtle">{l10n('voiceSettingsPanel.text.onlyApplicationS')}</p>}
          <div className="button-row">
            <button onClick={() => void voiceAction('voice_test', 'other')} disabled={noVoices}>
              <Volume2 size={15} />
              {l10n('voiceSettingsPanel.action.testAnnouncement')}
            </button>
            <button onClick={() => void voiceAction('voice_stop')}>
              <Square size={15} />
              {l10n('voiceSettingsPanel.action.stopSpeaking')}
            </button>
            <button onClick={() => void voiceAction('voice_refresh')}>
              <RefreshCw size={15} />
              {l10n('voiceSettingsPanel.action.refreshVoicesOutputs')}
            </button>
          </div>
        </>
      )}
      {section === 'Voice Assignments' && (
        <div className="voice-profiles">
          {voiceCategories.map((category) => {
            const preferred = l10n(
                category === 'exobiology'
                  ? 'settingsTerms.voiceOption.female'
                  : 'settingsTerms.voiceOption.male',
              ),
              effective = status.profiles[category],
              p = s.profiles[category];
            return (
              <fieldset key={category} data-voice-category={category}>
                <legend>
                  {l10n('voiceSettingsPanel.message.preferred', {
                    value: labels[category],
                    preferred,
                  })}
                </legend>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={s.categories[category]}
                    onChange={(e) =>
                      patch({ categories: { ...s.categories, [category]: e.target.checked } })
                    }
                  />
                  {l10n('voiceSettingsPanel.text.announce')}
                  {labels[category]}
                </label>
                <p className="subtle">
                  {l10n('voiceSettingsPanel.message.voiceCharacterDepends', {
                    value: styles[category],
                  })}
                </p>
                <label>
                  {l10n('voiceSettingsPanel.text.installedVoice')}
                  <select
                    aria-label={l10n('voiceSettingsPanel.accessible.voice', {
                      value: labels[category],
                    })}
                    value={p.voice}
                    onChange={(e) => profile(category, withVoiceAssignment(p, e.target.value))}
                  >
                    <option value="">
                      {l10n('voiceSettingsPanel.message.prefer', {
                        automatic,
                        value2: preferred.toLowerCase(),
                      })}
                    </option>
                    {p.voice && !status.catalog.voices.some((v) => v.id === p.voice) && (
                      <option value={p.voice}>
                        {p.voice === status.defaultProfiles[category].voice &&
                        p.rate === status.defaultProfiles[category].rate &&
                        !library?.installed
                          ? l10n('voiceSettingsPanel.option.defaultSupertonicVoice')
                          : l10n('voiceSettingsPanel.option.requestedVoiceUnavailable')}
                      </option>
                    )}
                    {status.catalog.voices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} · {v.gender || l10n('voiceSettingsPanel.option.genderUnknown')}
                        {v.language ? ` · ${v.language}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="voice-effective">
                  {l10n('voiceSettingsPanel.text.effective')}{' '}
                  {effective
                    ? `${effective.voice.name} · ${effective.voice.gender}`
                    : l10n('voiceSettingsPanel.text.noCompatibleInstalled')}
                </p>
                {effective?.fallback && <p className="voice-warning">{effective.fallback}</p>}
                <div className="voice-sliders">
                  <label>
                    {l10n('voiceSettingsPanel.text.profileVolume')}
                    {p.volume}%
                    <input
                      aria-label={l10n('voiceSettingsPanel.accessible.voiceVolume', {
                        value: labels[category],
                      })}
                      type="range"
                      min="0"
                      max="100"
                      value={p.volume}
                      onChange={(e) => profile(category, { volume: Number(e.target.value) })}
                    />
                  </label>
                  <label>
                    {l10n('voiceSettingsPanel.text.profileRate')}
                    {p.rate > 0 ? '+' : ''}
                    {p.rate}
                    <input
                      aria-label={l10n('voiceSettingsPanel.accessible.voiceRate', {
                        value: labels[category],
                      })}
                      type="range"
                      min="-5"
                      max="5"
                      value={p.rate}
                      onChange={(e) => profile(category, { rate: Number(e.target.value) })}
                    />
                  </label>
                </div>
                <div className="voice-types">
                  {options[category].map(([key, label]) => (
                    <label className="check" key={key}>
                      <input
                        type="checkbox"
                        checked={!!s.options[key]}
                        onChange={(e) =>
                          patch({ options: { ...s.options, [key]: e.target.checked } })
                        }
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <button
                  onClick={() => void voiceAction('voice_test', category)}
                  disabled={noVoices}
                >
                  <Volume2 size={14} />
                  {l10n('voiceSettingsPanel.action.preview')}
                  {labels[category]}
                  {l10n('voiceSettingsPanel.action.voice')}
                </button>
              </fieldset>
            );
          })}
        </div>
      )}
      {['Voice Library', 'Advanced'].includes(section) && (
        <VoiceLibrary
          speechImplemented={speechImplemented}
          library={library}
          status={status}
          section={section}
          refresh={refreshLibrary}
        />
      )}
      <p className="subtle">{l10n('voiceSettingsPanel.text.previewButtonsSpeak')}</p>
      <div aria-live="polite">
        {(error || status.error) && <p className="error-text">{error || status.error}</p>}
        {status.warning && <p className="voice-warning">{status.warning}</p>}
      </div>
      <p className="subtle" role="status">
        {pending
          ? l10n('voiceSettingsPanel.text.savingVoicePreferences')
          : status.active
            ? l10n(
                status.active.test ? 'settingsTerms.voice.preview' : 'settingsTerms.voice.speaking',
                {
                  // The voice's name, never its id (`supertonic:F1`).
                  voice:
                    status.catalog.voices.find((v) => v.id === status.active?.voice)?.name ??
                    l10n('settingsTerms.voice.selectedVoice'),
                },
              )
            : l10n('voiceSettingsPanel.text.queued', {
                value: s.enabled
                  ? l10n('settingsTerms.voice.ready')
                  : l10n('settingsTerms.voice.voiceOff'),
                queued: status.queued,
              })}
      </p>
    </div>
  );
}
