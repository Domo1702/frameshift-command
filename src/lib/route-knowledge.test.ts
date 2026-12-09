import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routeKnowledge, routeNames } from './route-knowledge';
import { englishText } from './localized-text';
import type { ProviderResult } from './types';

// A fixed clock: these checks compare against freshness windows, so they must not depend on when the run happens.
const fixedNow = Date.parse('2026-12-01T12:00:00Z');
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(fixedNow);
});
afterEach(() => {
  vi.useRealTimers();
});

const report = (known: boolean): ProviderResult => ({
  provider: 'EDSM',
  classification: 'COMMUNITY_REPORTED',
  source_id: 'synthetic',
  retrieved_at: new Date().toISOString(),
  expires_at: new Date(Date.now() + 3600000).toISOString(),
  data: { systems: [{ name: 'Sol', known, address: known ? '1' : null }] },
});
describe('EDSM route coverage stays distinct from journal discovery', () => {
  it('deduplicates case and whitespace without sending body names', () => {
    expect(
      routeNames([{ system: ' Sol ', body: 'Earth' }, { system: 'sol' }, { system: 'A' }]),
    ).toEqual(['sol', 'A']);
  });
  it('uses a matching current report for known and unreported states', () => {
    expect(routeKnowledge({ system: 'SOL', address: '1' }, report(true), true).state).toBe('known');
    expect(routeKnowledge({ system: 'Sol' }, report(false), true).state).toBe('unreported');
    expect(
      englishText(routeKnowledge({ system: 'Sol' }, report(false), true).descriptionText),
    ).toContain('previous visits by other players remain unknown');
  });
  it('does not reuse a similarly named or wrong-address record', () => {
    expect(routeKnowledge({ system: 'Sol', address: '2' }, report(true), true).state).toBe(
      'unavailable',
    );
    expect(routeKnowledge({ system: 'Sol 1' }, report(true), true).state).toBe('unavailable');
  });
  it('expired or malformed reports cannot turn names red', () => {
    const stale = report(false);
    stale.expires_at = '2020-01-01';
    expect(routeKnowledge({ system: 'Sol' }, stale, true).state).toBe('unavailable');
    expect(routeKnowledge({ system: 'Sol' }, { ...report(false), data: {} }, true).state).toBe(
      'unavailable',
    );
  });
  it('pending and error states remain neutral', () => {
    expect(routeKnowledge({ system: 'Sol' }, undefined, true, true).state).toBe('pending');
    expect(routeKnowledge({ system: 'Sol' }, undefined, true, false, true).state).toBe(
      'unavailable',
    );
  });
  it('consent withdrawal and replay hide even cached results', () => {
    expect(routeKnowledge({ system: 'Sol' }, report(false), false).state).toBe('off');
    expect(
      englishText(
        routeKnowledge({ system: 'Sol' }, report(true), false, false, false, true).labelText,
      ),
    ).toContain('Replay');
  });
});
