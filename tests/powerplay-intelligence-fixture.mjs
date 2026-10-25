// Synthetic integration fixture; not bundled with the app and no external requests.
export function installVaultBridge() {
  const original = window.__TAURI_INTERNALS__.invoke;
  const fixture = (window.__vaultFixture = { mode: 'online', calls: [], delay: 0, key: false });
  window.__TAURI_INTERNALS__.invoke = async (name, args = {}) => {
    if (name === 'get_preference' && args.key === 'powerplay_intelligence')
      return JSON.parse(localStorage.getItem('qa:vault-prefs') || 'null');
    if (name === 'set_preference' && args.key === 'powerplay_intelligence') {
      localStorage.setItem('qa:vault-prefs', JSON.stringify(args.value));
      return;
    }
    if (name === 'powerplay_key_configured') return fixture.key;
    if (name === 'set_powerplay_key') {
      fixture.key = !!args.key;
      return;
    }
    if (name === 'clear_powerplay_cache') {
      fixture.calls.push({ name });
      return 2;
    }
    if (name !== 'query_powerplay_intelligence') return original(name, args);
    fixture.calls.push({ name, args });
    const mode = fixture.mode;
    if (fixture.delay) await new Promise((r) => setTimeout(r, fixture.delay));
    if (mode === 'offline') throw Error('EliteHub is offline or timed out');
    if (mode === 'schema') throw Error('EliteHub GraphQL error; schema changed');
    if (mode === 'auth') throw Error('EliteHub rejected the optional API key');
    if (mode === 'limited') throw Error('EliteHub usage limit reached; refresh paused');
    const date = new Date().toISOString(),
      classification = mode === 'cached' || args.cacheOnly ? 'CACHED' : 'COMMUNITY_REPORTED';
    const row = (id, name, x, state, power = 'Aisling Duval') => ({
      id: 'vault:' + id,
      name,
      address: String(id),
      source_uuid: 'synthetic-' + id,
      coords: [x, 0, 0],
      power,
      powers: power ? [power] : [],
      state,
      model: 'powerplay-2',
      control_progress: 0.4,
      reinforcement: 1200,
      undermining: 50,
      conflicts: {},
      observed_at: date,
      timestamp_note: 'General system updatedAt',
      vulnerability: null,
      evidence: {
        provider: 'EliteHub Vault',
        source_id: 'synthetic-fixture',
        retrieved_at: date,
        observed_at: date,
        classification,
      },
    });
    let rows = args.search.system
      ? [row(1, args.search.system, 0, 'Fortified')]
      : args.search.after
        ? [row(3, 'Synthetic Next Page', 40, 'Exploited')]
        : [
            row(1, 'Synthetic Anchor', 0, 'Fortified'),
            row(2, 'Synthetic Other', 24, 'Stronghold', 'Jerome Archer'),
            row(4, 'Synthetic Missing Power', 35, 'Exploited', null),
          ];
    if (args.location === 'Synthetic Beta') rows = [row(9, 'Synthetic Beta', 0, 'Exploited')];
    return {
      provider: 'EliteHub Vault',
      source_id: 'synthetic-fixture',
      retrieved_at: date,
      expires_at: new Date(Date.now() + 600000).toISOString(),
      classification,
      powers: [
        { id: 'a', name: 'Aisling Duval' },
        { id: 'j', name: 'Jerome Archer' },
      ],
      reference: row(1, args.search.reference, 0, 'Stronghold'),
      rows,
      page: {
        hasNextPage: !args.search.after && !args.search.system,
        endCursor: 'synthetic-cursor',
      },
      warning:
        mode === 'cached'
          ? 'Offline; stale cached community reports'
          : 'Synthetic QA community data; not a genuine provider check',
    };
  };
}
