import { useTranslation } from 'react-i18next';
import type { ParseKeys } from 'i18next';
import { Boxes, Crosshair, Pickaxe } from 'lucide-react';
import type { Commander } from '../../lib/types';
import type { OperationFields } from '../../lib/generated/OperationFields';
import {
  ageMs,
  collectorEstimate,
  commodityName,
  composition,
  contentClass,
  miningLocation,
  reportedPercent,
} from '../../lib/operations';
import { reserveLevelText } from '../../lib/mining-console';
import { formatNumber as number } from '../../lib/utils';
import { useCockpitFormat, useCommodityLabel } from '../../lib/use-cockpit-text';
import { miningGameLabel, useGameTermLocale } from '../../localization/terminology/presentation';
import { CommodityIcon } from '../MarketResults';
import { Card, Meter, Metric } from './CockpitParts';

const contentLabels = {
  high: 'operationsCockpit.content.high',
  medium: 'operationsCockpit.content.medium',
  low: 'operationsCockpit.content.low',
  none: 'operationsCockpit.text.notReported',
} as const satisfies Record<string, ParseKeys<'combat'>>;

type AsteroidProps = { c: Commander; report: OperationFields | null; now: number };
/** The asteroid the prospector last reported, and where the commander is mining. */
export function ProspectedAsteroid({ c, report, now }: AsteroidProps) {
  const { t: l10n } = useTranslation('combat');
  return (
    <Card
      title={l10n('operationsCockpit.title.currentProspectedAsteroid')}
      icon={Crosshair}
      className="ops-asteroid"
      detail={<small>{l10n('operationsCockpit.text.lastReported')}</small>}
    >
      <div className="ops-asteroid-art">
        <div className="ops-scan-reticle" aria-hidden="true" />
        <small>{l10n('operationsCockpit.text.illustrativeArtworkNot')}</small>
      </div>
      {report ? (
        <AsteroidReport report={report} now={now} />
      ) : (
        <p className="ops-empty">{l10n('operationsCockpit.text.awaitingProspectorReport')}</p>
      )}
      <MiningSite c={c} />
    </Card>
  );
}
function AsteroidReport({ report, now }: { report: OperationFields; now: number }) {
  const { t: l10n } = useTranslation('combat');
  const { observed } = useCockpitFormat();
  const termLocale = useGameTermLocale();
  const core = report.MotherlodeMaterial;
  const coreLabel = core
    ? miningGameLabel(termLocale, core, commodityName(core, report.MotherlodeMaterial_Localised))
    : l10n('operationsCockpit.text.coreNotReported');
  return (
    <>
      <div className="ops-metrics">
        <Metric
          label={l10n('operationsCockpit.label.contentClassification')}
          value={l10n(contentLabels[contentClass(report) ?? 'none'])}
        />
        <Metric
          label={l10n('operationsCockpit.label.remainingSnapshot')}
          value={
            reportedPercent(report.Remaining) === null
              ? l10n('operationsCockpit.text.notReported')
              : `${number(report.Remaining)}%`
          }
        />
        <Metric label={l10n('operationsCockpit.label.coreReport')} value={coreLabel} />
      </div>
      <p className="ops-muted">
        {l10n('operationsCockpit.text.prospected')}
        {observed(report.timestamp)}
        {ageMs(report.timestamp, now) > 120000 ? l10n('operationsCockpit.text.olderSnapshot') : ''}
      </p>
    </>
  );
}
/** The system, body or ring, and reserve level the commander mines in. */
function MiningSite({ c }: { c: Commander }) {
  const { t: l10n, i18n } = useTranslation(['combat', 'common']);
  const site = miningLocation(c);
  return (
    <div className="ops-key-values">
      <span>
        {l10n('operationsCockpit.text.system')}
        <b>{c.system?.StarSystem ?? l10n('common:status.unknown')}</b>
      </span>
      <span>
        {l10n('operationsCockpit.text.bodyRing')}
        <b>{site.body ?? l10n('operationsCockpit.text.notReported')}</b>
      </span>
      <span>
        {l10n('operationsCockpit.text.reserveLevel')}
        <b>{reserveLevelText(i18n, site.reserve) ?? l10n('common:status.unknown')}</b>
      </span>
    </div>
  );
}
/** The prospector's material proportions. */
export function ProspectorReadout({ report }: { report: OperationFields | null }) {
  const { t: l10n } = useTranslation('combat');
  const commodityLabel = useCommodityLabel();
  const materials = composition(report);
  return (
    <Card title={l10n('operationsCockpit.title.prospectorReadout')} icon={Pickaxe}>
      <div className="ops-scroll">
        {materials.length ? (
          materials.map((r, i) => (
            <div className="ops-composition" key={`${r.symbol}:${i}`}>
              <CommodityIcon name={r.name} />
              <Meter
                label={commodityLabel(r.symbol, r.name)}
                value={r.percent}
                tone={i % 2 ? 'amber' : 'cyan'}
              />
            </div>
          ))
        ) : (
          <p>{l10n('operationsCockpit.text.noReportedComposition')}</p>
        )}
      </div>
      <p className="ops-muted">{l10n('operationsCockpit.text.materialProportionsAs')}</p>
    </Card>
  );
}
type LimpetsProps = { c: Commander; limpets: number | undefined; now: number; live: boolean };
/** Limpets in the hold, and the collectors estimated to be still active. */
export function Limpets({ c, limpets, now, live }: LimpetsProps) {
  const { t: l10n } = useTranslation(['combat', 'common']);
  const collectors = collectorEstimate(c, now, live);
  return (
    <Card title={l10n('operationsCockpit.title.limpets')} icon={Boxes}>
      <div className="ops-metrics">
        <Metric
          label={l10n('operationsCockpit.label.recordedCargo')}
          value={limpets ?? l10n('common:status.unavailable')}
        />
        <Metric
          label={l10n('operationsCockpit.label.estimatedActiveCollectors')}
          value={
            collectors.count == null
              ? l10n('common:status.unknown')
              : `~${collectors.count} / ${collectors.capacity}`
          }
          detail={
            collectors.nextExpiry != null
              ? l10n('operationsCockpit.text.nextExpiry', {
                  time: `${Math.floor(collectors.nextExpiry / 60)}:${String(collectors.nextExpiry % 60).padStart(2, '0')}`,
                })
              : collectors.capacity != null
                ? l10n('operationsCockpit.text.configuredCapacity', {
                    capacity: collectors.capacity,
                  })
                : undefined
          }
        />
      </div>
      <small title={l10n('operationsCockpit.title.basedObservedLaunches')}>
        {l10n('operationsCockpit.text.timedEstimateEarly')}
      </small>
    </Card>
  );
}
