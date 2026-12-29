import { describe, it, expect } from 'vitest';
import type { Commander } from './types';
import { surfaceBody } from '../test/arrival-fixtures';
import {
  emptyOperations,
  composition,
  statusTelemetry,
  valuation,
  operationWarning,
  miningLocation,
  contentClass,
  collectorEstimate,
  combatActivityBuckets,
  reportedPercent,
  type OperationRecord,
} from './operations';
import { alertNotification } from './operations-alerts';
const now = Date.parse('2026-11-01T12:00:00Z'),
  stamp = new Date(now).toISOString();
function commander(): Commander {
  return {
    id: 'QA:Live',
    current_ship: '1',
    ships: { '1': { Ship: 'python', CargoCapacity: 100, FuelCapacity: { Main: 32 }, Modules: [] } },
    system: { StarSystem: 'Sol', SystemAddress: 1 },
    companion: {
      Status: {
        timestamp: stamp,
        frameshift_commander_id: 'QA:Live',
        frameshift_ship_id: '1',
        frameshift_system: 'Sol',
        Flags: 2 ** 24 + 8 + 64,
        Pips: [5, 3, 4],
        FireGroup: 2,
        Fuel: { FuelMain: 13.2 },
        Cargo: 90,
      },
    },
    cargo: { Vessel: 'Ship', frameshift_ship_id: '1', Inventory: [{ Name: 'platinum', Count: 2 }] },
    operations: emptyOperations(),
  } as unknown as Commander;
}
describe('trustworthy operations telemetry', () => {
  it('requires matching fresh own-ship status and decodes half pips', () => {
    const c = commander();
    expect(statusTelemetry(c, true, false, now)).toMatchObject({
      available: true,
      pips: [2.5, 1.5, 2],
      firegroup: 3,
      shields: true,
    });
    for (const [watch, demo] of [
      [false, false],
      [true, true],
    ])
      expect(statusTelemetry(c, watch, demo, now).available).toBe(false);
    expect(statusTelemetry(c, true, false, now + 120001).available).toBe(false);
    c.companion.Status!.frameshift_ship_id = '2';
    expect(statusTelemetry(c, true, false, now).pips).toBeNull();
    c.companion.Status!.frameshift_ship_id = '1';
    c.companion.Status!.Flags2 = 1;
    expect(statusTelemetry(c, true, false, now).available).toBe(false);
  });
  it('keeps composition as reported without synthetic Other and tolerates missing values', () => {
    expect(
      composition({
        Materials: [
          { Name: 'gold', Proportion: 5 },
          { Name: 'platinum', Proportion: 28 },
        ],
      }).map((m) => m.percent),
    ).toEqual([28, 5]);
    expect(composition({ Materials: [{ Name: 'gold', Proportion: 101 }] })[0].percent).toBeNull();
    expect(composition(null)).toEqual([]);
    expect(contentClass({ Content: '$AsteroidMaterialContent_High;' })).toBe('high');
  });
  it('values known cargo/refinement and labels missing or historical prices', () => {
    const c = commander(),
      s = c.operations!.mining;
    s.started = new Date(now - 3600000).toISOString();
    s.refined = { platinum: 1 };
    expect(valuation(c, s, now).cargo).toBeNull();
    c.companion.Market = {
      timestamp: stamp,
      StationName: 'Recorded port',
      Items: [{ Name: 'platinum', SellPrice: 10 }],
    };
    expect(valuation(c, s, now)).toMatchObject({
      cargo: 20,
      refined: 10,
      perHour: 10,
    });
    expect(valuation(c, s, now).sources).toEqual([
      { kind: 'sell', source: 'Recorded port', at: stamp, historical: false },
    ]);
    s.refined.gold = 1;
    expect(valuation(c, s, now)).toMatchObject({
      refined: 10,
      partial: true,
      refinedPartial: true,
      missing: ['Gold'],
    });
    expect(valuation(c, s, now + 86400001).cargo).toBe(20);
    expect(valuation(c, s, now + 86400001).sources[0]?.historical).toBe(true);
    expect(valuation(c, s, now + 31 * 86400000).cargo).toBeNull();
  });
  it('matches Frontier dollar symbols, excludes limpets and supports explicit price estimates', () => {
    const c = commander(),
      s = c.operations!.mining;
    s.started = new Date(now - 3600000).toISOString();
    s.refined = { '$tritium_name;': 3 };
    c.cargo!.Inventory = [
      { Name: 'tritium', Count: 4 },
      { Name: 'drones', Count: 61 },
    ];
    c.companion.Market = {
      timestamp: new Date(now - 7 * 86400000).toISOString(),
      StationName: 'Old port',
      Items: [{ Name: '$tritium_name;', SellPrice: 20 }],
    };
    expect(valuation(c, s, now)).toMatchObject({
      cargo: 80,
      refined: 60,
      perHour: 60,
      partial: false,
    });
    delete c.companion.Market;
    c.operations!.mining_settings.price_quotes = {
      tritium: { price: 25, source: 'Manual estimate', timestamp: stamp },
    };
    expect(valuation(c, s, now)).toMatchObject({
      cargo: 100,
      refined: 75,
      perHour: 75,
      partial: false,
    });
  });
  it('labels galactic average fallback instead of treating no demand as a zero sale price', () => {
    const c = commander(),
      s = c.operations!.mining;
    c.companion.Market = {
      timestamp: stamp,
      Items: [{ Name: '$platinum_name;', SellPrice: 0, MeanPrice: 30 }],
    };
    expect(valuation(c, s, now).cargo).toBe(60);
    expect(valuation(c, s, now).sources[0]?.kind).toBe('average');
  });
  it('estimates the Mk II and ordinary collectors from recent launches, not inventory', () => {
    const c = commander();
    c.ships['1'].Modules = [
      { Slot: 'Slot01_Size5', Item: 'int_multidronecontrol_miningv2_size5_class5', On: true },
    ];
    c.operations!.collector_launches = [
      { id: 'a', timestamp: new Date(now - 100000).toISOString(), ship: '1', system: 'Sol' },
      { id: 'b', timestamp: new Date(now - 800000).toISOString(), ship: '1', system: 'Sol' },
      { id: 'c', timestamp: stamp, ship: '2', system: 'Sol' },
    ];
    expect(collectorEstimate(c, now)).toMatchObject({
      capacity: 14,
      lifetime: 780,
      count: 1,
      nextExpiry: 680,
    });
    expect(collectorEstimate(c, now, false).count).toBeNull();
    c.ships['1'].Modules = [
      { Slot: 'Slot01_Size3', Item: 'int_dronecontrol_collection_size3_class5', On: true },
      { Slot: 'Slot02_Size5', Item: 'int_dronecontrol_collection_size5_class4', On: true },
      { Slot: 'Slot03_Size7', Item: 'int_dronecontrol_collection_size7_class5', On: false },
    ];
    expect(collectorEstimate(c, now)).toMatchObject({
      capacity: 5,
      lifetime: 420,
      count: 1,
      nextExpiry: 320,
    });
    c.operations!.mining_settings.collector_capacity = 1;
    c.operations!.mining_settings.collector_lifetime = 60;
    expect(collectorEstimate(c, now)).toMatchObject({ capacity: 1, lifetime: 60, count: 0 });
  });
  it('expires historical warnings and never invents reserve grades', () => {
    const c = commander(),
      o = c.operations!;
    o.warning = { event: 'UnderAttack', timestamp: stamp, expires: now + 12000, data: {} };
    expect(operationWarning(o, statusTelemetry(c, true, false, now), now)).toMatchObject({
      titleKey: 'combat:operationWarning.title.underAttack',
      at: stamp,
      critical: true,
    });
    expect(operationWarning(o, statusTelemetry(c, true, false, now), now + 12001)).toBeNull();
    expect(miningLocation(c).reserve).toBeNull();
    c.operations!.body = 'Sol A 2';
    const sol = surfaceBody({
      body: 'Sol A 2',
      system_address: 1,
      ReserveLevel: 'PristineResources',
    });
    c.surface_bodies = { '1:Sol A 2': sol };
    expect(miningLocation(c).reserve).toBe('Pristine');
    c.operations!.body = 'Sol A 2 A Ring';
    sol.Rings = [{ Name: 'Sol A 2 A Ring' }];
    expect(miningLocation(c).reserve).toBe('Pristine');
    c.system!.SystemAddress = 2;
    expect(miningLocation(c).reserve).toBeNull();
  });
  it('presents a backend alert without deciding anything', () => {
    const c = commander();
    const event = alertNotification(c, {
      id: 'source:1:hull',
      timestamp: stamp,
      system: 'Sol',
      kind: 'hull',
      category: 'combat',
      severity: 'critical',
      title: 'Hull damage',
      detail: 'Hull at 20%',
      popup: true,
      speech: true,
    });
    expect(event).toMatchObject({
      id: 'operations:source:1:hull',
      severity: 'high',
      title: 'Hull damage',
      destination: { module: 'Combat Operations' },
      operation: { kind: 'hull', speech: true },
    });
  });
});
describe('combatActivityBuckets', () => {
  const record = (event: string, minutesAgo: number): OperationRecord => ({
    id: `${event}:${minutesAgo}`,
    kind: 'combat',
    event,
    timestamp: new Date(now - minutesAgo * 60000).toISOString(),
    ship: '1',
    system: 'Sol',
    historical: false,
    data: {},
  });
  it('counts bounties, bonds and PvP kills in two-minute windows, oldest first', () => {
    const buckets = combatActivityBuckets(
      [
        record('Bounty', 0),
        record('Bounty', 1),
        record('FactionKillBond', 3),
        record('CapShipBond', 3),
        record('PVPKill', 19),
        record('RedeemVoucher', 0),
      ],
      now,
    );
    expect(buckets).toHaveLength(10);
    expect(buckets[9]).toEqual({ bounty: 2, bond: 0, pvp: 0 });
    expect(buckets[8]).toEqual({ bounty: 0, bond: 2, pvp: 0 });
    expect(buckets[0]).toEqual({ bounty: 0, bond: 0, pvp: 1 });
  });
  it('leaves out events older than twenty minutes or later than now', () => {
    const buckets = combatActivityBuckets([record('Bounty', 20), record('Bounty', -1)], now);
    expect(buckets.every((b) => b.bounty === 0)).toBe(true);
  });
});
describe('reportedPercent', () => {
  it('keeps a percentage from 0 to 100 and nothing else', () => {
    expect(reportedPercent(0)).toBe(0);
    expect(reportedPercent(42.5)).toBe(42.5);
    expect(reportedPercent(100)).toBe(100);
    for (const value of [101, -1, Number.NaN, '50', null, undefined])
      expect(reportedPercent(value)).toBeNull();
  });
});

it('caps recorded mining estimates at demand and excludes restricted cargo', () => {
  const c = commander(),
    session = c.operations!.mining;
  c.companion.Market = {
    timestamp: stamp,
    Items: [{ Name: 'platinum', SellPrice: 10, Demand: 1 }],
  };
  expect(valuation(c, session, now)).toMatchObject({ cargo: 10, cargoPartial: true });
  c.cargo!.Inventory = [{ Name: 'platinum', Count: 2, Stolen: 1 }];
  expect(valuation(c, session, now).cargo).toBeNull();
});
