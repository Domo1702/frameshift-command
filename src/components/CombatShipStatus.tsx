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
import { combatHardpoints } from '../lib/combat-hardpoints';
import {
  emptyOperations,
  numeric,
  observedTime,
  shipOperational,
  statusTelemetry,
} from '../lib/operations';
import { formatNumber as number } from '../lib/utils';
import type { Commander } from '../lib/types';
import { CombatShipArt } from './CombatShipArt';
import './combat-ship-status.css';

const stamp = (value?: string) => (value ? new Date(value).toLocaleString() : 'Time unavailable');
export function CombatShipStatus({
  c,
  telemetry,
  ops,
}: {
  c?: Commander;
  telemetry: ReturnType<typeof statusTelemetry>;
  ops: ReturnType<typeof emptyOperations>;
}) {
  const info = shipOperational(c),
    rows = combatHardpoints(c);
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
              <span>Hull</span>
              <div className="ops-reading-line">
                <b>{hull ? `${number(hull.value * 100)}%` : 'Unavailable'}</b>
                <small className="ops-recorded-badge" title={stamp(hull?.timestamp)}>
                  Last reported
                </small>
              </div>
              {hull && (
                <progress aria-label="Hull · last reported" max={100} value={hull.value * 100} />
              )}
            </div>
          </div>
          <div className="ops-ship-reading">
            <Shield size={23} aria-hidden />
            <div>
              <span>Shields</span>
              <div className="ops-reading-line">
                <b
                  className={
                    shields === true ? 'ops-green' : shields === false ? 'ops-red' : 'ops-muted'
                  }
                >
                  {liveShields && <i className="ops-live-dot" aria-label="Live shields" />}
                  {typeof shields === 'boolean' ? (shields ? 'UP' : 'DOWN') : 'Unavailable'}
                </b>
                <small>Charge % unavailable</small>
              </div>
              {eventNewer && (
                <small title={stamp(report.timestamp)}>Last reported shield state</small>
              )}
            </div>
          </div>
          <div className="ops-ship-reading">
            <Swords size={23} aria-hidden />
            <div>
              <span>Hardpoints</span>
              <b className={telemetry.hardpoints === null ? 'ops-muted' : 'ops-green'}>
                {telemetry.hardpoints !== null && <i className="ops-live-dot" />}
                {telemetry.hardpoints === null
                  ? 'Unavailable'
                  : telemetry.hardpoints
                    ? 'DEPLOYED'
                    : 'RETRACTED'}
              </b>
            </div>
          </div>
          <div className="ops-ship-reading">
            <Boxes size={23} aria-hidden />
            <div>
              <span>Fire group</span>
              <b className={telemetry.firegroup === null ? 'ops-muted' : 'ops-cyan'}>
                {telemetry.firegroup !== null && <i className="ops-live-dot" />}
                {telemetry.firegroup ?? 'Unavailable'}
              </b>
            </div>
          </div>
        </div>
        <div className="ops-combat-power">
          <h4>Power allocation</h4>
          <div className="ops-pips ops-pips-vertical" aria-label="Power allocation">
            {['SYS', 'ENG', 'WEP'].map((name, i) => (
              <div key={name} aria-label={`${name} ${telemetry.pips?.[i] ?? 'unavailable'} pips`}>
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
              <span>Fuel</span>
              <b>
                {telemetry.fuel === null
                  ? 'Unavailable'
                  : `${number(telemetry.fuel)} / ${info.fuelCapacity === null ? '—' : number(info.fuelCapacity)} t`}
              </b>
            </p>
            <p>
              <Boxes size={18} aria-hidden />
              <span>Cargo</span>
              <b>
                {telemetry.cargo === null
                  ? 'Unavailable'
                  : `${number(telemetry.cargo)} / ${info.capacity === null ? '—' : number(info.capacity)} t`}
              </b>
            </p>
          </div>
        </div>
      </div>
      <div className="ops-ship-state-strip">
        <State icon={Navigation} label="Flight assist" value={telemetry.flightAssist} />
        <State icon={VolumeX} label="Silent running" value={telemetry.silentRunning} alert />
        <State
          icon={Lock}
          label="Mass lock"
          value={telemetry.massLocked}
          yes="LOCKED"
          no="CLEAR"
          alert
        />
        <State icon={Flame} label="Heat warning" value={telemetry.overheating} alert />
      </div>
      {telemetry.lowFuel && <p className="ops-red ops-ship-low-fuel">Low fuel warning</p>}
      <section className="ops-hardpoint-summary" aria-label="Fitted hardpoints and ammunition">
        <header>
          <h3>Fitted hardpoints &amp; ammunition</h3>
          <small className="ops-recorded-badge" title={stamp(observedTime(info.ship))}>
            {info.stale ? 'Last recorded · fit changed' : 'Last recorded'}
          </small>
        </header>
        {rows.length ? (
          <div className="ops-ammo-scroll" tabIndex={0} aria-label="Recorded hardpoint rows">
            <table>
              <thead>
                <tr>
                  <th>Weapon</th>
                  <th>Base damage</th>
                  <th>Clip / reserve</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key}>
                    <td>
                      <Crosshair size={17} aria-hidden />
                      <span>
                        {r.count}× {r.name}
                        {!r.enabled && <small>Disabled in recorded fit</small>}
                      </span>
                    </td>
                    <td>{r.baseDamage}</td>
                    <td className="ops-ammo-value">
                      {r.ammo === 'energy'
                        ? 'No ammunition'
                        : r.ammo === 'fuel'
                          ? 'Fuel-fed'
                          : r.ammo === 'unknown'
                            ? 'Unavailable'
                            : `${r.clip === null ? '—' : number(r.clip)} / ${r.reserve === null ? '—' : number(r.reserve)}${r.count > 1 ? ' each' : ''}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="ops-empty">No recorded hardpoints for this ship.</p>
        )}
        <small className="ops-ammo-note">
          Ammo is last recorded; firing is not tracked. Base damage excludes engineering
          conversions.
        </small>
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
        {value === null ? 'Unavailable' : value ? yes : no}
      </b>
    </div>
  );
}
