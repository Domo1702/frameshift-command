import { describe, expect, it } from 'vitest';
import vectors from '../lib/generated/navigation-action-vectors.json';
import { applyNavigationAction } from '../../tests/navigation-fixture.mjs';

type Navigation = {
  active: string | null;
  settings: unknown;
  routes: {
    id: string;
    name: string;
    kind: string;
    status: string;
    next: number;
    reviewed: boolean;
    ship_id?: string | null;
    carrier_id?: string | null;
    fuel_basis: string;
    completed: { index: number; method: string }[];
    waypoints: { system: string; fuel?: number | null }[];
  }[];
};
/** What the navigation screens read; the fixture does not keep the history, notices or timestamps. */
const visible = (n: Navigation) => ({
  active: n.active,
  settings: n.settings,
  routes: n.routes.map((r) => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    status: r.status,
    next: r.next,
    reviewed: r.reviewed,
    ship_id: r.ship_id ?? null,
    carrier_id: r.carrier_id ?? null,
    fuel_basis: r.fuel_basis,
    completed: r.completed.map((c) => [c.index, c.method]),
    waypoints: r.waypoints.map((w) => [w.system, w.fuel ?? null]),
  })),
});

describe('Playwright navigation fixture', () => {
  it.each(vectors.map((v) => [v.name, v] as const))('matches the backend: %s', (_, v) => {
    const n = structuredClone(v.before) as unknown as Navigation;
    const apply = () => applyNavigationAction(n, v.request, v.at);
    if (v.error) {
      expect(apply).toThrow(v.error);
      return;
    }
    apply();
    expect(visible(n)).toEqual(visible(v.after as unknown as Navigation));
  });
});
