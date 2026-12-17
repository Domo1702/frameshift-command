import { describe, expect, it } from 'vitest';
import { originReport, systemTermId } from './system-text';

describe('systemTermId', () => {
  it('maps the security and prison names providers report to the game ids', () => {
    expect(systemTermId('security', 'High Security')).toBe('SYSTEM_SECURITY_high');
    expect(systemTermId('security', ' medium ')).toBe('SYSTEM_SECURITY_medium');
    expect(systemTermId('security', 'Anarchy')).toBe('GALAXY_MAP_INFO_state_anarchy');
    expect(systemTermId('government', 'Prison')).toBe('PrisonColony');
  });
  it('keeps any other value as its own id, as reported', () => {
    expect(systemTermId('government', 'Democracy')).toBe('Democracy');
    expect(systemTermId('economy', 'High Tech')).toBe('High Tech');
    expect(systemTermId('starClass', 'High')).toBe('High');
  });
  it('has no id for a blank value', () => {
    expect(systemTermId('security', '  ')).toBeUndefined();
  });
});

describe('originReport', () => {
  const now = Date.parse('3310-05-01T12:00:00Z');
  it('tells the journal and the simulation from a provider', () => {
    expect(originReport({ provider: 'Journal' }, now).reporter).toBe('journal');
    expect(originReport({ provider: 'Simulated' }, now).reporter).toBe('simulated');
    expect(originReport({ provider: 'Spansh' }, now).reporter).toBe('provider');
  });
  it('marks a cached copy stale only once it has expired', () => {
    const cached = { provider: 'Spansh', cached: true };
    expect(originReport({ ...cached, expires: '3310-05-01T13:00:00Z' }, now)).toEqual({
      reporter: 'provider',
      cached: true,
      stale: false,
    });
    expect(originReport({ ...cached, expires: '3310-05-01T11:00:00Z' }, now).stale).toBe(true);
    expect(originReport({ provider: 'Spansh' }, now)).toEqual({
      reporter: 'provider',
      cached: false,
      stale: false,
    });
  });
});
