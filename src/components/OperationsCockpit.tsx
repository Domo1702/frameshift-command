import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Activity,
  Boxes,
  Clock,
  Crosshair,
  Flame,
  Fuel,
  Gauge,
  Gem,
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
import { command } from '../lib/bridge';
import { useApp } from '../lib/store';
import type { Commander, JournalRecord } from '../lib/types';
import {
  activeTarget,
  ageMs,
  commodityName,
  composition,
  contentClass,
  miningLocation,
  emptyOperations,
  numeric,
  observedTime,
  operationCargo,
  operationWarning,
  shipOperational,
  statusTelemetry,
  valuation,
  collectorEstimate,
  type CockpitPreferences,
  type OperationKind,
  type OperationRecord,
  type OperationSession,
} from '../lib/operations';
import { shipName } from '../lib/catalog';
import { formatNumber as number } from '../lib/utils';
import { ShipArtwork } from './studio/ShipArtwork';
import { CombatShipArt } from './CombatShipArt';
import { CombatPanelLayout, CombatPanelTools } from './CombatPanelLayout';
import { CommodityIcon } from './MarketResults';
import { MiningOperations } from './MiningOperations';
import { MiningEstimates } from './MiningEstimates';
import './operations-cockpit.css';

const observed = (stamp?: string) =>
  stamp ? new Date(stamp).toLocaleTimeString() : 'Time unavailable';
const credits = (n: unknown) => (numeric(n) ? `${number(Math.round(n))} Cr` : 'Value unavailable');
const pct = (n: unknown) => (numeric(n) && n <= 100 ? n : null);
const words = (s: unknown) =>
  typeof s === 'string' ? s.replace(/^\$/, '').replaceAll('_', ' ').replace(/;$/, '') : 'Unknown';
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
  return (
    <div className={`ops-meter ${tone}`}>
      <div>
        <span>{label}</span>
        <strong>{value === null ? 'Unavailable' : `${number(value)}${unit}`}</strong>
      </div>
      {value !== null && max > 0 && (
        <progress aria-label={label} value={Math.min(value, max)} max={max} />
      )}
    </div>
  );
}
function Duration({ session, now }: { session: OperationSession; now: number }) {
  if (!session.started) return <>Inactive</>;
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
  const info = shipOperational(c),
    cargo = operationCargo(c);
  const used = telemetry.cargo ?? (cargo ? cargo.reduce((n, r) => n + r.count, 0) : null);
  const lastHull = ops.hull && String(ops.hull.ship) === String(c?.current_ship) ? ops.hull : null;
  const lastShields =
    ops.shields && String(ops.shields.ship) === String(c?.current_ship) ? ops.shields : null;
  const eventNewer =
    lastShields &&
    (!telemetry.available || Date.parse(lastShields.timestamp) >= Date.parse(telemetry.stamp));
  const shields = eventNewer ? lastShields.up : telemetry.shields;
  if (combat)
    return (
      <Card title="My Ship — Combat Status" icon={Ship} className="ops-own ops-own-combat">
        <div className="ops-combat-status-grid">
          <div className="ops-combat-hull">
            <CombatShipArt symbol={info.ship?.Ship ?? ''} />
            <h3>
              <Ship size={20} aria-hidden />
              {info.type}
            </h3>
            {info.name && <small className="ops-combat-ship-name">{info.name}</small>}
            <div className="ops-combat-status-values">
              <p>
                <Shield size={20} aria-hidden />
                <span>Shields</span>
                <b
                  className={
                    typeof shields !== 'boolean' ? 'ops-muted' : shields ? 'ops-green' : 'ops-red'
                  }
                >
                  {typeof shields === 'boolean' ? (shields ? 'UP' : 'DOWN') : 'Unavailable'}
                </b>
              </p>
              <p>
                <Shield size={20} aria-hidden />
                <span>Hull · last reported</span>
                <b className={lastHull ? 'ops-green' : 'ops-muted'}>
                  {lastHull && numeric(lastHull.value)
                    ? `${number(lastHull.value * 100)}%`
                    : 'Unavailable'}
                </b>
              </p>
              <p>
                <Swords size={20} aria-hidden />
                <span>Hardpoints</span>
                <b className={telemetry.hardpoints == null ? 'ops-muted' : 'ops-green'}>
                  {telemetry.hardpoints == null
                    ? 'Unavailable'
                    : telemetry.hardpoints
                      ? 'DEPLOYED'
                      : 'RETRACTED'}
                </b>
              </p>
              <p>
                <Boxes size={20} aria-hidden />
                <span>Firegroup</span>
                <b className={telemetry.firegroup == null ? 'ops-muted' : 'ops-green'}>
                  {telemetry.firegroup ?? 'Unavailable'}
                </b>
              </p>
            </div>
            {(eventNewer || lastHull) && (
              <small className="ops-combat-observed">
                Last report · {observed(eventNewer ? lastShields.timestamp : lastHull?.timestamp)}
              </small>
            )}
          </div>
          <div className="ops-combat-power">
            <h4>Power Distribution</h4>
            <div className="ops-pips ops-pips-vertical" aria-label="Power distribution">
              {['SYS', 'ENG', 'WEP'].map((name, i) => (
                <div key={name}>
                  <div className="ops-pip-bars">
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
            <div className="ops-combat-heat">
              <h4>Heat Status</h4>
              <p
                className={
                  telemetry.overheating == null
                    ? 'ops-muted'
                    : telemetry.overheating
                      ? 'ops-red'
                      : 'ops-green'
                }
              >
                <Flame size={23} aria-hidden />
                <span>
                  {telemetry.overheating == null
                    ? 'Heat warning state unavailable'
                    : telemetry.overheating
                      ? 'Overheating detected'
                      : 'No active overheat warning'}
                </span>
              </p>
            </div>
            {telemetry.lowFuel && <p className="ops-red">Low fuel warning</p>}
          </div>
        </div>
      </Card>
    );
  return (
    <Card title="Ship Status" icon={Ship} className="ops-own">
      <div className="ops-own-heading">
        <div>
          <h3>{info.type}</h3>
          <span>{info.name}</span>
        </div>
      </div>
      <>
        <Meter
          label={`Cargo hold${telemetry.cargo === null ? ' · last reported' : ''}`}
          value={used}
          max={info.capacity ?? 0}
          unit=" t"
          tone="green"
        />
        <small>
          Recorded capacity {info.capacity === null ? 'Unknown' : `${number(info.capacity)} t`}
        </small>
        <Meter label="Main fuel" value={telemetry.fuel} max={info.fuelCapacity ?? 0} unit=" t" />
        <small>
          Known tank {info.fuelCapacity === null ? 'Unknown' : `${number(info.fuelCapacity)} t`}
        </small>
      </>
      <div className="ops-pips" aria-label="Power distribution">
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
          Firegroup <b>{telemetry.firegroup ?? 'Unavailable'}</b>
        </span>
        <span>
          Hardpoints{' '}
          <b>
            {telemetry.hardpoints === null
              ? 'Unavailable'
              : telemetry.hardpoints
                ? 'DEPLOYED'
                : 'RETRACTED'}
          </b>
        </span>
      </div>
      <p className={telemetry.overheating ? 'ops-red' : 'ops-muted'}>
        <Flame size={15} />
        {telemetry.overheating === null
          ? 'Heat warning state unavailable'
          : telemetry.overheating
            ? 'Overheating detected'
            : 'No active overheat warning'}
      </p>
      {telemetry.lowFuel && <p className="ops-red">Low fuel warning</p>}
    </Card>
  );
}
function Loadout({ c, mining = false }: { c?: Commander; mining?: boolean }) {
  const info = shipOperational(c),
    rows = info.modules.filter((m) => (mining ? m.mining : m.combat));
  return (
    <Card
      title={mining ? 'Mining Loadout · Configured' : 'Weapon & Utility Loadout'}
      icon={Wrench}
      className={`ops-loadout ${mining ? '' : 'ops-loadout-combat'}`}
      detail={!mining ? <small>Configured loadout</small> : undefined}
    >
      <div className={mining ? undefined : 'ops-loadout-layout'}>
        {!mining && (
          <figure className="ops-loadout-hull">
            <CombatShipArt symbol={info.ship?.Ship ?? ''} schematic />
            <figcaption>Illustrative hull schematic</figcaption>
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
                  {m.slot}
                  {m.engineering && ` · ${words(m.engineering)}`}
                </small>
              </div>
              <span>{m.enabled ? 'Enabled' : 'Disabled'}</span>
            </div>
          ))}
          {!rows.length && (
            <p>No recorded {mining ? 'mining tools or controllers' : 'weapons or utilities'}.</p>
          )}
        </div>
      </div>
      <small className="ops-muted">
        {info.stale ? 'Loadout changed · cached configuration' : 'Last recorded configuration'} ·
        not firing/ammunition telemetry
      </small>
    </Card>
  );
}
const eventName: Record<string, string> = {
  ProspectedAsteroid: 'Prospected asteroid',
  MiningRefined: 'Refined unit',
  CollectCargo: 'Cargo pickup',
  AsteroidCracked: 'Asteroid cracked',
  ShipTargeted: 'Target scan',
  UnderAttack: 'Under attack',
  ShieldState: 'Shield state',
  HullDamage: 'Hull damage',
  Bounty: 'Bounty awarded',
  FactionKillBond: 'Combat bond awarded',
  CapShipBond: 'Capital ship bond',
  RedeemVoucher: 'Voucher redeemed',
  PVPKill: 'PvP kill recorded',
  Died: 'Own ship loss',
  HeatWarning: 'Heat warning',
  HeatDamage: 'Heat damage',
  Interdicted: 'Interdiction',
  Interdiction: 'Interdiction',
};
function ActivityList({ rows }: { rows: OperationRecord[] }) {
  return (
    <div className="ops-event-list ops-scroll">
      {rows.length ? (
        rows.map((r) => (
          <div key={r.id}>
            <Activity size={14} />
            <div>
              <b>{eventName[r.event] ?? r.event}</b>
              <small>
                {r.data.Type
                  ? commodityName(r.data.Type, r.data.Type_Localised)
                  : r.data.Ship
                    ? shipName(r.data.Ship)
                    : r.event === 'ShipTargeted' && r.data.TargetLocked === false
                      ? 'Target lock lost'
                      : r.system}
              </small>
            </div>
            <strong>
              {r.event === 'MiningRefined'
                ? '1 unit'
                : numeric(r.data.Count)
                  ? r.data.Count
                  : numeric(r.data.TotalReward)
                    ? credits(r.data.TotalReward)
                    : numeric(r.data.Reward)
                      ? credits(r.data.Reward)
                      : numeric(r.data.Amount)
                        ? credits(r.data.Amount)
                        : r.event === 'CollectCargo'
                          ? 'Quantity unreported'
                          : '—'}
            </strong>
            <time>{observed(r.timestamp)}</time>
          </div>
        ))
      ) : (
        <p>No recorded activity in this context.</p>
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
  return (
    <fieldset className="ops-preferences">
      <legend>Cockpit preferences</legend>
      {(
        [
          ['auto_start', 'Auto-start sessions'],
          ['notifications', 'Live notifications'],
          ['speech', 'Eligible voice announcements'],
          ['compact', 'Compact density'],
          ['animations', 'Subtle animations'],
          ['estimates', 'Show value estimates'],
        ] as const
      ).map(([key, label]) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={prefs[key]}
            onChange={(e) => save({ ...prefs, [key]: e.target.checked })}
          />
          {label}
        </label>
      ))}
      <label>
        Recent history{' '}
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
            Total collector capacity override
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
            Collector lifetime override (seconds)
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
      {['loadout', 'activity', 'cargo', 'history'].map((key) => (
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
          Show {key}
        </label>
      ))}
      <p>
        Speech also requires Voice Announcements to be enabled and the matching Mining/Other event
        options. Existing voice/output assignments are retained.
      </p>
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
  const counts = session.counts,
    estimate = valuation(c, session, now);
  return (
    <Card
      title={kind === 'mining' ? 'Mining Session' : 'Combat Session'}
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
            <Metric label="Prospected reports" value={counts.prospected ?? 0} />
            <Metric label="Reported motherlodes" value={counts.motherlodes ?? 0} />
            <Metric label="Asteroids cracked" value={counts.cracked ?? 0} />
            <Metric label="Refined units" value={counts.refined ?? 0} />
            <Metric
              label="Cargo pickups"
              value={counts.pickups ?? 0}
              detail={counts.unknown_pickup_quantity ? 'Some quantities unreported' : undefined}
            />
            <Metric
              label="Estimated refined value"
              value={prefs.estimates ? credits(estimate.refined) : 'Estimates off'}
              detail={estimate.refinedPartial ? 'Partial · some prices missing' : undefined}
            />
            <Metric
              label="Estimated refined value / h"
              value={
                prefs.estimates
                  ? estimate.perHour == null && estimate.refined != null
                    ? 'First minute…'
                    : credits(estimate.perHour)
                  : 'Estimates off'
              }
            />
          </>
        ) : (
          <>
            <Metric label="Bounties awarded" value={credits(counts.bounty_credits ?? 0)} />
            <Metric label="Bonds awarded" value={credits(counts.bond_credits ?? 0)} />
            <Metric label="Bounties redeemed" value={credits(counts.bounty_redeemed ?? 0)} />
            <Metric label="Bonds redeemed" value={credits(counts.bonds_redeemed ?? 0)} />
            <Metric label="Confirmed PvP kills" value={counts.pvp_kills ?? 0} />
            <Metric label="Own losses" value={counts.own_losses ?? 0} />
          </>
        )}
      </div>
      {!session.started && (
        <p className="ops-muted">
          Session inactive. Start manually or enable auto-start for the next activity.
        </p>
      )}
      {children}
      {kind === 'combat' && (
        <small className="ops-muted">
          Award events are not a total kill counter. Unredeemed wallet totals are not inferred.
        </small>
      )}
      {prefs.estimates && kind === 'mining' && (
        <small className="ops-muted">
          {estimate.source
            ? `${estimate.source} · estimate, not earned credits${estimate.partial ? ` · Missing: ${estimate.missing.join(', ')}` : ''}`
            : 'No matching recorded market prices. Value unavailable.'}
        </small>
      )}
    </Card>
  );
}
function CombatChart({ rows, now }: { rows: OperationRecord[]; now: number }) {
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
        aria-label="Retained combat activity in the last twenty minutes"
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
          −20 min
        </text>
        <text x="365" y="94">
          Now
        </text>
      </svg>
      <small>Bounty awards · Bond awards · PvP events (retained records)</small>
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
  const watching = useApp(
      (s) => s.snapshot?.connection.status === 'Watching' && s.snapshot.state.active === c?.id,
    ),
    [now, setNow] = useState(Date.now),
    [tab, setTab] = useState('Live Combat'),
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
    info = shipOperational(c),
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
      await command('operations_control', {
        commanderId: c.id,
        demo,
        kind,
        action: name,
        settings: value ?? null,
      });
      setError('');
      return true;
    } catch (e) {
      setError(String(e));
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
  return (
    <div
      className={`operations-cockpit ${prefs.compact ? 'compact' : ''} ${prefs.animations ? 'animate' : ''}`}
      data-kind={kind}
    >
      <header className="ops-heading">
        <div>
          {kind === 'mining' ? <Pickaxe size={30} /> : <Swords size={30} />}
          <h1>{kind === 'mining' ? 'Live Mining' : 'Combat Operations'}</h1>
        </div>
        <span className={`ops-connection ${telemetry.available ? 'ops-live' : 'ops-muted'}`}>
          <Radio size={14} />
          {telemetry.label}
        </span>
      </header>
      {demo && <p className="ops-simulation">SIMULATED REPLAY · not live game telemetry</p>}
      {kind === 'combat' && (
        <nav className="ops-tabs" aria-label="Combat views">
          {['Live Combat', 'Targets', 'Bounties', 'History'].map((name) => (
            <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
              {name}
            </button>
          ))}
        </nav>
      )}
      <div className="ops-toolbar">
        <button disabled={!c || combatRunning} onClick={() => void action('start')}>
          {combatRunning ? 'Session running' : 'Start session'}
        </button>
        <button disabled={!c} onClick={() => void action('reset')}>
          <RefreshCw size={14} />
          Reset session
        </button>
        <button disabled={!c} onClick={() => void action('stop')}>
          Stop
        </button>
        <button onClick={() => setSettings(!settings)} aria-expanded={settings}>
          <Settings2 size={15} />
          Cockpit settings
        </button>
        <small>
          {c?.system?.StarSystem ?? 'System unavailable'} ·{' '}
          {telemetry.stamp ? `Status ${observed(telemetry.stamp)}` : 'No status timestamp'}
        </small>
      </div>
      {settings && (
        <Preferences
          mining={kind === 'mining'}
          prefs={prefs}
          save={(p) => void action('settings', p)}
        />
      )}
      {error && <p role="alert">{error}</p>}
      {!c ? (
        <Card title="No Commander selected">
          <p>Select a Commander or connect the journal folder.</p>
        </Card>
      ) : kind === 'mining' ? (
        <>
          <div className="ops-mining-top">
            <Card
              title="Current Prospected Asteroid"
              icon={Crosshair}
              className="ops-asteroid"
              detail={<small>LAST REPORTED</small>}
            >
              <div className="ops-asteroid-art">
                <div className="ops-scan-reticle" aria-hidden="true" />
                <small>Illustrative artwork · not a scanned model</small>
              </div>
              {report ? (
                <>
                  <div className="ops-metrics">
                    <Metric label="Content classification" value={contentClass(report)} />
                    <Metric
                      label="Remaining · snapshot"
                      value={
                        pct(report.Remaining) === null
                          ? 'Not reported'
                          : `${number(report.Remaining)}%`
                      }
                    />
                    <Metric
                      label="Core report"
                      value={
                        report.MotherlodeMaterial
                          ? commodityName(
                              report.MotherlodeMaterial,
                              report.MotherlodeMaterial_Localised,
                            )
                          : 'Core not reported'
                      }
                    />
                  </div>
                  <p className="ops-muted">
                    Prospected {observed(report.timestamp)}
                    {ageMs(report.timestamp, now) > 120000 ? ' · older snapshot' : ''}
                  </p>
                </>
              ) : (
                <p className="ops-empty">Awaiting a prospector report in this system and ship.</p>
              )}
              <div className="ops-key-values">
                <span>
                  System <b>{c.system?.StarSystem ?? 'Unknown'}</b>
                </span>
                <span>
                  Body / ring <b>{miningLocation(c).body}</b>
                </span>
                <span>
                  Reserve level <b>{miningLocation(c).reserve}</b>
                </span>
              </div>
            </Card>
            <div className="ops-mining-readout">
              <Card title="Prospector Readout" icon={Pickaxe}>
                <div className="ops-scroll">
                  {materials.length ? (
                    materials.map((r, i) => (
                      <div className="ops-composition" key={`${r.symbol}:${i}`}>
                        <CommodityIcon name={r.name} />
                        <Meter label={r.name} value={r.percent} tone={i % 2 ? 'amber' : 'cyan'} />
                      </div>
                    ))
                  ) : (
                    <p>No reported composition.</p>
                  )}
                </div>
                <p className="ops-muted">
                  Material proportions as reported; no synthetic remainder.
                </p>
              </Card>
              <Card title="Limpets" icon={Boxes}>
                <div className="ops-metrics">
                  <Metric label="Recorded cargo" value={limpet ?? 'Unavailable'} />
                  <Metric
                    label="Estimated active collectors"
                    value={
                      collectors.count == null
                        ? 'Unknown'
                        : `~${collectors.count} / ${collectors.capacity}`
                    }
                    detail={
                      collectors.nextExpiry != null
                        ? `Next expiry ~${Math.floor(collectors.nextExpiry / 60)}:${String(collectors.nextExpiry % 60).padStart(2, '0')}`
                        : collectors.capacity != null
                          ? `Configured capacity: ${collectors.capacity}`
                          : undefined
                    }
                  />
                </div>
                <small title="Based on observed launches and the shortest known lifetime. Early destruction and targeted one-shot collection are not reported.">
                  Timed estimate; early losses unreported. Multi-controller capacity is shared.
                </small>
              </Card>
            </div>
            <OwnShip c={c} telemetry={telemetry} ops={ops} />
          </div>
          {warning && (
            <div className={`ops-warning ${warning.critical ? 'critical' : ''}`} role="status">
              <TriangleAlert />
              <strong>{warning.title}</strong>
              <span>{warning.detail}</span>
            </div>
          )}
          <div className="ops-bottom">
            {show('activity') && (
              <Card title="Recent Mining Activity" icon={Activity}>
                <ActivityList rows={rows} />
              </Card>
            )}
            {show('cargo') && (
              <Card title="Refined Units & Cargo" icon={Boxes}>
                <h3>Session refined units</h3>
                {Object.entries(session.refined).length ? (
                  Object.entries(session.refined).map(([symbol, count]) => (
                    <p className="ops-cargo-row" key={symbol}>
                      <span>{commodityName(symbol)}</span>
                      <b>
                        {count} {count === 1 ? 'unit' : 'units'}
                      </b>
                    </p>
                  ))
                ) : (
                  <p>No recorded refinery completions.</p>
                )}
                <h3>Last reported cargo</h3>
                <div className="ops-scroll ops-cargo-list">
                  {cargo ? (
                    cargo.map((r, i) => (
                      <p className="ops-cargo-row" key={`${r.symbol}:${i}`}>
                        <span>
                          <CommodityIcon name={r.name} />
                          {r.name}
                        </span>
                        <b>{r.count} t</b>
                      </p>
                    ))
                  ) : (
                    <p>Cargo inventory unavailable for this ship.</p>
                  )}
                </div>
                <p className="ops-muted">Refinery bin fill / fragment count: unavailable</p>
                {prefs.estimates && (
                  <p>
                    Estimated cargo value <b>{credits(est.cargo)}</b>
                    {est.cargoPartial ? ' · partial estimate' : ''}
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
                throw Error('Could not save mining price estimates.');
            }}
          />
          {show('loadout') && <Loadout c={c} mining />}
        </>
      ) : tab === 'Live Combat' ? (
        <>
          <CombatPanelLayout
            key={`${demo}:${c.id}`}
            scope={`${demo ? 'replay' : 'live'}:${c.id}`}
            panels={[
              {
                id: 'target' as const,
                title: 'Current Scanned Target',
                content: (
                  <Card
                    title="Current Scanned Target"
                    icon={Crosshair}
                    className="ops-target"
                    detail={<small>LAST REPORTED</small>}
                  >
                    {target ? (
                      <>
                        <div className="ops-target-art">
                          <ShipArtwork symbol={String(target.Ship ?? '')} />
                          <small>Illustrative hull artwork · not a live camera</small>
                        </div>
                        <h3>{shipName(target.Ship)}</h3>
                        <div className="ops-target-grid">
                          <div>
                            <p>
                              Pilot{' '}
                              <b>{target.PilotName_Localised ?? target.PilotName ?? 'Unscanned'}</b>
                            </p>
                            <p>
                              Combat rank <b>{target.PilotRank ?? 'Unscanned'}</b>
                            </p>
                            <p>
                              Legal status <b>{target.LegalStatus ?? 'Unscanned'}</b>
                            </p>
                            <p>
                              Faction <b>{target.Faction ?? 'Unscanned'}</b>
                            </p>
                            <p>
                              Bounty{' '}
                              <b>
                                {numeric(target.Bounty)
                                  ? credits(target.Bounty)
                                  : 'Unscanned / unavailable'}
                              </b>
                            </p>
                            <small>
                              Scan stage {target.ScanStage ?? 0}/3 · {observed(target.timestamp)}
                              {target.stale ? ' · stale snapshot' : ''}
                            </small>
                          </div>
                          <div>
                            <Meter
                              label="Target shields · last reported"
                              value={pct(target.ShieldHealth)}
                            />
                            <Meter
                              label="Target hull · last reported"
                              value={pct(target.HullHealth)}
                              tone="amber"
                            />
                            {target.SubSystem && (
                              <p>
                                {target.SubSystem_Localised ?? target.SubSystem} ·{' '}
                                {pct(target.SubSystemHealth) ?? 'Unknown'}%
                              </p>
                            )}
                          </div>
                        </div>
                      </>
                    ) : (
                      <p className="ops-empty">
                        No current target lock. Select and scan a ship in Elite.
                      </p>
                    )}
                  </Card>
                ),
              },
              {
                id: 'ship' as const,
                title: 'My Ship — Combat Status',
                content: <OwnShip c={c} telemetry={telemetry} ops={ops} combat />,
              },
              {
                id: 'session' as const,
                title: 'Combat Session',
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
                title: 'Recent Combat Events',
                content: (
                  <Card title="Recent Combat Events">
                    <ActivityList rows={rows} />
                  </Card>
                ),
              },
              {
                id: 'history' as const,
                title: 'Recent Scans · Not Live Contacts',
                content: (
                  <Card title="Recent Scans · Not Live Contacts" icon={Ship}>
                    <TargetList targets={ops.targets} />
                  </Card>
                ),
              },
              {
                id: 'loadout' as const,
                title: 'Weapon & Utility Loadout',
                content: <Loadout c={c} />,
              },
            ].filter((panel) => show(panel.id))}
            banner={
              warning ? (
                <div className={`ops-warning ${warning.critical ? 'critical' : ''}`} role="status">
                  <TriangleAlert />
                  <strong>{warning.title}</strong>
                  <span>{warning.detail}</span>
                </div>
              ) : undefined
            }
          />
        </>
      ) : tab === 'Targets' ? (
        <Card title="Recent Scans · Not Live Contacts" icon={Ship}>
          <TargetList targets={ops.targets} />
        </Card>
      ) : tab === 'Bounties' ? (
        <>
          <SessionSummary kind={kind} session={session} c={c} now={sessionNow} prefs={prefs} />
          <Card title="Awards & Redemptions">
            <ActivityList
              rows={rows.filter((r) =>
                ['Bounty', 'FactionKillBond', 'CapShipBond', 'RedeemVoucher'].includes(r.event),
              )}
            />
          </Card>
        </>
      ) : (
        <>
          <Card title="Completed Combat Sessions" icon={Clock}>
            <div className="ops-scroll ops-session-history">
              {ops.sessions
                .filter((r) => r.kind === 'combat')
                .map((r, i) => (
                  <div key={`${r.session.started}:${i}`}>
                    <Clock size={17} />
                    <div>
                      <b>
                        {new Date(r.session.started).toLocaleString()} —{' '}
                        {new Date(r.session.ended).toLocaleString()}
                      </b>
                      <small>
                        Bounties awarded {credits(r.session.counts.bounty_credits ?? 0)} · Bonds
                        awarded {credits(r.session.counts.bond_credits ?? 0)}
                      </small>
                      <small>
                        Bounties redeemed {credits(r.session.counts.bounty_redeemed ?? 0)} · Bonds
                        redeemed {credits(r.session.counts.bonds_redeemed ?? 0)}
                      </small>
                    </div>
                  </div>
                ))}
              {!ops.sessions.some((r) => r.kind === 'combat') && (
                <p className="ops-empty">No completed combat sessions recorded.</p>
              )}
            </div>
          </Card>
          <Card title="Recorded Operations History">
            <ActivityList rows={ops.recent.filter((r) => r.kind === kind)} />
          </Card>
        </>
      )}
      {kind === 'mining' && show('history') && (
        <details className="ops-history">
          <summary>Session history ({ops.sessions.filter((s) => s.kind === kind).length})</summary>
          {ops.sessions
            .filter((s) => s.kind === kind)
            .map((r, i) => (
              <p key={i}>
                {r.system} · {observed(r.session.started)} — {observed(r.session.ended)} ·{' '}
                {r.session.counts.refined ?? 0} refined units
              </p>
            ))}
        </details>
      )}
      <p className="ops-footnote">
        <Info size={14} />
        LIVE means a recent matching status report. Asteroid, target, hull, loadout and inventory
        values are last reported. Collector counts are timed estimates. No live heat %, refinery
        bins or complete nearby contacts are supplied.
      </p>
    </div>
  );
}
function TargetList({ targets }: { targets: JournalRecord[] }) {
  return (
    <div className="ops-target-list ops-scroll">
      {targets.length ? (
        targets.map((r, i) => (
          <div key={`${r.timestamp}:${i}`}>
            <CombatShipArt symbol={String(r.Ship ?? '')} />
            <div>
              <b>{shipName(r.Ship)}</b>
              <small>
                {r.PilotName_Localised ?? r.PilotName ?? 'Pilot unscanned'} · stage{' '}
                {r.ScanStage ?? 0}/3
              </small>
            </div>
            <span className={r.LegalStatus === 'Wanted' ? 'ops-red' : ''}>
              {r.LegalStatus ?? 'Unscanned'}
            </span>
            <span>{numeric(r.Bounty) ? credits(r.Bounty) : '—'}</span>
            <time>{observed(r.timestamp)}</time>
          </div>
        ))
      ) : (
        <p>No target scan reports recorded.</p>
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
  const scope = `${demo ? 'replay' : 'live'}:${c?.id ?? 'none'}`;
  const [error, setError] = useState('');
  const [view, setView] = useState<'Locations' | 'Live Mining'>(() =>
    c?.operations?.prospector ? 'Live Mining' : 'Locations',
  );
  useEffect(() => {
    let dead = false;
    void command<string | null>('get_preference', { key: `operations_mining_view:${scope}` })
      .then((value) => {
        if (!dead && ['Locations', 'Live Mining'].includes(value ?? ''))
          setView(value as 'Locations' | 'Live Mining');
      })
      .catch(() => {
        if (!dead) setError('Mining view preference could not be loaded.');
      });
    return () => {
      dead = true;
    };
  }, [scope]);
  return (
    <>
      <nav className="ops-tabs ops-workspace-tabs" aria-label="Mining workspace">
        <button
          aria-pressed={view === 'Live Mining'}
          onClick={() => {
            setView('Live Mining');
            void command('set_preference', {
              key: `operations_mining_view:${scope}`,
              value: 'Live Mining',
            }).catch(() => setError('Mining view preference could not be saved.'));
          }}
        >
          Live Mining
        </button>
        <button
          aria-pressed={view === 'Locations'}
          onClick={() => {
            setView('Locations');
            void command('set_preference', {
              key: `operations_mining_view:${scope}`,
              value: 'Locations',
            }).catch(() => setError('Mining view preference could not be saved.'));
          }}
        >
          Locations & Searches
        </button>
      </nav>
      {error && <p role="alert">{error}</p>}
      {view === 'Live Mining' ? (
        <OperationsCockpit c={c} demo={demo} kind="mining" />
      ) : (
        <MiningOperations c={c} demo={demo} enabled={enabled} />
      )}
    </>
  );
}
