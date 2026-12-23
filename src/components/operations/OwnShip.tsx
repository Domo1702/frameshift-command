import { useTranslation } from 'react-i18next';
import { Flame, Ship } from 'lucide-react';
import type { Commander } from '../../lib/types';
import {
  operationCargo,
  shipOperational,
  type emptyOperations,
  type statusTelemetry,
} from '../../lib/operations';
import { useShipLabel } from '../../lib/use-cockpit-text';
import { formatNumber as number } from '../../lib/utils';
import { CombatShipStatus } from '../CombatShipStatus';
import { Card, Meter } from './CockpitParts';

type Telemetry = ReturnType<typeof statusTelemetry>;

/** The commander's own ship: cargo, fuel, power distribution and heat; in combat, the combat ship status. */
export function OwnShip({
  c,
  telemetry,
  ops,
  combat = false,
}: {
  c?: Commander | undefined;
  telemetry: Telemetry;
  ops: ReturnType<typeof emptyOperations>;
  combat?: boolean;
}) {
  const { t: l10n } = useTranslation(['combat', 'dashboard']);
  const shipLabel = useShipLabel();
  const info = shipOperational(c);
  if (combat)
    return (
      <Card
        title={l10n('ownShip.title.myShipCombat')}
        icon={Ship}
        className="ops-own ops-own-combat"
      >
        <CombatShipStatus c={c} telemetry={telemetry} ops={ops} />
      </Card>
    );
  return (
    <Card title={l10n('ownShip.title.shipStatus')} icon={Ship} className="ops-own">
      <div className="ops-own-heading">
        <div>
          <h3>{shipLabel(info.ship?.Ship, l10n('dashboard:opsTerms.shipUnavailable'))}</h3>
          <span>{info.name}</span>
        </div>
      </div>
      <ShipHold c={c} telemetry={telemetry} />
      <PowerPips pips={telemetry.pips} />
      <ShipReadouts telemetry={telemetry} />
    </Card>
  );
}
/** The cargo hold and main fuel tank, against their recorded capacities. */
function ShipHold({ c, telemetry }: { c?: Commander | undefined; telemetry: Telemetry }) {
  const { t: l10n } = useTranslation(['combat', 'common']);
  const info = shipOperational(c),
    cargo = operationCargo(c);
  const used = telemetry.cargo ?? (cargo ? cargo.reduce((n, r) => n + r.count, 0) : null);
  const tonnes = (value: number | null) =>
    value === null
      ? l10n('common:status.unknown')
      : l10n('common:units.tonnes', { value: number(value) });
  return (
    <>
      <Meter
        label={l10n(
          telemetry.cargo === null ? 'ownShip.meter.cargoLastReported' : 'ownShip.meter.cargoHold',
        )}
        value={used}
        max={info.capacity ?? 0}
        unit=" t"
        tone="green"
      />
      <small>
        {l10n('ownShip.text.recordedCapacity')}
        {tonnes(info.capacity)}
      </small>
      <Meter
        label={l10n('ownShip.label.mainFuel')}
        value={telemetry.fuel}
        max={info.fuelCapacity ?? 0}
        unit=" t"
      />
      <small>
        {l10n('ownShip.text.knownTank')}
        {tonnes(info.fuelCapacity)}
      </small>
    </>
  );
}
/** The power distributor's pips, as Status reports them. */
function PowerPips({ pips }: { pips: Telemetry['pips'] }) {
  const { t: l10n } = useTranslation('combat');
  return (
    <div className="ops-pips" aria-label={l10n('ownShip.accessible.powerDistribution')}>
      {['SYS', 'ENG', 'WEP'].map((name, i) => (
        <div key={name}>
          <div className="ops-pip-bars">
            {Array.from({ length: 8 }, (_, n) => (
              <i key={n} className={pips && n < pips[i] * 2 ? 'lit' : ''} />
            ))}
          </div>
          <span>
            {name} <b>{pips?.[i] ?? '—'}</b>
          </span>
        </div>
      ))}
    </div>
  );
}
/** Firegroup, hardpoints, heat and fuel warnings. */
function ShipReadouts({ telemetry }: { telemetry: Telemetry }) {
  const { t: l10n } = useTranslation('combat');
  return (
    <>
      <div className="ops-key-values">
        <span>
          {l10n('ownShip.text.firegroup')}
          <b>{telemetry.firegroup ?? l10n('ownShip.text.unavailable')}</b>
        </span>
        <span>
          {l10n('ownShip.text.hardpoints')}{' '}
          <b>
            {telemetry.hardpoints === null
              ? l10n('ownShip.text.unavailable')
              : telemetry.hardpoints
                ? l10n('ownShip.text.deployed')
                : l10n('ownShip.text.retracted')}
          </b>
        </span>
      </div>
      <p className={telemetry.overheating ? 'ops-red' : 'ops-muted'}>
        <Flame size={15} />
        {telemetry.overheating === null
          ? l10n('ownShip.text.heatWarningState')
          : telemetry.overheating
            ? l10n('ownShip.text.overheatingDetected')
            : l10n('ownShip.text.noActiveOverheat')}
      </p>
      {telemetry.lowFuel && <p className="ops-red">{l10n('ownShip.text.lowFuelWarning')}</p>}
    </>
  );
}
