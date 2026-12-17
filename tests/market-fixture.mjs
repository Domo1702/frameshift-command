import { consoleSnapshot } from './console-fixture.mjs';
/** A synthetic snapshot in the app's shape. @returns {import('../src/lib/types').Snapshot} */
export function marketSnapshot() {
  const snapshot = consoleSnapshot(),
    c = snapshot.state.commanders[snapshot.state.active];
  snapshot.demo = true;
  c.name = 'SYNTHETIC QA';
  c.mode = 'Simulated';
  c.system.StarSystem = 'Sol';
  c.companion.StationLocation.StarSystem = 'Sol';
  c.companion.StationLocation.evidence.provider = 'Simulated';
  c.companion.StationLocation.StationName = 'Synthetic Dock';
  c.ships[c.current_ship].CargoCapacity = 192;
  const stamp = new Date().toISOString();
  c.companion.Market = {
    event: 'Market',
    MarketID: 42,
    StationName: 'Synthetic Dock',
    StarSystem: 'Sol',
    timestamp: stamp,
    Items: ['Gold', 'Platinum', 'Painite', 'Bertrandite', 'Indite', 'Gallite'].map((Name, i) => ({
      Name: Name.toLowerCase(),
      BuyPrice: 223450 + i * 100,
      SellPrice: 220000 + i * 100,
      Stock: 4000,
      Demand: 1200,
    })),
  };
  c.cargo = { event: 'Cargo', Vessel: 'Ship', Inventory: [{ Name: 'platinum', Count: 120 }] };
  return snapshot;
}
export function installMarketOptions() {
  const original = window.__TAURI_INTERNALS__.invoke;
  window.__TAURI_INTERNALS__.invoke = async function (name, args = {}) {
    if (
      name === 'get_preference' &&
      (args.key.startsWith('market-workspace:') || args.key === 'eddata_opt_in')
    )
      return JSON.parse(localStorage.getItem('qa:market:' + args.key) || 'null');
    if (
      name === 'set_preference' &&
      (args.key.startsWith('market-workspace:') || args.key === 'eddata_opt_in')
    ) {
      localStorage.setItem('qa:market:' + args.key, JSON.stringify(args.value));
      return;
    }
    if (name === 'select_commander') return;
    return original(name, args);
  };
}
