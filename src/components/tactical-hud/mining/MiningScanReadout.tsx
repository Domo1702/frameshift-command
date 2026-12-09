import { useTranslation } from 'react-i18next';
import type { Scan } from '../../../lib/tactical-hud/mining';
import { miningGameLabel, useGameTermLocale } from '../../../localization/terminology/presentation';
import { Readout } from '../HudControls';
import { useMiningReadout } from './use-mining-readout';

/** One prospector scan: when and where, its content, motherlode, remaining share, recommendation and minerals. */
export function ScanReadout({ scan }: { scan: Scan }) {
  // WHY: one readout of a scan in display order; splitting the list would scatter it.
  const { t: l10n } = useTranslation('mining');
  const termLocale = useGameTermLocale();
  const { time, unavailable, percent, advice, reason, content } = useMiningReadout();
  return (
    <Readout
      values={[
        [l10n('miningIntelligence.reading.observed'), time(scan.at)],
        [
          l10n('miningIntelligence.reading.location'),
          [scan.system, scan.body].filter(Boolean).join(' / ') || unavailable,
        ],
        [l10n('miningIntelligence.reading.profile'), scan.profile],
        [
          l10n('miningIntelligence.text.materialContent'),
          scan.content === null ? unavailable : content(scan.content),
        ],
        [
          l10n('miningIntelligence.reading.motherlode'),
          scan.motherlode
            ? miningGameLabel(termLocale, scan.motherlode, scan.motherlodeName ?? undefined)
            : l10n('miningIntelligence.text.unreported'),
        ],
        [
          l10n('miningIntelligence.reading.remainingAtScan'),
          scan.remaining === null ? unavailable : percent(scan.remaining),
        ],
        [
          l10n('miningIntelligence.reading.recommendationAtScan'),
          advice(scan.advice) ?? unavailable,
        ],
        [
          l10n('miningIntelligence.reading.reason'),
          scan.advice ? reason(scan.advice) : unavailable,
        ],
        ...scan.minerals.map((mineral): [string, string] => [
          miningGameLabel(termLocale, mineral.id, mineral.name),
          percent(mineral.percent),
        ]),
      ]}
    />
  );
}
