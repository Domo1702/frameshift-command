import { useTranslation } from 'react-i18next';
import { Crosshair } from 'lucide-react';
import type { OperationFields } from '../../lib/generated/OperationFields';
import { numeric, reportedPercent as pct } from '../../lib/operations';
import { shipName } from '../../lib/catalog';
import { legalStatusText, pilotNameText, subsystemText } from '../../lib/tactical-hud/copy';
import { useCockpitFormat, useShipLabel } from '../../lib/use-cockpit-text';
import { gameLabel, useGameTermLocale } from '../../localization/terminology/presentation';
import { ShipArtwork } from '../studio/ShipArtwork';
import { Card, Meter } from './CockpitParts';

type Target = OperationFields & { stale: boolean };

/** The ship the commander has locked: what the last scan reported about its pilot, shields and hull. */
export function ScannedTarget({ target }: { target: Target | null }) {
  const { t: l10n } = useTranslation('combat');
  const shipLabel = useShipLabel();
  return (
    <Card
      title={l10n('operationsCockpit.title.currentScannedTarget')}
      icon={Crosshair}
      className="ops-target"
      detail={<small>{l10n('operationsCockpit.text.lastReported')}</small>}
    >
      {target ? (
        <>
          <div className="ops-target-art">
            <ShipArtwork symbol={String(target.Ship ?? '')} />
            <small>{l10n('operationsCockpit.text.illustrativeHullArtwork')}</small>
          </div>
          <h3>{shipLabel(target.Ship, shipName(target.Ship))}</h3>
          <div className="ops-target-grid">
            <TargetScan target={target} />
            <TargetHealth target={target} />
          </div>
        </>
      ) : (
        <p className="ops-empty">{l10n('operationsCockpit.text.noCurrentTarget')}</p>
      )}
    </Card>
  );
}
/** What the scan reported: pilot, rank, legal status, faction, bounty and the scan stage. */
function TargetScan({ target }: { target: Target }) {
  const { t: l10n } = useTranslation('combat');
  const { observed, credits } = useCockpitFormat();
  return (
    <div>
      <TargetPilot target={target} />
      <p>
        {l10n('operationsCockpit.text.bounty')}{' '}
        <b>
          {numeric(target.Bounty)
            ? credits(target.Bounty)
            : l10n('operationsCockpit.text.unscannedUnavailable')}
        </b>
      </p>
      <small>
        {l10n('operationsCockpit.text.scanStage')}
        {target.ScanStage ?? 0}/3 · {observed(target.timestamp)}
        {target.stale ? l10n('operationsCockpit.text.staleSnapshot') : ''}
      </small>
    </div>
  );
}
/** The target's pilot, combat rank, legal status and faction; "Unscanned" until the scan reports them. */
function TargetPilot({ target }: { target: Target }) {
  const { t: l10n } = useTranslation('combat');
  const termLocale = useGameTermLocale();
  const unscanned = l10n('operationsCockpit.text.unscanned');
  return (
    <>
      <p>
        {l10n('operationsCockpit.text.pilot')}{' '}
        <b>
          {target.PilotName_Localised ??
            (target.PilotName ? pilotNameText(target.PilotName) : unscanned)}
        </b>
      </p>
      <p>
        {l10n('operationsCockpit.text.combatRank')}
        <b>
          {target.PilotRank
            ? gameLabel(termLocale, 'combatRank', target.PilotRank, target.PilotRank)
            : unscanned}
        </b>
      </p>
      <p>
        {l10n('operationsCockpit.text.legalStatus')}
        <b>{target.LegalStatus ? legalStatusText(target.LegalStatus) : unscanned}</b>
      </p>
      <p>
        {l10n('operationsCockpit.text.faction')}
        <b>{target.Faction ?? unscanned}</b>
      </p>
    </>
  );
}
/** The target's shields, hull and targeted subsystem, as last reported. */
function TargetHealth({ target }: { target: Target }) {
  const { t: l10n } = useTranslation(['combat', 'common']);
  return (
    <div>
      <Meter
        label={l10n('operationsCockpit.label.targetShieldsLast')}
        value={pct(target.ShieldHealth)}
      />
      <Meter
        label={l10n('operationsCockpit.label.targetHullLast')}
        value={pct(target.HullHealth)}
        tone="amber"
      />
      {target.SubSystem && (
        <p>
          {target.SubSystem_Localised ?? subsystemText(target.SubSystem)} ·{' '}
          {pct(target.SubSystemHealth) ?? l10n('common:status.unknown')}%
        </p>
      )}
    </div>
  );
}
