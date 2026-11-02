import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { importNavigationFile } from './navigation-import';
import { exportPlan, manualPlan, navigationDefaults, routeTotals } from './navigation-plan';
const fixture = (file: string) => readFileSync(`tests/fixtures/navigation/${file}`, 'utf8');
const at = '2026-11-02T12:00:00Z';
describe('local Spansh Navigation import', () => {
  for (const extension of ['json', 'csv']) {
    it(`imports neutron ${extension} as ordered sparse waypoints, without inventing fuel`, () => {
      const { plan, format } = importNavigationFile(
        fixture(`spansh-neutron.${extension}`),
        'carrier',
        at,
      );
      expect(plan.kind).toBe('neutron');
      expect(format).toBe(extension === 'json' ? 'Spansh JSON' : 'Spansh CSV');
      expect(plan.granularity).toBe('waypoints');
      expect(plan.waypoints[1]).toMatchObject({
        system: 'SYNTHETIC NEUTRON',
        neutron: true,
        distance: 120.5,
        jumps: 3,
        fuel: null,
      });
      expect(routeTotals(plan, navigationDefaults())).toMatchObject({
        distance: 920.5,
        jumps: 8,
        fuel: null,
      });
      expect(plan).toMatchObject({ next: 1, reviewed: false, completed: [], status: 'draft' });
    });
    it(`imports carrier ${extension} fuel_used, never fuel_remaining or remaining straight-line distance`, () => {
      const { plan, warnings } = importNavigationFile(
        fixture(`spansh-carrier.${extension}`),
        'neutron',
        at,
      );
      expect(plan.kind).toBe('carrier');
      expect(plan.granularity).toBe('jumps');
      expect(plan.waypoints[1]).toMatchObject({ fuel: 70, distance: 450, refuel: true });
      expect(routeTotals(plan, navigationDefaults())).toMatchObject({
        distance: 800,
        jumps: 2,
        fuel: 130,
      });
      expect(plan.source_at).toBe(at);
      expect(plan.fuel_basis).toContain('calculation date unknown');
      expect(warnings.join(' ')).toContain('not current tank');
    });
  }
  it('preserves quoted system names, escaped quotes, BOM, CRLF and repeated waypoints', () => {
    const { plan } = importNavigationFile(
      '\uFEFFSystem Name,Distance,Neutron Star,Jumps\r\n"A, \"\"One\"\"",0,No,0\r\nB,12,Yes,1\r\n"A, \"\"One\"\"",12,No,1\r\n',
    );
    expect(plan.waypoints.map((w) => w.system)).toEqual(['A, "One"', 'B', 'A, "One"']);
  });
  it('allows an explicit type for sparse CSV without type markers and keeps missing values unknown', () => {
    const text = 'System Name,Fuel Used\nAlpha,\nBeta,20';
    expect(importNavigationFile(text, 'neutron', at)).toMatchObject({
      chooseKind: true,
      plan: { kind: 'neutron', granularity: 'waypoints' },
    });
    const { plan } = importNavigationFile(text, 'carrier', at);
    expect(plan.waypoints[1]).toMatchObject({ fuel: 20, distance: null });
    expect(routeTotals(plan, navigationDefaults()).distance).toBeNull();
    const unknownFuel = importNavigationFile('System Name\nAlpha\nBeta', 'carrier', at).plan;
    expect(routeTotals(unknownFuel, navigationDefaults()).fuel).toBeNull();
  });
  it('imports portable FrameShift JSON without trusting review, progress or identity', () => {
    const original = manualPlan('Portable', 'carrier', ['A', 'B']);
    original.reviewed = true;
    const imported = importNavigationFile(exportPlan(original));
    expect(imported.format).toBe('FrameShift JSON');
    expect(imported.plan.reviewed).toBe(false);
    expect(imported.plan.id).not.toBe(original.id);
  });
  it('preserves supplied coordinates and exact string addresses while dropping imprecise numeric IDs', () => {
    const result = {
      system_jumps: [
        { system: 'A', coords: { x: -1, y: 0, z: 1 }, id64: '72057594037927935' },
        { system: 'B', x: 2, y: 3, z: 4, id64: 72057594037927935 },
      ],
    };
    const imported = importNavigationFile(JSON.stringify({ result }));
    expect(imported.plan.waypoints[0]).toMatchObject({
      coords: [-1, 0, 1],
      address: '72057594037927935',
    });
    expect(imported.plan.waypoints[1].address).toBeNull();
    expect(imported.warnings.join(' ')).toContain('imprecise numeric');
  });
  it.each([
    '',
    '{',
    '{"status":"queued"}',
    '[]',
    'System Name,Distance\nA,0\nB,NaN',
    'System Name,Distance\nA,12\nB,20',
    'System Name,Distance\nA,0\n,20',
    'System Name,Distance\nA,0\nB,-1',
    'System Name,Jumps\nA,0\nB,1.5',
    'System Name,Refuel\nA,No\nB,Perhaps',
    'System Name,Name,Name\nA,A,A\nB,B,B',
    'System Name,Distance\nA,0\nB,20,extra',
    'System Name,Distance\nA,0\n"B,20',
    'System Name,Distance\nA,0\n"B"oops,20',
    'System Name,Body\nA,A1\nB,B1',
    'System Name,Fuel Remaining,Inject\nA,20,No\nB,10,Yes',
    '{"result":{"jumps":[{"name":"A","fuel_in_tank":20},{"name":"B"}]}}',
  ])('rejects malformed or unsupported input %s', (text) =>
    expect(() => importNavigationFile(text)).toThrow(),
  );
  it('bounds input bytes and waypoint counts before creating a plan', () => {
    expect(() => importNavigationFile('é'.repeat(1_000_001))).toThrow('2 MB');
    expect(() =>
      importNavigationFile(
        'System Name\n' + Array.from({ length: 2001 }, (_, i) => `System ${i}`).join('\n'),
      ),
    ).toThrow('2,000');
  });
});
