import type { ReactNode } from 'react';
import type { CombatIntelligenceView } from '../../../lib/generated/CombatIntelligenceView';
import { legalStatusText, pilotNameText, subsystemText } from '../../../lib/tactical-hud/copy';
import { gameLabel, useGameTermLocale } from '../../../localization/terminology/presentation';
import { Readout } from '../HudControls';
import { useCombatText } from './use-combat-text';

type Scan = CombatIntelligenceView['scans'][number];

/** The recorded target scans, each as the target looked at its scan. */
export function CombatTargets({ data }: { data: CombatIntelligenceView }) {
  const { l10n, moment } = useCombatText();
  const termLocale = useGameTermLocale();
  return (
    <>
      <h3>{l10n('combatIntelligence.heading.recordedTargetScans')}</h3>
      {data.scans.length === 0 && <p>{l10n('combatIntelligence.text.noTargetScans')}</p>}
      {data.scans.map((scan) => (
        <details key={scan.id}>
          <summary>
            {gameLabel(
              termLocale,
              'ship',
              scan.ship,
              scan.ship ?? l10n('combatIntelligence.text.unreportedShip'),
            )}{' '}
            · {moment(scan.at)}
          </summary>
          <ScanReadout scan={scan} showPilot={data.summary.preferences.showPilotNames} />
        </details>
      ))}
    </>
  );
}

function ScanReadout({ scan, showPilot }: { scan: Scan; showPilot: boolean }) {
  const { l10n, credits, percent, unreported } = useCombatText();
  const termLocale = useGameTermLocale();
  return (
    <Readout
      values={[
        [l10n('combatIntelligence.label.scanStage'), scan.stage ?? unreported],
        [
          l10n('combatIntelligence.label.legalStatusAtScan'),
          scan.legalStatus ? legalStatusText(scan.legalStatus) : unreported,
        ],
        [
          l10n('combatIntelligence.label.rank'),
          gameLabel(termLocale, 'combatRank', scan.rank, scan.rank ?? unreported),
        ],
        [l10n('combatIntelligence.label.faction'), scan.faction ?? unreported],
        [l10n('combatIntelligence.label.bountyAtScan'), credits(scan.bounty)],
        [l10n('combatIntelligence.label.shieldsAtScan'), percent(scan.shieldPercent)],
        [l10n('combatIntelligence.label.hullAtScan'), percent(scan.hullPercent)],
        [
          l10n('combatIntelligence.label.subsystemAtScan'),
          scan.subsystem ? subsystemText(scan.subsystem) : unreported,
        ],
        [l10n('combatIntelligence.label.subsystemHealthAtScan'), percent(scan.subsystemPercent)],
        [
          l10n('combatIntelligence.label.powerAffiliation'),
          gameLabel(termLocale, 'power', scan.power, scan.power ?? unreported),
        ],
        ...(showPilot
          ? [
              [
                l10n('combatIntelligence.label.pilot'),
                scan.pilot ? pilotNameText(scan.pilot) : unreported,
              ] as [string, ReactNode],
            ]
          : []),
      ]}
    />
  );
}
