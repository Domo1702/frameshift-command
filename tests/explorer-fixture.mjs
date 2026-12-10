import { fixtureSnapshot } from './dashboard-fixture.mjs';
/** A synthetic snapshot in the app's shape. @returns {import('../src/lib/types').Snapshot} */
export function explorerSnapshot(empty = false) {
  const s = fixtureSnapshot(),
    c = s.state.commanders[s.state.active];
  const stamp = new Date().toISOString(),
    evidence = {
      provider: 'Journal',
      classification: 'CACHED',
      observed_at: stamp,
      retrieved_at: stamp,
    };
  c.name = 'SYNTHETIC EXPLORER QA';
  // Not part of the snapshot the backend sends: the history rows its `explorer_history` command returns.
  s.explorerHistory = [];
  c.companion = {};
  c.system = { StarSystem: 'Synthetic Alpha', SystemAddress: 1, StarPos: [0, 0, 0], evidence };
  c.surface_bodies = {};
  c.explorer = {
    systems: {},
    organics: {},
    sales: {},
    revision: empty ? 0 : 1,
    latest_id: 'synthetic-1',
    current_system: '1',
    route: null,
    route_updated: stamp,
    recent: [],
  };
  if (empty) return s;
  c.explorer.systems['1'] = {
    name: 'Synthetic Alpha',
    address: 1,
    coords: [0, 0, 0],
    total_bodies: 10,
    fss_complete: true,
    visited_at: stamp,
    body_keys: {},
    body_ids: {},
  };
  for (let i = 0; i < 10; i++) {
    const body = {
      body: `Synthetic Alpha ${i + 1}`,
      key: `1:Synthetic Alpha ${i + 1}`,
      system: 'Synthetic Alpha',
      system_address: 1,
      explorer_system_key: '1',
      BodyID: i + 1,
      PlanetClass: i === 5 ? 'Water world' : i === 8 ? 'Ammonia world' : 'High metal content body',
      Landable: i !== 5 && i !== 8,
      DistanceFromArrivalLS: 300 + i * 400,
      MassEM: 0.4,
      Radius: 1000000,
      SurfaceGravity: 2,
      SurfaceTemperature: 190,
      Atmosphere: 'Thin carbon dioxide atmosphere',
      AtmosphereType: 'CarbonDioxide',
      TerraformState: i === 5 ? 'Terraformable' : '',
      scanned_at: stamp,
      mapped_at: i < 4 ? stamp : undefined,
      ProbesUsed: 4,
      EfficiencyTarget: 6,
      body_evidence: evidence,
      signals: [{ Type: '$SAA_SignalType_Biological;', Count: i < 4 ? 3 : 1 }],
      genuses: [{ Genus: '$Codex_Ent_Stratum_Genus_Name;', Genus_Localised: 'Stratum' }],
    };
    c.surface_bodies[body.key] = body;
    c.explorer.systems['1'].body_keys[body.key] = true;
    c.explorer.systems['1'].body_ids[String(i + 1)] = body.key;
  }
  for (const [i, species] of ['Stratum_07', 'Tussocks_15', 'Conchas_03'].entries()) {
    const id = `organic-${i}`;
    c.explorer.organics[id] = {
      id,
      system: 'Synthetic Alpha',
      system_address: 1,
      system_key: '1',
      body_id: 1,
      body: 'Synthetic Alpha 1',
      Genus: `$Codex_Ent_${species.split('_')[0]}_Genus_Name;`,
      Genus_Localised: ['Stratum', 'Tussock', 'Concha'][i],
      Species: `$Codex_Ent_${species}_Name;`,
      Species_Localised: ['Stratum Tectonicas', 'Tussock Capillum', 'Concha Labiata'][i],
      Variant_Localised: [
        'Stratum Tectonicas — Lime',
        'Tussock Capillum — Emerald',
        'Concha Labiata — Peach',
      ][i],
      first_recorded: stamp,
      last_recorded: stamp,
      completed_at: i === 1 ? stamp : undefined,
      progress: i === 1 ? 3 : 2,
      complete: i === 1,
      samples: [{ latitude: 0, longitude: 179.9, timestamp: stamp }],
      evidence,
    };
  }
  for (let i = 0; i < 12; i++) {
    const r = {
      id: `history-${i}`,
      event: i % 2 ? 'Scan' : 'SAAScanComplete',
      timestamp: stamp,
      system: 'Synthetic Alpha',
      system_key: '1',
      body: `Synthetic Alpha ${(i % 10) + 1}`,
      evidence,
    };
    s.explorerHistory.push(r);
  }
  c.explorer.sales['sale-1'] = {
    id: 'sale-1',
    event: 'SellOrganicData',
    timestamp: new Date(Date.now() - 86400000).toISOString(),
    total: 19010800,
  };
  c.explorer.route = {
    timestamp: stamp,
    current_index: 0,
    Route: Array.from({ length: 35 }, (_, i) => ({
      StarSystem: i === 0 ? 'Synthetic Alpha' : `Synthetic Waypoint ${i}`,
      SystemAddress: i + 1,
      address_id: String(i + 1),
      StarPos: [i * 10, 0, 0],
      StarClass: ['G', 'K', 'M'][i % 3],
      current: i === 0,
      visited_at: i === 0 ? stamp : undefined,
    })),
  };
  c.companion.Status = {
    timestamp: stamp,
    BodyName: 'Synthetic Alpha 1',
    Latitude: 0,
    Longitude: -179.9,
    Heading: 324,
    PlanetRadius: 1000000,
    Flags: 2097152,
    frameshift_available: true,
    frameshift_system: 'Synthetic Alpha',
    frameshift_commander_id: c.id,
  };
  return s;
}
export function installExplorerBridge() {
  const original = window.__TAURI_INTERNALS__.invoke;
  window.__TAURI_INTERNALS__.invoke = async (name, args = {}) => {
    const f = window.__dashboardFixture;
    const overlayConfig = () => ({
      settings: JSON.parse(localStorage.getItem('explorer-test-overlay') || 'null') || {
        enabled: true,
        mode: 'game',
        position: 'top-right',
        size: 'medium',
        display: 'game',
        xOffset: 40,
        yOffset: 20,
      },
      durationSeconds: 3,
      supported: false,
      gameDetected: false,
      displays: [],
    });
    if (name === 'get_explorer_overlay_config') return overlayConfig();
    if (name === 'set_explorer_overlay_config') {
      localStorage.setItem('explorer-test-overlay', JSON.stringify(args.settings));
      return overlayConfig();
    }
    if (name === 'set_explorer_workspace') {
      localStorage.setItem('explorer-test:' + args.scope, JSON.stringify(args.value));
      return;
    }
    if (name === 'get_preference' && args.key?.startsWith('explorer_workspace:'))
      return JSON.parse(
        localStorage.getItem('explorer-test:' + args.key.slice('explorer_workspace:'.length)) ||
          'null',
      );
    if (name === 'get_surface_state') {
      const s = f.snapshot();
      return {
        snapshot: s,
        commanderId: s.state.active,
        target: null,
        settings: {},
        exobiologyId: localStorage.getItem('explorer-test-target'),
      };
    }
    if (name === 'set_exobiology_target') {
      localStorage.setItem('explorer-test-target', args.id);
      return;
    }
    if (name === 'surface_window') return;
    // The backend keeps the history in its database and serves it on request.
    if (name === 'explorer_history' || name === 'explorer_history_page') {
      f.calls.push({ name, args });
      const history = f.snapshot().explorerHistory ?? [];
      if (name === 'explorer_history') return structuredClone(history);
      const { search, category, date, page } = args.filter;
      const matching = history.filter(
        (row) =>
          (!category || row.event === category) &&
          row.timestamp.startsWith(date) &&
          (!search ||
            [row.system, row.body, row.species, row.name].some((value) =>
              value.toLowerCase().includes(search.toLowerCase()),
            )),
      );
      const current = Math.min(page, Math.max(0, Math.ceil(matching.length / 30) - 1));
      return {
        rows: matching.slice(current * 30, (current + 1) * 30),
        categories: [...new Set(history.map((row) => row.event))].sort(),
        total: matching.length,
        page: current,
      };
    }
    return original(name, args);
  };
}
