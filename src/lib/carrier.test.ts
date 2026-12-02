import { describe, expect, it } from 'vitest';
import {
  jumpStatus,
  normalizeCarrierSettings,
  ownedCarrier,
  serviceStatus,
  type Carrier,
} from './carrier';
const now = Date.parse('2026-10-30T12:00:00Z');
const carrier = (jump: Carrier['jump']): Carrier => ({
  id: '42',
  name: null,
  callsign: null,
  location: null,
  stats: null,
  services: {},
  jump,
  history: [],
  updated: '',
});
describe('carrier countdown', () => {
  it('uses an absolute deadline across restart, missed ticks and resume', () => {
    const c = carrier({
      status: 'scheduled',
      requested: '2026-10-30T11:55:00Z',
      departure: '2026-10-30T12:08:42Z',
    });
    expect(jumpStatus(c, now).countdown).toBe('08:42');
    const restored = JSON.parse(JSON.stringify(c)) as typeof c;
    expect(jumpStatus(restored, now + 420000).countdown).toBe('01:42');
    expect(jumpStatus(restored, now + 999999).label).toBe('Awaiting confirmation');
    expect(jumpStatus(restored, now + 999999).countdown).toBe('00:00');
    expect(c.jump?.status).toBe('scheduled');
  });
  it('supports hours, clock correction and truthful unknown dates', () => {
    expect(
      jumpStatus(carrier({ status: 'scheduled', departure: '2026-10-30T14:00:01Z' }), now)
        .countdown,
    ).toBe('02:00:01');
    expect(jumpStatus(carrier({ status: 'scheduled', departure: 'invalid' }), now).label).toBe(
      'Departure time unavailable',
    );
    expect(jumpStatus(carrier({ status: 'scheduled' }), now).remaining).toBeNull();
    expect(
      jumpStatus(carrier({ status: 'cancelled', departure: '2026-10-30T14:00:00Z' }), now)
        .remaining,
    ).toBeNull();
    expect(jumpStatus(carrier({ status: 'completed' }), now).label).toBe('Jump confirmed');
    expect(jumpStatus(null, now).label).toBe('No scheduled jump');
  });
  it('returns only explicit owned-carrier data', () => {
    const a = carrier(null),
      b = { ...carrier(null), id: '99' };
    expect(
      ownedCarrier({ owned_id: '42', ownership_at: 0, carriers: { 42: a, 99: b }, sightings: {} }),
    ).toBe(a);
    expect(
      ownedCarrier({ owned_id: null, ownership_at: 0, carriers: { 99: b }, sightings: {} }),
    ).toBeNull();
    expect(ownedCarrier()).toBeNull();
  });
  it('distinguishes installed, suspended and unknown services', () => {
    expect(serviceStatus()).toBe('Unknown');
    expect(serviceStatus({ Enabled: true })).toBe('Unknown');
    expect(serviceStatus({ Activated: false })).toBe('Not installed');
    expect(serviceStatus({ Activated: true, Enabled: false })).toBe('Suspended');
    expect(serviceStatus({ Activated: true, Enabled: true })).toBe('Active');
  });
  it('bounds overlay preferences and requires locking for click-through', () => {
    expect(
      normalizeCarrierSettings({
        clickThrough: true,
        locked: false,
        scale: 99,
        opacity: 0,
        width: -1,
      }),
    ).toMatchObject({ locked: true, scale: 1.15, opacity: 0.35, width: 380 });
    expect(normalizeCarrierSettings({ width: NaN, scale: Infinity })).toMatchObject({
      width: 420,
      scale: 1,
      visible: false,
    });
  });
});
