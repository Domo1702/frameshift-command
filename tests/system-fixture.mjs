import { shipsSnapshot } from './ships-fixture.mjs';
/** A synthetic snapshot in the app's shape. @returns {import('../src/lib/types').Snapshot} */
export function systemSnapshot() {
  const snapshot = shipsSnapshot();
  const c = snapshot.state.commanders[snapshot.state.active];
  c.name = 'SYNTHETIC GALAXY QA';
  c.system = {
    ...c.system,
    StarSystem: 'Karama',
    StarPos: [0, 0, 0],
    SystemAddress: 123,
    Population: 482567,
    SystemAllegiance: 'Independent',
    SystemEconomy_Localised: 'High Tech',
    SystemSecurity_Localised: 'High Security',
    SystemGovernment_Localised: 'Corporate',
    SystemFaction: { Name: 'Synthetic Karama Holdings' },
    Factions: [
      {
        Name: 'Synthetic Karama Holdings',
        Influence: 0.523,
        FactionState: 'Boom',
        Allegiance: 'Independent',
        Government: 'Corporate',
      },
    ],
  };
  c.known_systems = { Karama: { name: 'Karama', coords: [0, 0, 0], evidence: c.system.evidence } };
  c.companion.StationLocation = {
    ...c.system,
    StationName: 'Synthetic Galaxy Port',
    StationType: 'Coriolis',
    StationServices: ['Repair', 'Refuel', 'Outfitting', 'Commodities', 'MaterialTrader'],
    MarketID: 99001,
    LandingPads: { Large: 4 },
    Docked: true,
    evidence: c.system.evidence,
  };
  c.surface_bodies = {};
  return snapshot;
}
export function systemReport(kind, name = 'Karama') {
  const stamp = '2026-09-20T12:00:00Z',
    now = new Date().toISOString();
  const system = {
    name,
    id64: name === 'Karama' ? 123 : 456,
    coords: { x: name === 'Karama' ? 0 : 20, y: 0, z: 0 },
    information: {
      allegiance: 'Independent',
      government: 'Corporate',
      economy: 'High Tech',
      secondEconomy: 'Industrial',
      security: 'High',
      population: 482567,
      faction: 'Synthetic Karama Holdings',
    },
    requirePermit: false,
    primaryStar: { type: 'G2 V' },
    date: stamp,
  };
  const station = {
    name: 'Synthetic Galaxy Port',
    marketId: 99001,
    type: 'Coriolis Starport',
    distanceToArrival: 422,
    allegiance: 'Independent',
    government: 'Corporate',
    economy: 'High Tech',
    controllingFaction: { name: 'Synthetic Karama Holdings' },
    maxLandingPadSize: 'L',
    haveMarket: true,
    haveOutfitting: true,
    haveShipyard: true,
    materialTraderType: 'Raw',
    technologyBrokerType: 'Guardian',
    otherServices: ['Repair', 'Refuel', 'Rearm', 'Material Trader', 'Technology Broker'],
    updateTime: { information: stamp },
  };
  const bodies = [
    {
      id: 1,
      name: name + ' A',
      type: 'Star',
      subType: 'G (White-Yellow) Star',
      distanceToArrival: 0,
    },
    {
      id: 2,
      name: name + ' 1',
      type: 'Planet',
      subType: 'High metal content world',
      distanceToArrival: 2145,
      isLandable: true,
      gravity: 0.25,
      atmosphereType: 'No atmosphere',
      rings: [{ name: name + ' 1 A Ring', type: 'Metallic' }],
    },
    {
      id: 3,
      name: name + ' 1 a',
      type: 'Planet',
      subType: 'Rocky body',
      distanceToArrival: 2200,
      isLandable: true,
      parents: [{ Planet: 2 }],
    },
  ];
  const report = {
    provider: 'EDSM',
    classification: 'COMMUNITY_REPORTED',
    retrieved_at: now,
    expires_at: new Date(Date.now() + 6 * 3600000).toISOString(),
    source_id: 'Synthetic QA EDSM fixture',
    warning: 'Synthetic test records only',
    data: {},
  };
  report.data =
    kind === 'system'
      ? system
      : kind === 'stations'
        ? {
            name,
            stations: [
              station,
              {
                name: 'Synthetic Outpost',
                type: 'Outpost',
                distanceToArrival: 182,
                otherServices: ['Repair'],
                updateTime: { information: stamp },
              },
              { name: 'Wrong-System Station', system_name: 'Other System', haveOutfitting: true },
            ],
          }
        : kind === 'factions'
          ? {
              name,
              controllingFaction: { name: 'Synthetic Karama Holdings' },
              factions: [
                {
                  name: 'Synthetic Karama Holdings',
                  influence: 0.523,
                  state: 'Boom',
                  allegiance: 'Independent',
                  lastUpdate: Date.parse(stamp) / 1000,
                },
                {
                  name: 'Synthetic Research Group',
                  influence: 0.287,
                  state: 'Outbreak',
                  allegiance: 'Independent',
                },
              ],
            }
          : kind === 'bodies'
            ? { name, bodies }
            : [];
  return report;
}
export function systemSpanshReport(search) {
  const now = new Date().toISOString(),
    stamp = '2026-09-20T12:00:00Z';
  const report = {
    provider: 'Spansh',
    classification: 'COMMUNITY_REPORTED',
    retrieved_at: now,
    expires_at: new Date(Date.now() + 3600000).toISOString(),
    source_id: 'Synthetic QA Spansh fixture',
    data: { count: 0, page: search.page ?? 0, results: [], reference: { x: 0, y: 0, z: 0 } },
  };
  if (search.kind === 'intelligence') {
    report.data.count = 120;
    report.data.results = Array.from({ length: 50 }, (_, i) => ({
      name: search.page
        ? `Synthetic Sector ${search.page * 50 + i}`
        : i === 0
          ? 'Karama'
          : i === 1
            ? 'Sirius'
            : `Synthetic Sector ${i}`,
      distance: search.page
        ? Math.min(99, search.page * 20 + i)
        : i === 0
          ? 0
          : i === 1
            ? 20
            : i + 30,
      population: 5000 + i,
      allegiance: 'Independent',
      primary_economy: 'High Tech',
      security: 'High',
      government: 'Corporate',
      power: ['Aisling Duval'],
      needs_permit: false,
      updated_at: stamp,
      stations: [
        {
          name: 'Synthetic Galaxy Port',
          large_pads: 4,
          services: [{ name: 'Repair' }, { name: 'Refuel' }],
        },
      ],
    }));
  } else if (search.kind === 'services' || search.kind === 'traders') {
    report.data.count = 2;
    report.data.results = [
      {
        name: 'Synthetic Galaxy Port',
        system_name: 'Karama',
        market_id: 99001,
        distance: 0,
        distance_to_arrival: 422,
        type: 'Coriolis Starport',
        large_pads: 4,
        material_trader: 'Raw',
        technology_broker: 'Guardian',
        services: [
          { name: 'Repair' },
          { name: 'Refuel' },
          { name: 'Market' },
          { name: 'Outfitting' },
        ],
        updated_at: stamp,
      },
      {
        name: 'Synthetic Encoded Port',
        system_name: 'Sirius',
        distance: 20,
        distance_to_arrival: 82,
        type: 'Outpost',
        medium_pads: 2,
        material_trader: 'Encoded',
        services: [{ name: 'Repair' }],
        updated_at: stamp,
      },
    ];
  } else if (search.kind === 'outfitting') {
    report.data.count = 1;
    report.data.results = [
      {
        name: 'Synthetic Galaxy Port',
        system_name: 'Karama',
        distance: 0,
        distance_to_arrival: 422,
        type: 'Coriolis Starport',
        large_pads: 4,
        has_outfitting: true,
        outfitting_updated_at: stamp,
        updated_at: stamp,
        module: { ed_symbol: 'Int_Hyperdrive_Size5_Class5', class: 5, rating: 'A' },
      },
    ];
  }
  return report;
}
export function installSystemFixture({ reports, spanshReport, spansh = false, external = true }) {
  const previous = window.__TAURI_INTERNALS__.invoke.bind(window.__TAURI_INTERNALS__);
  const makeReport = new Function('return (' + spanshReport + ')')();
  window.__systemFixture = { calls: [], fail: false, delay: 0, spansh, external };
  window.__TAURI_INTERNALS__.invoke = async (name, args = {}) => {
    const f = window.__systemFixture;
    if (name === 'get_preference' && ['external_opt_in', 'spansh_opt_in'].includes(args.key))
      return args.key === 'external_opt_in' ? f.external : f.spansh;
    if (name === 'set_preference' && ['external_opt_in', 'spansh_opt_in'].includes(args.key)) {
      f[args.key === 'external_opt_in' ? 'external' : 'spansh'] = args.value;
      return;
    }
    if (name === 'query_galaxy' || name === 'query_spansh') {
      f.calls.push({ name, args });
      const response =
        name === 'query_spansh'
          ? makeReport(args.search)
          : structuredClone(reports[args.system]?.[args.kind]);
      const delay = f.delay;
      if (delay) await new Promise((r) => setTimeout(r, delay));
      if (f.fail) throw Error('Synthetic provider unavailable');
      if (!response) throw Error('No synthetic record for requested system');
      return response;
    }
    return previous(name, args);
  };
}
