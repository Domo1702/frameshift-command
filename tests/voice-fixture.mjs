export function installVoiceBridge() {
  const scope = window;
  const old = scope.__TAURI_INTERNALS__.invoke;
  const categories = ['hge', 'exobiology', 'mining', 'other'];
  const defaults = {
    enabled: false,
    categories: { hge: true, exobiology: true, mining: true, other: false },
    importantOnly: true,
    suppressRepeats: true,
    volume: 80,
    rate: 0,
    output: '',
    profiles: Object.fromEntries(categories.map((c) => [c, { voice: '', rate: 0, volume: 100 }])),
    options: Object.fromEntries(
      [
        'hgeConfirmed',
        'bioSignals',
        'bioSpecies',
        'bioSamples',
        'bioAnalysis',
        'bioHighValue',
        'miningConfirmed',
        'miningPristine',
      ].map((k) => [k, true]),
    ),
  };
  let settings = JSON.parse(localStorage.getItem('qa:voice') || 'null') || defaults;
  // The Rust defaults (`Settings::default`): Draven at rate +3, Emma for Exobiology.
  const defaultProfiles = Object.fromEntries(
    categories.map((c) => [
      c,
      c === 'exobiology'
        ? { voice: 'supertonic:EMMA', fallbackVoice: '', rate: 0, volume: 100 }
        : { voice: 'supertonic:M5', fallbackVoice: '', rate: 3, volume: 100 },
    ]),
  );
  const fixture = {
    calls: [],
    voices: [
      { id: 'qa-male', name: 'Synthetic Windows Male', gender: 'Male', language: 'en-GB' },
      { id: 'qa-female', name: 'Synthetic Windows Female', gender: 'Female', language: 'en-GB' },
    ],
    outputs: [{ id: 'qa-headphones', name: 'Synthetic Headphones' }],
    error: null,
    active: null,
    platform: localStorage.getItem('qa:voice-platform') || 'windows',
  };
  scope.__voiceFixture = fixture;
  // WHY: Linux has no system voices or output list; only installed Supertonic voices appear.
  if (fixture.platform !== 'windows') {
    fixture.voices = [];
    fixture.outputs = [];
  }
  const neural = [
    ['GEORGE', 'George', 'Male'],
    ['EMMA', 'Emma', 'Female'],
    ['MICHAEL', 'Michael', 'Male'],
    ['DANIEL', 'Daniel', 'Male'],
    ['M5', 'Draven', 'Male'],
  ].map(([id, name, gender]) => ({
    id: 'supertonic:' + id,
    name: name + ' · Supertonic',
    gender,
    accent: '',
    language: 'Multilingual',
    provider: 'Supertonic',
    installed: false,
    downloadBytes: 156931109,
  }));
  const library = {
    packId: 'supertonic-3-int8-sherpa-1.13.8',
    installed: false,
    present: false,
    busy: false,
    root: 'C:/Synthetic/voice-library',
    settings: { threads: 2, cacheMb: 128, timeoutSeconds: 10, fallback: true },
    voices: neural,
    downloadBytes: 156931109,
    installedBytes: 0,
    cacheBytes: 0,
    progress: null,
    error: null,
    metrics: null,
  };
  const install = () => {
    library.installed = true;
    library.present = true;
    library.installedBytes = 176684855;
    neural.forEach((v) => (v.installed = true));
    fixture.voices.push(...neural);
  };
  if (localStorage.getItem('qa:voice-installed') === '1') install();
  scope.__TAURI_INTERNALS__.invoke = async (name, args = {}) => {
    if (name.startsWith('voice_')) fixture.calls.push({ name, args });
    if (name === 'voice_library_status') return structuredClone(library);
    if (name === 'voice_library_install') {
      install();
      return;
    }
    if (name === 'voice_sample') {
      fixture.active = { voice: args.voice, category: 'other', test: true };
      return;
    }
    if (name === 'voice_library_configure') {
      library.settings = args.settings;
      return;
    }
    if (name === 'voice_library_maintain') return;
    if (name === 'voice_library_cancel') return;
    if (name === 'voice_status')
      return {
        provider: 'windows-sapi',
        platform: fixture.platform,
        settings: structuredClone(settings),
        defaultProfiles,
        catalog: { voices: fixture.voices, outputs: fixture.outputs },
        profiles: Object.fromEntries(
          categories.map((c) => {
            const profile = settings.profiles[c],
              requested = fixture.voices.find((v) => v.id === profile.voice),
              // As `requested_voice` in Rust: an untouched default voice that is not installed is automatic.
              awaitingDefault =
                !requested &&
                profile.voice === defaultProfiles[c].voice &&
                profile.rate === defaultProfiles[c].rate,
              gender = c === 'exobiology' ? 'Female' : 'Male',
              v = requested || fixture.voices.find((v) => v.gender === gender) || fixture.voices[0];
            return [
              c,
              v
                ? {
                    voice: v,
                    awaitingDefault,
                    fallback: requested
                      ? null
                      : profile.voice && !awaitingDefault
                        ? 'Requested voice unavailable. Using ' + v.name + '.'
                        : v.gender !== gender
                          ? 'No ' +
                            gender +
                            ' voice is available. Using ' +
                            v.name +
                            ' (' +
                            v.gender +
                            ').'
                          : null,
                  }
                : null,
            ];
          }),
        ),
        error: fixture.error,
        warning: null,
        active: fixture.active,
        queued: 0,
      };
    if (name === 'voice_configure') {
      settings = structuredClone(args.settings);
      localStorage.setItem('qa:voice', JSON.stringify(settings));
      return;
    }
    if (name === 'voice_test') {
      fixture.active = { voice: 'Synthetic voice preview', category: args.category, test: true };
      return;
    }
    if (name === 'voice_stop') {
      fixture.active = null;
      return;
    }
    if (name === 'voice_refresh') return;
    if (name === 'voice_enqueue') return settings.enabled;
    return old(name, args);
  };
}
