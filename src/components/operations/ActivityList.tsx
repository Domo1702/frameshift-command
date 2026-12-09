import { useTranslation } from 'react-i18next';
import type { ParseKeys } from 'i18next';
import { Activity } from 'lucide-react';
import { commodityName, numeric, type OperationRecord } from '../../lib/operations';
import { shipName } from '../../lib/catalog';
import { journalEventText } from '../../lib/tactical-hud/copy';
import { useCockpitFormat, useCommodityLabel, useShipLabel } from '../../lib/use-cockpit-text';

/** The journal events the activity list names; any other event shows its journal name. */
const eventName: Record<string, ParseKeys<'combat'>> = {
  ProspectedAsteroid: 'activityList.event.prospectedAsteroid',
  MiningRefined: 'activityList.event.miningRefined',
  CollectCargo: 'activityList.event.collectCargo',
  AsteroidCracked: 'activityList.event.asteroidCracked',
  ShipTargeted: 'activityList.event.shipTargeted',
  UnderAttack: 'activityList.event.underAttack',
  ShieldState: 'activityList.event.shieldState',
  HullDamage: 'activityList.event.hullDamage',
  Bounty: 'activityList.event.bounty',
  FactionKillBond: 'activityList.event.factionKillBond',
  CapShipBond: 'activityList.event.capShipBond',
  RedeemVoucher: 'activityList.event.redeemVoucher',
  PVPKill: 'activityList.event.pvpKill',
  Died: 'activityList.event.died',
  HeatWarning: 'activityList.event.heatWarning',
  HeatDamage: 'activityList.event.heatDamage',
  Interdicted: 'activityList.event.interdiction',
  Interdiction: 'activityList.event.interdiction',
};
/** Recorded mining or combat events, newest first. */
export function ActivityList({ rows }: { rows: OperationRecord[] }) {
  const { t: l10n } = useTranslation('combat');
  return (
    <div className="ops-event-list ops-scroll">
      {rows.length ? (
        rows.map((r) => <ActivityRow key={r.id} row={r} />)
      ) : (
        <p>{l10n('activityList.text.noRecordedActivity')}</p>
      )}
    </div>
  );
}
function ActivityRow({ row: r }: { row: OperationRecord }) {
  const { t: l10n } = useTranslation('combat');
  const { observed } = useCockpitFormat();
  const shipLabel = useShipLabel();
  const commodityLabel = useCommodityLabel();
  return (
    <div>
      <Activity size={14} />
      <div>
        <b>{r.event in eventName ? l10n(eventName[r.event]) : journalEventText(r.event)}</b>
        <small>
          {r.data.Type
            ? commodityLabel(r.data.Type, commodityName(r.data.Type, r.data.Type_Localised))
            : r.data.Ship
              ? shipLabel(r.data.Ship, shipName(r.data.Ship))
              : r.event === 'ShipTargeted' && r.data.TargetLocked === false
                ? l10n('activityList.text.targetLockLost')
                : r.system}
        </small>
      </div>
      <strong>
        <ActivityFigure row={r} />
      </strong>
      <time>{observed(r.timestamp)}</time>
    </div>
  );
}
/** The count or award an event records. */
function ActivityFigure({ row: r }: { row: OperationRecord }) {
  const { t: l10n } = useTranslation('combat');
  const { credits } = useCockpitFormat();
  if (r.event === 'MiningRefined') return l10n('activityList.text.unit');
  if (numeric(r.data.Count)) return r.data.Count;
  if (numeric(r.data.TotalReward)) return credits(r.data.TotalReward);
  if (numeric(r.data.Reward)) return credits(r.data.Reward);
  if (numeric(r.data.Amount)) return credits(r.data.Amount);
  return r.event === 'CollectCargo' ? l10n('activityList.text.quantityUnreported') : '—';
}
