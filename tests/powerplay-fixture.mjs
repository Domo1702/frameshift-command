import { fixtureSnapshot } from './dashboard-fixture.mjs';
// Synthetic acceptance data only; never bundled with the application.
/** A synthetic snapshot in the app's shape. @returns {import('../src/lib/types').Snapshot} */
export function powerplaySnapshot(empty = false) {
  const s = fixtureSnapshot(),
    c = s.state.commanders[s.state.active],
    stamp = new Date().toISOString();
  c.name = 'SYNTHETIC POWERPLAY QA';
  c.companion ??= {};
  const evidence = {
    provider: 'Journal',
    source_id: 'synthetic',
    observed_at: stamp,
    retrieved_at: stamp,
    classification: 'LIVE_CONFIRMED',
  };
  const row = (id, name, coords, state, power = 'Aisling Duval') => ({
    id,
    name,
    coords,
    power,
    powers: power ? [power] : ['Aisling Duval'],
    state,
    control_progress: 0.4,
    reinforcement: 1234,
    undermining: 0,
    conflicts: {},
    faction: 'Synthetic Test Faction',
    population: 100000,
    observed_at: stamp,
    evidence,
    model: 'powerplay-2',
  });
  const systems = [
    row('1', 'Synthetic Anchor', [0, 0, 0], 'Stronghold'),
    row('2', 'Synthetic Dependent', [25, 0, 0], 'Exploited'),
    row('3', 'Synthetic Alternative', [19, 8, 0], 'Fortified'),
    row('4', 'Synthetic Acquisition', [28, 3, 0], 'Unoccupied', null),
    row('5', 'Synthetic Rival', [40, 0, 0], 'Fortified', 'Jerome Archer'),
    row('6', 'Synthetic Isolated', [-25, 0, 0], 'Exploited'),
    {
      ...row('7', 'Synthetic Old', [10, 10, 0], 'Fortified'),
      observed_at: new Date(Date.now() - 14 * 86400000).toISOString(),
    },
    {
      ...row('8', 'Synthetic Unknown', null, null),
      control_progress: null,
      reinforcement: null,
      undermining: null,
    },
  ];
  const recent = Array.from({ length: 12 }, (_, i) => ({
    id: `activity-${i}`,
    timestamp: stamp,
    session: 'synthetic-session',
    event: i % 3 ? 'PowerplayMerits' : 'PowerplayDeliver',
    power: 'Aisling Duval',
    system: i % 3 ? null : 'Synthetic Anchor',
    location_context: 'Synthetic Anchor',
    delta: i % 3 ? 10 : null,
    total: i % 3 ? 250000 : null,
    reported_gain: i % 3 ? 20 : null,
    detail:
      i % 3 ? { code: 'reconciled' } : { code: 'quantity', amount: 12, kind: 'Synthetic supplies' },
    evidence,
  }));
  c.powerplay = {
    revision: 1,
    pledge_known: !empty,
    power: empty ? null : 'Aisling Duval',
    rank: empty ? null : 34,
    merits: empty ? null : 250000,
    model: 'powerplay-2',
    observed_change: 80,
    session_change: 80,
    session: 'synthetic-session',
    evidence: empty ? null : evidence,
    merits_at: empty ? null : stamp,
    rank_at: empty ? null : stamp,
    systems: empty ? {} : Object.fromEntries(systems.map((r) => [r.id, r])),
    recent: empty ? [] : recent,
  };
  c.companion.Powerplay = empty
    ? {}
    : { event: 'Powerplay', Power: 'Aisling Duval', Rank: 34, Merits: 250000 };
  c.system = empty
    ? null
    : {
        StarSystem: 'Synthetic Anchor',
        StarPos: [0, 0, 0],
        SystemAddress: 1,
        ControllingPower: 'Aisling Duval',
        PowerplayState: 'Stronghold',
      };
  return s;
}
export function installPowerplayBridge() {
  const old = window.__TAURI_INTERNALS__.invoke.bind(window.__TAURI_INTERNALS__);
  window.__TAURI_INTERNALS__.invoke = async (name, args = {}) => {
    if (name === 'get_preference' && args.key.startsWith('powerplay_workspace:'))
      return JSON.parse(localStorage.getItem('qa:' + args.key) || 'null');
    if (name === 'set_powerplay_workspace') {
      localStorage.setItem('qa:powerplay_workspace:' + args.scope, JSON.stringify(args.value));
      return;
    }
    if (name === 'powerplay_history') {
      const snap = window.__dashboardFixture.snapshot(),
        c = snap.state.commanders[args.commander],
        f = args.filters;
      const rows = (c?.powerplay?.recent ?? [])
        .slice()
        .reverse()
        .filter(
          (r) =>
            (!f.system || (r.system ?? '').toLowerCase().includes(f.system.toLowerCase())) &&
            (!f.event || r.event === f.event) &&
            (!f.power || r.power === f.power) &&
            (!f.session || r.session === f.session) &&
            (!f.from || r.timestamp >= f.from) &&
            (!f.to || r.timestamp <= f.to),
        );
      return { rows: rows.slice(f.page * 50, f.page * 50 + 50), count: rows.length, page: f.page };
    }
    return old(name, args);
  };
}
