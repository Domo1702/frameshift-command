import type { ParseKeys } from 'i18next';
import type { CombatIntelligenceView } from '../../../lib/generated/CombatIntelligenceView';
import type { CombatTransactionKind } from '../../../lib/generated/CombatTransactionKind';
import { ledgerRows, netCashFlow } from '../../../lib/tactical-hud/combat';
import { downloadFile } from '../../../lib/tactical-hud/download';
import { Button } from '../../ui/button';
import { Readout } from '../HudControls';
import { useCombatText } from './use-combat-text';

const transactionLabels = {
  award: 'combatIntelligence.transaction.award',
  matchedRedemption: 'combatIntelligence.transaction.matchedRedemption',
  unmatchedRedemption: 'combatIntelligence.transaction.unmatchedRedemption',
  lossUncertain: 'combatIntelligence.transaction.lossUncertain',
  cost: 'combatIntelligence.transaction.cost',
  sessionExpense: 'combatIntelligence.transaction.sessionExpense',
  missionPayout: 'combatIntelligence.transaction.missionPayout',
} as const satisfies Record<CombatTransactionKind, ParseKeys<'combat'>>;

function saveLedger(data: CombatIntelligenceView) {
  const { totals, transactions, sessions, estimatedPendingCredits } = data;
  downloadFile(
    'combat-reward-ledger.json',
    JSON.stringify(
      { schemaVersion: 1, totals, transactions, sessions, estimatedPendingCredits },
      null,
      2,
    ),
    'application/json',
  );
}

/** Earned and redeemed rewards, costs and net cash flow, the filterable transactions and the ledger export. */
export function CombatLedger({
  data,
  filter,
  setFilter,
}: {
  data: CombatIntelligenceView;
  filter: string;
  setFilter: (filter: string) => void;
}) {
  const { l10n } = useCombatText();
  return (
    <>
      <h3>{l10n('combatIntelligence.heading.combatRewardLedger')}</h3>
      <div className="tactical-hud-actions">
        <Button variant="outline" size="sm" onClick={() => saveLedger(data)}>
          {l10n('combatIntelligence.action.exportLedgerSessions')}
        </Button>
      </div>
      <LedgerTotals data={data} />
      <label className="tactical-hud-field">
        <span>{l10n('combatIntelligence.text.filterTransactions')}</span>
        <select value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="all">{l10n('combatIntelligence.option.allTransactions')}</option>
          <option value="bounty">{l10n('combatIntelligence.option.bounties')}</option>
          <option value="combatBond">{l10n('combatIntelligence.option.combatBonds')}</option>
          <option value="unmatchedRedemption">
            {l10n('combatIntelligence.option.unmatchedRedemptions')}
          </option>
        </select>
      </label>
      <Transactions rows={ledgerRows(data.transactions, filter)} />
    </>
  );
}

function LedgerTotals({ data }: { data: CombatIntelligenceView }) {
  const { l10n, credits } = useCombatText();
  const { totals } = data;
  return (
    <Readout
      values={[
        [l10n('combatIntelligence.label.bountiesEarned'), credits(totals.bountiesEarned)],
        [l10n('combatIntelligence.label.combatBondsEarned'), credits(totals.bondsEarned)],
        [l10n('combatIntelligence.label.bountiesRedeemedNet'), credits(totals.bountiesRedeemed)],
        [l10n('combatIntelligence.label.combatBondsRedeemedNet'), credits(totals.bondsRedeemed)],
        [l10n('combatIntelligence.label.pendingEstimate'), credits(data.estimatedPendingCredits)],
        [l10n('combatIntelligence.label.valueAtRisk'), credits(totals.uncertainAfterLoss)],
        [l10n('combatIntelligence.label.combatMissionsPaid'), credits(totals.missionPayouts)],
        [l10n('combatIntelligence.label.rebuysRecorded'), credits(totals.rebuyCosts)],
        [l10n('combatIntelligence.label.sessionExpenses'), credits(totals.sessionExpenses)],
        [l10n('combatIntelligence.label.netCashFlow'), credits(netCashFlow(totals))],
        [l10n('combatIntelligence.label.unmatchedRedemptions'), totals.unmatchedRedemptions],
      ]}
    />
  );
}

function Transactions({ rows }: { rows: CombatIntelligenceView['transactions'] }) {
  const { l10n, credits, moment } = useCombatText();
  return (
    <ul className="tactical-combat-entries">
      {rows.map((row) => (
        <li key={row.id}>
          <strong>
            {l10n(transactionLabels[row.kind])} · {credits(row.credits)}
          </strong>
          <small>
            {[
              moment(row.at),
              row.system,
              row.faction,
              row.brokerPercent == null
                ? null
                : l10n('combatIntelligence.message.brokerRate', { percent: row.brokerPercent }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
        </li>
      ))}
    </ul>
  );
}
