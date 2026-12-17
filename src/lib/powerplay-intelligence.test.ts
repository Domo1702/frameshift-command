import { describe, it, expect } from 'vitest';
import {
  intelligencePrefs,
  journalPowerNotice,
  refreshPausedUntil,
  sourceDisagreement,
  vaultReport,
  vaultRows,
  vaultSearch,
  type SentVaultReport,
  type VaultReport,
  type VaultSystem,
} from './powerplay-intelligence';
import { CommandError } from './command-error';
import { emptyPowerplay } from './powerplay';
import type { Commander } from './types';
const stamp = new Date().toISOString();
const row = (
  name: string,
  coords: [number, number, number],
  power: string | null = 'Aisling Duval',
): VaultSystem => ({
  id: name,
  name,
  address: '123',
  source_uuid: 'uuid',
  coords,
  power,
  powers: power ? [power] : [],
  state: 'Stronghold',
  conflicts: {},
  observed_at: stamp,
  evidence: {
    provider: 'EliteHub Vault',
    classification: 'COMMUNITY_REPORTED',
    source_id: 'public',
    retrieved_at: stamp,
    observed_at: stamp,
  },
  model: 'powerplay-2',
  timestamp_note: 'General system timestamp',
  vulnerability: null,
});
const c = (revision = 1): Commander => ({
  id: 'QA',
  name: 'Synthetic',
  mode: 'Live',
  materials: {},
  ships: {},
  stored_modules: [],
  engineers: {},
  missions: {},
  signals: {},
  hotspots: {},
  cargo: null,
  backpack: null,
  ranks: null,
  reputation: null,
  companion: {},
  warnings: [],
  system: { StarSystem: 'Cubeo' },
  powerplay: {
    ...structuredClone(emptyPowerplay),
    revision,
    power: 'Aisling Duval',
    rank: 2,
    merits: 500,
    systems: {
      Cubeo: {
        ...row('Cubeo', [0, 0, 0]),
        evidence: { ...row('Cubeo', [0, 0, 0]).evidence, classification: 'LIVE_CONFIRMED' },
      },
    },
  },
});
describe('Powerplay community integrity', () => {
  it('bounds preferences and keeps community opt-in false', () => {
    expect(intelligencePrefs(null).community).toBe(false);
    expect(intelligencePrefs({ radius: 0 }).radius).toBe(100);
    expect(intelligencePrefs({ preferredPower: 'x'.repeat(150) }).preferredPower.length).toBe(120);
  });
  it('filters actual returned pages by reference distance, Power/state and sorts available values', () => {
    const report = {
      reference: row('Reference', [0, 0, 0]),
      rows: [
        row('Far', [120, 0, 0]),
        row('Near', [20, 0, 0]),
        row('Other', [10, 0, 0], 'Jerome Archer'),
        { ...row('No coordinates', [0, 0, 0]), coords: null },
      ],
    } as VaultReport;
    expect(
      vaultRows(report, vaultSearch('Reference', { power: 'Aisling Duval' })).map((r) => r.name),
    ).toEqual(['Near']);
    expect(vaultRows(report, vaultSearch('Reference', { state: 'Fortified' }))).toEqual([]);
    expect(
      vaultRows(report, vaultSearch('Reference', { radius: 250 }), 'name').map((r) => r.name),
    ).toEqual(['Far', 'Near', 'Other']);
  });
  it('does not treat missing Power as unclaimed and exposes contradictory sources', () => {
    expect(sourceDisagreement(row('x', [0, 0, 0], null), row('x', [0, 0, 0]))).toEqual([]);
    expect(
      sourceDisagreement(row('x', [0, 0, 0], 'Jerome Archer'), row('x', [0, 0, 0]))[0],
    ).toMatchObject({ field: 'power', journal: 'Jerome Archer' });
  });
  it('requires fresh live changes and suppresses baseline, duplicate, cached and partial notices', () => {
    const before = c(),
      after = c(2);
    after.powerplay!.recent = [
      {
        id: 'fresh',
        event: 'PowerplayMerits',
        timestamp: stamp,
        evidence: { ...row('x', [0, 0, 0]).evidence, classification: 'LIVE_CONFIRMED' },
        session: 'test',
        detail: null,
        delta: 50,
        total: 550,
      },
    ];
    expect(journalPowerNotice(undefined, after, 'live:QA')).toBeUndefined();
    expect(journalPowerNotice(before, after, 'live:QA')).toBeUndefined();
    after.powerplay!.recent[0].event = 'PowerplayRank';
    after.powerplay!.rank = 3;
    expect(journalPowerNotice(before, after, 'live:QA')?.title).toBe('Powerplay rank updated');
    expect(journalPowerNotice(after, after, 'live:QA')).toBeUndefined();
    after.powerplay!.recent[0].evidence.classification = 'CACHED';
    expect(journalPowerNotice(before, after, 'live:QA')).toBeUndefined();
    after.powerplay!.recent[0].evidence.classification = 'LIVE_CONFIRMED';
    after.powerplay!.recent[0].timestamp = '2000-01-01T00:00:00Z';
    expect(journalPowerNotice(before, after, 'live:QA')).toBeUndefined();
  });
  it('only marks a significant same-system change with fresh journal evidence', () => {
    const before = c(),
      after = c(2);
    after.powerplay!.systems.Cubeo.state = 'Fortified';
    expect(journalPowerNotice(before, after, 'live:QA')?.kind).toBe('powerplay-significant');
    after.system = { StarSystem: 'Another' };
    expect(journalPowerNotice(before, after, 'live:QA')).toBeUndefined();
  });
  it('uses the system address before duplicate-name history for significant changes', () => {
    const before = c(),
      after = c(2);
    before.system!.SystemAddress = 123;
    after.system!.SystemAddress = 123;
    const valid = { ...structuredClone(before.powerplay!.systems.Cubeo), id: '123' };
    before.powerplay!.systems['123'] = valid;
    after.powerplay!.systems['123'] = { ...structuredClone(valid), state: 'Fortified' };
    before.powerplay!.systems.Cubeo.state = null;
    after.powerplay!.systems.Cubeo.state = null;
    expect(journalPowerNotice(before, after, 'live:QA')?.kind).toBe('powerplay-significant');
  });
});
describe('Powerplay report notes', () => {
  const sent = (extra: Record<string, unknown>): SentVaultReport => ({
    provider: 'EliteHub Vault',
    source_id: 'public',
    retrieved_at: stamp,
    expires_at: stamp,
    classification: 'CACHED',
    powers: [],
    reference: row('Cubeo', [0, 0, 0]),
    rows: [],
    page: { hasNextPage: false },
    ...extra,
  });
  it('reads the note codes and turns a failed refresh into a command error', () => {
    expect(vaultReport(sent({ note: { code: 'providerPaging' } })).note).toEqual({
      code: 'providerPaging',
    });
    const failed = vaultReport(
      sent({
        note: {
          code: 'refreshFailed',
          error: {
            code: 'unavailable',
            message: 'EliteHub is offline or timed out',
            presentation: { messageKey: 'errors:elitehub.offline' },
          },
        },
      }),
    ).note;
    expect(failed?.code).toBe('refreshFailed');
    const error = failed?.code === 'refreshFailed' ? failed.error : undefined;
    expect(error).toBeInstanceOf(CommandError);
    expect(error).toMatchObject({ presentation: { messageKey: 'errors:elitehub.offline' } });
  });
  it('shows no English warning from an earlier version and no note it does not know', () => {
    const old = vaultReport(
      sent({ warning: '25 reports per page, ordered by provider distance.' }),
    );
    expect(old.note).toBeUndefined();
    expect(vaultReport(sent({ note: { code: 'somethingNew' } })).note).toBeUndefined();
    expect(vaultReport(sent({ note: 'Offline' })).note).toBeUndefined();
  });
  it('reads when a paused refresh may run again, and nothing from any other failure', () => {
    const until = '2026-12-09T10:00:00+00:00';
    expect(
      refreshPausedUntil(
        new CommandError('throttled', `EliteHub refresh paused until ${until}`, {
          messageKey: 'errors:elitehub.paused',
          arguments: { until },
        }),
      ),
    ).toBe(Date.parse(until));
    expect(
      refreshPausedUntil(
        new CommandError('throttled', 'Spansh paused', {
          messageKey: 'errors:spansh.paused',
          arguments: { seconds: 30 },
        }),
      ),
    ).toBeUndefined();
    expect(refreshPausedUntil(new Error(`EliteHub refresh paused until ${until}`))).toBeUndefined();
  });
});
