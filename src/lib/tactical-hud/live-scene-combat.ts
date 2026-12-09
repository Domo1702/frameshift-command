import { gameLabel } from '../../localization/terminology/presentation';
import { shipName } from '../catalog';
import { record } from '../source-row';
import { legalStatusText, playerContextText, subsystemText, tHud } from './copy';
import type { SceneContext, Segments } from './live-scene-context';
import type { Production } from './production';

type Combat = NonNullable<Production['combat']>;
type Target = NonNullable<ReturnType<typeof record>>;

/** The combat cards: the locked target as last scanned, the defensive status and the mission and session footer. */
export function combatPanels(scene: SceneContext) {
  const { data, now, fact } = scene;
  const target = record(fact('combat.target'));
  const prefs = data.combat?.preferences;
  const scanAt = data.facts['combat.target']?.at;
  const age = scanAt === undefined ? 0 : Math.max(0, now - (data.clockCorrectionMs ?? 0) - scanAt);
  const stale = age >= (prefs?.scanFreshSeconds ?? 20) * 1000;
  const visibleScan = target && (!stale || prefs?.showStaleScan);
  if (visibleScan && prefs?.profile !== 'defensive') targetIntelligence(scene, target, age, stale);
  defensiveStatus(scene);
  const combat = data.combat;
  if (combat?.preferences.showMissionStrip && (combat.mission || combat.session?.started))
    scene.panel('bottom', tHud('combatMissionSession'), {
      kind: 'footer',
      segments: missionSegments(scene, combat),
    });
}

function targetIntelligence(
  { rows, text, locale, formatted, data }: SceneContext,
  target: Target,
  age: number,
  stale: boolean,
) {
  // WHY: one panel of the target's readings in display order; splitting the list would scatter it.
  const prefs = data.combat?.preferences;
  const legalStatus = text(target.legalStatus);
  const subsystemId = text(target.subsystem);
  const subsystem = subsystemId && subsystemText(subsystemId, locale);
  const targetShip = text(target.ship);
  const rank = text(target.rank);
  const stage = target.stage;
  rows('left', tHud('targetIntelligence'), 'aim', [
    [
      tHud('shipAtScan'),
      targetShip ? gameLabel(locale, 'ship', targetShip, shipName(targetShip)) : tHud('unreported'),
    ],
    [
      tHud('legalStatus'),
      (legalStatus && legalStatusText(legalStatus, locale)) ??
        (typeof stage === 'number' && stage < 3 ? tHud('scanning') : tHud('unreported')),
      legalStatus?.toLowerCase() === 'wanted'
        ? 'red'
        : legalStatus?.toLowerCase() === 'clean'
          ? 'green'
          : 'muted',
    ],
    [stale ? tHud('staleSnapshot') : tHud('scanAge'), Math.floor(age / 5000) * 5 + ' s'],
    [tHud('rank'), rank && gameLabel(locale, 'combatRank', rank, rank)],
    [
      tHud('bountyAtScan'),
      prefs?.showReportedBounty !== false && typeof target.bounty === 'number'
        ? target.bounty.toLocaleString(locale) + ' Cr'
        : undefined,
    ],
    [
      tHud('hullAtScan'),
      prefs?.showTargetCondition !== false ? formatted(target.hullPercent, '%') : undefined,
      undefined,
      'hull',
    ],
    [
      tHud('shieldsAtScan'),
      prefs?.showTargetCondition !== false ? formatted(target.shieldPercent, '%') : undefined,
      'cyan',
      'shieldBlue',
    ],
    [
      tHud('subsystemAtScan'),
      prefs?.showTargetCondition !== false && subsystem
        ? [subsystem, formatted(target.subsystemPercent, '%')].filter(Boolean).join(' · ')
        : undefined,
    ],
  ]);
}

function defensiveStatus({ rows, fact, field, formatted, format, data }: SceneContext) {
  // WHY: one panel of the ship's defensive readings in display order; splitting the list would scatter it.
  const combat = data.combat;
  const prefs = combat?.preferences;
  const context = field('player.context');
  const shields = fact('ship.shields');
  const pips = fact('ship.pips');
  rows('right', tHud('defensiveStatus'), 'graph', [
    [tHud('controlledVehicle'), playerContextText(context)],
    [
      tHud('shields'),
      context === 'Cockpit' && typeof shields === 'boolean'
        ? shields
          ? tHud('online')
          : tHud('offline')
        : undefined,
      shields === false ? 'red' : 'cyan',
      'shieldBlue',
    ],
    [
      tHud('lastReportedHull'),
      context === 'Cockpit' ? formatted(fact('ship.hull'), '%') : undefined,
      undefined,
      'hull',
    ],
    [
      'SYS / ENG / WEP',
      prefs?.showPips !== false && Array.isArray(pips) ? pips.join(' / ') : undefined,
      'amber',
      'pips',
    ],
    [
      'FSD',
      fact('ship.fsdCharging') === true
        ? tHud('charging')
        : fact('ship.fsdCooldown') === true
          ? tHud('cooldown')
          : undefined,
    ],
    [tHud('hardpoints'), fact('ship.hardpoints') === true ? tHud('deployed') : undefined],
    [tHud('advisory'), field('combat.advisory'), 'amber', 'alert'],
    [
      tHud('wing'),
      prefs?.showWing !== false && fact('ship.inWing') === true
        ? combat?.wingSize
          ? tHud('reportedWingmates', { value: format.integer(combat.wingSize) })
          : tHud('inWing')
        : undefined,
    ],
    [tHud('fuel'), formatted(fact('ship.fuel'), ' t', 1)],
    [tHud('cargo'), formatted(fact('ship.cargo'), ' t', 1)],
  ]);
}

function missionSegments({ locale }: SceneContext, combat: Combat): Segments {
  const { mission, session } = combat;
  const segments: Segments = [];
  if (mission) {
    segments.push({ icon: 'mission', label: tHud('mission'), value: mission.name });
    if (mission.adjustment)
      segments.push({
        label: tHud('checkedCount'),
        value: String(mission.adjustment.reportedProgress),
      });
    else if (mission.estimate != null && mission.objective != null)
      segments.push({
        label: tHud('estimatedProgress'),
        value: mission.estimate + ' / ' + mission.objective,
      });
  }
  if (session?.started) {
    const counts = session.counts;
    const bonds = combat.preferences.profile === 'conflictZone';
    segments.push({
      icon: 'credits',
      label: bonds ? tHud('bondsEarned') : tHud('bountiesEarned'),
      value:
        (counts[bonds ? 'bond_credits' : 'bounty_credits'] ?? 0).toLocaleString(locale) + ' Cr',
    });
    segments.push({
      label: tHud('awards'),
      value: String((counts.bounty_awards ?? 0) + (counts.bond_awards ?? 0)),
    });
  }
  return segments;
}
