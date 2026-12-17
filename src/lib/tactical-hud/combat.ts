import type { ParseKeys } from 'i18next';
import type { CombatPreferences } from '../generated/CombatPreferences';
import type { CombatProfile } from '../generated/CombatProfile';
import type { CombatRewardTotals } from '../generated/CombatRewardTotals';
import type { CombatTransaction } from '../generated/CombatTransaction';
import type { OperationRecord } from '../generated/OperationRecord';

type CombatKey = ParseKeys<'combat'>;

/** Recorded combat cash flow: redeemed bounties, bonds and mission pay, less rebuys and session expenses. */
export function netCashFlow(totals: CombatRewardTotals): number {
  return (
    totals.bountiesRedeemed +
    totals.bondsRedeemed +
    totals.missionPayouts -
    totals.rebuyCosts -
    totals.sessionExpenses
  );
}

/** The ledger rows of a filter: `all`, a voucher kind or a transaction kind. */
export function ledgerRows(transactions: readonly CombatTransaction[], filter: string) {
  return transactions.filter(
    (row) => filter === 'all' || row.voucher === filter || row.kind === filter,
  );
}

/** Preferences with a new profile chosen, and that profile's fresh-scan window and mission strip default. */
export function withCombatProfile(
  values: CombatPreferences,
  profile: CombatProfile,
): CombatPreferences {
  return {
    ...values,
    profile,
    scanFreshSeconds: profile === 'defensive' ? 12 : profile === 'bountyHunting' ? 25 : 20,
    showMissionStrip: profile !== 'defensive',
  };
}

/** The catalogue key for what a recorded combat event came to (`combat` namespace). */
export function engagementOutcome({ event, data }: OperationRecord): CombatKey {
  switch (event) {
    case 'Interdicted':
      if (data.Submitted === true) return 'combatIntelligence.outcome.submitted';
      return data.Submitted === false
        ? 'combatIntelligence.outcome.forcedDrop'
        : 'combatIntelligence.outcome.interdicted';
    case 'Interdiction':
      if (data.Success === true) return 'combatIntelligence.outcome.interdictionSucceeded';
      return data.Success === false
        ? 'combatIntelligence.outcome.interdictionFailed'
        : 'combatIntelligence.outcome.interdictionAttempted';
    case 'EscapeInterdiction':
      return 'combatIntelligence.outcome.escaped';
    case 'UnderAttack':
      return 'combatIntelligence.outcome.attackReported';
    case 'PVPKill':
      return 'combatIntelligence.outcome.pvpKill';
    case 'FighterDestroyed':
      return 'combatIntelligence.outcome.fighterDestroyed';
    default:
      return 'combatIntelligence.outcome.commanderLoss';
  }
}

/** Who was on the other side of a recorded combat event, when the journal says. */
export function engagementSource({ data }: OperationRecord): 'thargoid' | 'player' | 'npc' | null {
  if (data.IsThargoid === true) return 'thargoid';
  if (data.IsPlayer === true) return 'player';
  return data.IsPlayer === false ? 'npc' : null;
}

/** Whole seconds since Status.json last reported, on the game's clock; never negative. */
export function statusAgeSeconds(statusAt: number, clockCorrectionMs: number, now: number) {
  return Math.max(0, Math.floor((now - clockCorrectionMs - statusAt) / 1000));
}
