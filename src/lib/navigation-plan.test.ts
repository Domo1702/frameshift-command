import { describe, it, expect } from 'vitest';
import {
  manualPlan,
  importPlan,
  exportPlan,
  routeTotals,
  navigationDefaults,
  tritiumBudget,
  carrierFuel,
  emptyNavigation,
  scheduleStatus,
  validatePlan,
} from './navigation-plan';
import type { Commander } from './types';
import { journalEvidence } from '../test/arrival-fixtures';
describe('navigation evidence and budgets', () => {
  it('takes waypoint coordinates from systems the commander has visited', () => {
    const c = {
      known_systems: { Sol: { name: 'Sol', coords: [0, 0, 0], evidence: journalEvidence() } },
    } as Partial<Commander> as Commander;
    const r = manualPlan('Test', 'carrier', ['sol', 'Unvisited']);
    expect(r.waypoints.map((w) => w.coords)).toEqual([undefined, undefined]);
    const known = manualPlan('Test', 'carrier', ['sol', 'Unvisited'], c);
    expect(known.waypoints.map((w) => w.coords ?? null)).toEqual([[0, 0, 0], null]);
  });
  it('exports and imports a portable plan without trusting progress or safety review', () => {
    const r = manualPlan('Test', 'carrier', ['A', 'B']);
    r.reviewed = true;
    r.next = 2;
    r.completed = [
      { index: 1, method: 'confirmed', at: '2026-11-02T10:00:00Z', source: 'fixture' },
    ];
    const p = importPlan(exportPlan(r));
    expect(p.next).toBe(1);
    expect(p.completed).toEqual([]);
    expect(p.reviewed).toBe(false);
    expect(p.id).not.toBe(r.id);
  });
  it('rejects invalid schema, oversized inputs, bad coordinates and unsourced fuel', () => {
    const r = manualPlan('Test', 'carrier', ['A', 'B']);
    expect(() => importPlan('{')).toThrow();
    expect(() => importPlan(JSON.stringify({ format: 'other', version: 1, route: r }))).toThrow();
    expect(() => importPlan('x'.repeat(2000001))).toThrow();
    expect(() => validatePlan({ ...r, range: 501 })).toThrow();
    expect(() =>
      validatePlan({ ...r, waypoints: [r.waypoints[0], { system: 'B', coords: [NaN, 1, 2] }] }),
    ).toThrow();
    r.waypoints[1].fuel = 55;
    expect(() => validatePlan(r)).toThrow('dated source');
  });
  it('keeps unknown distance, jumps, fuel and time unknown for sparse plans', () => {
    const r = manualPlan('Neutron', 'neutron', ['A', 'B']);
    const t = routeTotals(r, navigationDefaults());
    expect(t).toMatchObject({ distance: null, fuel: null, jumps: null, minutes: null, stops: 1 });
  });
  it('uses verified coordinates and configurable timing, excluding completed legs', () => {
    const r = manualPlan('Carrier', 'carrier', ['A', 'B', 'C']);
    r.waypoints[0].coords = [0, 0, 0];
    r.waypoints[1].coords = [3, 4, 0];
    r.waypoints[2].coords = [6, 8, 0];
    r.waypoints[1].fuel = 20;
    r.waypoints[2].fuel = 30;
    let t = routeTotals(r, navigationDefaults());
    expect(t).toMatchObject({ distance: 10, fuel: 50, jumps: 2, minutes: 37 });
    r.next = 2;
    t = routeTotals(r, navigationDefaults());
    expect(t).toMatchObject({ distance: 5, fuel: 30, jumps: 1, minutes: 16 });
  });
  it('separates tank transfers, cargo reserves and genuinely missing stock', () => {
    expect(tritiumBudget(300, 100, 100, 50)).toMatchObject({
      total: 200,
      deficit: 150,
      margin: -150,
      transfer: 250,
    });
    expect(tritiumBudget(null, 100, 100, 50).deficit).toBeNull();
    expect(tritiumBudget(300, 100, null, 50).total).toBeNull();
  });
  it('prefers a newer manual tank override and flags stale observations', () => {
    const n = emptyNavigation();
    n.telemetry = { carrier_fuel: { tank: 200, carrier: null, timestamp: '2026-11-01T10:00:00Z' } };
    n.settings.tank = 300;
    n.settings.values_at = '2026-11-02T10:00:00Z';
    expect(carrierFuel(n, Date.parse('2026-11-02T11:00:00Z'))).toMatchObject({
      tank: 300,
      source: 'Manual',
      stale: false,
    });
    expect(carrierFuel(n, Date.parse('2026-11-05T11:00:00Z')).stale).toBe(true);
  });
  it('departure expiry is pending verification, not arrival', () => {
    const r = manualPlan('Carrier', 'carrier', ['A', 'B']);
    r.status = 'scheduled';
    r.carrier_id = '99';
    const n = emptyNavigation();
    n.telemetry = {
      schedule: {
        carrier: '99',
        departure: '2026-11-02T10:15:00Z',
        destination: null,
        timestamp: '2026-11-02T10:00:00Z',
      },
    };
    expect(scheduleStatus(n, r, Date.parse('2026-11-02T10:14:00Z'))?.seconds).toBe(60);
    expect(scheduleStatus(n, r, Date.parse('2026-11-02T10:16:00Z'))?.label).toContain(
      'Pending verification',
    );
    expect(r.next).toBe(1);
  });
});
