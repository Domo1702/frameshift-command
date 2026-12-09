import { useTranslation } from 'react-i18next';
import { Activity, Boxes } from 'lucide-react';
import type { Commander } from '../../lib/types';
import {
  commodityName,
  operationCargo,
  valuation,
  type CockpitPreferences,
  type Operations,
  type OperationSession,
} from '../../lib/operations';
import type { OperationsCockpitState } from '../../lib/use-operations-cockpit';
import { useCockpitFormat, useCommodityLabel } from '../../lib/use-cockpit-text';
import { CommodityIcon } from '../MarketResults';
import { MiningEstimates } from '../MiningEstimates';
import { ActivityList } from './ActivityList';
import { Card, WarningBanner } from './CockpitParts';
import { Loadout } from './Loadout';
import { Limpets, ProspectedAsteroid, ProspectorReadout } from './MiningPanels';
import { OwnShip } from './OwnShip';
import { SessionSummary } from './SessionSummary';

type MiningProps = { c: Commander; cockpit: OperationsCockpitState };
/** The live mining cockpit: the prospected asteroid, limpets, the ship, recent activity, cargo and the session. */
export function MiningCockpit({ c, demo, cockpit }: MiningProps & { demo: boolean }) {
  const { t: l10n } = useTranslation('combat');
  const { prefs, session, now, show } = cockpit;
  return (
    <>
      <MiningTop c={c} cockpit={cockpit} />
      {cockpit.warning && <WarningBanner warning={cockpit.warning} />}
      <div className="ops-bottom">
        {show('activity') && (
          <Card title={l10n('operationsCockpit.title.recentMiningActivity')} icon={Activity}>
            <ActivityList rows={cockpit.rows} />
          </Card>
        )}
        {show('cargo') && <RefinedCargo c={c} session={session} prefs={prefs} now={now} />}
        <SessionSummary
          kind="mining"
          session={session}
          c={c}
          now={cockpit.sessionNow}
          prefs={prefs}
        />
      </div>
      <MiningEstimates
        key={`${c.id}:${demo}:${c.system?.StarSystem}`}
        c={c}
        demo={demo}
        prefs={prefs}
        save={async (p) => {
          if (!(await cockpit.action('settings', p)))
            throw Error(l10n('operationsCockpit.text.estimatesSaveFailed'));
        }}
      />
      {show('loadout') && <Loadout c={c} mining />}
    </>
  );
}
/** The prospected asteroid, the prospector's readout, limpets and the ship. */
function MiningTop({ c, cockpit }: MiningProps) {
  const { ops, now } = cockpit;
  const limpets = operationCargo(c)
    ?.filter((r) => ['drones', 'limpet', 'limpets'].includes(r.symbol))
    .reduce((sum, r) => sum + r.count, 0);
  return (
    <div className="ops-mining-top">
      <ProspectedAsteroid c={c} report={ops.prospector} now={now} />
      <div className="ops-mining-readout">
        <ProspectorReadout report={ops.prospector} />
        <Limpets c={c} limpets={limpets} now={now} live={cockpit.live} />
      </div>
      <OwnShip c={c} telemetry={cockpit.telemetry} ops={ops} />
    </div>
  );
}
type CargoProps = {
  c: Commander;
  session: OperationSession;
  prefs: CockpitPreferences;
  now: number;
};
/** What the session refined, the last reported cargo, and its estimated value. */
function RefinedCargo({ c, session, prefs, now }: CargoProps) {
  const { t: l10n } = useTranslation(['combat', 'common']);
  const { credits } = useCockpitFormat();
  const commodityLabel = useCommodityLabel();
  const estimate = valuation(c, session, now);
  return (
    <Card title={l10n('operationsCockpit.title.refinedUnitsCargo')} icon={Boxes}>
      <h3>{l10n('operationsCockpit.heading.sessionRefinedUnits')}</h3>
      {Object.entries(session.refined).length ? (
        Object.entries(session.refined).map(([symbol, count]) => (
          <p className="ops-cargo-row" key={symbol}>
            <span>{commodityLabel(symbol, commodityName(symbol))}</span>
            <b>{l10n('operationsCockpit.message.refinedUnitCount', { count })}</b>
          </p>
        ))
      ) : (
        <p>{l10n('operationsCockpit.text.noRecordedRefinery')}</p>
      )}
      <h3>{l10n('operationsCockpit.heading.lastReportedCargo')}</h3>
      <LastCargo c={c} />
      <p className="ops-muted">{l10n('operationsCockpit.text.refineryBinFill')}</p>
      {prefs.estimates && (
        <p>
          {l10n('operationsCockpit.text.estimatedCargoValue')}
          <b>{credits(estimate.cargo)}</b>
          {estimate.cargoPartial ? l10n('operationsCockpit.text.partialEstimate') : ''}
        </p>
      )}
    </Card>
  );
}
function LastCargo({ c }: { c: Commander }) {
  const { t: l10n } = useTranslation(['combat', 'common']);
  const commodityLabel = useCommodityLabel();
  const cargo = operationCargo(c);
  return (
    <div className="ops-scroll ops-cargo-list">
      {cargo ? (
        cargo.map((r, i) => (
          <p className="ops-cargo-row" key={`${r.symbol}:${i}`}>
            <span>
              <CommodityIcon name={r.name} />
              {commodityLabel(r.symbol, r.name)}
            </span>
            <b>{l10n('common:units.tonnes', { value: r.count })}</b>
          </p>
        ))
      ) : (
        <p>{l10n('operationsCockpit.text.cargoInventoryUnavailable')}</p>
      )}
    </div>
  );
}
/** The commander's completed mining sessions, folded away. */
export function MiningHistory({ sessions }: { sessions: Operations['sessions'] }) {
  const { t: l10n } = useTranslation('combat');
  const { observed } = useCockpitFormat();
  const mining = sessions.filter((s) => s.kind === 'mining');
  return (
    <details className="ops-history">
      <summary>
        {l10n('operationsCockpit.message.sessionHistory', { length: mining.length })}
      </summary>
      {mining.map((r, i) => (
        <p key={i}>
          {l10n('operationsCockpit.message.refinedUnits', {
            system: r.system,
            value2: observed(r.session.started ?? undefined),
            value3: ' ',
            value4: observed(r.session.ended ?? undefined),
            value5: r.session.counts.refined ?? 0,
          })}
        </p>
      ))}
    </details>
  );
}
