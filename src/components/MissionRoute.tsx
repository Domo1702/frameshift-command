import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { queryEdsm } from '../lib/edsm';
import { Route } from 'lucide-react';
import { coordinates, orderMissionStops, type Stop } from '../lib/routes';
import type { Commander } from '../lib/types';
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
  const { t: l10n } = useTranslation('navigation');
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
        const result = await queryEdsm('system', system);
        const coords = coordinates(result.data.coords);
        if (!coords) throw new Error(`Coordinates unavailable: ${system}`);
        next[system] = {
          system,
          coords,
          source: `EDSM ${result.classification.toLowerCase()} · retrieved ${result.retrieved_at}`,
          missionCount: destinations.get(system) ?? 0, // `system` is one of the destinations.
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
    <Panel title={l10n('missionRoute.title.missionStopPlanner')} icon={Route}>
      <p className="muted">{l10n('missionRoute.text.orderAcceptedDestinations')}</p>
      <details className="mission-route-limits">
        <summary>{l10n('missionRoute.text.planningLimits')}</summary>
        <p>{l10n('missionRoute.text.reviewJumpRoutes')}</p>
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
            {system} · {count}
            {l10n('missionRoute.text.mission')}
            {count > 1 ? 's' : ''} ·{' '}
            {candidates[i]
              ? l10n('missionRoute.text.coordinatesAvailable')
              : l10n('missionRoute.text.coordinatesUnknown')}
          </label>
        ))}
      </div>
      <Button
        variant="outline"
        disabled={!enabled || demo || busy || !candidates.some((r) => !r)}
        onClick={() => void resolve()}
      >
        {busy
          ? l10n('missionRoute.action.resolving')
          : l10n('missionRoute.action.resolveMissingCoordinates')}
      </Button>
      {!enabled && <p className="subtle">{l10n('missionRoute.text.edsmCoordinateLookups')}</p>}
      {error && <p className="error-line">{error}</p>}
      {!start && <p className="orange">{l10n('missionRoute.text.currentSystemCoordinates')}</p>}
      {selected.length > 20 && (
        <p className="error-line">{l10n('missionRoute.text.selectAtMost')}</p>
      )}
      {route && (
        <>
          <p className="muted">
            {l10n('missionRoute.message.resolvedStops', {
              length: route.stops.length,
              value2: formatNumber(route.distance),
              value3: ' ',
              length4: candidates.filter(
                (r, i) => !r && !excluded.includes([...destinations.keys()][i]),
              ).length,
              value5: ' ',
            })}
          </p>
          <ol className="simple-list">
            {route.stops.map((s) => (
              <li key={s.system}>
                <strong>{s.system}</strong> · {formatNumber(s.leg)}
                {l10n('missionRoute.text.lyPreviousStop')} {s.missionCount}
                {l10n('missionRoute.text.missions')}
                <small>{s.source}</small>
              </li>
            ))}
          </ol>
        </>
      )}
    </Panel>
  );
}
