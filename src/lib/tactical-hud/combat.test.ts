import { describe, expect, it } from 'vitest';
import type { CombatPreferences } from '../generated/CombatPreferences';
import type { CombatRewardTotals } from '../generated/CombatRewardTotals';
import type { CombatTransaction } from '../generated/CombatTransaction';
import type { OperationRecord } from '../generated/OperationRecord';
import {
  engagementOutcome,
  engagementSource,
  ledgerRows,
  netCashFlow,
  statusAgeSeconds,
  withCombatProfile,
} from './combat';

describe('combat ledger', () => {
  it('nets redemptions and mission pay against rebuys and expenses', () => {
    const totals = {
      bountiesRedeemed: 1000,
      bondsRedeemed: 500,
      missionPayouts: 250,
      rebuyCosts: 300,
      sessionExpenses: 50,
    } as CombatRewardTotals;
    expect(netCashFlow(totals)).toBe(1400);
  });
  it('filters by voucher or transaction kind', () => {
    const rows = [
      { id: 'a', voucher: 'bounty', kind: 'award' },
      { id: 'b', voucher: null, kind: 'unmatchedRedemption' },
    ] as CombatTransaction[];
    expect(ledgerRows(rows, 'all')).toEqual(rows);
    expect(ledgerRows(rows, 'bounty')).toEqual([rows[0]]);
    expect(ledgerRows(rows, 'unmatchedRedemption')).toEqual([rows[1]]);
    expect(ledgerRows(rows, 'combatBond')).toEqual([]);
  });
});

describe('combat profiles', () => {
  it('sets the fresh-scan window and mission strip of the chosen profile', () => {
    const values = {
      profile: 'balanced',
      scanFreshSeconds: 60,
      showMissionStrip: true,
    } as CombatPreferences;
    expect(withCombatProfile(values, 'defensive')).toMatchObject({
      profile: 'defensive',
      scanFreshSeconds: 12,
      showMissionStrip: false,
    });
    expect(withCombatProfile(values, 'bountyHunting')).toMatchObject({ scanFreshSeconds: 25 });
    expect(withCombatProfile(values, 'mission')).toMatchObject({
      scanFreshSeconds: 20,
      showMissionStrip: true,
    });
  });
});

describe('recorded combat events', () => {
  const record = (event: string, data: OperationRecord['data'] = {}) =>
    ({ event, data }) as OperationRecord;
  it('names what each event came to', () => {
    expect(engagementOutcome(record('Interdicted', { Submitted: true }))).toBe(
      'combatIntelligence.outcome.submitted',
    );
    expect(engagementOutcome(record('Interdicted', { Submitted: false }))).toBe(
      'combatIntelligence.outcome.forcedDrop',
    );
    expect(engagementOutcome(record('Interdicted'))).toBe('combatIntelligence.outcome.interdicted');
    expect(engagementOutcome(record('Interdiction', { Success: true }))).toBe(
      'combatIntelligence.outcome.interdictionSucceeded',
    );
    expect(engagementOutcome(record('Interdiction', { Success: false }))).toBe(
      'combatIntelligence.outcome.interdictionFailed',
    );
    expect(engagementOutcome(record('Interdiction'))).toBe(
      'combatIntelligence.outcome.interdictionAttempted',
    );
    expect(engagementOutcome(record('EscapeInterdiction'))).toBe(
      'combatIntelligence.outcome.escaped',
    );
    expect(engagementOutcome(record('UnderAttack'))).toBe(
      'combatIntelligence.outcome.attackReported',
    );
    expect(engagementOutcome(record('PVPKill'))).toBe('combatIntelligence.outcome.pvpKill');
    expect(engagementOutcome(record('FighterDestroyed'))).toBe(
      'combatIntelligence.outcome.fighterDestroyed',
    );
    expect(engagementOutcome(record('Died'))).toBe('combatIntelligence.outcome.commanderLoss');
  });
  it('says who was on the other side when the journal reports it', () => {
    expect(engagementSource(record('UnderAttack', { IsThargoid: true, IsPlayer: true }))).toBe(
      'thargoid',
    );
    expect(engagementSource(record('UnderAttack', { IsPlayer: true }))).toBe('player');
    expect(engagementSource(record('UnderAttack', { IsPlayer: false }))).toBe('npc');
    expect(engagementSource(record('UnderAttack'))).toBeNull();
  });
});

describe('status age', () => {
  it('counts whole seconds on the game clock and never goes negative', () => {
    expect(statusAgeSeconds(1000, 500, 4999)).toBe(3);
    expect(statusAgeSeconds(5000, 0, 1000)).toBe(0);
  });
});
