import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  Boxes,
  CircleDot,
  Crosshair,
  Globe2,
  Orbit,
  Radar,
  Shield,
  Ship,
  Wrench,
} from 'lucide-react';
import type { Commander, JournalRecord, Page, ProviderResult } from '../lib/types';
import { catalog, componentType, engineeringName, journalSymbol, shipName } from '../lib/catalog';
import { slotsFor } from '../lib/builder';
import { command } from '../lib/bridge';
import { errorText, formatNumber, formatTime, humanize } from '../lib/utils';
import { useApp } from '../lib/store';
import type { HgeCandidateScan } from '../lib/hge-candidates';
import { PredictedHgeCandidates } from './PredictedHgeCandidates';
import { Empty } from './records';
import { coordinates } from '../lib/routes';
import { ShipVisual } from './ShipVisual';
import { Button } from './ui/button';

function MiniPanel({
  title,
  page,
  children,
  note,
  className = '',
}: {
  title: string;
  page?: Page;
  children: ReactNode;
  note?: string;
  className?: string;
}) {
  const navigate = useApp((s) => s.setPage);
  return (
    <section className={`intelligence-panel ${className}`}>
      <div className="intelligence-heading">
        <h3>{title}</h3>
        {page && (
          <button
            aria-label={`Open ${title}`}
            title={note || `Open ${title}`}
            onClick={() => navigate(page)}
          >
            <ArrowRight size={13} />
          </button>
        )}
      </div>
      <div className="intelligence-body">{children}</div>
    </section>
  );
}
function IntelRow({
  icon: Icon,
  label,
  value,
  page,
  tone = 'cyan',
  detail,
}: {
  icon: typeof Radar;
  label: string;
  value: ReactNode;
  page: Page;
  tone?: string;
  detail?: string;
}) {
  const navigate = useApp((s) => s.setPage);
  return (
    <button className="intel-row" onClick={() => navigate(page)} title={detail}>
      <Icon size={14} className={tone} />
      <span>{label}</span>
      <strong>{value}</strong>
      <ArrowRight size={12} />
    </button>
  );
}
export function CommandSystem({
  c,
  demo,
  spanshEnabled = false,
  hgeCandidates,
}: {
  c?: Commander;
  demo: boolean;
  spanshEnabled?: boolean;
  hgeCandidates?: HgeCandidateScan;
}) {
  const system = c?.system;
  const position = coordinates(system?.StarPos);
  const hotspots = Object.values(c?.hotspots ?? {}).filter((h) => h.system === system?.StarSystem);
  const missions = Object.values(c?.missions ?? {}).filter((m) => m.status === 'Active');
  const controlling = (system?.Factions ?? []).find(
    (f: JournalRecord) => f.Name === system?.SystemFaction?.Name,
  );
  const state =
    system?.SystemFaction?.FactionState ?? controlling?.FactionState ?? system?.SystemState;
  const missionGroups = new Map<string, number>();
  for (const mission of missions) {
    const type = /delivery/i.test(mission.Name ?? '')
      ? 'Delivery'
      : /mining/i.test(mission.Name ?? '')
        ? 'Mining'
        : /courier|data/i.test(mission.Name ?? '')
          ? 'Data Delivery'
          : /massacre|assassination/i.test(mission.Name ?? '')
            ? 'Combat'
            : humanize(mission.Name?.replace('Mission_', ''));
    missionGroups.set(type, (missionGroups.get(type) ?? 0) + 1);
  }
  return (
    <>
      {system?.StarSystem ? (
        <div className="command-system-banner">
          <div className="command-system-summary">
            <div className="command-system-identity">
              <div className="orbit-graphic">
                <Orbit size={35} strokeWidth={1} />
              </div>
              <div>
                <h3 className="system-name">{system.StarSystem}</h3>
                <div className="system-security">
                  {humanize(system.SystemAllegiance)} <span>·</span>{' '}
                  {system.SystemSecurity_Localised || humanize(system.SystemSecurity)}{' '}
                  {state && (
                    <span className="system-state">
                      <i />
                      {humanize(state)}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <section
              className="command-system-details"
              aria-label="System details"
              title={`Journal observation: ${formatTime(system.evidence?.observed_at)}${demo ? ' · Simulated replay' : ''}`}
            >
              <div className="data-lines">
                <div>
                  <span>Economy</span>
                  <strong>
                    {system.SystemEconomy_Localised || humanize(system.SystemEconomy)}
                  </strong>
                </div>
                <div>
                  <span>Population</span>
                  <strong>{formatNumber(system.Population)}</strong>
                </div>
                <div>
                  <span>Coordinates</span>
                  <strong>{position?.map((n) => n.toFixed(2)).join(' / ') || 'Unknown'}</strong>
                </div>
                <div>
                  <span>Controlling faction</span>
                  <strong>{system.SystemFaction?.Name || 'Unknown'}</strong>
                </div>
              </div>
            </section>
          </div>
          <div className="command-station">
            <div className="station-orbit">
              <Orbit size={32} strokeWidth={1} />
            </div>
            <div>
              <small>Station</small>
              <strong>{system.StationName || 'In flight / unknown'}</strong>
              {system.StationType && <span>{humanize(system.StationType)}</span>}
            </div>
            {system.DistFromStarLS != null && (
              <small>{formatNumber(system.DistFromStarLS)} Ls</small>
            )}
          </div>
        </div>
      ) : (
        <Empty
          text="Awaiting system telemetry"
          detail="Connect journals to establish your location."
          page="Settings"
        />
      )}
      <div className="system-intelligence-grid">
        <MiniPanel title="Faction Influence" page="Live Galaxy" className="intel-factions">
          {(system?.Factions ?? []).slice(0, 3).map((f: JournalRecord) => {
            const known =
              typeof f.Influence === 'number' &&
              Number.isFinite(f.Influence) &&
              f.Influence >= 0 &&
              f.Influence <= 1;
            return (
              <div className="command-faction" key={f.Name}>
                <div>
                  <CircleDot size={14} />
                  <span>{f.Name}</span>
                  <strong>{known ? `${formatNumber(f.Influence * 100)}%` : 'Unknown'}</strong>
                </div>
                {known && (
                  <div className="track">
                    <i style={{ width: `${f.Influence * 100}%` }} />
                  </div>
                )}
              </div>
            );
          })}
          {!system?.Factions?.length && (
            <p className="intel-empty">No faction snapshot recorded.</p>
          )}
        </MiniPanel>
        <MiniPanel
          title="Predicted HGE Candidates"
          page="HGE Finder"
          note="8 materials"
          className="intel-hge"
        >
          <PredictedHgeCandidates scan={hgeCandidates} c={c} demo={demo} enabled={spanshEnabled} />
        </MiniPanel>
        <MiniPanel title="Mining Hotspots" page="Mining" note="In system" className="intel-mining">
          {hotspots.length ? (
            hotspots
              .slice(0, 4)
              .map((h, i) => (
                <IntelRow
                  key={`${h.body}:${h.type}:${i}`}
                  icon={Crosshair}
                  label={humanize(h.type)}
                  value={h.count ?? '—'}
                  page="Mining"
                  tone={i % 2 ? 'red' : 'orange'}
                  detail={`${h.body} · observed ${formatTime(h.evidence?.observed_at)}`}
                />
              ))
          ) : (
            <p className="intel-empty">
              No ring hotspot observations.
              <br />
              Scan a ring to record hotspots.
            </p>
          )}
        </MiniPanel>
        <MiniPanel
          title="Active Missions"
          page="Missions"
          note="Accepted missions from your journal"
          className="intel-missions"
        >
          {missionGroups.size ? (
            [...missionGroups]
              .slice(0, 4)
              .map(([name, count]) => (
                <IntelRow key={name} icon={Globe2} label={name} value={count} page="Missions" />
              ))
          ) : (
            <p className="intel-empty">No accepted missions recorded.</p>
          )}
        </MiniPanel>
      </div>
    </>
  );
}
export function CommandShip({ c }: { c?: Commander }) {
  const open = useApp((s) => s.openBuildPlanner);
  const ship = c?.current_ship ? c.ships[c.current_ship] : null;
  if (!ship) return <Empty text="No current ship recorded" />;
  const hull = journalSymbol(ship.Ship),
    slots = slotsFor(hull);
  const modules = Array.isArray(ship.Modules) ? (ship.Modules as JournalRecord[]) : null;
  const fitted = modules?.filter((m) => m.Item && !/^(?:null|empty|int_none)$/i.test(m.Item));
  const core = new Set([
    'powerplant',
    'mainengines',
    'frameshiftdrive',
    'lifesupport',
    'powerdistributor',
    'radar',
    'fueltank',
  ]);
  const groups = [
    {
      name: 'Hardpoints',
      icon: Crosshair,
      total: slots.filter((s) => s.category === 'hardpoints' && s.size > 0).length,
      count: fitted?.filter((m) => /hardpoint/i.test(m.Slot) && !/^tiny/i.test(m.Slot)).length,
    },
    {
      name: 'Core Internals',
      icon: Shield,
      total: slots.filter((s) => s.category === 'standard').length,
      count: fitted?.filter((m) => core.has(String(m.Slot).toLowerCase())).length,
    },
    {
      name: 'Optional Internals',
      icon: Boxes,
      total: slots.filter((s) => s.category === 'internal').length,
      count: fitted?.filter((m) => /^slot\d+_size\d+/i.test(m.Slot)).length,
    },
    {
      name: 'Utility Mounts',
      icon: Wrench,
      total: slots.filter((s) => s.category === 'hardpoints' && s.size === 0).length,
      count: fitted?.filter((m) => /^tinyhardpoint|utility/i.test(m.Slot)).length,
    },
  ];
  const engineered = fitted?.filter((m) => m.Engineering?.BlueprintName).slice(0, 3) ?? [];
  return (
    <>
      <div className="command-ship-grid">
        <ShipVisual key={ship.Ship} symbol={ship.Ship} compact />
        <div className="command-ship-slots">
          {groups.map((g) => (
            <div key={g.name}>
              <g.icon size={13} />
              <span>{g.name}</span>
              <strong>
                {g.count == null ? 'Unknown' : `${g.count} / ${slots.length ? g.total : '?'}`}
              </strong>
            </div>
          ))}
          <div className="ship-range">
            <span title="Last journal-reported jump range">Jump range</span>
            <strong>
              {ship.MaxJumpRange == null ? 'Unknown' : `${formatNumber(ship.MaxJumpRange)} LY`}
            </strong>
          </div>
        </div>
      </div>
      <div className="command-engineering">
        <strong>Engineering</strong>
        {engineered.length ? (
          engineered.map((m) => (
            <div key={m.Slot}>
              <CircleDot size={12} />
              <span>
                {componentType(m.Item).replace('Frame shift drives (FSD)', 'FSD')} —{' '}
                {engineeringName(m.Engineering.BlueprintName)}
                {m.Engineering.Level != null && ` (G${m.Engineering.Level})`}
              </span>
            </div>
          ))
        ) : (
          <p className="subtle">No engineering recorded in this loadout.</p>
        )}
      </div>
      <div className="command-ship-footer">
        <span title={ship.loadout_status}>{ship.ShipName || shipName(ship.Ship)}</span>
        <Button
          size="sm"
          variant="outline"
          onClick={() => open(catalog.ships[hull] ? hull : undefined)}
        >
          Open Build Planner <ArrowRight size={13} />
        </Button>
      </div>
    </>
  );
}
export function CommandTraders({
  c,
  demo,
  enabled,
}: {
  c?: Commander;
  demo: boolean;
  enabled: boolean;
}) {
  const [category, setCategory] = useState('Encoded'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [result, setResult] = useState<ProviderResult | null>(null);
  const navigate = useApp((s) => s.setPage);
  const generation = useRequestGeneration();
  async function search() {
    if (busy || !enabled || demo || !c?.system?.StarSystem) return;
    const ticket = generation.current;
    setBusy(true);
    setError('');
    try {
      const data = await command<ProviderResult>('query_spansh', {
        search: { kind: 'traders', system: c.system.StarSystem, radius: 100, category },
        refresh: false,
      });
      if (generation.current === ticket) setResult(data);
    } catch (e) {
      if (generation.current === ticket) setError(errorText(e));
    } finally {
      if (generation.current === ticket) setBusy(false);
    }
  }
  return (
    <div
      className="command-traders"
      title={
        result
          ? `${Date.parse(result.expires_at) < Date.now() ? 'Stale cache' : result.classification === 'CACHED' ? 'Cached report' : 'Community report'} · Retrieved ${formatTime(result.retrieved_at)}. ${result.warning ?? ''}`
          : undefined
      }
    >
      <div className="command-trader-tabs" role="group" aria-label="Trader category">
        {['Encoded', 'Manufactured', 'Raw'].map((type) => (
          <button
            key={type}
            className={category === type ? 'active' : ''}
            aria-pressed={category === type}
            disabled={busy}
            onClick={() => {
              setCategory(type);
              setResult(null);
              setError('');
            }}
          >
            {type}
          </button>
        ))}
      </div>
      <div className="command-trader-reference">
        <span>Nearest locations</span>
        <small>{c?.system?.StarSystem || 'Location unknown'} · 100 LY</small>
      </div>
      {result ? (
        <>
          {(result.data.results ?? []).slice(0, 4).map((station: JournalRecord) => (
            <button
              key={station.id}
              className="command-trader-row"
              onClick={() => navigate('Traders')}
              title={`${station.name} · ${station.system_name} · Station updated ${formatTime(station.updated_at)}`}
            >
              <Globe2 size={14} />
              <span>
                {station.name}
                <small>{station.system_name}</small>
              </span>
              <strong>{formatNumber(station.distance)} LY</strong>
              <ArrowRight size={12} />
            </button>
          ))}
          {!result.data.results?.length && (
            <p className="intel-empty">No matching community reports within 100 LY.</p>
          )}
        </>
      ) : (
        <p className="intel-empty">
          {demo
            ? 'Community searches are disabled in replay.'
            : !enabled
              ? 'Enable Spansh searches to find nearby traders.'
              : 'Search reported traders near your journal position.'}
        </p>
      )}
      {error && (
        <p className="error-line" role="alert">
          {error}
        </p>
      )}
      <div className="command-trader-actions">
        <Button
          size="sm"
          variant="outline"
          disabled={!enabled || demo || !c?.system?.StarSystem || busy}
          onClick={() => void search()}
        >
          {busy ? 'Searching…' : 'Find Nearest'}
        </Button>
        <button className="command-text-link" onClick={() => navigate('Traders')}>
          View All Traders <ArrowRight size={12} />
        </button>
      </div>
    </div>
  );
}
// Discard pending provider responses after a journal-origin/consent keyed unmount.
function useRequestGeneration() {
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current += 1;
    },
    [],
  );
  return generation;
}
