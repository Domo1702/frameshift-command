import { fixtureSnapshot } from './dashboard-fixture.mjs';
/** A synthetic snapshot in the app's shape. @returns {import('../src/lib/types').Snapshot} */
export function consoleSnapshot() {
  const snapshot = fixtureSnapshot(),
    c = snapshot.state.commanders[snapshot.state.active];
  const station = {
    event: 'Docked',
    timestamp: c.system.evidence.observed_at,
    Docked: true,
    StationName: 'i Sola Ring',
    StationType: 'Ocellus',
    MarketID: 42,
    StarSystem: c.system.StarSystem,
    SystemAddress: c.system.SystemAddress,
    StationFaction: { Name: "Aisling's Angels" },
    StationAllegiance: 'Empire',
    StationGovernment_Localised: 'Patronage',
    StationEconomy_Localised: 'Industrial',
    DistFromStarLS: 422,
    LandingPads: { Small: 12, Medium: 8, Large: 8 },
    StationServices: [
      'repair',
      'refuel',
      'rearm',
      'outfitting',
      'shipyard',
      'commodities',
      'missions',
      'contacts',
      'exploration',
      'crewlounge',
      'materialtrader',
      'techbroker',
    ],
    evidence: c.system.evidence,
  };
  c.system = {
    ...c.system,
    ...station,
    event: 'Location',
    SystemSecurity_Localised: 'High Security',
    SystemAllegiance: 'Empire',
    Factions: [
      { Name: "Aisling's Angels", Influence: 0.68 },
      { Name: 'Synthetic Local Faction', Influence: 0.22 },
      { Name: 'Synthetic Other Faction', Influence: 0.1 },
    ],
    station_services_name: station.StationName,
    station_evidence: station.evidence,
  };
  c.companion = {
    StationLocation: station,
    DashboardArtwork: {
      systemKey: 'karama',
      systemIndex: 0,
      stationKey: 'Karama:42',
      stationIndex: 0,
    },
  };
  return snapshot;
}
export function installConsoleOptions(options = {}) {
  const scope = window,
    invoke = scope.__TAURI_INTERNALS__.invoke;
  scope.__TAURI_INTERNALS__.invoke = async (name, args = {}) => {
    if (name === 'select_commander') return;
    if (name === 'get_preference') {
      if (args.key === 'spansh_opt_in') return !!options.spansh;
      if (args.key === 'external_opt_in') return !!options.external;
    }
    if (name === 'query_galaxy') {
      scope.__dashboardFixture.calls.push({ name, args });
      if (scope.__dashboardFixture.failStationReport)
        throw Error('Synthetic station report unavailable');
      const c = scope.__dashboardFixture.snapshot().state.commanders['QA:Live'];
      return {
        provider: 'EDSM',
        classification: 'COMMUNITY_REPORTED',
        retrieved_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 3600000).toISOString(),
        source_id: 'Synthetic station report',
        data: {
          name: c.system.StarSystem,
          stations: [
            {
              name: 'i Sola Ring',
              marketId: 42,
              materialTraderType: 'Raw',
              technologyBrokerType: 'Guardian',
              otherServices: ['Refuel'],
              updateTime: { information: '2026-10-14T12:00:00Z' },
            },
          ],
        },
      };
    }
    return invoke(name, args);
  };
}
