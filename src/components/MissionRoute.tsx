import { useState } from 'react';
import { Route } from 'lucide-react';
import { coordinates, orderMissionStops, type Stop } from '../lib/routes';
import type { Commander, ProviderResult } from '../lib/types';
import { command } from '../lib/bridge';
import { errorText, formatNumber } from '../lib/utils';
import { Panel } from './ui/panel';
import { Button } from './ui/button';
import { useNow } from './records';
export function MissionRoute({
  c,
  demo,
  enabled,
}: {
  c?: Commander;
  demo: boolean;
  enabled: boolean;
}) {
  const [lookups, setLookups] = useState<Record<string, Stop>>({}),
    [excluded, setExcluded] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const now = useNow();
  const destinations = new Map<string, number>();
  for (const m of Object.values(c?.missions ?? {}))
    if (m.status === 'Active' && m.DestinationSystem && (!m.Expiry || Date.parse(m.Expiry) > now))
      destinations.set(m.DestinationSystem, (destinations.get(m.DestinationSystem) ?? 0) + 1);
  const routeRecords = c?.explorer?.route?.Route ?? [];
  const start = coordinates(c?.system?.StarPos);
  const candidates = [...destinations].map(([system, count]) => {
    const local = c?.known_systems?.[system];
    const nav = routeRecords.find((r: { StarSystem: string }) => r.StarSystem === system);
    const coords = coordinates(
      local?.coords ??
        nav?.StarPos ??
        (system === c?.system?.StarSystem ? c?.system?.StarPos : undefined),
    );
    return coords
      ? {
          system,
          coords,
          source: local
            ? 'Journal coordinates'
            : nav
              ? 'Recorded NavRoute coordinates'
              : 'Current journal coordinates',
          missionCount: count,
        }
      : lookups[system]
        ? { ...lookups[system], missionCount: count }
        : null;
  });
  const selected = candidates.filter((r): r is Stop => !!r && !excluded.includes(r.system));
  const route = start && selected.length <= 20 ? orderMissionStops(start, selected) : null;
  async function resolve() {
    setBusy(true);
    setError('');
    const next = { ...lookups };
    try {
      for (const system of [...destinations.keys()]
        .filter((s, i) => !candidates[i] && !excluded.includes(s))
        .slice(0, 20)) {
        const result = await command<ProviderResult>('query_galaxy', {
          kind: 'system',
          system,
          refresh: false,
        });
        const coords = coordinates(result.data.coords);
        if (!coords) throw new Error(`Coordinates unavailable: ${system}`);
        next[system] = {
          system,
          coords,
          source: `EDSM ${result.classification.toLowerCase()} · retrieved ${result.retrieved_at}`,
          missionCount: destinations.get(system)!,
        };
        setLookups({ ...next });
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="Mission Stop Planner" icon={Route}>
      <p className="muted">
        Order accepted destinations by straight-line distance from your recorded system.
      </p>
      <details className="mission-route-limits">
        <summary>Planning limits</summary>
        <p>
          Review jump routes, fuel, permits, cargo capacity and deadlines in game. This planner
          estimates stop order.
        </p>
      </details>
      <div className="simple-list">
        {[...destinations].map(([system, count], i) => (
          <label className="check" key={system}>
            <input
              type="checkbox"
              checked={!excluded.includes(system)}
              onChange={(e) =>
                setExcluded((rows) =>
                  e.target.checked ? rows.filter((s) => s !== system) : [...rows, system],
                )
              }
            />
            {system} · {count} mission{count > 1 ? 's' : ''} ·{' '}
            {candidates[i] ? 'Coordinates available' : 'Coordinates unknown'}
          </label>
        ))}
      </div>
      <Button
        variant="outline"
        disabled={!enabled || demo || busy || !candidates.some((r) => !r)}
        onClick={() => void resolve()}
      >
        {busy ? 'Resolving…' : 'Resolve missing coordinates via EDSM'}
      </Button>
      {!enabled && (
        <p className="subtle">
          EDSM coordinate lookups require its separate Settings consent. Local coordinates work
          offline.
        </p>
      )}
      {error && <p className="error-line">{error}</p>}
      {!start && <p className="orange">Current system coordinates are unknown.</p>}
      {selected.length > 20 && <p className="error-line">Select at most 20 destination systems.</p>}
      {route && (
        <>
          <p className="muted">
            {route.stops.length} resolved stops · {formatNumber(route.distance)} LY straight-line
            total.{' '}
            {
              candidates.filter((r, i) => !r && !excluded.includes([...destinations.keys()][i]))
                .length
            }{' '}
            selected destinations remain unresolved.
          </p>
          <ol className="simple-list">
            {route.stops.map((s) => (
              <li key={s.system}>
                <strong>{s.system}</strong> · {formatNumber(s.leg)} LY from previous stop ·{' '}
                {s.missionCount} missions<small>{s.source}</small>
              </li>
            ))}
          </ol>
        </>
      )}
    </Panel>
  );
}
