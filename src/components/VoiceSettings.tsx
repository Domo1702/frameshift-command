import { useEffect, useState } from 'react';
import { Volume2, Square, RefreshCw } from 'lucide-react';
import { desktop } from '../lib/bridge';
import {
  configureVoice,
  loadVoiceStatus,
  useVoice,
  voiceAction,
  voiceCategories,
  voiceCategoryLabels as labels,
  type VoiceCategory,
  type VoiceSettings,
} from '../lib/voice';
import './voice-settings.css';
import { VoiceLibrary, type VoiceSection } from './VoiceLibrary';
import {
  loadLibrary,
  supertonicVoicePrefix,
  withVoiceAssignment,
  type LibraryStatus,
} from '../lib/voice-library';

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
  const [section, setSection] = useState<VoiceSection>('General');
  const [library, setLibrary] = useState<LibraryStatus | null>(null);
  // WHY: the first screen depends on whether the voices are installed, so nothing is shown until that is known.
  const [libraryChecked, setLibraryChecked] = useState(false);
  const refreshLibrary = async () => {
    try {
      const s = await loadLibrary();
      if (s?.voices) setLibrary(s);
    } catch {
      // WHY: Windows TTS remains usable if library discovery fails.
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
          // WHY: Windows TTS remains usable if library discovery fails.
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
    return (
      <p className="subtle">
        Offline voice announcements are available in the FrameShift desktop application.
      </p>
    );
  if (!status || !libraryChecked) return <p role="status">{error || 'Detecting voices…'}</p>;
  // WHY: only Windows has system voices and an output list; elsewhere every voice is an installed Supertonic one.
  const windows = status.platform === 'windows';
  // WHY: without system voices there is nothing to configure until the voices are installed, so a first visit
  // shows only the install. Windows voices keep working without the pack, so Windows always shows the settings.
  if (!windows && library && !library.installed)
    return (
      <div className="voice-settings">
        <VoiceLibrary library={library} status={status} section="Setup" refresh={refreshLibrary} />
      </div>
    );
  const s = status.settings;
  const automatic = windows ? 'Windows automatic' : 'Automatic',
    noVoices = !status.catalog.voices.length;
  const patch = (p: Partial<VoiceSettings>) => configureVoice({ ...s, ...p });
  const profile = (category: VoiceCategory, p: Partial<VoiceSettings['profiles'][VoiceCategory]>) =>
    patch({ profiles: { ...s.profiles, [category]: { ...s.profiles[category], ...p } } });
  return (
    <div className="voice-settings">
      <div className="voice-subnav" role="group" aria-label="Voice settings sections">
        {(
          [
            'General',
            'Voice Assignments',
            'Voice Library',
            'Speech Engines',
            'Advanced',
          ] satisfies VoiceSection[]
        ).map((name) => (
          <button key={name} aria-pressed={section === name} onClick={() => setSection(name)}>
            {name}
          </button>
        ))}
      </div>
      <div className="button-row">
        <button onClick={() => void voiceAction('voice_stop')}>
          <Square size={15} />
          Stop Playback
        </button>
      </div>
      {section === 'General' && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={s.enabled}
              onChange={(e) => patch({ enabled: e.target.checked })}
            />
            Enable voice announcements
          </label>
          <p className="subtle">
            Optional Supertonic voices (shared with Elite Intel) and, on Windows, the system voices;
            or the ship’s voice in Elite Intel when Speak through Elite Intel is on. Works while
            FrameShift is minimised and watching live journals. No cloud, subscription or microphone
            access.
          </p>
          <div className="voice-general">
            <label>
              Announcement level
              <select
                aria-label="Voice announcement level"
                value={s.importantOnly ? 'important' : 'all'}
                onChange={(e) => patch({ importantOnly: e.target.value === 'important' })}
              >
                <option value="important">Important discoveries and samples</option>
                <option value="all">All enabled categories</option>
              </select>
            </label>
            {windows ? (
              <label>
                Speech output device
                <select
                  aria-label="Speech output device"
                  value={s.output}
                  onChange={(e) => patch({ output: e.target.value })}
                >
                  <option value="">Windows default output</option>
                  {s.output && !status.catalog.outputs.some((o) => o.id === s.output) && (
                    <option value={s.output}>Selected output unavailable</option>
                  )}
                  {status.catalog.outputs.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="subtle">
                Speech plays on the system default output through pw-play, paplay or aplay. Route it
                in your sound settings.
              </p>
            )}
            <label>
              Master speech volume · {s.volume}%
              <input
                aria-label="Master speech volume"
                type="range"
                min="0"
                max="100"
                value={s.volume}
                onChange={(e) => patch({ volume: Number(e.target.value) })}
              />
            </label>
            <label>
              Global speech rate · {s.rate > 0 ? '+' : ''}
              {s.rate}
              <input
                aria-label="Global speech rate"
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
            Suppress repeated announcements during this system visit
          </label>
          {windows && (
            <p className="subtle">
              Only this application's speech is routed. Windows, GoXLR, game and Discord settings
              remain unchanged. A missing selected device stops speech until you choose another
              output.
            </p>
          )}
          <div className="button-row">
            <button onClick={() => void voiceAction('voice_test', 'other')} disabled={noVoices}>
              <Volume2 size={15} />
              Test announcement
            </button>
            <button onClick={() => void voiceAction('voice_stop')}>
              <Square size={15} />
              Stop speaking
            </button>
            <button onClick={() => void voiceAction('voice_refresh')}>
              <RefreshCw size={15} />
              Refresh voices &amp; outputs
            </button>
          </div>
        </>
      )}
      {section === 'Voice Assignments' && (
        <div className="voice-profiles">
          {voiceCategories.map((category) => {
            const preferred = category === 'exobiology' ? 'Female' : 'Male',
              effective = status.profiles[category],
              p = s.profiles[category];
            return (
              <fieldset key={category} data-voice-category={category}>
                <legend>
                  {labels[category]} · {preferred} preferred
                </legend>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={s.categories[category]}
                    onChange={(e) =>
                      patch({ categories: { ...s.categories, [category]: e.target.checked } })
                    }
                  />
                  Announce {labels[category]}
                </label>
                <p className="subtle">
                  {styles[category]}. Voice character depends on the installed voice; rate does not
                  change its gender.
                </p>
                <label>
                  Installed voice
                  <select
                    aria-label={`${labels[category]} voice`}
                    value={p.voice}
                    onChange={(e) => profile(category, withVoiceAssignment(p, e.target.value))}
                  >
                    <option value="">
                      {automatic} · prefer {preferred.toLowerCase()}
                    </option>
                    {p.voice && !status.catalog.voices.some((v) => v.id === p.voice) && (
                      <option value={p.voice}>
                        {effective?.awaitingDefault
                          ? `Default Supertonic voice · ${automatic} until installed`
                          : 'Requested voice unavailable · fallback active'}
                      </option>
                    )}
                    {status.catalog.voices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} · {v.gender || 'Gender unknown'}
                        {v.language ? ` · ${v.language}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="voice-effective">
                  Effective:{' '}
                  {effective
                    ? `${effective.voice.name} · ${effective.voice.gender}`
                    : 'No compatible installed voice'}
                </p>
                {effective?.fallback && <p className="voice-warning">{effective.fallback}</p>}
                {windows && (
                  <label>
                    Windows fallback voice
                    <select
                      aria-label={`${labels[category]} fallback voice`}
                      value={p.fallbackVoice ?? ''}
                      onChange={(e) => profile(category, { fallbackVoice: e.target.value })}
                    >
                      <option value="">Windows automatic · prefer {preferred.toLowerCase()}</option>
                      {status.catalog.voices
                        .filter((v) => !v.id.startsWith(supertonicVoicePrefix))
                        .map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} · {v.gender}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                <div className="voice-sliders">
                  <label>
                    Profile volume · {p.volume}%
                    <input
                      aria-label={`${labels[category]} voice volume`}
                      type="range"
                      min="0"
                      max="100"
                      value={p.volume}
                      onChange={(e) => profile(category, { volume: Number(e.target.value) })}
                    />
                  </label>
                  <label>
                    Profile rate · {p.rate > 0 ? '+' : ''}
                    {p.rate}
                    <input
                      aria-label={`${labels[category]} voice rate`}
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
                  Preview {labels[category]} voice
                </button>
              </fieldset>
            );
          })}
        </div>
      )}
      {['Voice Library', 'Speech Engines', 'Advanced'].includes(section) && (
        <VoiceLibrary
          library={library}
          status={status}
          section={section}
          refresh={refreshLibrary}
        />
      )}
      <p className="subtle">
        Preview buttons speak a labelled test even when automatic speech is off. Per-category
        discovery filters in Notifications and Explorer still apply. Routine merit and route-update
        announcements remain silent.
      </p>
      <div aria-live="polite">
        {(error || status.error) && <p className="error-text">{error || status.error}</p>}
        {status.warning && <p className="voice-warning">{status.warning}</p>}
      </div>
      <p className="subtle" role="status">
        {pending
          ? 'Saving voice preferences…'
          : status.active
            ? `${status.active.test ? 'Voice preview' : 'Speaking'} · ${status.active.voice}`
            : `${s.enabled ? 'Ready' : 'Automatic voice off'} · ${status.queued} queued`}
      </p>
    </div>
  );
}
