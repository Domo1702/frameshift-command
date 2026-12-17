import { describe, expect, it } from 'vitest';
import { currentSignals, signalName, signalSecondsLeft } from './signals';
import { confirmedSignals } from '../components/records';
import type { Commander } from './types';
import { journalEvidence } from '../test/arrival-fixtures';

describe('journal signal observations', () => {
  it('keeps all types in the dashboard and only HGEs in HGE Finder, scoped by system address and expiry', () => {
    const now = Date.parse('2026-10-12T12:00:00Z');
    const c = {
      system: { StarSystem: 'Sol', SystemAddress: 1 },
      signals: {
        hge: {
          system: 'Sol',
          USSType: '$USS_Type_VeryValuableSalvage;',
          evidence: { expires_at: '2026-10-12T12:10:00Z' },
        },
        named: { system: 'Sol', SignalName: 'Galileo', IsStation: true },
        wrong: { system: 'Sol', SystemAddress: 2, SignalName: 'Wrong address' },
        old: {
          system: 'Sol',
          SignalName: 'Expired',
          evidence: { expires_at: '2026-10-12T11:59:00Z' },
        },
      },
    } as unknown as Commander;
    expect(currentSignals(c, now)).toHaveLength(2);
    expect(currentSignals(c, now, true)).toHaveLength(3);
    expect(confirmedSignals(c, now)).toEqual([c.signals.hge]);
    expect(currentSignals(c, now + 600000)).toEqual([c.signals.named]);
  });
  it('uses localized names and does not invent expiry for permanent or unknown sources', () => {
    expect(signalName({ SignalName: 'Raw', SignalName_Localised: 'Localized' })).toBe('Localized');
    expect(
      signalName({
        SignalName_Localised: 'Unidentified signal source',
        USSType_Localised: 'High grade emissions',
      }),
    ).toBe('High grade emissions');
    expect(signalName({ USSType: '$USS_Type_ValuableSalvage;' })).toBe('Encoded Emissions');
    expect(signalSecondsLeft({ evidence: journalEvidence() }, 0)).toBeNull();
    expect(
      signalSecondsLeft({ evidence: journalEvidence({ expires_at: '1970-01-01T00:02:00Z' }) }, 0),
    ).toBe(120);
    expect(
      signalSecondsLeft({ evidence: journalEvidence({ expires_at: '1970-01-01T00:02:00Z' }) }, 3e5),
    ).toBe(0);
  });
});
