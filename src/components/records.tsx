import { useEffect, useState } from 'react';
import { ArrowRight, Orbit, Radar } from 'lucide-react';
import type { Commander, Evidence, Page } from '../lib/types';
import { formatNumber, formatTime, humanize } from '../lib/utils';
import { catalog, shipName } from '../lib/catalog';
import { useApp } from '../lib/store';
import { Button } from './ui/button';
import { ShipVisual } from './ShipVisual';
import { materialCategories, replenishmentRows } from '../lib/replenishment';
import { currentSignals, isHighGradeSignal } from '../lib/signals';
import { MaterialArtwork } from './MaterialArtwork';
export function Empty({ text, detail, page }: { text: string; detail?: string; page?: Page }) {
  const navigate = useApp((s) => s.setPage);
  return (
    <div className="empty-state">
      <Radar size={26} />
      <strong>{text}</strong>
      {detail && <p>{detail}</p>}
      {page && (
        <Button variant="outline" size="sm" onClick={() => navigate(page)}>
          Open {page}
          <ArrowRight size={13} />
        </Button>
      )}
    </div>
  );
}
export function Provenance({
  evidence,
  demo = false,
}: {
  evidence?: Evidence | null;
  demo?: boolean;
}) {
  const classification = demo
    ? 'Simulated'
    : evidence?.classification === 'LIVE_CONFIRMED'
      ? 'Confirmed at event time'
      : evidence?.classification === 'CACHED'
        ? 'Cached journal'
        : evidence?.classification === 'COMMUNITY_REPORTED'
          ? 'Community reported'
          : 'Unknown';
  return (
    <span
      className={`evidence ${demo ? 'simulated' : evidence?.classification === 'LIVE_CONFIRMED' ? 'confirmed' : ''}`}
      title={
        evidence
          ? `${evidence.provider} · ${evidence.source_id}\nObserved: ${formatTime(evidence.observed_at)}\nRetrieved: ${formatTime(evidence.retrieved_at)}`
          : 'No observation available'
      }
    >
      {classification}
    </span>
  );
}
export function CurrentSystem({ c, demo }: { c?: Commander; demo: boolean }) {
  const system = c?.system;
  if (!system?.StarSystem)
    return (
      <Empty
        text="Awaiting system telemetry"
        detail="Import your journals or start simulated replay to establish your location."
        page="Settings"
      />
    );
  return (
    <>
      <div className="system-overview">
        <div className="orbit-graphic">
          <Orbit size={45} strokeWidth={1} />
        </div>
        <div>
          <div className="eyebrow">CURRENT STAR SYSTEM</div>
          <h3 className="system-name">{system.StarSystem}</h3>
          <div className="muted">
            {humanize(system.SystemAllegiance)} <span className="dot-separator">·</span>{' '}
            {system.SystemSecurity_Localised || humanize(system.SystemSecurity)}
          </div>
        </div>
        <div className="system-station">
          <span className="eyebrow">LAST KNOWN STATION</span>
          <strong>{system.StationName || 'In flight / unknown'}</strong>
          <span className="muted">{humanize(system.StationType)}</span>
        </div>
        <div className="system-source">
          <Provenance evidence={system.evidence} demo={demo} />
          <small>{formatTime(system.evidence?.observed_at)}</small>
        </div>
      </div>
      <details className="system-details">
        <summary>Faction influence & system details</summary>
        <div className="system-detail-grid">
          <div>
            <div className="eyebrow">FACTION INFLUENCE</div>
            {(system.Factions ?? []).length ? (
              (system.Factions ?? []).slice(0, 4).map((f) => (
                <div className="faction" key={f.Name}>
                  <div>
                    <span>{f.Name}</span>
                    <span>{formatNumber((f.Influence ?? 0) * 100)}%</span>
                  </div>
                  <div className="track">
                    <i style={{ width: `${(f.Influence ?? 0) * 100}%` }} />
                  </div>
                </div>
              ))
            ) : (
              <p className="muted">No faction snapshot recorded.</p>
            )}
          </div>
          <div className="data-lines">
            <div>
              <span>Economy</span>
              <strong>{system.SystemEconomy_Localised || humanize(system.SystemEconomy)}</strong>
            </div>
            <div>
              <span>Population</span>
              <strong>{formatNumber(system.Population)}</strong>
            </div>
            <div>
              <span>Coordinates</span>
              <strong>
                {system.StarPos?.map((n: number) => n.toFixed(2)).join(' / ') || 'Unknown'}
              </strong>
            </div>
            <div>
              <span>Controlling faction</span>
              <strong>{system.SystemFaction?.Name || 'Unknown'}</strong>
            </div>
          </div>
        </div>
      </details>
    </>
  );
}
export function CurrentShip({ c }: { c?: Commander }) {
  const ship = c?.current_ship ? c.ships[c.current_ship] : null;
  if (!ship) return <Empty text="No current ship recorded" />;
  return (
    <>
      <div className="ship-title">
        <h3>{ship.ShipName || shipName(ship.Ship)}</h3>
        <span className="cyan">{shipName(ship.Ship)}</span>
      </div>
      <ShipVisual key={ship.Ship} symbol={ship.Ship ?? ''} />
      <div className="ship-reading">
        <span>Journal jump range</span>
        <strong>
          {ship.MaxJumpRange != null ? (
            <>
              {formatNumber(ship.MaxJumpRange)} <small>LY</small>
            </>
          ) : (
            'Unknown'
          )}
        </strong>
      </div>
      <div className="data-lines">
        <div>
          <span>Ship ID</span>
          <strong>{ship.ShipID}</strong>
        </div>
        <div>
          <span>Recorded modules</span>
          <strong>{ship.Modules?.length ?? 'Unknown'}</strong>
        </div>
      </div>
      <p className="subtle">{ship.loadout_status || 'Loadout not recorded'}</p>
    </>
  );
}
export function MaterialsSummary({ c }: { c?: Commander }) {
  const { category, percent, lowOnly } = useApp((s) => s.materialsWidget);
  const update = useApp((s) => s.setMaterialsWidget);
  const inventory = replenishmentRows(c, category, percent);
  const lowCount = inventory.filter((m) => m.low === true).length;
  const unknownCount = inventory.filter((m) => m.low == null).length;
  const rows = lowOnly ? inventory.filter((m) => m.low === true) : inventory;
  return (
    <div
      className="dashboard-materials"
      title={`Replenish to ${percent}% of capacity. Only recorded stock is assessed; missing quantities remain unknown.`}
    >
      <div className="dashboard-material-types" role="group" aria-label="Dashboard material type">
        {materialCategories.map((type) => (
          <button
            key={type}
            aria-label={type}
            aria-pressed={category === type}
            className={category === type ? 'active' : ''}
            onClick={() => update({ category: type })}
          >
            {type}
            <span className="material-type-count">
              {
                Object.values(c?.materials ?? {}).filter(
                  (m) => String(m.category).toLowerCase() === type.toLowerCase(),
                ).length
              }
              /
              {
                catalog.materials.filter((m) => m.category.toLowerCase() === type.toLowerCase())
                  .length
              }
            </span>
          </button>
        ))}
      </div>
      <div className="dashboard-material-options">
        <label className="dashboard-stock-target">
          Replenish below
          <span>
            <input
              aria-label="Replenishment threshold percent"
              type="number"
              min={1}
              max={100}
              value={percent}
              onChange={(e) => update({ percent: Number(e.target.value) || 25 })}
            />{' '}
            % capacity
          </span>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={lowOnly}
            onChange={(e) => update({ lowOnly: e.target.checked })}
          />{' '}
          Low stock only
        </label>
      </div>
      <p className="dashboard-stock-count" role="status">
        {lowCount} {category.toLowerCase()} materials below target
      </p>
      {rows.length ? (
        <div className="dashboard-material-list table-scroll">
          <table>
            <thead>
              <tr>
                <th>Material</th>
                <th>Owned</th>
                <th>Top up</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.symbol} className={m.low ? 'stock-low' : ''}>
                  <td>
                    <MaterialArtwork
                      symbol={m.symbol}
                      category={category}
                      className="material-summary-art"
                    />
                    {m.name}
                    <span
                      className="grade-dots"
                      aria-label={m.grade ? `Grade ${m.grade}` : 'Grade unknown'}
                    >
                      {Array.from({ length: 5 }, (_, index) => (
                        <i
                          key={index}
                          className={m.grade != null && index < m.grade ? 'lit' : ''}
                        />
                      ))}
                    </span>
                    <small>
                      {m.grade && m.grade > 0 ? `G${m.grade} · ` : ''}
                      {m.target == null ? 'Target unknown' : `Target ${m.target}`}
                    </small>
                  </td>
                  <td
                    className="tabular"
                    title={`Capacity: ${m.capacity ?? 'unknown'} · Target: ${m.target ?? 'unknown'}`}
                  >
                    {formatNumber(m.count)}
                    {m.capacity != null && <small>/ {m.capacity}</small>}
                    {m.count != null && m.capacity != null && (
                      <span className="stock-track" aria-hidden="true">
                        <i style={{ width: `${Math.min(100, (100 * m.count) / m.capacity)}%` }} />
                      </span>
                    )}
                  </td>
                  <td className={m.low ? 'orange' : 'cyan'}>
                    {m.needed == null
                      ? 'Unknown'
                      : m.needed > 0
                        ? `Get ${formatNumber(m.needed)}`
                        : 'Stocked'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          text={
            !Object.keys(c?.materials ?? {}).length
              ? 'No materials snapshot recorded'
              : !inventory.length
                ? `No recorded ${category.toLowerCase()} materials`
                : 'No assessed materials below target'
          }
          detail="Only recorded quantities are assessed. Missing inventory is not treated as zero."
        />
      )}
      {unknownCount > 0 && (
        <p className="subtle">
          {unknownCount} {unknownCount === 1 ? 'record has' : 'records have'} unknown quantities or
          capacities. Turn off Low stock only to view them.
        </p>
      )}
    </div>
  );
}
/** The current time, updated every `interval` milliseconds (every second by default). */
export function useNow(interval = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(timer);
  }, [interval]);
  return now;
}
export function confirmedSignals(c: Commander | undefined, now: number, expired = false) {
  return currentSignals(c, now, expired).filter(isHighGradeSignal);
}
export function SignalRows({
  c,
  demo,
  includeExpired = false,
}: {
  c?: Commander;
  demo: boolean;
  includeExpired?: boolean;
}) {
  const now = useNow();
  const signals = confirmedSignals(c, now, includeExpired);
  if (!signals.length)
    return (
      <Empty
        text="No confirmed HGE detected"
        detail="Discover signals with the FSS scanner. Candidate systems use community faction conditions; they do not confirm a signal."
      />
    );
  return (
    <div className="signal-list">
      {signals.map((s, i) => {
        const remaining = s.evidence?.expires_at
          ? Math.max(0, Math.floor((Date.parse(s.evidence.expires_at) - now) / 1000))
          : null;
        return (
          <div className="signal-item" key={`${s.timestamp}:${i}`}>
            <Radar size={18} />
            <div>
              <strong>{s.SignalName_Localised || humanize(s.SignalName)}</strong>
              <small>
                {s.SpawningFaction_Localised || s.SpawningFaction || 'Faction unknown'} · Threat{' '}
                {s.ThreatLevel ?? 'unknown'}
              </small>
              <Provenance evidence={s.evidence} demo={demo} />
            </div>
            <span className="countdown">
              {remaining == null
                ? 'Expiry unknown'
                : remaining === 0
                  ? 'Expired'
                  : `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`}
            </span>
          </div>
        );
      })}
    </div>
  );
}
