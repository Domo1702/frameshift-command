import type { ParseKeys } from 'i18next';
import type { ReactNode } from 'react';
import { hasKey } from '../../../lib/closed-sets';
import type { CombatIntelligenceView } from '../../../lib/generated/CombatIntelligenceView';
import { Readout } from '../HudControls';
import { MissionDetails } from './CombatMissionDetails';
import { useCombatText } from './use-combat-text';

/** What Status.json's flags make of the player's whereabouts, and what VehicleSwitch reports (`Mothership`). */
const vehicles = {
  Cockpit: 'combatIntelligence.vehicle.cockpit',
  'On foot': 'combatIntelligence.vehicle.onFoot',
  SRV: 'combatIntelligence.vehicle.srv',
  Fighter: 'combatIntelligence.vehicle.fighter',
  Taxi: 'combatIntelligence.vehicle.taxi',
  Multicrew: 'combatIntelligence.vehicle.multicrew',
  Mothership: 'combatIntelligence.vehicle.mothership',
  Unknown: 'combatIntelligence.vehicle.unknown',
} as const satisfies Record<string, ParseKeys<'combat'>>;

/** A live HUD fact's value, or undefined when it is not reported for the commander shown. */
export type FactValue = (key: string) => unknown;

/** The ship's defensive state as last reported, and the mission the HUD follows. */
export function CombatOverview({
  data,
  value,
}: {
  data: CombatIntelligenceView;
  value: FactValue;
}) {
  const text = useCombatText();
  return (
    <>
      <h3>{text.l10n('combatIntelligence.heading.defensiveStatus')}</h3>
      <Readout values={defensiveRows(data, value, text)} />
      {data.summary.mission && <MissionDetails mission={data.summary.mission} />}
    </>
  );
}

function defensiveRows(
  data: CombatIntelligenceView,
  value: FactValue,
  { l10n, moment, percent, unreported }: ReturnType<typeof useCombatText>,
): [string, ReactNode][] {
  // WHY: one readout of the defensive state in display order; splitting the list would scatter it.
  const shield = value('ship.shields');
  const pipAllocation = value('ship.pips');
  const vehicle = value('player.context');
  const fireGroup = value('ship.fireGroup');
  const flag = (key: string, on: string, off: string) =>
    value(key) === true ? on : value(key) === false ? off : unreported;
  const vehicleName = (name: string | null | undefined) => {
    if (name == null) return unreported;
    return hasKey(vehicles, name) ? l10n(vehicles[name]) : name;
  };
  return [
    [
      l10n('combatIntelligence.label.shieldState'),
      vehicle === 'Cockpit' && typeof shield === 'boolean'
        ? shield
          ? l10n('combatIntelligence.text.online')
          : l10n('combatIntelligence.text.offline')
        : unreported,
    ],
    [
      l10n('combatIntelligence.label.lastReportedHull'),
      data.hull ? percent(data.hull.value * 100) : unreported,
    ],
    [l10n('combatIntelligence.label.hullObservation'), moment(data.hull?.timestamp)],
    [
      l10n('combatIntelligence.label.pipAllocation'),
      Array.isArray(pipAllocation) ? pipAllocation.join(' / ') : unreported,
    ],
    [
      l10n('combatIntelligence.label.controlledVehicle'),
      vehicleName(typeof vehicle === 'string' ? vehicle : data.crew.reportedVehicle),
    ],
    [
      l10n('combatIntelligence.label.fireGroup'),
      typeof fireGroup === 'number' ? fireGroup : unreported,
    ],
    [
      l10n('combatIntelligence.label.flightAssist'),
      flag(
        'ship.flightAssist',
        l10n('combatIntelligence.text.on'),
        l10n('combatIntelligence.text.off'),
      ),
    ],
    [
      l10n('combatIntelligence.label.hardpoints'),
      flag(
        'ship.hardpoints',
        l10n('combatIntelligence.text.deployed'),
        l10n('combatIntelligence.text.retracted'),
      ),
    ],
    [
      l10n('combatIntelligence.label.fsd'),
      value('ship.fsdCharging') === true
        ? l10n('combatIntelligence.text.charging')
        : value('ship.fsdCooldown') === true
          ? l10n('combatIntelligence.text.cooldown')
          : unreported,
    ],
    [l10n('combatIntelligence.label.wingmatesReported'), data.crew.wing?.length ?? unreported],
    [l10n('combatIntelligence.label.fighterCondition'), percent(data.crew.fighterHullPercent)],
  ];
}
