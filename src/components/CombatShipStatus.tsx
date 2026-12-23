import { useTranslation } from 'react-i18next';
import { useModuleNames } from '../lib/use-module-names';
import {
  Boxes,
  Crosshair,
  Flame,
  Fuel,
  Lock,
  Navigation,
  Shield,
  Ship,
  Swords,
  VolumeX,
} from 'lucide-react';
import { combatHardpoints, damageTypeKeys } from '../lib/combat-hardpoints';
import {
  emptyOperations,
  numeric,
  observedTime,
  shipOperational,
  statusTelemetry,
} from '../lib/operations';
import { formatNumber as number } from '../lib/utils';
import { useDisplayFormat } from '../localization/use-display-format';
import type { Commander } from '../lib/types';
import { CombatShipArt } from './CombatShipArt';
import { localizedText } from '../lib/localized-text';
import './combat-ship-status.css';

export function CombatShipStatus({
  c,
  telemetry,
  ops,
}: {
  c?: Commander | undefined;
  telemetry: ReturnType<typeof statusTelemetry>;
  ops: ReturnType<typeof emptyOperations>;
}) {
  const { t: l10n, i18n } = useTranslation('combat');
  const format = useDisplayFormat();
  const stamp = (value?: string) =>
    value ? format.timestamp(value) : l10n('format.timeUnavailable');
  const moduleLabels = useModuleNames().label;
  const info = shipOperational(c, moduleLabels),
    rows = combatHardpoints(c, moduleLabels);
  const hull =
    ops.hull &&
    String(ops.hull.ship) === String(c?.current_ship) &&
    numeric(ops.hull.value) &&
    ops.hull.value <= 1
      ? ops.hull
      : null;
  const report =
    ops.shields && String(ops.shields.ship) === String(c?.current_ship) ? ops.shields : null;
  const eventNewer =
    report &&
    (!telemetry.available || Date.parse(report.timestamp) > Date.parse(telemetry.stamp ?? ''));
  const shields = eventNewer ? report.up : telemetry.shields;
  const liveShields = telemetry.available && !eventNewer;
  return (
    <>
      <div className="ops-ship-command-grid">
        <div className="ops-combat-hull">
          <CombatShipArt symbol={info.ship?.Ship ?? ''} />
          <h3>
            <Ship size={21} aria-hidden />
            {info.type}
          </h3>
          {info.name && <small className="ops-combat-ship-name">{info.name}</small>}
        </div>
        <div className="ops-combat-status-values">
          <div className="ops-ship-reading ops-hull-reading">
            <Shield size={23} aria-hidden />
            <div>
              <span>{l10n('combatShipStatus.text.hull')}</span>
              <div className="ops-reading-line">
                <b>
                  {hull
                    ? `${number(hull.value * 100)}%`
                    : l10n('combatShipStatus.text.unavailable')}
                </b>
                <small className="ops-recorded-badge" title={stamp(hull?.timestamp)}>
                  {l10n('combatShipStatus.text.lastReported')}
                </small>
              </div>
              {hull && (
                <progress
                  aria-label={l10n('combatShipStatus.accessible.hullLastReported')}
                  max={100}
                  value={hull.value * 100}
                />
              )}
            </div>
          </div>
          <div className="ops-ship-reading">
            <Shield size={23} aria-hidden />
            <div>
              <span>{l10n('combatShipStatus.text.shields')}</span>
              <div className="ops-reading-line">
                <b
                  className={
                    shields === true ? 'ops-green' : shields === false ? 'ops-red' : 'ops-muted'
                  }
                >
                  {liveShields && (
                    <i
                      className="ops-live-dot"
                      aria-label={l10n('combatShipStatus.accessible.liveShields')}
                    />
                  )}
                  {typeof shields === 'boolean'
                    ? shields
                      ? 'UP'
                      : 'DOWN'
                    : l10n('combatShipStatus.text.unavailable')}
                </b>
                <small>{l10n('combatShipStatus.text.chargeUnavailable')}</small>
              </div>
              {eventNewer && (
                <small title={stamp(report.timestamp)}>
                  {l10n('combatShipStatus.text.lastReportedShield')}
                </small>
              )}
            </div>
          </div>
          <div className="ops-ship-reading">
            <Swords size={23} aria-hidden />
            <div>
              <span>{l10n('combatShipStatus.text.hardpoints')}</span>
              <b className={telemetry.hardpoints === null ? 'ops-muted' : 'ops-green'}>
                {telemetry.hardpoints !== null && <i className="ops-live-dot" />}
                {telemetry.hardpoints === null
                  ? l10n('combatShipStatus.text.unavailable')
                  : telemetry.hardpoints
                    ? l10n('combatShipStatus.text.deployed')
                    : l10n('combatShipStatus.text.retracted')}
              </b>
            </div>
          </div>
          <div className="ops-ship-reading">
            <Boxes size={23} aria-hidden />
            <div>
              <span>{l10n('combatShipStatus.text.fireGroup')}</span>
              <b className={telemetry.firegroup === null ? 'ops-muted' : 'ops-cyan'}>
                {telemetry.firegroup !== null && <i className="ops-live-dot" />}
                {telemetry.firegroup ?? l10n('combatShipStatus.text.unavailable')}
              </b>
            </div>
          </div>
        </div>
        <div className="ops-combat-power">
          <h4>{l10n('combatShipStatus.heading.powerAllocation')}</h4>
          <div
            className="ops-pips ops-pips-vertical"
            aria-label={l10n('combatShipStatus.accessible.powerAllocation')}
          >
            {['SYS', 'ENG', 'WEP'].map((name, i) => (
              <div
                key={name}
                aria-label={l10n('combatShipStatus.accessible.pips', {
                  name,
                  value: telemetry.pips?.[i] ?? 'unavailable',
                })}
              >
                <div className="ops-pip-bars" aria-hidden>
                  {Array.from({ length: 8 }, (_, n) => (
                    <i
                      key={n}
                      className={telemetry.pips && n < telemetry.pips[i] * 2 ? 'lit' : ''}
                    />
                  ))}
                </div>
                <span>{name}</span>
                <b>{telemetry.pips?.[i] ?? '—'}</b>
              </div>
            ))}
          </div>
          <div className="ops-ship-stores">
            <p>
              <Fuel size={18} aria-hidden />
              <span>{l10n('combatShipStatus.text.fuel')}</span>
              <b>
                {telemetry.fuel === null
                  ? l10n('combatShipStatus.text.unavailable')
                  : `${number(telemetry.fuel)} / ${info.fuelCapacity === null ? '—' : number(info.fuelCapacity)} t`}
              </b>
            </p>
            <p>
              <Boxes size={18} aria-hidden />
              <span>{l10n('combatShipStatus.text.cargo')}</span>
              <b>
                {telemetry.cargo === null
                  ? l10n('combatShipStatus.text.unavailable')
                  : `${number(telemetry.cargo)} / ${info.capacity === null ? '—' : number(info.capacity)} t`}
              </b>
            </p>
          </div>
        </div>
      </div>
      <div className="ops-ship-state-strip">
        <State
          icon={Navigation}
          label={l10n('combatShipStatus.label.flightAssist')}
          value={telemetry.flightAssist}
        />
        <State
          icon={VolumeX}
          label={l10n('combatShipStatus.label.silentRunning')}
          value={telemetry.silentRunning}
          alert
        />
        <State
          icon={Lock}
          label={l10n('combatShipStatus.label.massLock')}
          value={telemetry.massLocked}
          yes="LOCKED"
          no="CLEAR"
          alert
        />
        <State
          icon={Flame}
          label={l10n('combatShipStatus.label.heatWarning')}
          value={telemetry.overheating}
          alert
        />
      </div>
      {telemetry.lowFuel && (
        <p className="ops-red ops-ship-low-fuel">{l10n('combatShipStatus.text.lowFuelWarning')}</p>
      )}
      <section
        className="ops-hardpoint-summary"
        aria-label={l10n('combatShipStatus.accessible.fittedHardpointsAmmunition')}
      >
        <header>
          <h3>{l10n('combatShipStatus.heading.fittedHardpointsAmmunition')}</h3>
          <small className="ops-recorded-badge" title={stamp(observedTime(info.ship))}>
            {info.stale
              ? l10n('combatShipStatus.text.lastRecordedFit')
              : l10n('combatShipStatus.text.lastRecorded')}
          </small>
        </header>
        {rows.length ? (
          <div
            className="ops-ammo-scroll"
            tabIndex={0}
            aria-label={l10n('combatShipStatus.accessible.recordedHardpointRows')}
          >
            <table>
              <thead>
                <tr>
                  <th>{l10n('combatShipStatus.text.weapon')}</th>
                  <th>{l10n('combatShipStatus.text.baseDamage')}</th>
                  <th>{l10n('combatShipStatus.text.clipReserve')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key}>
                    <td>
                      <Crosshair size={17} aria-hidden />
                      <span>
                        {r.count}× {r.name}
                        {!r.enabled && (
                          <small>{l10n('combatShipStatus.text.disabledRecordedFit')}</small>
                        )}
                      </span>
                    </td>
                    <td>
                      {r.damage
                        ? r.damage
                            .map((code) => localizedText(i18n, { key: damageTypeKeys[code] }))
                            .join(' / ')
                        : l10n('combatShipStatus.text.unavailable')}
                    </td>
                    <td className="ops-ammo-value">
                      {r.ammo === 'energy'
                        ? l10n('combatShipStatus.text.noAmmunition')
                        : r.ammo === 'fuel'
                          ? l10n('combatShipStatus.text.fuelFed')
                          : r.ammo === 'unknown'
                            ? l10n('combatShipStatus.text.unavailable')
                            : l10n(
                                r.count > 1
                                  ? 'combatShipStatus.message.ammunitionEach'
                                  : 'combatShipStatus.message.ammunition',
                                {
                                  clip: r.clip === null ? '—' : number(r.clip),
                                  reserve: r.reserve === null ? '—' : number(r.reserve),
                                },
                              )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="ops-empty">{l10n('combatShipStatus.text.noRecordedHardpoints')}</p>
        )}
        <small className="ops-ammo-note">{l10n('combatShipStatus.text.ammoLastRecorded')}</small>
      </section>
    </>
  );
}
function State({
  icon: Icon,
  label,
  value,
  yes = 'ON',
  no = 'OFF',
  alert = false,
}: {
  icon: typeof Ship;
  label: string;
  value: boolean | null;
  yes?: string;
  no?: string;
  alert?: boolean;
}) {
  const { t: l10n } = useTranslation('combat');
  return (
    <div>
      <Icon size={18} aria-hidden />
      <span>{label}</span>
      <b
        className={
          value === null
            ? 'ops-muted'
            : value && alert
              ? 'ops-red'
              : value || no === 'CLEAR'
                ? 'ops-green'
                : ''
        }
      >
        {value === null ? l10n('state.text.unavailable') : value ? yes : no}
      </b>
    </div>
  );
}
