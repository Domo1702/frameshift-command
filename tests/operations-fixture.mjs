import { fixtureSnapshot } from './dashboard-fixture.mjs';
/** A synthetic snapshot in the app's shape. @returns {import('../src/lib/types').Snapshot} */
export function operationsSnapshot() {
  const s = fixtureSnapshot(),
    c = s.state.commanders[s.state.active],
    stamp = new Date().toISOString();
  c.name = 'SYNTHETIC OPERATIONS QA';
  c.ships['20'] = {
    Ship: 'federation_corvette',
    ShipName: 'SIMULATED STARBOUND',
    CargoCapacity: 192,
    FuelCapacity: { Main: 32 },
    Modules: [
      { Slot: 'LargeHardpoint1', Item: 'hpt_mininglaser_fixed_medium', On: true },
      { Slot: 'Slot01_Size6', Item: 'int_refinery_size4_class5', On: true },
      { Slot: 'Slot02_Size6', Item: 'int_dronecontrol_collection_size5_class5', On: true },
      { Slot: 'LargeHardpoint2', Item: 'hpt_beamlaser_fixed_large', On: true },
    ],
  };
  const prefs = {
    auto_start: true,
    notifications: false,
    speech: false,
    compact: true,
    animations: false,
    estimates: false,
    retention: 100,
    hidden: [],
  };
  const session = () => ({
    started: new Date(Date.now() - 1800000).toISOString(),
    ended: null,
    floor: 0,
    paused: false,
    counts: {},
    refined: {},
    collected: {},
  });
  c.operations = {
    mining_settings: { ...prefs },
    combat_settings: { ...prefs },
    mining: {
      ...session(),
      counts: { prospected: 8, motherlodes: 1, refined: 3, pickups: 2, unknown_pickup_quantity: 2 },
      refined: { platinum: 2, painite: 1 },
    },
    combat: {
      ...session(),
      counts: {
        bounty_awards: 2,
        bounty_credits: 230000,
        bond_awards: 1,
        bond_credits: 350000,
        bounty_redeemed: 100000,
        pvp_kills: 1,
      },
    },
    sessions: [],
    recent: [],
    targets: [],
    prospector: {
      timestamp: stamp,
      Materials: [
        { Name: 'platinum', Proportion: 28 },
        { Name: 'painite', Proportion: 14 },
        { Name: 'osmium', Proportion: 8 },
      ],
      Content: 'High',
      Remaining: 42,
    },
    target: {
      timestamp: stamp,
      TargetLocked: true,
      Ship: 'krait_mkii',
      ScanStage: 3,
      PilotName: 'SYNTHETIC Rogue Seven',
      PilotRank: 'Dangerous',
      LegalStatus: 'Wanted',
      Faction: 'QA Pirates',
      Bounty: 230000,
      ShieldHealth: 72,
      HullHealth: 48,
    },
    hull: { value: 0.8, timestamp: stamp, source: 'HullDamage', ship: '20' },
    shields: { up: true, timestamp: stamp, ship: '20' },
    warning: null,
    context: 'Karama:20',
    body: 'Karama A 2',
  };
  c.operations.targets = [structuredClone(c.operations.target)];
  c.operations.recent = Array.from({ length: 8 }, (_, i) => ({
    id: `qa:${i}`,
    event: i % 2 ? 'Bounty' : 'MiningRefined',
    kind: i % 2 ? 'combat' : 'mining',
    timestamp: stamp,
    system: 'Karama',
    ship: '20',
    historical: false,
    data: i % 2 ? { TotalReward: 115000 } : { Type: 'platinum' },
  }));
  c.surface_bodies = {
    ring: {
      body: 'Karama A 2',
      system: 'Karama',
      system_address: 123,
      ReserveLevel: 'PristineResources',
    },
  };
  c.cargo = {
    Vessel: 'Ship',
    timestamp: stamp,
    frameshift_ship_id: '20',
    Inventory: [
      { Name: 'platinum', Count: 22 },
      { Name: 'painite', Count: 12 },
      { Name: 'drones', Count: 8 },
    ],
  };
  c.companion.Status = {
    timestamp: stamp,
    frameshift_commander_id: c.id,
    frameshift_ship_id: '20',
    frameshift_system: 'Karama',
    frameshift_available: true,
    Flags: 2 ** 24 + 8 + 64,
    Pips: [8, 4, 0],
    FireGroup: 2,
    Fuel: { FuelMain: 13.2 },
    Cargo: 42,
  };
  const other = structuredClone(c);
  other.id = 'OTHER:Live';
  other.name = 'SYNTHETIC OTHER COMMANDER';
  delete other.operations;
  other.companion = {};
  s.state.commanders[other.id] = other;
  return s;
}
export function installOperationsBridge() {
  const scope = window,
    base = scope.__TAURI_INTERNALS__,
    invoke = base.invoke;
  base.invoke = async (name, args = {}) => {
    if (name !== 'operations_control') return invoke(name, args);
    const s = scope.__dashboardFixture.snapshot(),
      c = s.state.commanders[args.commanderId];
    if (args.action === 'settings') c.operations[`${args.kind}_settings`] = args.settings;
    else {
      c.operations[args.kind] = {
        started: args.action === 'stop' ? null : new Date().toISOString(),
        ended: null,
        floor: Date.now(),
        paused: args.action === 'stop',
        counts: {},
        refined: {},
        collected: {},
      };
      c.operations[args.kind === 'mining' ? 'prospector' : 'target'] = null;
    }
    scope.__dashboardFixture.update(s);
  };
}
