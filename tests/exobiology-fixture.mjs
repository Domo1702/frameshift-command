// Synthetic provider records only. Never packaged with the application.
export function installExobiologyBridge() {
  const original = window.__TAURI_INTERNALS__.invoke;
  window.__biologyFixture = { mode: 'online', calls: [] };
  window.__TAURI_INTERNALS__.invoke = async (name, args = {}) => {
    const f = window.__biologyFixture;
    if (name === 'get_preference' && args.key === 'exobiology_canonn_opt_in')
      return localStorage.getItem('biology-consent') === 'true';
    if (name === 'set_preference' && args.key === 'exobiology_canonn_opt_in') {
      localStorage.setItem('biology-consent', String(args.value));
      return;
    }
    if (name === 'clear_exobiology_cache') {
      f.calls.push({ name, args });
      return;
    }
    if (name === 'query_exobiology') {
      f.calls.push({ name, args });
      if (localStorage.getItem('biology-consent') !== 'true')
        throw Error('Provider consent required');
      if (f.mode === 'offline') throw Error('Canonn lookup timed out or is offline');
      const stamp = new Date().toISOString();
      return {
        provider: 'Canonn',
        retrieved_at: stamp,
        expires_at: new Date(Date.now() + 21600000).toISOString(),
        classification: f.mode === 'cached' ? 'CACHED' : 'COMMUNITY_REPORTED',
        source_id: 'Synthetic Canonn QA',
        warning:
          f.mode === 'cached'
            ? 'Canonn offline; showing stale community cache'
            : 'Synthetic Canonn QA data',
        data: {
          system: args.system,
          address: args.address,
          bodies:
            args.system === 'Synthetic Alpha'
              ? [
                  {
                    BodyID: 2,
                    body: 'Synthetic Alpha 2',
                    SurfaceTemperature: 350,
                    reported_signals: 5,
                    reported_species: ['Stratum Tectonicas - Lime'],
                  },
                  {
                    BodyID: 99,
                    body: 'Synthetic Alpha 99',
                    PlanetClass: 'Rocky body',
                    Landable: true,
                    reported_species: ['Bacterium Aurasus - Red'],
                  },
                ]
              : [],
        },
      };
    }
    return original(name, args);
  };
}
