//! Combat award and redemption accounting. Recorded transaction totals are independent of matching confidence.

use crate::journal_fields::{display_name, event_name};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, VecDeque};
use ts_rs::TS;

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum CombatVoucherKind {
    Bounty,
    CombatBond,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum CombatTransactionKind {
    Award,
    MatchedRedemption,
    UnmatchedRedemption,
    LossUncertain,
    Cost,
    SessionExpense,
    MissionPayout,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CombatTransaction {
    pub id: String,
    pub at: String,
    pub system: String,
    pub event: String,
    pub kind: CombatTransactionKind,
    pub voucher: Option<CombatVoucherKind>,
    pub faction: Option<String>,
    #[ts(type = "number | null")]
    pub credits: Option<u64>,
    #[ts(type = "number | null")]
    pub broker_percent: Option<f64>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, TS)]
#[serde(default, rename_all = "camelCase")]
#[ts(export)]
pub struct CombatRewardTotals {
    #[ts(type = "number")]
    pub bounty_awards: u64,
    #[ts(type = "number")]
    pub bond_awards: u64,
    #[ts(type = "number")]
    pub bounties_earned: u64,
    #[ts(type = "number")]
    pub bonds_earned: u64,
    #[ts(type = "number")]
    pub bounties_redeemed: u64,
    #[ts(type = "number")]
    pub bonds_redeemed: u64,
    #[ts(type = "number")]
    pub unattributed_earned: u64,
    #[ts(type = "number")]
    pub unmatched_redemptions: u64,
    #[ts(type = "number")]
    pub uncertain_after_loss: u64,
    #[ts(type = "number")]
    pub mission_payouts: u64,
    #[ts(type = "number")]
    pub rebuy_costs: u64,
    #[ts(type = "number")]
    pub session_expenses: u64,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct CombatRewards {
    totals: CombatRewardTotals,
    rows: VecDeque<CombatTransaction>,
    bounty_claims: BTreeMap<String, u64>,
    bond_claims: BTreeMap<String, u64>,
    // WHY: a brokered or ambiguous redemption can change the balance without identifying which claims cleared.
    bounty_uncertain: bool,
    bond_uncertain: bool,
}

fn faction(v: &Value, key: &str) -> Option<String> {
    display_name(v[key].as_str()?, 100)
}

fn faction_shares(v: &Value, array: &str, amount: &str) -> Option<BTreeMap<String, u64>> {
    let rows = v[array].as_array()?;
    if rows.is_empty() || rows.len() > 64 {
        return None;
    }
    let mut shares = BTreeMap::new();
    for row in rows {
        let value = row[amount].as_u64().filter(|n| *n > 0)?;
        let total = shares.entry(faction(row, "Faction")?).or_insert(0_u64);
        *total = total.checked_add(value)?;
    }
    Some(shares)
}

fn sum(shares: &BTreeMap<String, u64>) -> u64 {
    shares
        .values()
        .fold(0_u64, |total, n| total.saturating_add(*n))
}

impl CombatRewards {
    pub fn totals(&self) -> &CombatRewardTotals {
        &self.totals
    }

    pub fn pending(&self) -> Option<u64> {
        (!self.bounty_uncertain && !self.bond_uncertain)
            .then(|| sum(&self.bounty_claims).saturating_add(sum(&self.bond_claims)))
    }

    pub fn recent(&self) -> &VecDeque<CombatTransaction> {
        &self.rows
    }

    fn claims(&mut self, kind: CombatVoucherKind) -> (&mut BTreeMap<String, u64>, &mut bool) {
        match kind {
            CombatVoucherKind::Bounty => (&mut self.bounty_claims, &mut self.bounty_uncertain),
            CombatVoucherKind::CombatBond => (&mut self.bond_claims, &mut self.bond_uncertain),
        }
    }

    fn award(&mut self, v: &Value, kind: CombatVoucherKind) -> Option<u64> {
        let (credits, shares) = match kind {
            CombatVoucherKind::Bounty => {
                self.totals.bounty_awards = self.totals.bounty_awards.saturating_add(1);
                let shares = faction_shares(v, "Rewards", "Reward");
                let credits = v["TotalReward"].as_u64().or_else(|| v["Reward"].as_u64());
                (credits, shares)
            }
            CombatVoucherKind::CombatBond => {
                self.totals.bond_awards = self.totals.bond_awards.saturating_add(1);
                let credits = v["Reward"].as_u64();
                let shares = faction(v, "AwardingFaction")
                    .zip(credits)
                    .map(|pair| BTreeMap::from([pair]));
                (credits, shares)
            }
        };
        let Some(credits) = credits else {
            *self.claims(kind).1 = true;
            return None;
        };
        let total = match kind {
            CombatVoucherKind::Bounty => &mut self.totals.bounties_earned,
            CombatVoucherKind::CombatBond => &mut self.totals.bonds_earned,
        };
        *total = total.saturating_add(credits);
        if let Some(shares) = shares.filter(|shares| sum(shares) == credits) {
            let (claims, _) = self.claims(kind);
            for (name, value) in shares {
                let claim = claims.entry(name).or_default();
                *claim = claim.saturating_add(value);
            }
        } else {
            self.totals.unattributed_earned =
                self.totals.unattributed_earned.saturating_add(credits);
            *self.claims(kind).1 = true;
        }
        Some(credits)
    }

    fn redeem(
        &mut self,
        v: &Value,
        kind: CombatVoucherKind,
        credits: u64,
    ) -> CombatTransactionKind {
        let total = match kind {
            CombatVoucherKind::Bounty => &mut self.totals.bounties_redeemed,
            CombatVoucherKind::CombatBond => &mut self.totals.bonds_redeemed,
        };
        *total = total.saturating_add(credits);
        let shares = match kind {
            CombatVoucherKind::Bounty => faction_shares(v, "Factions", "Amount"),
            CombatVoucherKind::CombatBond => {
                faction(v, "Faction").map(|name| BTreeMap::from([(name, credits)]))
            }
        };
        let (claims, uncertain) = self.claims(kind);
        if let Some(shares) = shares.filter(|shares| {
            v["BrokerPercentage"].is_null()
                && credits > 0
                && sum(shares) == credits
                && shares
                    .iter()
                    .all(|(name, amount)| claims.get(name).is_some_and(|known| known >= amount))
        }) {
            for (name, amount) in shares {
                if let Some(balance) = claims.get_mut(&name) {
                    *balance -= amount;
                }
            }
            claims.retain(|_, balance| *balance > 0);
            CombatTransactionKind::MatchedRedemption
        } else {
            // WHY: any remaining balance in this bucket may already have been redeemed. Keep future awards
            // traceable but stop estimating the full outstanding balance from an incomplete record.
            claims.clear();
            *uncertain = true;
            self.totals.unmatched_redemptions = self.totals.unmatched_redemptions.saturating_add(1);
            CombatTransactionKind::UnmatchedRedemption
        }
    }

    pub fn observe(
        &mut self,
        v: &Value,
        source: &str,
        at: &str,
        system: &str,
        mission: bool,
        active_session: bool,
    ) {
        use CombatTransactionKind as Tx;
        use CombatVoucherKind as Voucher;
        let event = event_name(v);
        if !matches!(
            event,
            "Bounty"
                | "FactionKillBond"
                | "CapShipBond"
                | "RedeemVoucher"
                | "Died"
                | "Resurrect"
                | "MissionCompleted"
                | "Repair"
                | "RepairAll"
                | "RefuelAll"
                | "RefuelPartial"
                | "BuyAmmo"
        ) || self.rows.iter().any(|entry| entry.id == source)
        {
            return;
        }
        let (kind, voucher, credits, faction) = match event {
            "Bounty" => (
                Tx::Award,
                Some(Voucher::Bounty),
                self.award(v, Voucher::Bounty),
                faction(v, "VictimFaction"),
            ),
            "FactionKillBond" | "CapShipBond" => (
                Tx::Award,
                Some(Voucher::CombatBond),
                self.award(v, Voucher::CombatBond),
                faction(v, "AwardingFaction"),
            ),
            "RedeemVoucher" => {
                let kind = match v["Type"].as_str().map(str::to_ascii_lowercase).as_deref() {
                    Some("bounty") => Voucher::Bounty,
                    Some("combatbond") => Voucher::CombatBond,
                    _ => return,
                };
                let Some(credits) = v["Amount"].as_u64() else {
                    return;
                };
                (
                    self.redeem(v, kind, credits),
                    Some(kind),
                    Some(credits),
                    faction(v, "Faction"),
                )
            }
            "Died" => {
                let uncertain = sum(&self.bounty_claims).saturating_add(sum(&self.bond_claims));
                if uncertain == 0 {
                    return;
                }
                self.bounty_uncertain |= !self.bounty_claims.is_empty();
                self.bond_uncertain |= !self.bond_claims.is_empty();
                self.bounty_claims.clear();
                self.bond_claims.clear();
                self.totals.uncertain_after_loss =
                    self.totals.uncertain_after_loss.saturating_add(uncertain);
                (Tx::LossUncertain, None, Some(uncertain), None)
            }
            "Resurrect" => {
                let Some(cost) = v["Cost"].as_u64() else {
                    return;
                };
                self.totals.rebuy_costs = self.totals.rebuy_costs.saturating_add(cost);
                (Tx::Cost, None, Some(cost), None)
            }
            "MissionCompleted" if mission => {
                let Some(credits) = v["Reward"].as_u64() else {
                    return;
                };
                self.totals.mission_payouts = self.totals.mission_payouts.saturating_add(credits);
                (
                    Tx::MissionPayout,
                    None,
                    Some(credits),
                    faction(v, "Faction"),
                )
            }
            "Repair" | "RepairAll" | "RefuelAll" | "RefuelPartial" | "BuyAmmo"
                if active_session =>
            {
                let Some(cost) = v["Cost"].as_u64() else {
                    return;
                };
                self.totals.session_expenses = self.totals.session_expenses.saturating_add(cost);
                (Tx::SessionExpense, None, Some(cost), None)
            }
            _ => return,
        };
        self.rows.push_front(CombatTransaction {
            id: source.into(),
            at: at.into(),
            system: system.into(),
            event: event.into(),
            kind,
            voucher,
            faction,
            credits,
            broker_percent: v["BrokerPercentage"]
                .as_f64()
                .filter(|n| (0. ..=100.).contains(n)),
        });
        self.rows.truncate(250);
    }
}
