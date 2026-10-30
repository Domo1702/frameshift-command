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
  const fixture = {
    calls: [],
    voices: [
      { id: 'qa-male', name: 'Synthetic Windows Male', gender: 'Male', language: 'en-GB' },
      { id: 'qa-female', name: 'Synthetic Windows Female', gender: 'Female', language: 'en-GB' },
    ],
    outputs: [{ id: 'qa-headphones', name: 'Synthetic Headphones' }],
    error: null,
    active: null,
  };
  scope.__voiceFixture = fixture;
  scope.__TAURI_INTERNALS__.invoke = async (name, args = {}) => {
    if (name.startsWith('voice_')) fixture.calls.push({ name, args });
    if (name === 'voice_status')
      return {
        supported: true,
        provider: 'windows-sapi',
        settings: structuredClone(settings),
        catalog: { voices: fixture.voices, outputs: fixture.outputs },
        profiles: Object.fromEntries(
          categories.map((c) => {
            const requested = fixture.voices.find((v) => v.id === settings.profiles[c].voice),
              gender = c === 'exobiology' ? 'Female' : 'Male',
              v = requested || fixture.voices.find((v) => v.gender === gender) || fixture.voices[0];
            return [
              c,
              v
                ? {
                    voice: v,
                    fallback: requested
                      ? null
                      : settings.profiles[c].voice
                        ? 'Requested voice unavailable. Using ' + v.name + '.'
                        : v.gender !== gender
                          ? 'No ' +
                            gender +
                            ' SAPI voice is available. Using ' +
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
