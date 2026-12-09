import { useTranslation } from 'react-i18next';
import { useModuleNames } from '../lib/module-names';
import type { ParseKeys } from 'i18next';
import { operationsControl } from '../lib/operations-control';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { readPreference, savePreference } from '../lib/preferences';
import {
  Activity,
  Boxes,
  Clock,
  Crosshair,
  Flame,
  Info,
  Pickaxe,
  Radio,
  RefreshCw,
  Settings2,
  Shield,
  Ship,
  Swords,
  TriangleAlert,
  Wrench,
} from 'lucide-react';
import { useApp } from '../lib/store';
import type { Commander } from '../lib/types';
import type { OperationFields } from '../lib/generated/OperationFields';
import {
  activeTarget,
  ageMs,
  commodityName,
  composition,
  contentClass,
  miningLocation,
  emptyOperations,
  numeric,
  operationCargo,
  operationWarning,
  shipOperational,
  statusTelemetry,
  valuation,
  collectorEstimate,
  manualEstimateSource,
  type CockpitPreferences,
  type CockpitWarning,
  type PriceReference,
  type OperationKind,
  type OperationRecord,
  type OperationSession,
} from '../lib/operations';
import { engineeringName, journalSlotText, shipName } from '../lib/catalog';
import { errorText, formatNumber as number, displayLocale } from '../lib/utils';
import {
  journalEventText,
  legalStatusText,
  pilotNameText,
  subsystemText,
} from '../lib/tactical-hud/copy';
import { ShipArtwork } from './studio/ShipArtwork';
import { CombatShipArt } from './CombatShipArt';
import { CombatShipStatus } from './CombatShipStatus';
import { CombatPanelLayout, CombatPanelTools } from './CombatPanelLayout';
import { CommodityIcon } from './MarketResults';
import { MiningOperations } from './MiningOperations';
import { MiningEstimates } from './MiningEstimates';
import { localizedText } from '../lib/localized-text';
import {
  gameLabel,
  miningGameLabel,
  useGameTermLocale,
} from '../localization/terminology/presentation';
import './operations-cockpit.css';

/** Times and credit amounts, with the catalogue's words for a missing one. */
function useFormat() {
  const { t: l10n } = useTranslation('combat');
  return {
    observed: (stamp?: string) =>
      stamp ? new Date(stamp).toLocaleTimeString(displayLocale()) : l10n('format.timeUnavailable'),
    credits: (n: unknown) =>
      numeric(n) ? `${number(Math.round(n))} Cr` : l10n('format.valueUnavailable'),
  };
}
const combatTabs = ['Live Combat', 'Targets', 'Bounties', 'History'] as const;
const combatTabLabels = {
  'Live Combat': 'operationsCockpit.tab.liveCombat',
  Targets: 'operationsCockpit.tab.targets',
  Bounties: 'operationsCockpit.tab.bounties',
  History: 'operationsCockpit.tab.history',
} as const satisfies Record<(typeof combatTabs)[number], ParseKeys<'combat'>>;
const contentLabels = {
  high: 'operationsCockpit.content.high',
  medium: 'operationsCockpit.content.medium',
  low: 'operationsCockpit.content.low',
  none: 'operationsCockpit.text.notReported',
} as const satisfies Record<string, ParseKeys<'combat'>>;
const pct = (n: unknown) => (numeric(n) && n <= 100 ? n : null);
/** A hull's name in the display language; `fallback` when the commander has no ship on record. */
function useShipLabel() {
  const termLocale = useGameTermLocale();
  return (symbol: unknown, fallback: string) =>
    typeof symbol === 'string' && symbol
      ? gameLabel(termLocale, 'ship', symbol, shipName(symbol))
      : fallback;
}
/** A commodity (`$lowtemperaturediamond_name;`, `platinum`) in the display language. */
function useCommodityLabel() {
  const termLocale = useGameTermLocale();
  return (symbol: unknown, english: string) =>
    typeof symbol === 'string' && symbol
      ? gameLabel(termLocale, 'commodity', symbol, english)
      : english;
}
function Card({
  title,
  icon: Icon = Activity,
  children,
  className = '',
  detail,
}: {
  title: string;
  icon?: typeof Ship;
  children: ReactNode;
  className?: string;
  detail?: ReactNode;
}) {
  return (
    <section className={`ops-card ${className}`} aria-label={title}>
      <header>
        <h2>
          <Icon size={19} aria-hidden="true" />
          {title}
        </h2>
        {detail}
        <CombatPanelTools />
      </header>
      {children}
    </section>
  );
}
function Metric({ label, value, detail }: { label: string; value: ReactNode; detail?: ReactNode }) {
  return (
    <div className="ops-metric">
      <small>{label}</small>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}
function Meter({
  label,
  value,
  max = 100,
  unit = '%',
  tone = 'cyan',
}: {
  label: string;
  value: number | null;
  max?: number;
  unit?: string;
  tone?: string;
}) {
  const { t: l10n } = useTranslation('combat');
  return (
    <div className={`ops-meter ${tone}`}>
      <div>
        <span>{label}</span>
        <strong>
          {value === null ? l10n('meter.text.unavailable') : `${number(value)}${unit}`}
        </strong>
      </div>
      {value !== null && max > 0 && (
        <progress aria-label={label} value={Math.min(value, max)} max={max} />
      )}
    </div>
  );
}
function Duration({ session, now }: { session: OperationSession; now: number }) {
  const { t: l10n } = useTranslation('combat');
  if (!session.started) return <>{l10n('duration.text.inactive')}</>;
  const sec = Math.max(
    0,
    Math.floor(
      ((session.ended ? Date.parse(session.ended) : now) - Date.parse(session.started)) / 1000,
    ),
  );
  return (
    <>
      {[Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60]
        .map((n) => String(n).padStart(2, '0'))
        .join(':')}
    </>
  );
}
function OwnShip({
  c,
  telemetry,
  ops,
  combat = false,
}: {
  c?: Commander;
  telemetry: ReturnType<typeof statusTelemetry>;
  ops: ReturnType<typeof emptyOperations>;
  combat?: boolean;
}) {
  const { t: l10n } = useTranslation(['combat', 'common', 'dashboard']);
  const shipLabel = useShipLabel();
  const info = shipOperational(c),
    cargo = operationCargo(c);
  const used = telemetry.cargo ?? (cargo ? cargo.reduce((n, r) => n + r.count, 0) : null);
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
      <>
        <Meter
          label={l10n(
            telemetry.cargo === null
              ? 'ownShip.meter.cargoLastReported'
              : 'ownShip.meter.cargoHold',
          )}
          value={used}
          max={info.capacity ?? 0}
          unit=" t"
          tone="green"
        />
        <small>
          {l10n('ownShip.text.recordedCapacity')}
          {info.capacity === null ? l10n('common:status.unknown') : `${number(info.capacity)} t`}
        </small>
        <Meter
          label={l10n('ownShip.label.mainFuel')}
          value={telemetry.fuel}
          max={info.fuelCapacity ?? 0}
          unit=" t"
        />
        <small>
          {l10n('ownShip.text.knownTank')}
          {info.fuelCapacity === null
            ? l10n('common:status.unknown')
            : `${number(info.fuelCapacity)} t`}
        </small>
      </>
      <div className="ops-pips" aria-label={l10n('ownShip.accessible.powerDistribution')}>
        {['SYS', 'ENG', 'WEP'].map((name, i) => (
          <div key={name}>
            <div className="ops-pip-bars">
              {Array.from({ length: 8 }, (_, n) => (
                <i key={n} className={telemetry.pips && n < telemetry.pips[i] * 2 ? 'lit' : ''} />
              ))}
            </div>
            <span>
              {name} <b>{telemetry.pips?.[i] ?? '—'}</b>
            </span>
          </div>
        ))}
      </div>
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
    </Card>
  );
}
function Loadout({ c, mining = false }: { c?: Commander; mining?: boolean }) {
  const { t: l10n, i18n } = useTranslation('combat');
  const names = useModuleNames();
  const info = shipOperational(c, names.label),
    rows = info.modules.filter((m) => (mining ? m.mining : m.combat));
  return (
    <Card
      title={
        mining
          ? l10n('loadout.title.miningLoadoutConfigured')
          : l10n('loadout.title.weaponUtilityLoadout')
      }
      icon={Wrench}
      className={`ops-loadout ${mining ? '' : 'ops-loadout-combat'}`}
      detail={!mining ? <small>{l10n('loadout.text.configuredLoadout')}</small> : undefined}
    >
      <div className={mining ? undefined : 'ops-loadout-layout'}>
        {!mining && (
          <figure className="ops-loadout-hull">
            <CombatShipArt symbol={info.ship?.Ship ?? ''} schematic />
            <figcaption>{l10n('loadout.text.illustrativeHullSchematic')}</figcaption>
          </figure>
        )}
        <div className="ops-scroll">
          {rows.map((m, i) => (
            <div className="ops-loadout-row" key={`${m.slot}:${i}`}>
              {mining ? (
                <Wrench size={14} />
              ) : /shield|chaff|heatsink|pointdefence|ecm/i.test(m.record.Item) ? (
                <Shield size={22} />
              ) : (
                <Swords size={22} />
              )}
              <div>
                <b>{m.name}</b>
                <small>
                  {localizedText(i18n, journalSlotText(m.record.Slot))}
                  {m.engineering &&
                    ` · ${names.blueprint(m.engineering, engineeringName(m.engineering))}`}
                </small>
              </div>
              <span>
                {m.enabled ? l10n('loadout.text.enabled') : l10n('loadout.text.disabled')}
              </span>
            </div>
          ))}
          {!rows.length && (
            <p>
              {l10n('loadout.text.noRecorded')}
              {mining
                ? l10n('loadout.text.miningToolsControllers')
                : l10n('loadout.text.weaponsUtilities')}
              .
            </p>
          )}
        </div>
      </div>
      <small className="ops-muted">
        {info.stale
          ? l10n('loadout.text.loadoutChangedCached')
          : l10n('loadout.text.lastRecordedConfiguration')}
        {l10n('loadout.text.notFiringAmmunition')}
      </small>
    </Card>
  );
}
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
function ActivityList({ rows }: { rows: OperationRecord[] }) {
  const { t: l10n } = useTranslation('combat');
  const { observed, credits } = useFormat();
  const shipLabel = useShipLabel();
  const commodityLabel = useCommodityLabel();
  return (
    <div className="ops-event-list ops-scroll">
      {rows.length ? (
        rows.map((r) => (
          <div key={r.id}>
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
              {r.event === 'MiningRefined'
                ? l10n('activityList.text.unit')
                : numeric(r.data.Count)
                  ? r.data.Count
                  : numeric(r.data.TotalReward)
                    ? credits(r.data.TotalReward)
                    : numeric(r.data.Reward)
                      ? credits(r.data.Reward)
                      : numeric(r.data.Amount)
                        ? credits(r.data.Amount)
                        : r.event === 'CollectCargo'
                          ? l10n('activityList.text.quantityUnreported')
                          : '—'}
            </strong>
            <time>{observed(r.timestamp)}</time>
          </div>
        ))
      ) : (
        <p>{l10n('activityList.text.noRecordedActivity')}</p>
      )}
    </div>
  );
}
function Preferences({
  prefs,
  save,
  mining = false,
}: {
  prefs: CockpitPreferences;
  save: (p: CockpitPreferences) => void;
  mining?: boolean;
}) {
  const { t: l10n } = useTranslation(['combat', 'dashboard']);
  return (
    <fieldset className="ops-preferences">
      <legend>{l10n('preferences.text.cockpitPreferences')}</legend>
      {(
        [
          ['auto_start', 'preferences.option.autoStart'],
          ['notifications', 'preferences.option.notifications'],
          ['speech', 'preferences.option.speech'],
          ['compact', 'preferences.option.compact'],
          ['animations', 'preferences.option.animations'],
          ['estimates', 'preferences.option.estimates'],
        ] as const
      ).map(([key, labelKey]) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={prefs[key]}
            onChange={(e) => save({ ...prefs, [key]: e.target.checked })}
          />
          {l10n(labelKey)}
        </label>
      ))}
      <label>
        {l10n('preferences.text.recentHistory')}{' '}
        <select
          value={prefs.retention}
          onChange={(e) => save({ ...prefs, retention: Number(e.target.value) })}
        >
          {[25, 50, 100, 200].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      {mining && (
        <>
          <label>
            {l10n('preferences.text.totalCollectorCapacity')}
            <input
              type="number"
              min="1"
              max="128"
              value={prefs.collector_capacity ?? ''}
              onChange={(e) =>
                save({
                  ...prefs,
                  collector_capacity: e.target.value ? Number(e.target.value) : null,
                })
              }
            />
          </label>
          <label>
            {l10n('preferences.text.collectorLifetimeOverride')}
            <input
              type="number"
              min="1"
              max="3600"
              value={prefs.collector_lifetime ?? ''}
              onChange={(e) =>
                save({
                  ...prefs,
                  collector_lifetime: e.target.value ? Number(e.target.value) : null,
                })
              }
            />
          </label>
        </>
      )}
      {(['loadout', 'activity', 'cargo', 'history'] as const).map((key) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={!prefs.hidden.includes(key)}
            onChange={(e) =>
              save({
                ...prefs,
                hidden: e.target.checked
                  ? prefs.hidden.filter((k) => k !== key)
                  : [...prefs.hidden, key],
              })
            }
          />
          {l10n(`dashboard:opsTerms.showPanel.${key}`)}
        </label>
      ))}
      <p>{l10n('preferences.text.speechAlsoRequires')}</p>
    </fieldset>
  );
}
function SessionSummary({
  kind,
  session,
  c,
  now,
  prefs,
  children,
}: {
  kind: OperationKind;
  session: OperationSession;
  c?: Commander;
  now: number;
  prefs: CockpitPreferences;
  children?: ReactNode;
}) {
  const { t: l10n } = useTranslation('combat');
  const { credits } = useFormat();
  const termLocale = useGameTermLocale();
  const counts = session.counts,
    estimate = valuation(c, session, now);
  // The backend names where a price came from by file or event (`mining_intel.rs`); show it as words.
  const quoteSource = (source?: string) =>
    source === manualEstimateSource
      ? l10n('sessionSummary.reference.manualEstimate')
      : source === 'Market.json'
        ? l10n('sessionSummary.reference.marketData')
        : source === 'MarketSell'
          ? l10n('sessionSummary.reference.marketSale')
          : // WHY: a fetched quote's source is already words, "provider · station" (MiningEstimates).
            source || l10n('sessionSummary.reference.recordedMarket');
  const reference = (r: PriceReference) => {
    const values = {
      source:
        r.kind === 'quote'
          ? quoteSource(r.source)
          : (r.source ?? l10n('sessionSummary.reference.recordedMarket')),
      date: new Date(r.at).toLocaleDateString(displayLocale()),
    };
    return r.kind === 'quote'
      ? l10n(
          r.historical
            ? 'sessionSummary.reference.quoteHistorical'
            : 'sessionSummary.reference.quote',
          values,
        )
      : r.kind === 'sell'
        ? l10n(
            r.historical
              ? 'sessionSummary.reference.sellHistorical'
              : 'sessionSummary.reference.sell',
            values,
          )
        : l10n(
            r.historical
              ? 'sessionSummary.reference.averageHistorical'
              : 'sessionSummary.reference.average',
            values,
          );
  };
  return (
    <Card
      title={
        kind === 'mining'
          ? l10n('sessionSummary.title.miningSession')
          : l10n('sessionSummary.title.combatSession')
      }
      icon={Clock}
      detail={
        <time>
          <Duration session={session} now={now} />
        </time>
      }
      className="ops-session"
    >
      <div className="ops-metrics">
        {kind === 'mining' ? (
          <>
            <Metric
              label={l10n('sessionSummary.label.prospectedReports')}
              value={counts.prospected ?? 0}
            />
            <Metric
              label={l10n('sessionSummary.label.reportedMotherlodes')}
              value={counts.motherlodes ?? 0}
            />
            <Metric
              label={l10n('sessionSummary.label.asteroidsCracked')}
              value={counts.cracked ?? 0}
            />
            <Metric label={l10n('sessionSummary.label.refinedUnits')} value={counts.refined ?? 0} />
            <Metric
              label={l10n('sessionSummary.label.cargoPickups')}
              value={counts.pickups ?? 0}
              detail={
                counts.unknown_pickup_quantity
                  ? l10n('sessionSummary.text.someQuantitiesUnreported')
                  : undefined
              }
            />
            <Metric
              label={l10n('sessionSummary.label.estimatedRefinedValue')}
              value={
                prefs.estimates
                  ? credits(estimate.refined)
                  : l10n('sessionSummary.text.estimatesOff')
              }
              detail={
                estimate.refinedPartial
                  ? l10n('sessionSummary.text.partialPricesMissing')
                  : undefined
              }
            />
            <Metric
              label={l10n('sessionSummary.label.estimatedRefinedValueH')}
              value={
                prefs.estimates
                  ? estimate.perHour == null && estimate.refined != null
                    ? l10n('sessionSummary.text.firstMinute')
                    : credits(estimate.perHour)
                  : l10n('sessionSummary.text.estimatesOff')
              }
            />
          </>
        ) : (
          <>
            <Metric
              label={l10n('sessionSummary.label.bountiesAwarded')}
              value={credits(counts.bounty_credits ?? 0)}
            />
            <Metric
              label={l10n('sessionSummary.label.bondsAwarded')}
              value={credits(counts.bond_credits ?? 0)}
            />
            <Metric
              label={l10n('sessionSummary.label.bountiesRedeemed')}
              value={credits(counts.bounty_redeemed ?? 0)}
            />
            <Metric
              label={l10n('sessionSummary.label.bondsRedeemed')}
              value={credits(counts.bonds_redeemed ?? 0)}
            />
            <Metric
              label={l10n('sessionSummary.label.confirmedPvpKills')}
              value={counts.pvp_kills ?? 0}
            />
            <Metric label={l10n('sessionSummary.label.ownLosses')} value={counts.own_losses ?? 0} />
          </>
        )}
      </div>
      {!session.started && (
        <p className="ops-muted">{l10n('sessionSummary.text.sessionInactiveStart')}</p>
      )}
      {children}
      {kind === 'combat' && (
        <small className="ops-muted">{l10n('sessionSummary.text.awardEventsNot')}</small>
      )}
      {prefs.estimates && kind === 'mining' && (
        <small className="ops-muted">
          {estimate.sources.length
            ? estimate.partial
              ? l10n('sessionSummary.text.estimateFromPartial', {
                  source: estimate.sources.map(reference).join('; '),
                  missing: estimate.missing
                    .map((name) => miningGameLabel(termLocale, name, name))
                    .join(', '),
                })
              : l10n('sessionSummary.text.estimateFrom', {
                  source: estimate.sources.map(reference).join('; '),
                })
            : l10n('sessionSummary.text.noMatchingRecorded')}
        </small>
      )}
    </Card>
  );
}
function CombatChart({ rows, now }: { rows: OperationRecord[]; now: number }) {
  const { t: l10n } = useTranslation('combat');
  const buckets = Array.from({ length: 10 }, (_, i) => {
    const end = now - (9 - i) * 120000;
    const events = rows.filter(
      (r) => Date.parse(r.timestamp) > end - 120000 && Date.parse(r.timestamp) <= end,
    );
    return {
      bounty: events.filter((r) => r.event === 'Bounty').length,
      bond: events.filter((r) => ['FactionKillBond', 'CapShipBond'].includes(r.event)).length,
      pvp: events.filter((r) => r.event === 'PVPKill').length,
    };
  });
  const max = Math.max(1, ...buckets.flatMap((b) => Object.values(b)));
  return (
    <div className="ops-chart">
      <svg
        viewBox="0 0 400 95"
        role="img"
        aria-label={l10n('combatChart.accessible.retainedCombatActivity')}
      >
        {buckets.flatMap((b, i) =>
          Object.entries(b).map(([k, v], j) => (
            <rect
              key={`${i}:${k}`}
              className={k}
              x={i * 40 + j * 10 + 4}
              y={80 - (v / max) * 70}
              width="8"
              height={(v / max) * 70}
            />
          )),
        )}
        <text x="0" y="94">
          {l10n('combatChart.text.min')}
        </text>
        <text x="365" y="94">
          {l10n('combatChart.text.now')}
        </text>
      </svg>
      <small>{l10n('combatChart.text.bountyAwardsBond')}</small>
    </div>
  );
}
export function OperationsCockpit({
  c,
  demo,
  kind,
}: {
  c?: Commander;
  demo: boolean;
  kind: OperationKind;
}) {
  const { t: l10n, i18n } = useTranslation(['combat', 'common', 'mining']);
  const { observed, credits } = useFormat();
  const termLocale = useGameTermLocale();
  const shipLabel = useShipLabel();
  const commodityLabel = useCommodityLabel();
  const reserves = ['pristine', 'major', 'common', 'low', 'depleted'] as const;
  const reserveLabel = (reserve: string | null) => {
    const id = reserves.find((r) => r === reserve?.toLowerCase());
    return id ? l10n(`mining:reserveLevel.${id}`) : l10n('common:status.unknown');
  };
  const warningDetail = (w: CockpitWarning) =>
    localizedText(i18n, {
      key: w.detailKey,
      values: w.at ? { time: new Date(w.at).toLocaleTimeString(displayLocale()) } : {},
    });
  const watching = useApp(
      (s) => s.snapshot?.connection.status === 'Watching' && s.snapshot.state.active === c?.id,
    ),
    [now, setNow] = useState(Date.now),
    [tab, setTab] = useState<(typeof combatTabs)[number]>('Live Combat'),
    [settings, setSettings] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const ops = c?.operations ?? emptyOperations(),
    prefs = kind === 'mining' ? ops.mining_settings : ops.combat_settings,
    session = ops[kind];
  const telemetry = statusTelemetry(c, watching, demo, now),
    target = activeTarget(ops, now);
  const rows = useMemo(
    () =>
      ops.recent.filter(
        (r) =>
          r.kind === kind &&
          r.ship === String(c?.current_ship ?? '') &&
          r.system === c?.system?.StarSystem,
      ),
    [ops.recent, kind, c?.current_ship, c?.system?.StarSystem],
  );
  const warning = !demo && watching ? operationWarning(ops, telemetry, now) : null;
  const show = (panel: string) => !prefs.hidden.includes(panel);
  const combatRunning = kind === 'combat' && !!session.started && !session.ended && !session.paused;
  const sessionNow =
    watching && !demo
      ? now
      : Math.min(
          now,
          Date.parse(rows[0]?.timestamp ?? session.started ?? new Date(now).toISOString()),
        );
  async function action(name: 'start' | 'stop' | 'reset' | 'settings', value?: CockpitPreferences) {
    if (!c) return;
    try {
      await operationsControl(c.id, demo, kind, name, value ?? null);
      setError('');
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    }
  }
  const report = ops.prospector,
    materials = composition(report),
    cargo = operationCargo(c),
    est = valuation(c, session, now);
  const limpet = cargo
    ?.filter((r) => ['drones', 'limpet', 'limpets'].includes(r.symbol))
    .reduce((sum, r) => sum + r.count, 0);
  const collectors = collectorEstimate(c, now, watching && !demo);
  const controls = (
    <>
      <button disabled={!c || combatRunning} onClick={() => void action('start')}>
        {combatRunning
          ? l10n('operationsCockpit.action.sessionRunning')
          : l10n('operationsCockpit.action.startSession')}
      </button>
      <button disabled={!c} onClick={() => void action('reset')}>
        <RefreshCw size={14} />
        {l10n('operationsCockpit.action.resetSession')}
      </button>
      <button disabled={!c} onClick={() => void action('stop')}>
        {l10n('operationsCockpit.action.stop')}
      </button>
      <button onClick={() => setSettings(!settings)} aria-expanded={settings}>
        <Settings2 size={15} />
        {l10n('operationsCockpit.action.cockpitSettings')}
      </button>
      <small>
        {c?.system?.StarSystem ?? l10n('operationsCockpit.text.systemUnavailable')} ·{' '}
        {telemetry.stamp
          ? l10n('operationsCockpit.text.status', { value: observed(telemetry.stamp) })
          : l10n('operationsCockpit.text.noStatusTimestamp')}
      </small>
    </>
  );
  return (
    <div
      className={`operations-cockpit ${prefs.compact ? 'compact' : ''} ${prefs.animations ? 'animate' : ''}`}
      data-kind={kind}
    >
      <header className="ops-heading">
        <div>
          {kind === 'mining' ? <Pickaxe size={30} /> : <Swords size={30} />}
          <h1>
            {kind === 'mining'
              ? l10n('operationsCockpit.heading.liveMining')
              : l10n('operationsCockpit.heading.combatOperations')}
          </h1>
        </div>
        <span className={`ops-connection ${telemetry.available ? 'ops-live' : 'ops-muted'}`}>
          <Radio size={14} />
          {localizedText(i18n, { key: telemetry.labelKey })}
        </span>
      </header>
      {demo && (
        <p className="ops-simulation">{l10n('operationsCockpit.text.simulatedReplayNot')}</p>
      )}
      {kind === 'combat' && (
        <nav className="ops-tabs" aria-label={l10n('operationsCockpit.accessible.combatViews')}>
          {combatTabs.map((name) => (
            <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
              {l10n(combatTabLabels[name])}
            </button>
          ))}
        </nav>
      )}
      {(kind !== 'combat' || tab !== 'Live Combat' || !c) && (
        <div className="ops-toolbar">{controls}</div>
      )}
      {settings && (
        <Preferences
          mining={kind === 'mining'}
          prefs={prefs}
          save={(p) => void action('settings', p)}
        />
      )}
      {error && <p role="alert">{error}</p>}
      {!c ? (
        <Card title={l10n('operationsCockpit.title.noCommanderSelected')}>
          <p>{l10n('operationsCockpit.text.selectCommanderConnect')}</p>
        </Card>
      ) : kind === 'mining' ? (
        <>
          <div className="ops-mining-top">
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
                <>
                  <div className="ops-metrics">
                    <Metric
                      label={l10n('operationsCockpit.label.contentClassification')}
                      value={l10n(contentLabels[contentClass(report) ?? 'none'])}
                    />
                    <Metric
                      label={l10n('operationsCockpit.label.remainingSnapshot')}
                      value={
                        pct(report.Remaining) === null
                          ? l10n('operationsCockpit.text.notReported')
                          : `${number(report.Remaining)}%`
                      }
                    />
                    <Metric
                      label={l10n('operationsCockpit.label.coreReport')}
                      value={
                        report.MotherlodeMaterial
                          ? miningGameLabel(
                              termLocale,
                              report.MotherlodeMaterial,
                              commodityName(
                                report.MotherlodeMaterial,
                                report.MotherlodeMaterial_Localised,
                              ),
                            )
                          : l10n('operationsCockpit.text.coreNotReported')
                      }
                    />
                  </div>
                  <p className="ops-muted">
                    {l10n('operationsCockpit.text.prospected')}
                    {observed(report.timestamp)}
                    {ageMs(report.timestamp, now) > 120000
                      ? l10n('operationsCockpit.text.olderSnapshot')
                      : ''}
                  </p>
                </>
              ) : (
                <p className="ops-empty">
                  {l10n('operationsCockpit.text.awaitingProspectorReport')}
                </p>
              )}
              <div className="ops-key-values">
                <span>
                  {l10n('operationsCockpit.text.system')}
                  <b>{c.system?.StarSystem ?? l10n('common:status.unknown')}</b>
                </span>
                <span>
                  {l10n('operationsCockpit.text.bodyRing')}
                  <b>{miningLocation(c).body ?? l10n('operationsCockpit.text.notReported')}</b>
                </span>
                <span>
                  {l10n('operationsCockpit.text.reserveLevel')}
                  <b>{reserveLabel(miningLocation(c).reserve)}</b>
                </span>
              </div>
            </Card>
            <div className="ops-mining-readout">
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
              <Card title={l10n('operationsCockpit.title.limpets')} icon={Boxes}>
                <div className="ops-metrics">
                  <Metric
                    label={l10n('operationsCockpit.label.recordedCargo')}
                    value={limpet ?? l10n('common:status.unavailable')}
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
            </div>
            <OwnShip c={c} telemetry={telemetry} ops={ops} />
          </div>
          {warning && (
            <div className={`ops-warning ${warning.critical ? 'critical' : ''}`} role="status">
              <TriangleAlert />
              <strong>{localizedText(i18n, { key: warning.titleKey })}</strong>
              <span>{warningDetail(warning)}</span>
            </div>
          )}
          <div className="ops-bottom">
            {show('activity') && (
              <Card title={l10n('operationsCockpit.title.recentMiningActivity')} icon={Activity}>
                <ActivityList rows={rows} />
              </Card>
            )}
            {show('cargo') && (
              <Card title={l10n('operationsCockpit.title.refinedUnitsCargo')} icon={Boxes}>
                <h3>{l10n('operationsCockpit.heading.sessionRefinedUnits')}</h3>
                {Object.entries(session.refined).length ? (
                  Object.entries(session.refined).map(([symbol, count]) => (
                    <p className="ops-cargo-row" key={symbol}>
                      <span>{commodityLabel(symbol, commodityName(symbol))}</span>
                      <b>
                        {count}{' '}
                        {count === 1
                          ? l10n('operationsCockpit.text.unit')
                          : l10n('operationsCockpit.text.units')}
                      </b>
                    </p>
                  ))
                ) : (
                  <p>{l10n('operationsCockpit.text.noRecordedRefinery')}</p>
                )}
                <h3>{l10n('operationsCockpit.heading.lastReportedCargo')}</h3>
                <div className="ops-scroll ops-cargo-list">
                  {cargo ? (
                    cargo.map((r, i) => (
                      <p className="ops-cargo-row" key={`${r.symbol}:${i}`}>
                        <span>
                          <CommodityIcon name={r.name} />
                          {commodityLabel(r.symbol, r.name)}
                        </span>
                        <b>{r.count} t</b>
                      </p>
                    ))
                  ) : (
                    <p>{l10n('operationsCockpit.text.cargoInventoryUnavailable')}</p>
                  )}
                </div>
                <p className="ops-muted">{l10n('operationsCockpit.text.refineryBinFill')}</p>
                {prefs.estimates && (
                  <p>
                    {l10n('operationsCockpit.text.estimatedCargoValue')}
                    <b>{credits(est.cargo)}</b>
                    {est.cargoPartial ? l10n('operationsCockpit.text.partialEstimate') : ''}
                  </p>
                )}
              </Card>
            )}
            <SessionSummary kind={kind} session={session} c={c} now={sessionNow} prefs={prefs} />
          </div>
          <MiningEstimates
            key={`${c.id}:${demo}:${c.system?.StarSystem}`}
            c={c}
            demo={demo}
            prefs={prefs}
            save={async (p) => {
              if (!(await action('settings', p)))
                throw Error(l10n('operationsCockpit.text.estimatesSaveFailed'));
            }}
          />
          {show('loadout') && <Loadout c={c} mining />}
        </>
      ) : tab === 'Live Combat' ? (
        <>
          <CombatPanelLayout
            toolbar={controls}
            key={`${demo}:${c.id}`}
            scope={`${demo ? 'replay' : 'live'}:${c.id}`}
            panels={[
              {
                id: 'target' as const,
                title: l10n('operationsCockpit.title.currentScannedTarget'),
                content: (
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
                          <div>
                            <p>
                              {l10n('operationsCockpit.text.pilot')}{' '}
                              <b>
                                {target.PilotName_Localised ??
                                  (target.PilotName
                                    ? pilotNameText(target.PilotName)
                                    : l10n('operationsCockpit.text.unscanned'))}
                              </b>
                            </p>
                            <p>
                              {l10n('operationsCockpit.text.combatRank')}
                              <b>
                                {target.PilotRank
                                  ? gameLabel(
                                      termLocale,
                                      'combatRank',
                                      target.PilotRank,
                                      target.PilotRank,
                                    )
                                  : l10n('operationsCockpit.text.unscanned')}
                              </b>
                            </p>
                            <p>
                              {l10n('operationsCockpit.text.legalStatus')}
                              <b>
                                {target.LegalStatus
                                  ? legalStatusText(target.LegalStatus)
                                  : l10n('operationsCockpit.text.unscanned')}
                              </b>
                            </p>
                            <p>
                              {l10n('operationsCockpit.text.faction')}
                              <b>{target.Faction ?? l10n('operationsCockpit.text.unscanned')}</b>
                            </p>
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
                        </div>
                      </>
                    ) : (
                      <p className="ops-empty">{l10n('operationsCockpit.text.noCurrentTarget')}</p>
                    )}
                  </Card>
                ),
              },
              {
                id: 'ship' as const,
                pinned: true,
                title: l10n('ownShip.title.myShipCombat'),
                content: <OwnShip c={c} telemetry={telemetry} ops={ops} combat />,
              },
              {
                id: 'session' as const,
                title: l10n('sessionSummary.title.combatSession'),
                content: (
                  <SessionSummary
                    kind={kind}
                    session={session}
                    c={c}
                    now={sessionNow}
                    prefs={prefs}
                  >
                    <CombatChart rows={rows} now={now} />
                  </SessionSummary>
                ),
              },
              {
                id: 'activity' as const,
                title: l10n('operationsCockpit.title.recentCombatEvents'),
                content: (
                  <Card title={l10n('operationsCockpit.title.recentCombatEvents')}>
                    <ActivityList rows={rows} />
                  </Card>
                ),
              },
              {
                id: 'history' as const,
                title: l10n('operationsCockpit.title.recentScansNot'),
                content: (
                  <Card title={l10n('operationsCockpit.title.recentScansNot')} icon={Ship}>
                    <TargetList targets={ops.targets} />
                  </Card>
                ),
              },
              {
                id: 'loadout' as const,
                title: l10n('loadout.title.weaponUtilityLoadout'),
                content: <Loadout c={c} />,
              },
            ].filter((panel) => show(panel.id))}
            banner={
              warning ? (
                <div className={`ops-warning ${warning.critical ? 'critical' : ''}`} role="status">
                  <TriangleAlert />
                  <strong>{localizedText(i18n, { key: warning.titleKey })}</strong>
                  <span>{warningDetail(warning)}</span>
                </div>
              ) : undefined
            }
          />
        </>
      ) : tab === 'Targets' ? (
        <Card title={l10n('operationsCockpit.title.recentScansNot')} icon={Ship}>
          <TargetList targets={ops.targets} />
        </Card>
      ) : tab === 'Bounties' ? (
        <>
          <SessionSummary kind={kind} session={session} c={c} now={sessionNow} prefs={prefs} />
          <Card title={l10n('operationsCockpit.title.awardsRedemptions')}>
            <ActivityList
              rows={rows.filter((r) =>
                ['Bounty', 'FactionKillBond', 'CapShipBond', 'RedeemVoucher'].includes(r.event),
              )}
            />
          </Card>
        </>
      ) : (
        <>
          <Card title={l10n('operationsCockpit.title.completedCombatSessions')} icon={Clock}>
            <div className="ops-scroll ops-session-history">
              {ops.sessions
                .filter((r) => r.kind === 'combat')
                .map((r, i) => (
                  <div key={`${r.session.started}:${i}`}>
                    <Clock size={17} />
                    <div>
                      <b>
                        {new Date(r.session.started ?? '').toLocaleString(displayLocale())} —{' '}
                        {new Date(r.session.ended ?? '').toLocaleString(displayLocale())}
                      </b>
                      <small>
                        {l10n('operationsCockpit.message.bountiesAwarded', {
                          value: credits(r.session.counts.bounty_credits ?? 0),
                          value2: credits(r.session.counts.bond_credits ?? 0),
                        })}
                      </small>
                      <small>
                        {l10n('operationsCockpit.message.bountiesRedeemed', {
                          value: credits(r.session.counts.bounty_redeemed ?? 0),
                          value2: credits(r.session.counts.bonds_redeemed ?? 0),
                        })}
                      </small>
                    </div>
                  </div>
                ))}
              {!ops.sessions.some((r) => r.kind === 'combat') && (
                <p className="ops-empty">{l10n('operationsCockpit.text.noCompletedCombat')}</p>
              )}
            </div>
          </Card>
          <Card title={l10n('operationsCockpit.title.recordedOperationsHistory')}>
            <ActivityList rows={ops.recent.filter((r) => r.kind === kind)} />
          </Card>
        </>
      )}
      {kind === 'mining' && show('history') && (
        <details className="ops-history">
          <summary>
            {l10n('operationsCockpit.message.sessionHistory', {
              length: ops.sessions.filter((s) => s.kind === kind).length,
            })}
          </summary>
          {ops.sessions
            .filter((s) => s.kind === kind)
            .map((r, i) => (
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
      )}
      <p className="ops-footnote">
        <Info size={14} />
        {l10n('operationsCockpit.text.liveMeansRecent')}
      </p>
    </div>
  );
}
function TargetList({ targets }: { targets: OperationFields[] }) {
  const { t: l10n } = useTranslation('combat');
  const { observed, credits } = useFormat();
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
export function MiningWorkspace({
  c,
  demo,
  enabled,
}: {
  c?: Commander;
  demo: boolean;
  enabled: boolean;
}) {
  const { t: l10n } = useTranslation('combat');
  const scope = `${demo ? 'replay' : 'live'}:${c?.id ?? 'none'}`;
  const [error, setError] = useState<'' | 'load' | 'save'>('');
  const [view, setView] = useState<'Locations' | 'Live Mining'>(() =>
    c?.operations?.prospector ? 'Live Mining' : 'Locations',
  );
  useEffect(() => {
    let dead = false;
    void readPreference(`operations_mining_view:${scope}`)
      .then((value) => {
        const stored = (['Locations', 'Live Mining'] as const).find((v) => v === value);
        if (!dead && stored) setView(stored);
      })
      .catch(() => {
        if (!dead) setError('load');
      });
    return () => {
      dead = true;
    };
  }, [scope]);
  return (
    <>
      <nav
        className="ops-tabs ops-workspace-tabs"
        aria-label={l10n('miningWorkspace.accessible.miningWorkspace')}
      >
        <button
          aria-pressed={view === 'Live Mining'}
          onClick={() => {
            setView('Live Mining');
            void savePreference(`operations_mining_view:${scope}`, 'Live Mining').catch(() =>
              setError('save'),
            );
          }}
        >
          {l10n('miningWorkspace.action.liveMining')}
        </button>
        <button
          aria-pressed={view === 'Locations'}
          onClick={() => {
            setView('Locations');
            void savePreference(`operations_mining_view:${scope}`, 'Locations').catch(() =>
              setError('save'),
            );
          }}
        >
          {l10n('miningWorkspace.action.locationsSearches')}
        </button>
      </nav>
      {error && (
        <p role="alert">
          {error === 'load'
            ? l10n('miningWorkspace.message.viewLoadFailed')
            : l10n('miningWorkspace.message.viewSaveFailed')}
        </p>
      )}
      {view === 'Live Mining' ? (
        <OperationsCockpit c={c} demo={demo} kind="mining" />
      ) : (
        <MiningOperations c={c} demo={demo} enabled={enabled} />
      )}
    </>
  );
}
