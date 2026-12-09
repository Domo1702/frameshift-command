import { useTranslation } from 'react-i18next';
import { Ship } from 'lucide-react';
import type { OperationFields } from '../../lib/generated/OperationFields';
import { numeric } from '../../lib/operations';
import { shipName } from '../../lib/catalog';
import { legalStatusText, pilotNameText } from '../../lib/tactical-hud/copy';
import { useCockpitFormat, useShipLabel } from '../../lib/use-cockpit-text';
import { CombatShipArt } from '../CombatShipArt';
import { Card } from './CockpitParts';

/** The panel of recent target scans; scans are not kills. */
export function RecentScans({ targets }: { targets: OperationFields[] }) {
  const { t: l10n } = useTranslation('combat');
  return (
    <Card title={l10n('operationsCockpit.title.recentScansNot')} icon={Ship}>
      <TargetList targets={targets} />
    </Card>
  );
}
function TargetList({ targets }: { targets: OperationFields[] }) {
  const { t: l10n } = useTranslation('combat');
  const { observed, credits } = useCockpitFormat();
  const shipLabel = useShipLabel();
  return (
    <div className="ops-target-list ops-scroll">
      {targets.length ? (
        targets.map((r, i) => (
          <div key={`${r.timestamp}:${i}`}>
            <CombatShipArt symbol={String(r.Ship ?? '')} />
            <div>
              <b>{shipLabel(r.Ship, shipName(r.Ship))}</b>
              <small>
                {r.PilotName_Localised ??
                  (r.PilotName
                    ? pilotNameText(r.PilotName)
                    : l10n('targetList.text.pilotUnscanned'))}
                {l10n('targetList.text.stage')} {r.ScanStage ?? 0}/3
              </small>
            </div>
            <span className={r.LegalStatus === 'Wanted' ? 'ops-red' : ''}>
              {r.LegalStatus ? legalStatusText(r.LegalStatus) : l10n('targetList.text.unscanned')}
            </span>
            <span>{numeric(r.Bounty) ? credits(r.Bounty) : '—'}</span>
            <time>{observed(r.timestamp)}</time>
          </div>
        ))
      ) : (
        <p>{l10n('targetList.text.noTargetScan')}</p>
      )}
    </div>
  );
}
