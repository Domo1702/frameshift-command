import { describe, it, expect } from 'vitest';
import type { Commander } from './types';
import {
  emptyOperations,
  composition,
  statusTelemetry,
  valuation,
  operationWarning,
  miningLocation,
  contentClass,
  collectorEstimate,
} from './operations';
import { operationAlert, miningCargoAlert } from './operations-alerts';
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
    c.companion.Status.frameshift_ship_id = '2';
    expect(statusTelemetry(c, true, false, now).pips).toBeNull();
    c.companion.Status.frameshift_ship_id = '1';
    c.companion.Status.Flags2 = 1;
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
    expect(
      composition({ Materials: [{ Name: 'gold', Proportion: 101 }] } as any)[0].percent,
    ).toBeNull();
    expect(composition(null)).toEqual([]);
    expect(contentClass({ Content: '$AsteroidMaterialContent_High;' })).toBe('High');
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
    expect(valuation(c, s, now).source).toContain('Recorded port');
    s.refined.gold = 1;
    expect(valuation(c, s, now)).toMatchObject({
      refined: 10,
      partial: true,
      refinedPartial: true,
      missing: ['Gold'],
    });
    expect(valuation(c, s, now + 86400001).cargo).toBe(20);
    expect(valuation(c, s, now + 86400001).source).toContain('Historical');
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
    expect(valuation(c, s, now).source).toContain('galactic average');
  });
  it('estimates the Mk II and ordinary collectors from recent launches, not inventory', () => {
    const c = commander();
    c.ships['1'].Modules = [{ Item: 'int_multidronecontrol_miningv2_size5_class5', On: true }];
    c.operations!.collector_launches = [
      { timestamp: new Date(now - 100000).toISOString(), ship: '1', system: 'Sol' },
      { timestamp: new Date(now - 800000).toISOString(), ship: '1', system: 'Sol' },
      { timestamp: stamp, ship: '2', system: 'Sol' },
    ];
    expect(collectorEstimate(c, now)).toMatchObject({
      capacity: 14,
      lifetime: 780,
      count: 1,
      nextExpiry: 680,
    });
    expect(collectorEstimate(c, now, false).count).toBeNull();
    c.ships['1'].Modules = [
      { Item: 'int_dronecontrol_collection_size3_class5', On: true },
      { Item: 'int_dronecontrol_collection_size5_class4', On: true },
      { Item: 'int_dronecontrol_collection_size7_class5', On: false },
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
    o.warning = { event: 'UnderAttack', timestamp: stamp, expires: now + 12000 };
    expect(operationWarning(o, statusTelemetry(c, true, false, now), now)?.title).toBe(
      'UNDER ATTACK',
    );
    expect(operationWarning(o, statusTelemetry(c, true, false, now), now + 12001)).toBeNull();
    expect(miningLocation(c).reserve).toBe('Unknown');
    c.operations!.body = 'Sol A 2';
    c.surface_bodies = {
      '1:Sol A 2': { body: 'Sol A 2', system_address: 1, reserve_level: 'PristineResources' },
    };
    expect(miningLocation(c).reserve).toBe('Pristine');
    c.operations!.body = 'Sol A 2 A Ring';
    c.surface_bodies['1:Sol A 2'].rings = [{ Name: 'Sol A 2 A Ring' }];
    expect(miningLocation(c).reserve).toBe('Pristine');
    c.system!.SystemAddress = 2;
    expect(miningLocation(c).reserve).toBe('Unknown');
  });
  it('alerts are opt-in, fresh, scoped and ignore imports; no minor hull spam', () => {
    const c = commander(),
      o = c.operations!,
      r = {
        id: 'source:1',
        event: 'ProspectedAsteroid',
        kind: 'mining' as const,
        timestamp: stamp,
        system: 'Sol',
        ship: '1',
        historical: false,
        data: { MotherlodeMaterial: 'voidopals' },
      };
    expect(operationAlert(c, r, now)).toBeNull();
    o.mining_settings.notifications = true;
    expect(operationAlert(c, r, now)?.operation?.kind).toBe('core');
    expect(operationAlert(c, { ...r, historical: true }, now)).toBeNull();
    expect(operationAlert(c, r, now + 10001)).toBeNull();
    expect(operationAlert(c, { ...r, system: 'Other' }, now)).toBeNull();
    o.combat_settings.notifications = true;
    expect(
      operationAlert(c, { ...r, event: 'HullDamage', kind: 'combat', data: { Health: 0.8 } }, now),
    ).toBeNull();
    expect(
      operationAlert(c, { ...r, event: 'HullDamage', kind: 'combat', data: { Health: 0.2 } }, now)
        ?.severity,
    ).toBe('high');
    o.mining.started = stamp;
    expect(miningCargoAlert(c, true, false, now)?.operation?.kind).toBe('cargo');
    expect(miningCargoAlert(c, true, true, now)).toBeNull();
  });
});
