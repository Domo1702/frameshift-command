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
  it('values only fully priced cargo/refinement using dated local sell prices', () => {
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
      source: 'Recorded port',
    });
    s.refined.gold = 1;
    expect(valuation(c, s, now).refined).toBeNull();
    expect(valuation(c, s, now + 86400001).cargo).toBeNull();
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
