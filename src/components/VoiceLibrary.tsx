import { useState } from 'react';
import { open } from '@tauri-apps/plugin-dialog';
import { command } from '../lib/bridge';
import type { CommandName } from '../lib/generated/commands';
import {
  configureVoice,
  voiceCategories,
  voiceCategoryLabels,
  type VoiceStatus,
  type VoiceCategory,
} from '../lib/voice';
import {
  filterVoices,
  voiceBytes,
  withVoiceAssignment,
  type LibraryStatus,
  type LibraryVoice,
  supertonicVoicePrefix,
} from '../lib/voice-library';
/**
 * `Setup` is the first-run screen where there are no system voices (not Windows): only the voice pack install,
 * before anything else can be configured.
 */
export type VoiceSection =
  'Setup' | 'General' | 'Voice Assignments' | 'Voice Library' | 'Speech Engines' | 'Advanced';
/** The recommended (default) voice per category, by name: `HGE: Draven, rate +3 · Exobiology: Emma · ...`. */
function recommendedSummary(status: VoiceStatus) {
  return voiceCategories
    .map((c) => {
      const { voice, rate } = status.defaultProfiles[c];
      const name = status.catalog.voices.find((v) => v.id === voice)?.name.split(' · ')[0] ?? voice;
      return `${voiceCategoryLabels[c]}: ${name}${rate ? `, rate ${rate > 0 ? '+' : ''}${rate}` : ''}`;
    })
    .join(' · ');
}
export function VoiceLibrary({
  library,
  status,
  section,
  refresh,
}: {
  library: LibraryStatus | null;
  status: VoiceStatus;
  section: VoiceSection;
  refresh: () => Promise<void>;
}) {
  const [search, setSearch] = useState(''),
    [filters, setFilters] = useState<Record<string, string>>({}),
    [sample, setSample] = useState(
      'Commander, the FrameShift Command voice communication system is operational.',
    ),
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
      setError(String(e));
    } finally {
      setPending(false);
    }
  }
  const onWindows = status.platform === 'windows';
  const windows: LibraryVoice[] = status.catalog.voices
    .filter((v) => !v.id.startsWith(supertonicVoicePrefix))
    .map((v) => ({
      ...v,
      provider: 'Windows TTS',
      accent: v.language === '809' ? 'British' : v.language === '409' ? 'American' : 'Unknown',
      language: ['809', '409'].includes(v.language) ? 'English' : v.language || 'Unknown',
      installed: true,
    }));
  const voices = filterVoices([...windows, ...(library?.voices ?? [])], search, filters);
  const assign = (voice: string) =>
    configureVoice({
      ...status.settings,
      profiles: {
        ...status.settings.profiles,
        [category]: withVoiceAssignment(status.settings.profiles[category], voice),
      },
    });
  const pack = library && (
    <section className="voice-pack" aria-label="Supertonic voice pack">
      <div>
        <h3>Supertonic · Local neural voices</h3>
        <p>45 voices shared with Elite Intel · Multilingual · CPU · Offline after installation</p>
        <p className="subtle">
          Shared download {voiceBytes(library.downloadBytes)} · Installed{' '}
          {voiceBytes(library.installedBytes)}. No Python or cloud account required.
        </p>
      </div>
      <strong>
        {library.installed
          ? 'Verified and installed'
          : library.present
            ? 'Pack requires verification or repair'
            : 'Not installed'}
      </strong>
      <div className="button-row">
        {!library.present && (
          <button
            disabled={pending || library.busy}
            onClick={() => void action('voice_library_install')}
          >
            Download &amp; install Supertonic
          </button>
        )}
        {!library.present && (
          <button
            disabled={pending || library.busy}
            onClick={() =>
              void (async () => {
                const files = await open({
                  multiple: true,
                  filters: [{ name: 'Official Supertonic/runtime archives', extensions: ['bz2'] }],
                });
                if (files)
                  await action('voice_library_install', {
                    archives: Array.isArray(files) ? files : [files],
                  });
              })().catch((e) => setError(String(e)))
            }
          >
            Import original archives
          </button>
        )}
        {library.present && (
          <button
            disabled={pending || library.busy}
            onClick={() => void action('voice_library_maintain', { action: 'verify' })}
          >
            Verify pack
          </button>
        )}
        {library.present && (
          <button
            disabled={pending || library.busy}
            onClick={() => void action('voice_library_maintain', { action: 'remove' })}
          >
            Remove unused pack
          </button>
        )}
        {library.busy && (
          <button onClick={() => void action('voice_library_cancel')}>Cancel installation</button>
        )}
      </div>
      {library.progress && library.progress.phase !== 'Installed' && (
        <div role="status">
          <span>{library.progress.phase}</span>
          <progress
            aria-label="Voice pack progress"
            value={library.progress.done}
            max={library.progress.total || 1}
          />
        </div>
      )}
      {library.error && <p className="error-text">{library.error}</p>}
      <details className="subtle">
        <summary>Import details, sources &amp; licences</summary>
        <p>
          Install only on request. Imports require both unmodified, pinned upstream archives.
          SHA-256 verification is mandatory. Model and voices: OpenRAIL-M; runtime includes
          Apache/MIT and GPL phonemization components.{' '}
          <a
            href="https://github.com/k2-fsa/sherpa-onnx/tree/v1.13.8"
            target="_blank"
            rel="noreferrer"
          >
            Sources &amp; licences
          </a>
          . Full attribution is saved with the pack.
        </p>
      </details>
    </section>
  );
  if (section === 'Setup')
    return (
      <div className="voice-library">
        <section className="voice-pack">
          <h3>Install the voice engine</h3>
          <p>
            FrameShift speaks its announcements with Supertonic 3: the same 45 voices as Elite
            Intel, generated on your computer. Install it once to turn on and configure voice
            announcements. It works offline afterwards.
          </p>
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
                <h3>Recommended category voices</h3>
                <p>
                  {recommendedSummary(status)}.
                  {onWindows && ' Your current Windows choice is retained for fallback.'}
                </p>
                <button
                  onClick={() => {
                    const recommended = status.defaultProfiles;
                    configureVoice({
                      ...status.settings,
                      profiles: Object.fromEntries(
                        voiceCategories.map((c) => [
                          c,
                          {
                            ...withVoiceAssignment(
                              status.settings.profiles[c],
                              recommended[c].voice,
                            ),
                            rate: recommended[c].rate,
                          },
                        ]),
                      ) as VoiceStatus['settings']['profiles'],
                    });
                    void action('voice_library_configure', {
                      settings: { ...library.settings, recommendationsDismissed: true },
                    });
                  }}
                >
                  Apply recommended Supertonic voices
                </button>
                <button
                  onClick={() =>
                    void action('voice_library_configure', {
                      settings: { ...library.settings, recommendationsDismissed: true },
                    })
                  }
                >
                  Keep my current voices
                </button>
              </div>
            )}
          <label>
            Sample text
            <textarea
              aria-label="Voice sample text"
              maxLength={350}
              value={sample}
              onChange={(e) => setSample(e.target.value)}
            />
          </label>
          <div className="voice-library-filters">
            <label>
              Search voices
              <input
                aria-label="Search voices"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            {Object.entries({
              gender: ['Male', 'Female'],
              language: ['English', 'Multilingual'],
              accent: ['American', 'British'],
              provider: onWindows ? ['Supertonic', 'Windows TTS'] : ['Supertonic'],
              availability: ['installed', 'download'],
            }).map(([key, options]) => (
              <label key={key}>
                {key}
                <select
                  aria-label={`Voice ${key} filter`}
                  value={filters[key] ?? ''}
                  onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
                >
                  <option value="">All</option>
                  {options.map((v) => (
                    <option key={v} value={v}>
                      {v === 'download' ? 'Available to download' : v}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              Assign to
              <select
                aria-label="Library assignment category"
                value={category}
                onChange={(e) => setCategory(e.target.value as VoiceCategory)}
              >
                {voiceCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="subtle">
            {voices.length} voices. Previewing never changes an assignment. Download size is for the
            shared pack, not each voice.
          </p>
          <div className="voice-browser" aria-label="Available voices">
            {voices.map((v) => (
              <article className="voice-card" key={v.id}>
                <div>
                  <strong>{v.name}</strong>
                  <p>
                    {v.provider} · {v.language} · {v.accent} · {v.gender}
                  </p>
                  <small>
                    {v.installed
                      ? 'Installed · Preview available'
                      : `Download shared pack · ${voiceBytes(v.downloadBytes ?? 0)}`}
                  </small>
                </div>
                <div className="button-row">
                  <button
                    disabled={!v.installed || pending || !sample.trim()}
                    onClick={() => void action('voice_sample', { voice: v.id, text: sample })}
                  >
                    Play Sample<span className="sr-only"> · {v.name}</span>
                  </button>
                  <button disabled={!v.installed} onClick={() => assign(v.id)}>
                    Assign to {category}
                  </button>
                </div>
              </article>
            ))}
            {!voices.length && <p>No voices match these filters.</p>}
          </div>
        </>
      )}
      {section === 'Speech Engines' && (
        <>
          {onWindows && (
            <section className="voice-pack">
              <h3>Windows TTS · Installed</h3>
              <p>
                {windows.length} Microsoft desktop voices. Existing SAPI output routing and
                preferences are retained.
              </p>
            </section>
          )}
          {pack}
          <section className="voice-pack">
            <h3>Optional engines</h3>
            <p>
              Piper, Qwen3-TTS Voice Designer and local speech servers are not integrated in this
              build. No model download or background service is started for them.
            </p>
            <p className="subtle">
              Supertonic uses CPU inference. GPU acceleration and advanced voice design have not
              been validated; no acceleration is claimed.
            </p>
          </section>
        </>
      )}
      {section === 'Advanced' && library && (
        <>
          <section className="voice-pack">
            <h3>CPU inference &amp; generation</h3>
            <p>
              One low-priority generation at a time. The process releases the model after each
              phrase. No resident or idle model, and no GPU workload.
            </p>
            <div className="voice-general">
              {(['threads', 'timeoutSeconds', 'cacheMb'] as const).map((key) => (
                <label key={key}>
                  {
                    {
                      threads: 'CPU threads',
                      timeoutSeconds: 'Generation timeout (seconds)',
                      cacheMb: 'Maximum audio cache (MiB)',
                    }[key]
                  }
                  <input
                    type="number"
                    aria-label={key}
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
              {onWindows && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={library.settings.fallback}
                    onChange={(e) =>
                      void action('voice_library_configure', {
                        settings: { ...library.settings, fallback: e.target.checked },
                      })
                    }
                  />
                  Use Windows speech if neural generation fails or times out
                </label>
              )}
            </div>
          </section>
          <section className="voice-pack">
            <h3>Storage</h3>
            <p className="voice-path">{library.root}</p>
            <p>Audio cache · {voiceBytes(library.cacheBytes)}</p>
            <div className="button-row">
              <button
                disabled={pending || library.busy}
                onClick={() => void action('voice_library_maintain', { action: 'clear-cache' })}
              >
                Clear audio cache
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
                  })().catch((e) => setError(String(e)))
                }
              >
                Choose model storage folder
              </button>
            </div>
            <p className="subtle">
              Creates a dedicated managed subfolder. Existing packs stay in their original folder;
              files are never moved or deleted automatically. Install or import the pack in the
              newly selected folder.
            </p>
          </section>
          <section className="voice-pack">
            <h3>Last generation diagnostics</h3>
            {library.metrics ? (
              <p>
                {library.metrics.cacheHit
                  ? 'Cached audio'
                  : `Generation: ${library.metrics.generationMs ?? 0} ms`}{' '}
                · Peak generator memory:{' '}
                {library.metrics.peakWorkingSetBytes
                  ? voiceBytes(library.metrics.peakWorkingSetBytes)
                  : 'not measured for cache hit'}{' '}
                · Model released
              </p>
            ) : (
              <p>No neural generation in this session.</p>
            )}
            <p className="subtle">
              Measurements describe this PC and phrase. A first phrase takes longer than cached
              audio. Elite Dangerous performance and physical GoXLR/headphone sound require your
              listening check.
            </p>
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
