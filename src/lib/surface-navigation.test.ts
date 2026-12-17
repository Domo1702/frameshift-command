import { describe, expect, it } from 'vitest';
import {
  sphericalNavigation,
  signedTurn,
  wrapHeading,
  surfaceNavigation,
  validateTarget,
  type SurfaceTarget,
} from './surface-navigation';
import type { Commander } from './types';
const now = Date.parse('2026-10-14T12:00:00Z');
const target: SurfaceTarget = {
  id: 'test',
  materialId: 'polonium',
  systemName: 'HIP 36601',
  bodyName: 'C 1 A',
  siteName: 'Synthetic site',
  latitude: 0,
  longitude: 1,
};
function commander(): Commander {
  return {
    id: 'F1:Live',
    system: { StarSystem: 'HIP 36601' },
    companion: {
      Status: {
        timestamp: new Date(now).toISOString(),
        frameshift_system: 'HIP 36601',
        frameshift_commander_id: 'F1:Live',
        Flags: 1 << 21,
        BodyName: 'HIP 36601 C 1 A',
        Latitude: 0,
        Longitude: 0,
        Heading: 89,
        PlanetRadius: 1000000,
        Altitude: 12,
      },
    },
  } as unknown as Commander;
}
const options = { now, activeId: 'F1:Live' };
describe('Planetary spherical navigation', () => {
  it('uses great-circle bearing and radius-scaled surface distance', () => {
    const n = sphericalNavigation(0, 0, 0, 1, 1000000);
    expect(n.bearing).toBeCloseTo(90);
    expect(n.distance).toBeCloseTo((Math.PI / 180) * 1000000);
    expect(sphericalNavigation(0, 0, 1, 0).bearing).toBeCloseTo(0);
    expect(sphericalNavigation(0, 0, -1, 0).bearing).toBeCloseTo(180);
    expect(sphericalNavigation(0, 0, 0, -1).bearing).toBeCloseTo(270);
  });
  it('handles longitude and heading wrapping, poles, equal positions and antipodes', () => {
    expect(sphericalNavigation(0, 179.9, 0, -179.9, 1000000).distance).toBeCloseTo(
      (1000000 * Math.PI) / 900,
    );
    expect(sphericalNavigation(0, 179.9, 0, -179.9).bearing).toBeCloseTo(90);
    expect(signedTurn(1 - 359)).toBe(2);
    expect(signedTurn(359 - 1)).toBe(-2);
    expect(wrapHeading(-1)).toBe(359);
    for (const lat of [-90, 90])
      expect(
        Number.isFinite(sphericalNavigation(lat, 0, lat > 0 ? 80 : -80, 100, 1000).distance),
      ).toBe(true);
    expect(sphericalNavigation(20, 30, 20, 30, 1000)).toMatchObject({
      distance: 0,
      bearing: undefined,
    });
    expect(sphericalNavigation(0, 0, 0, 180, 1000)).toMatchObject({ bearing: undefined });
    expect(sphericalNavigation(0, 0, 0, 180, 1000).distance).toBeCloseTo(Math.PI * 1000);
  });
  it('rejects invalid coordinates and never invents missing or invalid radii', () => {
    for (const lat of [91, -91, NaN, Infinity])
      expect(() => sphericalNavigation(lat, 0, 0, 0)).toThrow();
    expect(() => sphericalNavigation(0, 181, 0, 0)).toThrow();
    for (const radius of [undefined, 0, -1, NaN])
      expect(sphericalNavigation(0, 0, 1, 1, radius).distance).toBeUndefined();
    expect(validateTarget({ ...target, latitude: '0' })).toBeNull();
    expect(validateTarget({ ...target, longitude: 190 })).toBeNull();
  });
});
describe('Surface telemetry state machine', () => {
  it('distinguishes stopped, wrong system, wrong body, waiting and active states', () => {
    const c = commander();
    expect(surfaceNavigation(null, c, options).status).toBe('stopped');
    c.system!.StarSystem = 'Sol';
    const wrong = surfaceNavigation(target, c, options);
    expect(wrong.status).toBe('wrong-system');
    expect(wrong.bearing).toBeUndefined();
    expect(wrong.distance).toBeUndefined();
    c.system!.StarSystem = target.systemName;
    c.companion.Status!.BodyName = 'HIP 36601 C 1 B';
    expect(surfaceNavigation(target, c, options).status).toBe('wrong-body');
    c.companion.Status!.BodyName = 'c 1 a';
    delete c.companion.Status!.Heading;
    expect(surfaceNavigation(target, c, options).status).toBe('waiting');
    c.companion.Status!.Heading = 89;
    expect(surfaceNavigation(target, c, options)).toMatchObject({
      status: 'active',
      heading: 89,
      bearing: 90,
      turn: 1,
      altitude: 12,
    });
  });
  it('never combines different commanders, sessions, bodies, systems or stale timestamps', () => {
    for (const value of [
      { frameshift_system: 'Sol' },
      { frameshift_commander_id: 'OTHER' },
      { timestamp: 'bad' },
      { timestamp: new Date(now - 61000).toISOString() },
      { timestamp: new Date(now + 6000).toISOString() },
      { frameshift_available: false },
    ]) {
      const c = commander();
      Object.assign(c.companion.Status!, value);
      expect(surfaceNavigation(target, c, options).status).toBe('lost');
    }
    expect(surfaceNavigation(target, commander(), { ...options, activeId: 'OTHER' }).status).toBe(
      'lost',
    );
    expect(surfaceNavigation(target, commander(), { ...options, connected: false }).status).toBe(
      'lost',
    );
    const legacy = commander();
    legacy.mode = 'Legacy';
    expect(
      surfaceNavigation({ ...target, compatibility: 'Live 4.0 / Odyssey terrain' }, legacy, options)
        .status,
    ).toBe('lost');
    const c = commander();
    c.companion.Status!.BodyName = 'HIP 36601 C 11 A';
    expect(surfaceNavigation(target, c, options).status).toBe('wrong-body');
  });
  it('supports approach/SRV/on-foot, threshold arrival, loss and automatic recovery', () => {
    const c = commander();
    const s = c.companion.Status!;
    s.Flags = (s.Flags ?? 0) | (1 << 26);
    expect(surfaceNavigation(target, c, options).context).toBe('SRV');
    s.Flags2 = 1;
    expect(surfaceNavigation(target, c, options).context).toBe('On foot');
    s.Longitude = 0.9999;
    expect(surfaceNavigation(target, c, options).status).toBe('arrived');
    s.Longitude = 0.99;
    expect(surfaceNavigation(target, c, options).status).toBe('active');
    expect(surfaceNavigation(target, c, { ...options, arrival: 200 }).status).toBe('arrived');
    delete s.PlanetRadius;
    expect(surfaceNavigation(target, c, options)).toMatchObject({
      status: 'active',
      distance: undefined,
    });
    s.timestamp = new Date(now - 90000).toISOString();
    expect(surfaceNavigation(target, c, options).status).toBe('lost');
    s.timestamp = new Date(now).toISOString();
    expect(surfaceNavigation(target, c, options).status).toBe('active');
  });
});
