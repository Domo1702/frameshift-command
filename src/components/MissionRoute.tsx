import { useTranslation } from 'react-i18next';
import { hasKey } from '../lib/closed-sets';
import { useState } from 'react';
import { queryEdsm } from '../lib/edsm';
import { Route } from 'lucide-react';
import { coordinates, orderMissionStops, type Stop } from '../lib/routes';
import type { Commander } from '../lib/types';
import { localizedErrorText } from '../lib/localized-text';
import { useDisplayFormat } from '../localization/use-display-format';
import { Panel } from './ui/panel';
import { Button } from './ui/button';
import { useNow } from '../lib/use-now';

/** `Stop.source` here is one of these tokens; EDSM lookups keep their retrieval time beside them. */
const sourceKeys = {
  journal: 'missionRoute.source.journal',
  navRoute: 'missionRoute.source.navRoute',
  current: 'missionRoute.source.current',
} as const;

/** Thrown for a destination EDSM returned without coordinates; the system names the failure on screen. */
class MissingCoordinates extends Error {
  constructor(readonly system: string) {
    super(`Coordinates unavailable: ${system}`);
  }
}

export function MissionRoute({
  c,
  demo,
  enabled,
}: {
  c?: Commander | undefined;
  demo: boolean;
  enabled: boolean;
}) {
  const { t: l10n, i18n } = useTranslation(['navigation', 'common']);
  const format = useDisplayFormat();
  const lightYears = (n: number) =>
    l10n('common:units.lightYears', { value: format.decimal(Math.round(n * 10) / 10) });
  const [lookups, setLookups] = useState<Record<string, Stop>>({}),
    [retrieved, setRetrieved] = useState<Record<string, string>>({}),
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
          source: local ? 'journal' : nav ? 'navRoute' : 'current',
          missionCount: count,
        }
      : lookups[system]
        ? { ...lookups[system], missionCount: count }
        : null;
  });
  const selected = candidates.filter((r): r is Stop => !!r && !excluded.includes(r.system));
  const route = start && selected.length <= 20 ? orderMissionStops(start, selected) : null;
  const unresolved = candidates.filter(
    (r, i) => !r && !excluded.includes([...destinations.keys()][i]),
  ).length;
  async function resolve() {
    setBusy(true);
    setError('');
    const next = { ...lookups },
      times = { ...retrieved };
    try {
      for (const system of [...destinations.keys()]
        .filter((s, i) => !candidates[i] && !excluded.includes(s))
        .slice(0, 20)) {
        const result = await queryEdsm('system', system);
        const coords = coordinates(result.data.coords);
        if (!coords) throw new MissingCoordinates(system);
        next[system] = {
          system,
          coords,
          source: 'edsm',
          missionCount: destinations.get(system) ?? 0, // `system` is one of the destinations.
        };
        times[system] = result.retrieved_at;
        setLookups({ ...next });
        setRetrieved({ ...times });
      }
    } catch (e) {
      setError(
        e instanceof MissingCoordinates
          ? l10n('missionRoute.message.coordinatesUnavailable', { system: e.system })
          : localizedErrorText(i18n, e),
      );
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
            {system} · {l10n('missionRoute.text.missionCount', { count, displayCount: count })} ·{' '}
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
            {l10n('missionRoute.message.routeTotal', {
              count: route.stops.length,
              displayCount: route.stops.length,
              distance: lightYears(route.distance),
            })}{' '}
            {l10n('missionRoute.message.unresolved', {
              count: unresolved,
              displayCount: unresolved,
            })}
          </p>
          <ol className="simple-list">
            {route.stops.map((s) => (
              <li key={s.system}>
                <strong>{s.system}</strong> ·{' '}
                {l10n('missionRoute.text.previousStop', { distance: lightYears(s.leg) })} ·{' '}
                {l10n('missionRoute.text.missionCount', {
                  count: s.missionCount,
                  displayCount: s.missionCount,
                })}
                <small>
                  {s.source === 'edsm'
                    ? l10n('common:source.message.retrieved', {
                        provider: 'EDSM',
                        value2: format.timestamp(retrieved[s.system]),
                      })
                    : hasKey(sourceKeys, s.source)
                      ? l10n(sourceKeys[s.source])
                      : s.source}
                </small>
              </li>
            ))}
          </ol>
        </>
      )}
    </Panel>
  );
}
